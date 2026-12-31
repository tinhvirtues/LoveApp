
using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using System.Net;
using System.Text.Json;
using WebPush;
using BrowserPushSubscription = WebPush.PushSubscription;
using StoredPushSubscription = LoveTogether.Api.Models.WebPushSubscription;

namespace LoveTogether.Api.Services;

public sealed class WebPushService(AppDbContext db,IConfiguration configuration,IMemoryCache cache,ILogger<WebPushService> logger)
{
    private readonly string _subject = configuration["WebPush:Subject"] ?? throw new InvalidOperationException("WebPush:Subject is missing.");

    private readonly string _publicKey = configuration["WebPush:PublicKey"] ?? throw new InvalidOperationException("WebPush:PublicKey is missing.");

    private readonly string _privateKey = configuration["WebPush:PrivateKey"] ?? throw new InvalidOperationException("WebPush:PrivateKey is missing.");

    private readonly IMemoryCache _cache = cache;

    public string PublicKey => _publicKey;

    public async Task SendInteractionAsync(Guid receiverId,InteractionDto interaction,CancellationToken cancellationToken = default)
    {
        // 1. Lấy danh sách thiết bị nhận thông báo
        var subscriptions = await db.WebPushSubscriptions
            .Where(x => x.UserId == receiverId)
            .ToListAsync(cancellationToken);

        if (subscriptions.Count == 0)
            return;

        // 2. Lấy Label + Icon từ MemoryCache
        var typeCode = interaction.Type;
        var cacheKey = $"interaction-type:{typeCode}";

        var interactionLabel = await _cache.GetOrCreateAsync<string>(cacheKey,async entry =>
            {
                // Cache trong vòng 1 giờ
                entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(1);

                var interactionType = await db.InteractionTypes.AsNoTracking().Where(x => x.Code == typeCode)
                                                                              .Select(x => new
                                                                              {
                                                                                  x.Label,
                                                                                  x.Icon
                                                                              })
                                                                              .FirstOrDefaultAsync(cancellationToken);

                if (interactionType == null)
                    return "một tương tác 💖";

                return $"{interactionType.Label} {interactionType.Icon}".Trim();
            });

        // Phòng trường hợp giá trị cache rỗng
        if (string.IsNullOrWhiteSpace(interactionLabel))
            interactionLabel = "một tương tác 💖";

        // 3. Tạo nội dung Push Notification

        var senderName = interaction.Sender.DisplayName;
        //Upper chữ cái đầu
        senderName = string.IsNullOrEmpty(senderName) ? senderName : char.ToUpper(senderName[0]) + senderName[1..];

        var payload = JsonSerializer.Serialize(new
        {
            title = $"{senderName} đã gởi {interactionLabel} cho bạn!",
            body = interaction.Message,
            tag = $"love-interaction-{interaction.Id}",
            url = interaction.ScheduledGiftId is Guid giftId ? $"/gifts/received/{giftId}" : "/history",
            interactionId = interaction.Id,
            type = interaction.Type,
            senderName = senderName,
            interactionLabel = interactionLabel
        });

        // 4. Khởi tạo Web Push
        var client = new WebPushClient();
        var vapid = new VapidDetails(_subject,_publicKey,_privateKey);
        var stale = new List<StoredPushSubscription>();

        // 5. Gửi thông báo đến từng thiết bị
        foreach (var item in subscriptions)
        {
            try
            {
                var subscription = new BrowserPushSubscription(item.Endpoint,item.P256dh,item.Auth);

                await client.SendNotificationAsync(subscription,payload,vapid,cancellationToken);
            }
            catch (WebPushException ex)when (ex.StatusCode is HttpStatusCode.Gone or HttpStatusCode.NotFound)
            {
                stale.Add(item);
                logger.LogInformation(
                    "Removing expired Web Push subscription {SubscriptionId} for user {UserId}.",
                    item.Id,
                    item.UserId);
            }
            catch (WebPushException ex)
            {
                logger.LogWarning(
                    ex,
                    "Web Push failed for subscription {SubscriptionId}. Status: {StatusCode}.",
                    item.Id,
                    ex.StatusCode);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                logger.LogWarning(
                    ex,
                    "Unexpected Web Push error for subscription {SubscriptionId}.",
                    item.Id);
            }
        }

        // 6. Xóa các subscription không còn hợp lệ
        if (stale.Count > 0)
        {
            db.WebPushSubscriptions.RemoveRange(stale);
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}
