using LoveTogether.Api.Data;
using LoveTogether.Api.Extensions;
using LoveTogether.Api.Hubs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace LoveTogether.Api.Controllers;

[ApiController, Authorize, Route("api/home-game")]
public sealed class HomeGameController(AppDbContext db, IHubContext<LoveHub> hub, ILogger<HomeGameController> logger) : ControllerBase
{
    public sealed record BuildItem(int X, int Y, int Z, string Kind, int Rotation, SignDesign? Sign = null);
    public sealed record SignDesign(string Text, string Color, string Font);
    // Keep these in sync with the materials offered by the home-game UI.
    private static readonly HashSet<string> Kinds = [
        "block", "brick", "wood", "stone", "glass", "slab", "stairs", "floor",
        "wall", "wall-pink", "wall-white", "wall-blue", "wall-brick", "wall-wood", "wall-stone",
        "window", "door", "roof", "table", "chair", "sofa", "bed", "bookshelf", "lamp",
        "flower", "planter", "fence", "door-open", "window-open",
        "garden-sign", "coffee-table", "tv-console", "curtains", "toilet", "bathtub", "mirror", "nightstand", "dresser", "vanity",
        "tile", "rug", "counter", "sink", "fridge", "wardrobe", "tv", "shower", "bench"
    ];
    private static readonly HashSet<string> ColorableKinds = ["block", "brick", "wood", "stone", "glass", "slab", "stairs", "wall", "roof", "chair", "sofa", "bed", "lamp", "planter", "fence", "bookshelf"];

    private static readonly HashSet<string> SwitchableKinds = ["lamp", "tv", "curtains", "shower"];

    private static bool IsValidKind(string kind)
    {
        if (string.IsNullOrEmpty(kind)) return false;
        var parts = kind.Split(':');
        if (parts[0].EndsWith("-active", StringComparison.Ordinal))
        {
            parts[0] = parts[0][..^7];
            if (!SwitchableKinds.Contains(parts[0])) return false;
        }
        if (parts.Length == 1) return Kinds.Contains(parts[0]);
        return parts.Length == 2 && ColorableKinds.Contains(parts[0]) &&
            parts[1].Length == 6 && parts[1].All(Uri.IsHexDigit);
    }

    private async Task<(Guid Couple, Guid Partner)?> GetCouple()
    {
        var userId = User.GetUserId();
        var couple = await db.Couples.AsNoTracking().SingleOrDefaultAsync(c => c.User1Id == userId || c.User2Id == userId);
        return couple is null ? null : (couple.Id, couple.User1Id == userId ? couple.User2Id : couple.User1Id);
    }

    private static readonly SemaphoreSlim SchemaGate = new(1);
    private static volatile bool schemaReady;

    private async Task<NpgsqlConnection> OpenDatabase()
    {
        var connection = new NpgsqlConnection(db.Database.GetConnectionString());
        try
        {
            await connection.OpenAsync();
            if (schemaReady) return connection;
            await SchemaGate.WaitAsync();
            try
            {
                if (!schemaReady)
                {
                    await using var command = new NpgsqlCommand("CREATE TABLE IF NOT EXISTS \"HomeGameItems\" (\"CoupleId\" uuid NOT NULL, \"X\" integer NOT NULL, \"Y\" integer NOT NULL, \"Z\" integer NOT NULL, \"Kind\" text NOT NULL, \"Rotation\" integer NOT NULL, PRIMARY KEY (\"CoupleId\", \"X\", \"Y\", \"Z\"))", connection);
                    await command.ExecuteNonQueryAsync();
                    await using var addSign = new NpgsqlCommand("ALTER TABLE \"HomeGameItems\" ADD COLUMN IF NOT EXISTS \"Sign\" jsonb", connection);
                    await addSign.ExecuteNonQueryAsync();
                    schemaReady = true;
                }
            }
            finally { SchemaGate.Release(); }
            return connection;
        }
        catch { await connection.DisposeAsync(); throw; }
    }

    private static readonly SemaphoreSlim[] CellWriteGates =
        Enumerable.Range(0, 64).Select(_ => new SemaphoreSlim(1)).ToArray();

    private static SemaphoreSlim CellWriteGate(Guid couple, int x, int y, int z) =>
        CellWriteGates[(int)((uint)HashCode.Combine(couple, x, y, z) % (uint)CellWriteGates.Length)];

    private async Task NotifyPlayers(Guid partnerId, object change)
    {
        try { await hub.Clients.Users(User.GetUserId().ToString(), partnerId.ToString()).SendAsync("HomeGameChanged", change); }
        catch (Exception error) { logger.LogWarning(error, "Không gửi được thông báo cập nhật công trình."); }
    }

    private async Task<NpgsqlConnection> OpenWardrobe()
    {
        var connection = new NpgsqlConnection(db.Database.GetConnectionString());
        try
        {
            await connection.OpenAsync();
            await using var create = new NpgsqlCommand("CREATE TABLE IF NOT EXISTS game_wardrobes (couple_id uuid PRIMARY KEY, profiles jsonb NOT NULL)", connection);
            await create.ExecuteNonQueryAsync();
            return connection;
        }
        catch { await connection.DisposeAsync(); throw; }
    }

    [HttpGet("wardrobe")]
    public async Task<IActionResult> Wardrobe()
    {
        var couple = await GetCouple();
        if (couple is null) return NotFound();
        await using var connection = await OpenWardrobe();
        await using var query = new NpgsqlCommand("SELECT profiles::text FROM game_wardrobes WHERE couple_id=@id", connection);
        query.Parameters.AddWithValue("id", couple.Value.Couple);
        return Content(await query.ExecuteScalarAsync() as string ?? "{}", "application/json");
    }

