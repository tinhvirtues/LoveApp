
using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using LoveTogether.Api.Hubs;
using LoveTogether.Api.Models;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Services;

public sealed class ScheduledGiftWorker(IServiceScopeFactory scopeFactory,ILogger<ScheduledGiftWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await RunSafeAsync(stoppingToken);

        using var timer = new PeriodicTimer(
            TimeSpan.FromSeconds(15));

        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
                await RunSafeAsync(stoppingToken);
        }
        catch (OperationCanceledException)when (stoppingToken.IsCancellationRequested)
        {
            // Ứng dụng đang dừng.
        }
    }

    private async Task RunSafeAsync(CancellationToken ct)
    {
        try
        {
            await ProcessAsync(ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // Không coi việc ứng dụng dừng là lỗi.
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "ScheduledGiftWorker failed.");
        }
    }

    private async Task ProcessAsync(CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();

        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var hub = scope.ServiceProvider.GetRequiredService<IHubContext<LoveHub>>();

        var push = scope.ServiceProvider.GetRequiredService<WebPushService>();

        // PHẦN 1: Phát hành các quà đến hạn.
        // Transaction + FOR UPDATE SKIP LOCKED: tránh nhiều worker cùng tạo interaction.
        var strategy = db.Database.CreateExecutionStrategy();

        await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var now = DateTime.UtcNow;

            var due = await db.ScheduledGifts.AsQueryable()
                        .Where(x =>
                            x.Status == "Pending" &&
                            x.SendAtUtc <= now)
                        .OrderBy(x => x.SendAtUtc)
                        .ThenBy(x => x.Id)
                        .Take(20)
                        .ToListAsync(ct);

            foreach (var gift in due)
            {
                db.Interactions.Add(new Interaction
                {
                    CoupleId = gift.CoupleId,
                    SenderId = gift.SenderId,
                    ReceiverId = gift.ReceiverId,

                    Type = $"gift_{gift.Kind}",
                    Message = "Bạn có một món quà bí mật đang chờ mở 🎁",

                    ScheduledGiftId = gift.Id,
                    IsRead = false,
                    CreatedAt = DateTime.UtcNow
                });

                gift.Status = "Delivered";
                gift.DeliveredAtUtc = DateTime.UtcNow;
            }

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        });

        // Không giữ entity tracked từ transaction phía trên.
        db.ChangeTracker.Clear();

        // PHẦN 2: Gửi thông báo cho các quà đã phát.
        // Tách riêng khỏi transaction để tránh giữ lock DB
        // trong lúc gọi dịch vụ Web Push.
        var checkTime = DateTime.UtcNow;

        var pendingPushIds = await db.ScheduledGifts
            .AsNoTracking()
            .Where(x =>
                x.Status == "Delivered" &&
                x.PushSentAtUtc == null &&
                (x.PushLeaseUntilUtc == null ||
                 x.PushLeaseUntilUtc <= checkTime))
            .OrderBy(x => x.DeliveredAtUtc)
            .Take(20)
            .Select(x => x.Id)
            .ToListAsync(ct);

        foreach (var giftId in pendingPushIds)
        {
            var now = DateTime.UtcNow;
            var leaseUntil = now.AddMinutes(2);

            // Chỉ một worker được quyền thử push
            // cho mỗi món quà tại một thời điểm.
            var claimed = await db.ScheduledGifts
                .Where(x =>
                    x.Id == giftId &&
                    x.Status == "Delivered" &&
                    x.PushSentAtUtc == null &&
                    (x.PushLeaseUntilUtc == null ||
                     x.PushLeaseUntilUtc <= now))
                .ExecuteUpdateAsync(set => set
                    .SetProperty(x => x.PushLeaseUntilUtc,
                        leaseUntil), ct);

            if (claimed == 0) continue;

            try
            {
                var interaction = await db.Interactions
                    .AsNoTracking()
                    .Include(x => x.Sender)
                    .Include(x => x.Receiver)
                    .SingleAsync(
                        x => x.ScheduledGiftId == giftId, ct);

                var dto = new InteractionDto(
                    interaction.Id,
                    interaction.Type,
                    interaction.Message,
                    interaction.CreatedAt,
                    interaction.IsRead,
                    new UserDto(
                        interaction.Sender.Id,
                        interaction.Sender.Username,
                        interaction.Sender.DisplayName,
                        interaction.Sender.Avatar),
                    new UserDto(
                        interaction.Receiver.Id,
                        interaction.Receiver.Username,
                        interaction.Receiver.DisplayName,
                        interaction.Receiver.Avatar),
                    giftId);

                // Realtime cho người đang mở web.
                try
                {
                    await hub.Clients.User(interaction.ReceiverId.ToString()).SendAsync(
                            "InteractionReceived", dto, ct);
                }
                catch (Exception ex)
                {
                    logger.LogWarning(
                        ex, "Gift SignalR failed: {Id}", giftId);
                }

                // Web Push đến iPhone đã đăng ký.
                await push.SendInteractionAsync(interaction.ReceiverId, dto, ct);

                // Đã hoàn thành lượt xử lý thông báo.
                await db.ScheduledGifts.Where(x => x.Id == giftId)
                    .ExecuteUpdateAsync(set => set
                        .SetProperty(x => x.PushSentAtUtc,
                            DateTime.UtcNow), ct);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                logger.LogWarning(
                    ex, "Gift push will be retried: {Id}", giftId);

                // Lease sẽ hết hạn sau 2 phút và được thử lại.
            }
        }
    }
}
