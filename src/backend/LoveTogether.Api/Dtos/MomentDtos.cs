namespace LoveTogether.Api.Dtos;

public sealed record MomentDto(
    Guid Id,
    string ImageUrl,
    string? ThumbnailUrl,
    string Caption,
    DateOnly MomentDate,
    DateTime CreatedAt,
    UserDto CreatedBy);

public sealed record MomentPageDto(
    IReadOnlyList<MomentDto> Items,
    string? NextCursor,
    bool HasMore);

public sealed record UpdateMomentDto(
    DateOnly? MomentDate,
    string? Caption);