namespace LoveTogether.Api.Dtos;

public sealed record LovePlaceDiaryDto(Guid Id, string Title, string Mood, DateOnly DiaryDate);
public sealed record LovePlaceMomentDto(Guid Id, string ImageUrl, string? ThumbnailUrl, string Caption, DateOnly MomentDate);

public sealed record LovePlaceDto(
    Guid Id,
    string Name,
    string Address,
    double Latitude,
    double Longitude,
    string Status,
    string Category,
    DateOnly? MemoryDate,
    string Note,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    UserDto CreatedBy,
    bool IsFavorite,
    IReadOnlyList<LovePlaceDiaryDto> Diaries,
    IReadOnlyList<LovePlaceMomentDto> Moments);

public sealed record SetLovePlaceFavoriteDto(bool IsFavorite);
// CoupleId và CreatedById luôn lấy từ JWT, không chấp nhận từ client.
public sealed record SaveLovePlaceDto(
    string? Name,
    string? Address,
    double? Latitude,
    double? Longitude,
    string? Status,
    string? Category,
    DateOnly? MemoryDate,
    string? Note,
    Guid[]? DiaryIds,
    Guid[]? MomentIds);

public sealed record LovePlaceOptionsDto(
    IReadOnlyList<LovePlaceDiaryDto> Diaries,
    IReadOnlyList<LovePlaceMomentDto> Moments,
    bool HasMoreDiaries,
    bool HasMoreMoments);
