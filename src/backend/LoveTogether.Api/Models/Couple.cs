namespace LoveTogether.Api.Models;

public sealed class Couple
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid User1Id { get; set; }
    public User User1 { get; set; } = null!;
    public Guid User2Id { get; set; }
    public User User2 { get; set; } = null!;
    public DateTime StartDate { get; set; }

    // Nội dung hiển thị riêng của cặp đôi.
    public string SiteName { get; set; } = string.Empty;
    public string HeaderText { get; set; } = string.Empty;
    public string HeroTitle { get; set; } = string.Empty;
    public string LoveQuote { get; set; } = string.Empty;
    public string SidebarNote { get; set; } = string.Empty;

    // Ảnh nền và nhạc nền dùng chung cho cả hai tài khoản.
    public string? BackgroundImageUrl { get; set; }
    public string? BackgroundMusicUrl { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool FlowerEnabled { get; set; } = true;
    public bool FireworkEnabled { get; set; } = true;
}
