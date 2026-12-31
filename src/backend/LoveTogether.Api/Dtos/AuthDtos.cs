namespace LoveTogether.Api.Dtos;

public sealed record LoginRequest(string Username, string Password);
public sealed record UserDto(Guid Id, string Username, string DisplayName, string Avatar);
public sealed record LoginResponse(string AccessToken, DateTime ExpiresAt, UserDto User);
public sealed record ResetPasswordRequest(
    string Username,
    string NewPassword,
    string SetupKey
);
