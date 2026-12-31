
namespace LoveTogether.Api.Dtos;

public sealed record GiftSettingsRequest(
    bool FlowerEnabled,
    bool FireworkEnabled);

public sealed record ScheduleGiftRequest(
    string Kind,
    string Presentation,
    string Theme,
    string Message,
    DateTimeOffset SendAt);

public sealed record ScheduledGiftDto(
    Guid Id,
    string Kind,
    string Presentation,
    string Theme,
    string Message,
    DateTime SendAtUtc,
    string Status);

public sealed record ReceivedGiftDto(
    Guid Id,
    string Kind,
    string Presentation,
    string Theme,
    string? Message,
    string SenderName,
    DateTime SendAtUtc,
    bool IsOpened);
