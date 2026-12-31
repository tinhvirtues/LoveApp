using System.Security.Cryptography;
using System.Text;
using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using LoveTogether.Api.Extensions;
using LoveTogether.Api.Models;
using LoveTogether.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/push")]
public sealed class PushController(
    AppDbContext db,
    WebPushService webPushService) : ControllerBase
{
    [HttpGet("public-key")]
    public ActionResult<object> GetPublicKey()
        => Ok(new { publicKey = webPushService.PublicKey });

    [HttpPost("subscriptions")]
    public async Task<ActionResult<object>> SaveSubscription(
        SavePushSubscriptionRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        var endpoint = request.Endpoint?.Trim();
        var p256dh = request.Keys?.P256dh?.Trim();
        var auth = request.Keys?.Auth?.Trim();

        if (string.IsNullOrWhiteSpace(endpoint) ||
            string.IsNullOrWhiteSpace(p256dh) ||
            string.IsNullOrWhiteSpace(auth))
        {
            return BadRequest(new { message = "Push subscription không hợp lệ." });
        }

        if (!Uri.TryCreate(endpoint, UriKind.Absolute, out var endpointUri) ||
            endpointUri.Scheme != Uri.UriSchemeHttps)
        {
            return BadRequest(new { message = "Push endpoint phải là HTTPS." });
        }

        var endpointHash = ComputeEndpointHash(endpoint);
        var item = await db.WebPushSubscriptions
            .SingleOrDefaultAsync(x => x.EndpointHash == endpointHash, cancellationToken);

        if (item is null)
        {
            item = new WebPushSubscription
            {
                UserId = userId,
                Endpoint = endpoint,
                EndpointHash = endpointHash,
                P256dh = p256dh,
                Auth = auth,
                UserAgent = Request.Headers["User-Agent"].ToString(),
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            db.WebPushSubscriptions.Add(item);
        }
        else
        {
            // Một browser subscription chỉ nên thuộc user đang đăng nhập hiện tại.
            // Điều này cũng xử lý trường hợp cùng một máy đăng xuất rồi đăng nhập tài khoản khác.
            item.UserId = userId;
            item.Endpoint = endpoint;
            item.P256dh = p256dh;
            item.Auth = auth;
            item.UserAgent = Request.Headers["User-Agent"].ToString();
            item.UpdatedAt = DateTime.UtcNow;
        }

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { subscribed = true });
    }

    [HttpPost("subscriptions/remove")]
    public async Task<ActionResult<object>> RemoveSubscription(
        RemovePushSubscriptionRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        var endpoint = request.Endpoint?.Trim();

        if (string.IsNullOrWhiteSpace(endpoint))
            return Ok(new { removed = false });

        var endpointHash = ComputeEndpointHash(endpoint);
        var item = await db.WebPushSubscriptions
            .SingleOrDefaultAsync(
                x => x.EndpointHash == endpointHash && x.UserId == userId,
                cancellationToken);

        if (item is null)
            return Ok(new { removed = false });

        db.WebPushSubscriptions.Remove(item);
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { removed = true });
    }

    private static string ComputeEndpointHash(string endpoint)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(endpoint));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }
}
