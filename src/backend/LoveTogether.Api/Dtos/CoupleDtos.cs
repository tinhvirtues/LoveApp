namespace LoveTogether.Api.Dtos;

public sealed record InteractionTypeDto(
    string Code,
    string Label,
    string Icon,
    string Description,
    string DefaultMessage,
    int SortOrder,
    bool IsQuickAction);

public sealed record CoupleDto(
    Guid Id,
    DateTime StartDate,
    int DaysTogether,
    string SiteName,
    string HeaderText,
    string HeroTitle,
    string LoveQuote,
    string SidebarNote,
    string? BackgroundImageUrl,
    string? BackgroundMusicUrl,
    UserDto CurrentUser,
    UserDto Partner,
    IReadOnlyList<InteractionTypeDto> InteractionTypes);

public sealed record SelectStartdateRequest(string? id, DateTime? startDate);
