using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using LoveTogether.Api.Extensions;
using LoveTogether.Api.Hubs;
using LoveTogether.Api.Models;
using LoveTogether.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/interactions")]
public sealed class InteractionsController(
    AppDbContext db,
    IHubContext<LoveHub> hub,
    WebPushService webPushService,
    ILogger<InteractionsController> logger
) : ControllerBase
{
    /// <summary>
    /// Lấy lịch sử tương tác của người dùng hiện tại.
    /// Bao gồm cả tương tác gửi đi và nhận vào.
    /// </summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<InteractionDto>>> GetHistory(
        [FromQuery] int take = 50
    )
    {
        var userId = User.GetUserId();
        take = Math.Clamp(take, 1, 100);

        var items = await db
            .Interactions.AsNoTracking()
            .Include(x => x.Sender)
            .Include(x => x.Receiver)
            .Where(x => x.SenderId == userId || x.ReceiverId == userId)
            .OrderByDescending(x => x.CreatedAt)
            .Take(take)
            .ToListAsync();

        return Ok(items.Select(ToDto).ToList());
    }

    /// <summary>
    /// Lấy các tương tác chưa đọc gửi tới người dùng hiện tại.
    ///
    /// API này dùng làm fallback trong trường hợp:
    /// - SignalR bị mất kết nối
    /// - trình duyệt vừa reconnect
    /// - interaction xảy ra trong lúc websocket chưa sẵn sàng
    /// </summary>
    [HttpGet("unread")]
    public async Task<ActionResult<IReadOnlyList<InteractionDto>>> GetUnread(
        [FromQuery] int take = 50
    )
    {
        var userId = User.GetUserId();
        take = Math.Clamp(take, 1, 100);

        var items = await db
            .Interactions.AsNoTracking()
            .Include(x => x.Sender)
            .Include(x => x.Receiver)
            .Where(x => x.ReceiverId == userId && !x.IsRead)
            .OrderBy(x => x.CreatedAt)
            .Take(take)
            .ToListAsync();

        return Ok(items.Select(ToDto).ToList());
    }

    [HttpGet("unread-count")]
    public async Task<ActionResult<object>> GetUnreadCount()
    {
        var userId = User.GetUserId();
        var count = await db.Interactions.CountAsync(x => x.ReceiverId == userId && !x.IsRead);
        return Ok(new { count });
    }

    /// <summary>
    /// Gửi một interaction cho người còn lại trong couple.
    /// </summary>
    [HttpPost]
    public async Task<ActionResult<InteractionDto>> Create(CreateInteractionRequest request)
    {
        var userId = User.GetUserId();
        var type = request.Type.Trim().ToLowerInvariant();

        if (type.Length == 0)
            return BadRequest(new { message = "Chưa chọn tương tác." });

        if (request.Message?.Trim().Length > 500)
            return BadRequest(new { message = "Lời nhắn tối đa 500 ký tự." });

        var interactionType = await db
            .InteractionTypes.AsNoTracking()
            .SingleOrDefaultAsync(x => x.Code == type && x.IsActive);

        if (interactionType is null)
            return BadRequest(
                new { message = "Loại tương tác không tồn tại hoặc đã bị tắt trong PostgreSQL." }
            );

        var couple = await db
            .Couples.Include(x => x.User1)
            .Include(x => x.User2)
            .SingleOrDefaultAsync(x => x.User1Id == userId || x.User2Id == userId);

        if (couple is null)
            return BadRequest(new { message = "Tài khoản chưa được ghép đôi." });

        if (type == "flower" && !couple.FlowerEnabled)
            return BadRequest(new { message = "Tính năng tặng hoa đang tạm tắt." });

        if (type == "firework" && !couple.FireworkEnabled)
            return BadRequest(new { message = "Tính năng pháo hoa đang tạm tắt." });

        var sender = couple.User1Id == userId ? couple.User1 : couple.User2;
        var receiver = couple.User1Id == userId ? couple.User2 : couple.User1;

        var interaction = new Interaction
        {
            CoupleId = couple.Id,
            SenderId = sender.Id,
            ReceiverId = receiver.Id,
            Type = type,
            Message = (
                string.IsNullOrWhiteSpace(request.Message)
                    ? interactionType.DefaultMessage
                    : request.Message.Trim()
            ).Replace("{sender}", sender.DisplayName, StringComparison.OrdinalIgnoreCase),
            IsRead = false,
            CreatedAt = DateTime.UtcNow,
        };

        db.Interactions.Add(interaction);
        await db.SaveChangesAsync();

        interaction.Sender = sender;
        interaction.Receiver = receiver;
        var dto = ToDto(interaction);

        await hub.Clients.User(receiver.Id.ToString()).SendAsync("InteractionReceived", dto);

        // Web Push chạy độc lập với SignalR. Service Worker của thiết bị nhận có thể
        // được hệ điều hành đánh thức kể cả khi PWA đang đóng / điện thoại đang khóa.
        // Lỗi push không làm hỏng việc tạo interaction vì WebPushService tự log lỗi
        // và tự dọn subscription hết hạn (404/410).
        await webPushService.SendInteractionAsync(receiver.Id, dto, HttpContext.RequestAborted);

        return Ok(dto);
    }

    [HttpPut("{id:guid}/read")]
    public async Task<IActionResult> MarkRead(Guid id)
    {
        var userId = User.GetUserId();
        var interaction = await db.Interactions.SingleOrDefaultAsync(x =>
            x.Id == id && x.ReceiverId == userId
        );
        if (interaction is null)
            return NotFound();

        interaction.IsRead = true;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPut("read-all")]
    public async Task<IActionResult> MarkAllRead()
    {
        var userId = User.GetUserId();
        var unread = await db
            .Interactions.Where(x => x.ReceiverId == userId && !x.IsRead)
            .ToListAsync();
        foreach (var item in unread)
            item.IsRead = true;

        await db.SaveChangesAsync();
        return NoContent();
    }

    private static InteractionDto ToDto(Interaction x) =>
        new(
            x.Id,
            x.Type,
            x.Message,
            x.CreatedAt,
            x.IsRead,
            new UserDto(x.Sender.Id, x.Sender.Username, x.Sender.DisplayName, x.Sender.Avatar),
            new UserDto(
                x.Receiver.Id,
                x.Receiver.Username,
                x.Receiver.DisplayName,
                x.Receiver.Avatar
            ),
            x.ScheduledGiftId
        );
}
