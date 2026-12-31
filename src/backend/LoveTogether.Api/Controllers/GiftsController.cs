
using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using LoveTogether.Api.Extensions;
using LoveTogether.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/gifts")]
public sealed class GiftsController(
    AppDbContext db,
    IConfiguration configuration) : ControllerBase
{
    private bool CanManage(Guid userId) => Guid.TryParse(configuration["Gifts:ManagerUserId"],out var managerId) && managerId == userId;

    private Task<Couple?> FindCouple(Guid userId) => db.Couples.SingleOrDefaultAsync(x => x.User1Id == userId || x.User2Id == userId);

    // Cả hai đều có thể xem trạng thái và hẹn gửi quà.
    // Chỉ manager có quyền thay đổi cấu hình bật/tắt tương tác.
    [HttpGet("settings")]
    public async Task<IActionResult> GetSettings()
    {
        var userId = User.GetUserId();
        var couple = await FindCouple(userId);

        if (couple is null) return NotFound();

        return Ok(new
        {
            couple.FlowerEnabled,
            couple.FireworkEnabled,
            canManage = CanManage(userId),
            canSchedule = true
        });
    }

    [HttpPut("settings")]
    public async Task<IActionResult> UpdateSettings(GiftSettingsRequest request)
    {
        var userId = User.GetUserId();

        if (!CanManage(userId)) return Forbid();

        var couple = await FindCouple(userId);
        if (couple is null) return NotFound();

        couple.FlowerEnabled = request.FlowerEnabled;
        couple.FireworkEnabled = request.FireworkEnabled;

        await db.SaveChangesAsync();

        return Ok(new
        {
            couple.FlowerEnabled,
            couple.FireworkEnabled,
            canManage = true,
            canSchedule = true
        });
    }

    private static string? Validate(ScheduleGiftRequest request)
    {
        var kind = request.Kind?.Trim().ToLowerInvariant();
        var theme = request.Theme?.Trim().ToLowerInvariant();
        var presentation = request.Presentation?.Trim().ToLowerInvariant();

        if (kind is not ("flower" or "firework"))
            return "Loại quà không hợp lệ.";

        if (presentation is not ("box" or "letter" or "bouquet"))
            return "Kiểu mở quà không hợp lệ.";

        bool themeValid = kind == "flower"
            ? theme is "rose" or "tulip" or "sunflower"
            : theme is "pink" or "gold" or "lavender";

        if (!themeValid)
            return "Chủ đề quà không hợp lệ.";

        if (string.IsNullOrWhiteSpace(request.Message)
            || request.Message.Trim().Length > 500)
            return "Lời chúc phải có từ 1 đến 500 ký tự.";

        if (request.SendAt <= DateTimeOffset.UtcNow.AddMinutes(1))
            return "Thời gian gửi phải lớn hơn hiện tại ít nhất 1 phút.";

        if (request.SendAt > DateTimeOffset.UtcNow.AddYears(2))
            return "Chỉ được hẹn gửi trong vòng 2 năm.";

        return null;
    }

    private static ScheduledGiftDto ToScheduledDto(ScheduledGift x) =>
        new(x.Id,
            x.Kind,
            x.Presentation,
            x.Theme,
            x.Message,
            x.SendAtUtc,
            x.Status
        );

    private static ReceivedGiftDto ToReceivedDto(ScheduledGift x) =>
        new(x.Id,
            x.Kind,
            x.Presentation,
            x.Theme,
            x.OpenedAtUtc.HasValue ? x.Message : null,
            x.Sender.DisplayName,
            x.SendAtUtc,
            x.OpenedAtUtc.HasValue
        );

    // Mỗi người chỉ nhìn thấy những quà do chính mình hẹn gửi.
    [HttpGet("scheduled")]
    public async Task<IActionResult> GetScheduled()
    {
        var userId = User.GetUserId();
        var couple = await FindCouple(userId);
        if (couple is null) return NotFound();

        var items = await db.ScheduledGifts
            .AsNoTracking()
            .Where(x => x.SenderId == userId && x.CoupleId == couple.Id)
            .OrderByDescending(x => x.SendAtUtc)
            .Take(100)
            .ToListAsync();

        return Ok(items.Select(ToScheduledDto));
    }

    [HttpPost("scheduled")]
    public async Task<IActionResult> CreateScheduled(ScheduleGiftRequest request)
    {
        var userId = User.GetUserId();

        var error = Validate(request);
        if (error is not null)
            return BadRequest(new { message = error });

        var couple = await FindCouple(userId);
        if (couple is null) return NotFound();

        var receiverId = couple.User1Id == userId
            ? couple.User2Id
            : couple.User1Id;

        var item = new ScheduledGift
        {
            CoupleId = couple.Id,
            SenderId = userId,
            ReceiverId = receiverId,

            Kind = request.Kind.Trim().ToLowerInvariant(),
            Presentation = request.Presentation.Trim().ToLowerInvariant(),
            Theme = request.Theme.Trim().ToLowerInvariant(),
            Message = request.Message.Trim(),

            SendAtUtc = request.SendAt.UtcDateTime,
            CreatedAtUtc = DateTime.UtcNow,
            Status = "Pending"
        };

        db.ScheduledGifts.Add(item);
        await db.SaveChangesAsync();

        return Ok(ToScheduledDto(item));
    }

    [HttpPut("scheduled/{id:guid}")]
    public async Task<IActionResult> UpdateScheduled(Guid id, ScheduleGiftRequest request)
    {
        var userId = User.GetUserId();
        var couple = await FindCouple(userId);
        if (couple is null) return NotFound();

        var error = Validate(request);
        if (error is not null)
            return BadRequest(new { message = error });

        // Chỉ sửa bản chưa đến hạn.
        var updated = await db.ScheduledGifts
            .Where(x =>
                x.Id == id &&
                x.SenderId == userId &&
                x.CoupleId == couple.Id &&
                x.Status == "Pending" &&
                x.SendAtUtc > DateTime.UtcNow)
            .ExecuteUpdateAsync(set => set
                .SetProperty(x => x.Kind,
                    request.Kind.Trim().ToLowerInvariant())
                .SetProperty(x => x.Presentation,
                    request.Presentation.Trim().ToLowerInvariant())
                .SetProperty(x => x.Theme,
                    request.Theme.Trim().ToLowerInvariant())
                .SetProperty(x => x.Message,
                    request.Message.Trim())
                .SetProperty(x => x.SendAtUtc,
                    request.SendAt.UtcDateTime));

        if (updated == 0)
            return Conflict(new
            {
                message = "Bạn chỉ có thể sửa quà chưa đến hạn do chính mình tạo."
            });

        return NoContent();
    }

    [HttpDelete("scheduled/{id:guid}")]
    public async Task<IActionResult> CancelScheduled(Guid id)
    {
        var userId = User.GetUserId();
        var couple = await FindCouple(userId);
        if (couple is null) return NotFound();

        var updated = await db.ScheduledGifts
            .Where(x =>
                x.Id == id &&
                x.SenderId == userId &&
                x.CoupleId == couple.Id &&
                x.Status == "Pending" &&
                x.SendAtUtc > DateTime.UtcNow)
            .ExecuteUpdateAsync(set =>
                set.SetProperty(x => x.Status, "Canceled"));

        if (updated == 0)
            return Conflict(new
            {
                message = "Bạn chỉ có thể hủy quà chưa đến hạn do chính mình tạo."
            });

        return NoContent();
    }

    // Danh sách quà đã được phát cho người nhận
    [HttpGet("received")]
    public async Task<IActionResult> GetReceived()
    {
        var userId = User.GetUserId();

        var items = await db.ScheduledGifts
            .AsNoTracking()
            .Include(x => x.Sender)
            .Where(x =>
                x.ReceiverId == userId &&
                x.Status == "Delivered" &&
                x.SendAtUtc <= DateTime.UtcNow)
            .OrderByDescending(x => x.SendAtUtc)
            .Take(50)
            .ToListAsync();

        return Ok(items.Select(ToReceivedDto));
    }

    // Lấy thông tin hộp quà, không tiết lộ lời chúc
    // nếu chưa mở.
    [HttpGet("received/{id:guid}")]
    public async Task<IActionResult> GetReceivedDetail(Guid id)
    {
        var userId = User.GetUserId();

        var item = await db.ScheduledGifts
            .AsNoTracking()
            .Include(x => x.Sender)
            .SingleOrDefaultAsync(x =>
                x.Id == id &&
                x.ReceiverId == userId &&
                x.Status == "Delivered" &&
                x.SendAtUtc <= DateTime.UtcNow);

        if (item is null) return NotFound();

        return Ok(ToReceivedDto(item));
    }

    [HttpPost("received/{id:guid}/open")]
    public async Task<IActionResult> OpenReceived(Guid id)
    {
        var userId = User.GetUserId();

        var item = await db.ScheduledGifts
            .Include(x => x.Sender)
            .SingleOrDefaultAsync(x =>
                x.Id == id &&
                x.ReceiverId == userId &&
                x.Status == "Delivered" &&
                x.SendAtUtc <= DateTime.UtcNow);

        if (item is null) return NotFound();

        if (item.OpenedAtUtc is null)
        {
            item.OpenedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        return Ok(ToReceivedDto(item));
    }
}
