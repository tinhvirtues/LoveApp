namespace LoveTogether.Api.Models;

public sealed class NewYearGreeting
{
    public Guid Id { get; set; }
    public Guid CoupleId { get; set; }
    public Couple Couple { get; set; } = null!;

    public bool IsEnabled { get; set; } = true;
    public bool MenuEnabled { get; set; } = true;
    public string MenuLabel { get; set; } = "Năm mới";
    public string MenuIcon { get; set; } = "🧧";
    public string EventType { get; set; } = "new-year";
    public DateTimeOffset? UnlockAtUtc { get; set; }

    public string YearLabel { get; set; } = "2027";
    public string Title { get; set; } = "Chúc Mừng Năm Mới 2027 🎆";
    public string Subtitle { get; set; } = "Món quà năm mới đặc biệt dành riêng cho em";
    public string SenderDisplayName { get; set; } = "Tinhger";
    public string ReceiverDisplayName { get; set; } = "Dương Lê";
    public string LetterBody { get; set; } = string.Empty;
    public string Signature { get; set; } = "Mãi thương em ♥";
    public string HighlightTitle { get; set; } = "Một năm thật đáng nhớ bên nhau ✨";
    public string FireworkSubline { get; set; } = "Chúc hai đứa mình một năm mới bình an, rực rỡ và luôn nắm chặt tay nhau!";
    public string FireworkTheme { get; set; } = "gold-rose";

    public string WishesJson { get; set; } = "[]";
    public string PhotosJson { get; set; } = "[]";
    public string LuckyEnvelopesJson { get; set; } = "[]";
    public string LanternsJson { get; set; } = "[]";

    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
