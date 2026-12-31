using System.Text.Json;
using LoveTogether.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Hubs;

[Authorize]
public sealed class LoveHub(AppDbContext db) : Hub
{
    private sealed record PresencePartner(Guid? Partner, long Expires);

    public Task SendHomeGamePresence(double x, double z, double rotation, bool moving) =>
        SendHomeGamePresence3D(x, 0, z, rotation, moving);

    public Task SendHomeGamePresence3D(double x, double y, double z, double rotation, bool moving) =>
        SendHomeGameAvatar(x, y, z, rotation, moving, "idle");

    public async Task SendHomeGameAvatar(double x, double y, double z, double rotation, bool moving, string pose)
    {
        if (!Guid.TryParse(Context.UserIdentifier, out var callerId) ||
            !double.IsFinite(y) || y < 0 || y > 5 || !double.IsFinite(x) || !double.IsFinite(z) || !double.IsFinite(rotation) ||
            Math.Abs(x) > 37 || Math.Abs(z) > 37 || pose is not ("idle" or "sit" or "sleep")) return;
        const string cacheKey = "HomePresencePartner";
        var now = Environment.TickCount64;
        if (!Context.Items.TryGetValue(cacheKey, out var value) ||
            value is not PresencePartner cached || cached.Expires <= now)
        {
            var partner = await db.Couples.AsNoTracking()
                .Where(c => c.User1Id == callerId || c.User2Id == callerId)
                .Select(c => (Guid?)(c.User1Id == callerId ? c.User2Id : c.User1Id))
                .FirstOrDefaultAsync();
            cached = new PresencePartner(partner, Environment.TickCount64 + 30_000);
            Context.Items[cacheKey] = cached;
        }
        if (cached.Partner is not Guid partnerId) return;
        await Clients.User(partnerId.ToString()).SendAsync("HomeGamePresence", new { x, y, z, rotation, moving, pose });
    }

    public async Task SendPenaltyEvent(JsonElement payload)
    {
        if (!Guid.TryParse(Context.UserIdentifier, out var callerId))
        {
            return;
        }

        var couple = await db.Couples
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.User1Id == callerId || c.User2Id == callerId);

        if (couple is null)
        {
            return;
        }

        var partnerId = couple.User1Id == callerId ? couple.User2Id : couple.User1Id;

        await Clients.User(partnerId.ToString()).SendAsync("PenaltyEvent", new
        {
            senderId = callerId,
            payload
        });
    }
}
