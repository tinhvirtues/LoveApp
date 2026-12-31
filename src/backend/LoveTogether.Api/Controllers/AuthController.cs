using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using LoveTogether.Api.Models;
using LoveTogether.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    AppDbContext db,
    IPasswordHasher<User> passwordHasher,
    JwtTokenService tokenService,
    IConfiguration configuration) : ControllerBase
{
    [HttpPost("login")]
    public async Task<ActionResult<LoginResponse>> Login(LoginRequest request)
    {
        var username = request.Username.Trim().ToLowerInvariant();
        var user = await db.Users.SingleOrDefaultAsync(x => x.Username == username);
        if (user is null)
            return Unauthorized(new { message = "Tài khoản hoặc mật khẩu không đúng." });

        var result = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (result == PasswordVerificationResult.Failed)
            return Unauthorized(new { message = "Tài khoản hoặc mật khẩu không đúng." });

        var (token, expiresAt) = tokenService.Create(user);
        return Ok(new LoginResponse(token, expiresAt, ToDto(user)));
    }

    // API dùng để tạo lại PasswordHash
    [HttpPost("reset-password")]
    [AllowAnonymous]
    public async Task<IActionResult> ResetPassword(
        ResetPasswordRequest request)
    {
        // Cho phép bật / tắt API reset password
        var enabled = configuration
            .GetValue<bool>("PasswordManagement:Enabled");

        if (!enabled)
        {
            return NotFound();
        }

        // Key bảo vệ API
        var setupKey =
            configuration["PasswordManagement:SetupKey"];

        if (string.IsNullOrWhiteSpace(setupKey))
        {
            return StatusCode(
                StatusCodes.Status500InternalServerError,
                new
                {
                    message = "Chưa cấu hình PasswordManagement:SetupKey."
                });
        }

        if (request.SetupKey != setupKey)
        {
            return Unauthorized(new
            {
                message = "SetupKey không đúng."
            });
        }

        var username = request.Username
            .Trim()
            .ToLowerInvariant();

        var user = await db.Users
            .SingleOrDefaultAsync(x =>
                x.Username == username);

        if (user is null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy tài khoản."
            });
        }

        if (string.IsNullOrWhiteSpace(
                request.NewPassword))
        {
            return BadRequest(new
            {
                message = "Mật khẩu mới không được để trống."
            });
        }

        if (request.NewPassword.Length < 6)
        {
            return BadRequest(new
            {
                message = "Mật khẩu phải có ít nhất 6 ký tự."
            });
        }

        user.PasswordHash =
            passwordHasher.HashPassword(
                user,
                request.NewPassword);

        await db.SaveChangesAsync();

        return Ok(new
        {
            message =
                $"Đã cập nhật mật khẩu cho tài khoản {user.Username}."
        });
    }


    private static UserDto ToDto(User user) => new(user.Id, user.Username, user.DisplayName, user.Avatar);
}
