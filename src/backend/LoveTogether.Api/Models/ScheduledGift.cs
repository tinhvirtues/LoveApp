
namespace LoveTogether.Api.Models;

public sealed class ScheduledGift
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid CoupleId { get; set; }
    public Couple Couple { get; set; } = null!;

    public Guid SenderId { get; set; }
    public User Sender { get; set; } = null!;

    public Guid ReceiverId { get; set; }
    public User Receiver { get; set; } = null!;

    // flower | firework
    public string Kind { get; set; } = "flower";

    // box | letter | bouquet
    public string Presentation { get; set; } = "box";

    // rose | tulip | sunflower | pink | gold | lavender
    public string Theme { get; set; } = "rose";

    public string Message { get; set; } = "";

    // Tất cả mốc thời gian lưu UTC
    public DateTime SendAtUtc { get; set; }

    // Pending | Delivered | Canceled
    public string Status { get; set; } = "Pending";

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? DeliveredAtUtc { get; set; }
    public DateTime? OpenedAtUtc { get; set; }

    public DateTime? PushSentAtUtc { get; set; }
    public DateTime? PushLeaseUntilUtc { get; set; }
}
