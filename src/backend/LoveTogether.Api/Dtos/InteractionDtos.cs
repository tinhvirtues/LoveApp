namespace LoveTogether.Api.Dtos;

public sealed record CreateInteractionRequest(string Type, string? Message);

public sealed record InteractionDto(
    Guid Id,
    string Type,
    string Message,
    DateTime CreatedAt,
    bool IsRead,
    UserDto Sender,
    UserDto Receiver,
    Guid? ScheduledGiftId = null);
