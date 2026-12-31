using System.Text.Json;
using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using LoveTogether.Api.Extensions;
using LoveTogether.Api.Hubs;
using LoveTogether.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/new-year")]
public sealed class NewYearController(
    AppDbContext db,
    IConfiguration configuration,
    IWebHostEnvironment environment,
    IHubContext<LoveHub> hubContext) : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly HashSet<string> AllowedImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".gif"
    };
    private const long MaxImageBytes = 10 * 1024 * 1024;
    private static readonly SemaphoreSlim TableLock = new(1, 1);
    private static volatile bool _tableEnsured;

    private async Task EnsureTableExistsAsync()
    {
        if (_tableEnsured) return;

        await TableLock.WaitAsync();
        try
        {
            if (_tableEnsured) return;

            await db.Database.ExecuteSqlRawAsync("""
                CREATE TABLE IF NOT EXISTS "NewYearGreetings" (
                    "Id" uuid PRIMARY KEY,
                    "CoupleId" uuid NOT NULL UNIQUE REFERENCES "Couples"("Id") ON DELETE CASCADE,
                    "IsEnabled" boolean NOT NULL DEFAULT TRUE,
                    "MenuEnabled" boolean NOT NULL DEFAULT TRUE,
                    "MenuLabel" character varying(40) NOT NULL DEFAULT 'Năm mới',
                    "MenuIcon" character varying(16) NOT NULL DEFAULT '🧧',
                    "EventType" character varying(30) NOT NULL DEFAULT 'new-year',
                    "UnlockAtUtc" timestamp with time zone NULL,
                    "YearLabel" character varying(20) NOT NULL DEFAULT '2027',
                    "Title" character varying(200) NOT NULL DEFAULT 'Chúc Mừng Năm Mới 2027 🎆',
                    "Subtitle" character varying(300) NOT NULL DEFAULT 'Món quà năm mới đặc biệt dành riêng cho em',
                    "SenderDisplayName" character varying(100) NOT NULL DEFAULT 'Tinhger',
                    "ReceiverDisplayName" character varying(100) NOT NULL DEFAULT 'Dương Lê',
                    "LetterBody" text NOT NULL DEFAULT '',
                    "Signature" character varying(200) NOT NULL DEFAULT 'Mãi thương em ♥',
                    "HighlightTitle" character varying(300) NOT NULL DEFAULT 'Một năm thật đáng nhớ bên nhau ✨',
                    "FireworkSubline" character varying(500) NOT NULL DEFAULT 'Chúc hai đứa mình một năm mới bình an, rực rỡ và luôn nắm chặt tay nhau!',
                    "FireworkTheme" character varying(30) NOT NULL DEFAULT 'gold-rose',
                    "WishesJson" text NOT NULL DEFAULT '[]',
                    "PhotosJson" text NOT NULL DEFAULT '[]',
                    "LuckyEnvelopesJson" text NOT NULL DEFAULT '[]',
                    "LanternsJson" text NOT NULL DEFAULT '[]',
                    "UpdatedAtUtc" timestamp with time zone NOT NULL DEFAULT NOW()
                );
                """);

            await db.Database.ExecuteSqlRawAsync("""
                ALTER TABLE "NewYearGreetings"
                    ADD COLUMN IF NOT EXISTS "MenuEnabled" boolean NOT NULL DEFAULT TRUE,
                    ADD COLUMN IF NOT EXISTS "MenuLabel" character varying(40) NOT NULL DEFAULT 'Năm mới',
                    ADD COLUMN IF NOT EXISTS "MenuIcon" character varying(16) NOT NULL DEFAULT '🧧',
                    ADD COLUMN IF NOT EXISTS "EventType" character varying(30) NOT NULL DEFAULT 'new-year';
                """);

            _tableEnsured = true;
        }
        finally
        {
            TableLock.Release();
        }
    }

    private static string NormalizeEventType(string? value)
    {
        var t = (value ?? string.Empty).Trim().ToLowerInvariant();
        return t is "new-year" or "valentine" or "christmas" or "mid-autumn" or "anniversary"
            ? t
            : "new-year";
    }

    private async Task<bool> CanManageAsync(Guid userId)
    {
        if (Guid.TryParse(configuration["Gifts:ManagerUserId"], out var managerId) && managerId == userId)
            return true;

        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.Username, u.DisplayName })
            .FirstOrDefaultAsync();

        if (user is null) return false;

        return string.Equals(user.Username?.Trim(), "tinhger", StringComparison.OrdinalIgnoreCase)
            || string.Equals(user.DisplayName?.Trim(), "tinhger", StringComparison.OrdinalIgnoreCase);
    }

    private Task<Couple?> FindCoupleWithUsersAsync(Guid userId) =>
        db.Couples
            .Include(c => c.User1)
            .Include(c => c.User2)
            .SingleOrDefaultAsync(c => c.User1Id == userId || c.User2Id == userId);

    [HttpGet("menu")]
    public async Task<IActionResult> GetMenuSettings()
    {
        await EnsureTableExistsAsync();

        var userId = User.GetUserId();
        var couple = await FindCoupleWithUsersAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var canManage = await CanManageAsync(userId);
        var entity = await db.NewYearGreetings.AsNoTracking()
            .SingleOrDefaultAsync(x => x.CoupleId == couple.Id);

        return Ok(new
        {
            menuEnabled = entity?.MenuEnabled ?? true,
            menuLabel = entity?.MenuLabel ?? "Năm mới",
            menuIcon = entity?.MenuIcon ?? "🧧",
            eventType = NormalizeEventType(entity?.EventType),
            canManage
        });
    }

    [HttpPut("menu")]
    public async Task<IActionResult> UpdateMenuSettings([FromBody] UpdateEventMenuRequest request)
    {
        await EnsureTableExistsAsync();

        var userId = User.GetUserId();
        if (!await CanManageAsync(userId))
            return Forbid();

        var couple = await FindCoupleWithUsersAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var entity = await db.NewYearGreetings.SingleOrDefaultAsync(x => x.CoupleId == couple.Id);
        if (entity is null)
        {
            var defaults = await BuildDefaultDtoAsync(couple);
            entity = new NewYearGreeting
            {
                Id = Guid.NewGuid(),
                CoupleId = couple.Id,
                IsEnabled = defaults.IsEnabled,
                YearLabel = defaults.YearLabel,
                Title = defaults.Title,
                Subtitle = defaults.Subtitle,
                SenderDisplayName = defaults.SenderDisplayName,
                ReceiverDisplayName = defaults.ReceiverDisplayName,
                LetterBody = defaults.LetterBody,
                Signature = defaults.Signature,
                HighlightTitle = defaults.HighlightTitle,
                FireworkSubline = defaults.FireworkSubline,
                FireworkTheme = defaults.FireworkTheme,
                WishesJson = JsonSerializer.Serialize(defaults.Wishes, JsonOptions),
                PhotosJson = JsonSerializer.Serialize(defaults.Photos, JsonOptions),
                LuckyEnvelopesJson = JsonSerializer.Serialize(defaults.LuckyEnvelopes, JsonOptions),
                LanternsJson = JsonSerializer.Serialize(defaults.Lanterns, JsonOptions)
            };
            db.NewYearGreetings.Add(entity);
        }

        entity.MenuEnabled = request.MenuEnabled;
        if (request.MenuEnabled)
        {
            entity.IsEnabled = true;
        }
        entity.MenuLabel = Clamp(request.MenuLabel, 40, "Năm mới");
        entity.MenuIcon = Clamp(request.MenuIcon, 16, "🧧");
        entity.EventType = NormalizeEventType(request.EventType);
        if (entity.UnlockAtUtc.HasValue)
        {
            entity.UnlockAtUtc = entity.UnlockAtUtc.Value.ToUniversalTime();
        }
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync();

        return Ok(new
        {
            message = "Đã lưu cấu hình menu sự kiện.",
            menuEnabled = entity.MenuEnabled,
            menuLabel = entity.MenuLabel,
            menuIcon = entity.MenuIcon,
            eventType = entity.EventType,
            canManage = true
        });
    }

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        await EnsureTableExistsAsync();

        var userId = User.GetUserId();
        var couple = await FindCoupleWithUsersAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var canManage = await CanManageAsync(userId);
        var entity = await db.NewYearGreetings.AsNoTracking()
            .SingleOrDefaultAsync(x => x.CoupleId == couple.Id);

        var dto = entity is not null
            ? MapToDto(entity)
            : await BuildDefaultDtoAsync(couple);

        var now = DateTimeOffset.UtcNow;
        var isUnlocked = dto.UnlockAtUtc is null || now >= dto.UnlockAtUtc.Value;

        // Thống kê tự động cho màn "Nhìn lại năm qua (Year Wrapped)"
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        var startDate = DateOnly.FromDateTime(couple.StartDate);
        var daysTogether = Math.Max(1, today.DayNumber - startDate.DayNumber + 1);
        var momentsCount = await db.Moments.CountAsync(m => m.CoupleId == couple.Id);
        var interactionsCount = await db.Interactions.CountAsync(i => i.CoupleId == couple.Id);
        var placesCount = await db.LovePlaces.CountAsync(p => p.CoupleId == couple.Id);

        return Ok(new
        {
            greeting = dto,
            canManage,
            isUnlocked,
            serverUtc = now,
            menu = new
            {
                menuEnabled = entity?.MenuEnabled ?? true,
                menuLabel = entity?.MenuLabel ?? "Năm mới",
                menuIcon = entity?.MenuIcon ?? "🧧",
                eventType = NormalizeEventType(entity?.EventType)
            },
            stats = new
            {
                daysTogether,
                momentsCount,
                interactionsCount,
                placesCount
            }
        });
    }

    [HttpPut]
    public async Task<IActionResult> Update([FromBody] UpdateNewYearGreetingRequest request)
    {
        await EnsureTableExistsAsync();

        var userId = User.GetUserId();
        if (!await CanManageAsync(userId))
            return Forbid();

        var couple = await FindCoupleWithUsersAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var theme = request.FireworkTheme?.Trim().ToLowerInvariant();
        if (theme is not ("gold-rose" or "romantic-pink" or "midnight-violet"))
            theme = "gold-rose";

        var entity = await db.NewYearGreetings.SingleOrDefaultAsync(x => x.CoupleId == couple.Id);
        if (entity is null)
        {
            entity = new NewYearGreeting
            {
                Id = Guid.NewGuid(),
                CoupleId = couple.Id
            };
            db.NewYearGreetings.Add(entity);
        }

        entity.IsEnabled = request.IsEnabled;
        entity.UnlockAtUtc = request.UnlockAtUtc?.ToUniversalTime();
        entity.YearLabel = Clamp(request.YearLabel, 20, "2027");
        entity.Title = Clamp(request.Title, 200, "Chúc Mừng Năm Mới 2027 🎆");
        entity.Subtitle = Clamp(request.Subtitle, 300, "Món quà năm mới đặc biệt dành riêng cho em");
        entity.SenderDisplayName = Clamp(request.SenderDisplayName, 100, "Tinhger");
        entity.ReceiverDisplayName = Clamp(request.ReceiverDisplayName, 100, "Dương Lê");
        entity.LetterBody = (request.LetterBody ?? string.Empty).Trim();
        entity.Signature = Clamp(request.Signature, 200, "Mãi thương em ♥");
        entity.HighlightTitle = Clamp(request.HighlightTitle, 300, "Một năm thật đáng nhớ bên nhau ✨");
        entity.FireworkSubline = Clamp(request.FireworkSubline, 500, "Chúc hai đứa mình một năm mới bình an và rực rỡ!");
        entity.FireworkTheme = theme;

        var wishes = (request.Wishes ?? [])
            .Take(6)
            .Select(w => new NewYearWishDto(Clamp(w.Icon, 16, "🌸"), Clamp(w.Text, 160, "")))
            .Where(w => !string.IsNullOrWhiteSpace(w.Text))
            .ToList();

        var photos = (request.Photos ?? [])
            .Take(20)
            .Select(p => new NewYearPhotoDto(
                string.IsNullOrWhiteSpace(p.Id) ? Guid.NewGuid().ToString("N") : p.Id.Trim(),
                (p.ImageUrl ?? string.Empty).Trim(),
                Clamp(p.Title, 120, "Khoảnh khắc yêu thương"),
                Clamp(p.Caption, 400, ""),
                Clamp(p.Date, 30, "")))
            .ToList();

        var luckyEnvelopes = (request.LuckyEnvelopes ?? [])
            .Take(6)
            .Select(e =>
            {
                var ct = (e.ContentType ?? "both").Trim().ToLowerInvariant();
                if (ct is not ("text" or "image" or "both")) ct = "both";
                return new NewYearLuckyEnvelopeDto(
                    string.IsNullOrWhiteSpace(e.Id) ? Guid.NewGuid().ToString("N") : e.Id.Trim(),
                    Clamp(e.Label, 80, "Bao Lì Xì"),
                    Clamp(e.Emoji, 16, "🧧"),
                    ct,
                    Clamp(e.PrizeText, 300, ""),
                    Clamp(e.FortuneText, 240, ""),
                    string.IsNullOrWhiteSpace(e.ImageUrl) ? null : e.ImageUrl.Trim());
            })
            .ToList();

        var lanterns = (request.Lanterns ?? [])
            .Take(40)
            .Select(l => new NewYearLanternDto(
                string.IsNullOrWhiteSpace(l.Id) ? Guid.NewGuid().ToString("N") : l.Id.Trim(),
                Clamp(l.Text, 120, ""),
                Clamp(l.Author, 60, entity.SenderDisplayName),
                l.CreatedAtUtc == default ? DateTimeOffset.UtcNow : l.CreatedAtUtc))
            .Where(l => !string.IsNullOrWhiteSpace(l.Text))
            .ToList();

        entity.WishesJson = JsonSerializer.Serialize(wishes, JsonOptions);
        entity.PhotosJson = JsonSerializer.Serialize(photos, JsonOptions);
        entity.LuckyEnvelopesJson = JsonSerializer.Serialize(luckyEnvelopes, JsonOptions);
        entity.LanternsJson = JsonSerializer.Serialize(lanterns, JsonOptions);
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync();

        return Ok(new
        {
            message = "Đã lưu cấu hình Chúc Mừng Năm Mới.",
            greeting = MapToDto(entity)
        });
    }

    [HttpPost("upload")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxImageBytes)]
    public async Task<IActionResult> UploadImage(IFormFile file)
    {
        var userId = User.GetUserId();
        if (!await CanManageAsync(userId))
            return Forbid();

        var couple = await FindCoupleWithUsersAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        if (file is null || file.Length == 0)
            return BadRequest(new { message = "Vui lòng chọn file ảnh hợp lệ." });

        if (file.Length > MaxImageBytes)
            return BadRequest(new { message = "Ảnh không được vượt quá 10MB." });

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedImageExtensions.Contains(ext))
            return BadRequest(new { message = "Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF." });

        var webRoot = environment.WebRootPath;
        if (string.IsNullOrWhiteSpace(webRoot))
            webRoot = Path.Combine(environment.ContentRootPath, "wwwroot");

        var folder = Path.Combine(webRoot, "uploads", "new-year", couple.Id.ToString("N"));
        Directory.CreateDirectory(folder);

        var fileName = $"{Guid.NewGuid():N}{ext}";
        var fullPath = Path.Combine(folder, fileName);

        await using (var stream = System.IO.File.Create(fullPath))
        {
            await file.CopyToAsync(stream);
        }

        return Ok(new { url = $"/uploads/new-year/{couple.Id:N}/{fileName}" });
    }

    [HttpPost("lanterns")]
    public async Task<IActionResult> AddLantern([FromBody] AddNewYearLanternRequest request)
    {
        await EnsureTableExistsAsync();

        var text = request.Text?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(text) || text.Length > 120)
            return BadRequest(new { message = "Điều ước đèn trời cần từ 1 đến 120 ký tự." });

        var userId = User.GetUserId();
        var couple = await FindCoupleWithUsersAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var currentUser = couple.User1Id == userId ? couple.User1 : couple.User2;
        var entity = await db.NewYearGreetings.SingleOrDefaultAsync(x => x.CoupleId == couple.Id);
        if (entity is null)
        {
            var defaults = await BuildDefaultDtoAsync(couple);
            entity = new NewYearGreeting
            {
                Id = Guid.NewGuid(),
                CoupleId = couple.Id,
                IsEnabled = defaults.IsEnabled,
                YearLabel = defaults.YearLabel,
                Title = defaults.Title,
                Subtitle = defaults.Subtitle,
                SenderDisplayName = defaults.SenderDisplayName,
                ReceiverDisplayName = defaults.ReceiverDisplayName,
                LetterBody = defaults.LetterBody,
                Signature = defaults.Signature,
                HighlightTitle = defaults.HighlightTitle,
                FireworkSubline = defaults.FireworkSubline,
                FireworkTheme = defaults.FireworkTheme,
                WishesJson = JsonSerializer.Serialize(defaults.Wishes, JsonOptions),
                PhotosJson = JsonSerializer.Serialize(defaults.Photos, JsonOptions),
                LuckyEnvelopesJson = JsonSerializer.Serialize(defaults.LuckyEnvelopes, JsonOptions),
                LanternsJson = JsonSerializer.Serialize(defaults.Lanterns, JsonOptions),
                UpdatedAtUtc = DateTimeOffset.UtcNow
            };
            db.NewYearGreetings.Add(entity);
        }

        var lanterns = DeserializeList<NewYearLanternDto>(entity.LanternsJson);
        var newLantern = new NewYearLanternDto(
            Guid.NewGuid().ToString("N"),
            text,
            currentUser.DisplayName,
            DateTimeOffset.UtcNow);

        lanterns.Add(newLantern);
        if (lanterns.Count > 40)
            lanterns = lanterns.TakeLast(40).ToList();

        entity.LanternsJson = JsonSerializer.Serialize(lanterns, JsonOptions);
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();

        return Ok(new { lantern = newLantern, lanterns });
    }

    [HttpPost("thank-you")]
    public async Task<IActionResult> SendThankYou([FromBody] NewYearThankYouRequest? request)
    {
        var userId = User.GetUserId();
        var couple = await FindCoupleWithUsersAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var sender = couple.User1Id == userId ? couple.User1 : couple.User2;
        var partnerId = couple.User1Id == userId ? couple.User2Id : couple.User1Id;
        var message = string.IsNullOrWhiteSpace(request?.Message)
            ? $"{sender.DisplayName} vừa xem hết thiệp Năm Mới và gửi một trái tim cảm ơn thật to! 🎆💖"
            : request.Message.Trim();

        await hubContext.Clients.User(partnerId.ToString()).SendAsync("NewYearThankYou", new
        {
            senderId = sender.Id,
            senderName = sender.DisplayName,
            message,
            sentAtUtc = DateTimeOffset.UtcNow
        });

        return Ok(new { message = "Đã gửi tim cảm ơn đến người ấy!" });
    }

    private async Task<NewYearGreetingDto> BuildDefaultDtoAsync(Couple couple)
    {
        var senderName = string.Equals(couple.User1.Username, "tinhger", StringComparison.OrdinalIgnoreCase)
            ? couple.User1.DisplayName
            : couple.User2.DisplayName;
        var receiverName = string.Equals(couple.User1.Username, "tinhger", StringComparison.OrdinalIgnoreCase)
            ? couple.User2.DisplayName
            : couple.User1.DisplayName;

        var recentMoments = await db.Moments.AsNoTracking()
            .Where(m => m.CoupleId == couple.Id)
            .OrderByDescending(m => m.MomentDate)
            .ThenByDescending(m => m.CreatedAt)
            .Take(6)
            .ToListAsync();

        var photos = recentMoments.Select(m => new NewYearPhotoDto(
            m.Id.ToString("N"),
            m.ImageUrl,
            string.IsNullOrWhiteSpace(m.Caption) ? "Khoảnh khắc đáng nhớ" : Clamp(m.Caption, 60, "Khoảnh khắc"),
            m.Caption,
            m.MomentDate.ToString("dd/MM/yyyy")
        )).ToList();

        return new NewYearGreetingDto(
            IsEnabled: true,
            UnlockAtUtc: null,
            YearLabel: "2027",
            Title: "Chúc Mừng Năm Mới 2027 🎆",
            Subtitle: "Món quà năm mới đặc biệt dành riêng cho em",
            SenderDisplayName: senderName,
            ReceiverDisplayName: receiverName,
            LetterBody: "Cảm ơn em vì một năm qua đã luôn ở bên cạnh anh, cùng anh đi qua biết bao khoảnh khắc thật đẹp.\n\nBước sang năm mới, anh chỉ mong em luôn khỏe mạnh, cười thật nhiều và tụi mình sẽ còn thêm thật nhiều chuyến đi, nhiều kỷ niệm ngọt ngào cùng nhau nữa nhé!",
            Signature: $"Mãi thương em — {senderName} ♥",
            HighlightTitle: "Một năm thật đáng nhớ bên nhau ✨",
            FireworkSubline: "Chúc hai đứa mình một năm mới bình an, rực rỡ và luôn nắm chặt tay nhau!",
            FireworkTheme: "gold-rose",
            Wishes:
            [
                new("🌸", "Luôn vui vẻ, bình an & ít mệt mỏi hơn"),
                new("✈️", "Cùng nhau đi thêm thật nhiều nơi mới"),
                new("💍", "Thương nhau nhiều hơn mỗi ngày qua")
            ],
            Photos: photos,
            LuckyEnvelopes:
            [
                new("lx1", "Lì Xì Tình Yêu", "💖", "both", "Voucher 1 bữa tối lãng mạn do anh bao trọn!", "Quẻ Đại Cát: Năm nay hai đứa siêu hợp cạ!", null),
                new("lx2", "Lì Xì Du Lịch", "✈️", "both", "1 chuyến đi chơi xa do em chọn địa điểm!", "Quẻ Thượng Cát: Nhiều chuyến đi đáng nhớ!", null),
                new("lx3", "Lì Xì Bất Ngờ", "🎁", "both", "1 món quà bí mật + lì xì lấy hên đầu năm!", "Quẻ Như Ý: Muốn gì được nấy cả năm!", null)
            ],
            Lanterns:
            [
                new("lt1", $"Chúc {receiverName} năm mới luôn rạng rỡ ♥", senderName, DateTimeOffset.UtcNow),
                new("lt2", "Cùng nhau đi thêm nhiều chuyến đi mới 🌸", senderName, DateTimeOffset.UtcNow),
                new("lt3", "Bình an và hạnh phúc mỗi ngày ✨", senderName, DateTimeOffset.UtcNow)
            ],
            UpdatedAtUtc: DateTimeOffset.UtcNow
        );
    }

    private static NewYearGreetingDto MapToDto(NewYearGreeting entity) => new(
        entity.IsEnabled,
        entity.UnlockAtUtc,
        entity.YearLabel,
        entity.Title,
        entity.Subtitle,
        entity.SenderDisplayName,
        entity.ReceiverDisplayName,
        entity.LetterBody,
        entity.Signature,
        entity.HighlightTitle,
        entity.FireworkSubline,
        entity.FireworkTheme,
        DeserializeList<NewYearWishDto>(entity.WishesJson),
        DeserializeList<NewYearPhotoDto>(entity.PhotosJson),
        DeserializeList<NewYearLuckyEnvelopeDto>(entity.LuckyEnvelopesJson),
        DeserializeList<NewYearLanternDto>(entity.LanternsJson),
        entity.UpdatedAtUtc
    );

    private static List<T> DeserializeList<T>(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            return JsonSerializer.Deserialize<List<T>>(json, JsonOptions) ?? [];
        }
        catch
        {
            return [];
        }
    }

    private static string Clamp(string? value, int maxLen, string fallback)
    {
        var trimmed = (value ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(trimmed)) return fallback;
        return trimmed.Length <= maxLen ? trimmed : trimmed[..maxLen];
    }
}
