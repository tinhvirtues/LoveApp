namespace LoveTogether.Api.Models;

// Một ghim địa điểm thuộc về cặp đôi, chỉ người tạo được sửa hoặc xóa.
public sealed class LovePlace
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CoupleId { get; set; }
    public Couple Couple { get; set; } = null!;
    public Guid CreatedById { get; set; }
    public User CreatedBy { get; set; } = null!;
    public string Name { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public string Status { get; set; } = "visited";
    public string Category { get; set; } = "other";
    public DateOnly? MemoryDate { get; set; }
    public string Note { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public bool IsFavorite { get; set; } = false;
    public ICollection<LovePlaceDiaryLink> DiaryLinks { get; set; } = new List<LovePlaceDiaryLink>();
    public ICollection<LovePlaceMomentLink> MomentLinks { get; set; } = new List<LovePlaceMomentLink>();
}

public sealed class LovePlaceDiaryLink
{
    public Guid LovePlaceId { get; set; }
    public LovePlace LovePlace { get; set; } = null!;
    public Guid DiaryEntryId { get; set; }
    public DiaryEntry DiaryEntry { get; set; } = null!;
}

public sealed class LovePlaceMomentLink
{
    public Guid LovePlaceId { get; set; }
    public LovePlace LovePlace { get; set; } = null!;
    public Guid MomentId { get; set; }
    public Moment Moment { get; set; } = null!;
}