    [HttpPost("wardrobe"), RequestSizeLimit(12_000_000)]
    public async Task<IActionResult> SaveWardrobe(Dictionary<Guid, CharacterLook> profiles)
    {
        var couple = await GetCouple();
        if (couple is null) return NotFound();
        var userId = User.GetUserId();
        if (profiles.Count == 0 || profiles.Any(p => (p.Key != userId && p.Key != couple.Value.Partner) || p.Value is null || p.Value.Crop is null))
            return BadRequest();
        await using var connection = await OpenWardrobe();
        await using var command = new NpgsqlCommand("INSERT INTO game_wardrobes VALUES (@id, @profiles::jsonb) ON CONFLICT (couple_id) DO UPDATE SET profiles=game_wardrobes.profiles || EXCLUDED.profiles", connection);
        command.Parameters.AddWithValue("id", couple.Value.Couple);
        command.Parameters.AddWithValue("profiles", System.Text.Json.JsonSerializer.Serialize(profiles, System.Text.Json.JsonSerializerOptions.Web));
        await command.ExecuteNonQueryAsync();
        return NoContent();
    }

    public sealed record CharacterCrop(double Zoom, double OffsetX, double OffsetY);
    public sealed record CharacterLook(string Name, string? ImageUrl, CharacterCrop Crop, string JerseyColor, string Accessory, string HairStyle, string SkinTone, string? Outfit = null);

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var couple = await GetCouple();
        if (couple is null) return NotFound();
        await using var connection = await OpenDatabase();
        await using var command = new NpgsqlCommand("SELECT \"X\", \"Y\", \"Z\", \"Kind\", \"Rotation\", \"Sign\" FROM \"HomeGameItems\" WHERE \"CoupleId\" = @couple", connection);
        command.Parameters.AddWithValue("couple", couple.Value.Couple);
        var items = new List<BuildItem>();
        await using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync()) items.Add(new(reader.GetInt32(0), reader.GetInt32(1), reader.GetInt32(2), reader.GetString(3), reader.GetInt32(4), reader.IsDBNull(5) ? null : System.Text.Json.JsonSerializer.Deserialize<SignDesign>(reader.GetString(5))));
        return Ok(items);
    }

    [HttpPut]
    public async Task<IActionResult> Put(BuildItem item)
    {
        if (Math.Abs((long)item.X) > 32 || Math.Abs((long)item.Z) > 32 || item.Y < 0 || item.Y > 4 || !IsValidKind(item.Kind) || item.Rotation < 0 || item.Rotation > 3) return BadRequest();
        if (item.Kind == "garden-sign")
        {
            if (item.Sign is not { Text: { Length: > 0 and <= 120 } text, Color: { Length: 7 } color, Font: "rounded" or "serif" or "mono" } ||
                string.IsNullOrWhiteSpace(text) || text.Contains('\0') ||
                color[0] != '#' || !color.Skip(1).All(Uri.IsHexDigit))
                return BadRequest();
        }
        else if (item.Sign is not null) return BadRequest();
        var couple = await GetCouple();
        if (couple is null) return NotFound();
        var gate = CellWriteGate(couple.Value.Couple, item.X, item.Y, item.Z);
        await gate.WaitAsync(HttpContext.RequestAborted);
        try
        {
            await using var connection = await OpenDatabase();
            await using var command = new NpgsqlCommand("INSERT INTO \"HomeGameItems\" (\"CoupleId\",\"X\",\"Y\",\"Z\",\"Kind\",\"Rotation\",\"Sign\") VALUES (@couple,@x,@y,@z,@kind,@rotation,CAST(@sign AS jsonb)) ON CONFLICT (\"CoupleId\",\"X\",\"Y\",\"Z\") DO UPDATE SET \"Kind\"=EXCLUDED.\"Kind\", \"Rotation\"=EXCLUDED.\"Rotation\", \"Sign\"=EXCLUDED.\"Sign\"", connection);
            command.Parameters.AddWithValue("couple", couple.Value.Couple);
            command.Parameters.AddWithValue("x", item.X); command.Parameters.AddWithValue("y", item.Y); command.Parameters.AddWithValue("z", item.Z);
            command.Parameters.AddWithValue("kind", item.Kind); command.Parameters.AddWithValue("rotation", item.Rotation);
            command.Parameters.AddWithValue("sign", NpgsqlTypes.NpgsqlDbType.Text,
                item.Sign is null ? DBNull.Value : System.Text.Json.JsonSerializer.Serialize(item.Sign));
            await command.ExecuteNonQueryAsync();
            await NotifyPlayers(couple.Value.Partner, new { item.X, item.Y, item.Z, Item = item });
            return Ok(item);
        }
        finally { gate.Release(); }
    }

    [HttpDelete]
    public async Task<IActionResult> Delete(int x, int y, int z)
    {
        var couple = await GetCouple();
        if (couple is null) return NotFound();
        var gate = CellWriteGate(couple.Value.Couple, x, y, z);
        await gate.WaitAsync(HttpContext.RequestAborted);
        try
        {
            await using var connection = await OpenDatabase();
            await using var command = new NpgsqlCommand("DELETE FROM \"HomeGameItems\" WHERE \"CoupleId\"=@couple AND \"X\"=@x AND \"Y\"=@y AND \"Z\"=@z", connection);
            command.Parameters.AddWithValue("couple", couple.Value.Couple); command.Parameters.AddWithValue("x", x); command.Parameters.AddWithValue("y", y); command.Parameters.AddWithValue("z", z);
            await command.ExecuteNonQueryAsync();
            await NotifyPlayers(couple.Value.Partner, new { X = x, Y = y, Z = z, Item = (BuildItem?)null });
            return NoContent();
        }
        finally { gate.Release(); }
    }
}
