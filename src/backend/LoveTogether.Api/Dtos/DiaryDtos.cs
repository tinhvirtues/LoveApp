namespace LoveTogether.Api.Dtos;

public sealed record DiaryEntryDto(
    Guid Id,
    string Title,
    string Content,
    string Mood,
    DateOnly DiaryDate,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    UserDto CreatedBy);

public sealed record DiaryPageDto(
    IReadOnlyList<DiaryEntryDto> Items,
    int Page,
    int TotalCount,
    bool HasMore);

// Không nhận CoupleId hoặc CreatedById từ client: lấy từ JWT.
public sealed record SaveDiaryEntryDto(
    string? Title,
    string? Content,
    string? Mood,
    DateOnly? DiaryDate);
