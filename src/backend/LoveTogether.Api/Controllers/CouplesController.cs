using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using LoveTogether.Api.Extensions;
using LoveTogether.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/couples")]
public sealed class CouplesController(AppDbContext db, IWebHostEnvironment environment) : ControllerBase
{
    private const long MaxAvatarBytes = 5 * 1024 * 1024;
    private const long MaxBackgroundBytes = 10 * 1024 * 1024;
    private const long MaxMusicBytes = 25 * 1024 * 1024;

    private static readonly HashSet<string> ImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".gif"
    };

    private static readonly HashSet<string> MusicExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".mp3", ".wav", ".ogg", ".m4a", ".webm"
    };

    [HttpGet("me")]
    public async Task<ActionResult<CoupleDto>> GetMine()
    {
        var userId = User.GetUserId();
        var couple = await db.Couples.AsNoTracking()
            .Include(x => x.User1)
            .Include(x => x.User2)
            .SingleOrDefaultAsync(x => x.User1Id == userId || x.User2Id == userId);

        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var interactionTypes = await db.InteractionTypes.AsNoTracking()
            .Where(x =>
                x.IsActive &&
                (x.Code != "flower" || couple.FlowerEnabled) &&
                (x.Code != "firework" || couple.FireworkEnabled))
            .OrderBy(x => x.SortOrder)
            .Select(x => new InteractionTypeDto(
                x.Code,
                x.Label,
                x.Icon,
                x.Description,
                x.DefaultMessage,
                x.SortOrder,
                x.IsQuickAction))
            .ToListAsync();

        return Ok(ToCoupleDto(couple, userId, interactionTypes));
    }

    [HttpPost("selectStartDate")]
    public async Task<IActionResult> SelectStartDate(SelectStartdateRequest request)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.id))
            return BadRequest(new { message = "Không tìm thấy ID." });

        if (!request.startDate.HasValue)
            return BadRequest(new { message = "Chưa chọn ngày bắt đầu!" });

        var userId = User.GetUserId();
        var couple = await db.Couples.SingleOrDefaultAsync(x =>
            x.Id.ToString() == request.id && (x.User1Id == userId || x.User2Id == userId));

        if (couple is null)
            return NotFound(new { message = "Không tìm thấy tài khoản couples." });

        couple.StartDate = request.startDate.Value;
        await db.SaveChangesAsync();

        return Ok(new { message = "Đã cập nhật ngày bắt đầu cho cặp đôi 💕." });
    }

    // Avatar là thiết lập cá nhân: tài khoản đang đăng nhập chỉ đổi avatar của chính mình.
    [HttpPost("avatar")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> UploadAvatar(IFormFile file)
    {
        var validationError = ValidateFile(file, ImageExtensions, MaxAvatarBytes, "ảnh");
        if (validationError is not null)
            return BadRequest(new { message = validationError });

        var userId = User.GetUserId();
        var user = await db.Users.SingleOrDefaultAsync(x => x.Id == userId);
        if (user is null)
            return NotFound(new { message = "Không tìm thấy tài khoản." });

        var oldUrl = user.Avatar;
        var avatarUrl = await SaveUploadAsync(file, "avatars", userId.ToString("N"));

        user.Avatar = avatarUrl;
        await db.SaveChangesAsync();
        DeleteManagedUpload(oldUrl);

        return Ok(new
        {
            avatar = avatarUrl,
            message = "Đã cập nhật ảnh đại diện 💗."
        });
    }

    [HttpDelete("avatar")]
    public async Task<IActionResult> RemoveAvatar()
    {
        var userId = User.GetUserId();
        var user = await db.Users.SingleOrDefaultAsync(x => x.Id == userId);
        if (user is null)
            return NotFound(new { message = "Không tìm thấy tài khoản." });

        var oldUrl = user.Avatar;
        user.Avatar = "💗";
        await db.SaveChangesAsync();
        DeleteManagedUpload(oldUrl);

        return Ok(new { message = "Đã đưa ảnh đại diện về mặc định." });
    }

    // Ảnh nền là thiết lập chung của couple.
    [HttpPost("background")]
    [RequestSizeLimit(11 * 1024 * 1024)]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> UploadBackground(IFormFile file)
    {
        var validationError = ValidateFile(file, ImageExtensions, MaxBackgroundBytes, "ảnh nền");
        if (validationError is not null)
            return BadRequest(new { message = validationError });

        var userId = User.GetUserId();
        var couple = await FindOwnedCoupleAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var oldUrl = couple.BackgroundImageUrl;
        var backgroundUrl = await SaveUploadAsync(file, "backgrounds", couple.Id.ToString("N"));

        couple.BackgroundImageUrl = backgroundUrl;
        await db.SaveChangesAsync();
        DeleteManagedUpload(oldUrl);

        return Ok(new
        {
            backgroundImageUrl = backgroundUrl,
            message = "Đã cập nhật ảnh nền cho hai bạn 🌷."
        });
    }

    [HttpDelete("background")]
    public async Task<IActionResult> RemoveBackground()
    {
        var userId = User.GetUserId();
        var couple = await FindOwnedCoupleAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var oldUrl = couple.BackgroundImageUrl;
        couple.BackgroundImageUrl = null;
        await db.SaveChangesAsync();
        DeleteManagedUpload(oldUrl);

        return Ok(new { message = "Đã xoá ảnh nền tuỳ chỉnh." });
    }

    // Nhạc nền là tuỳ chọn: không có file thì website hoạt động bình thường.
    [HttpPost("music")]
    [RequestSizeLimit(26 * 1024 * 1024)]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> UploadMusic(IFormFile file)
    {
        var validationError = ValidateFile(file, MusicExtensions, MaxMusicBytes, "nhạc nền");
        if (validationError is not null)
            return BadRequest(new { message = validationError });

        var userId = User.GetUserId();
        var couple = await FindOwnedCoupleAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var oldUrl = couple.BackgroundMusicUrl;
        var musicUrl = await SaveUploadAsync(file, "music", couple.Id.ToString("N"));

        couple.BackgroundMusicUrl = musicUrl;
        await db.SaveChangesAsync();
        DeleteManagedUpload(oldUrl);

        return Ok(new
        {
            backgroundMusicUrl = musicUrl,
            message = "Đã cập nhật nhạc nền 🎵."
        });
    }

    [HttpDelete("music")]
    public async Task<IActionResult> RemoveMusic()
    {
        var userId = User.GetUserId();
        var couple = await FindOwnedCoupleAsync(userId);
        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var oldUrl = couple.BackgroundMusicUrl;
        couple.BackgroundMusicUrl = null;
        await db.SaveChangesAsync();
        DeleteManagedUpload(oldUrl);

        return Ok(new { message = "Đã tắt và xoá nhạc nền." });
    }

    private Task<Couple?> FindOwnedCoupleAsync(Guid userId) =>
        db.Couples.SingleOrDefaultAsync(x => x.User1Id == userId || x.User2Id == userId);

    private async Task<string> SaveUploadAsync(IFormFile file, string category, string ownerKey)
    {
        var webRoot = environment.WebRootPath;
        if (string.IsNullOrWhiteSpace(webRoot))
            webRoot = Path.Combine(environment.ContentRootPath, "wwwroot");

        var directory = Path.Combine(webRoot, "uploads", category, ownerKey);
        Directory.CreateDirectory(directory);

        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        var fileName = $"{Guid.NewGuid():N}{extension}";
        var absolutePath = Path.Combine(directory, fileName);

        await using var stream = System.IO.File.Create(absolutePath);
        await file.CopyToAsync(stream);

        return $"/uploads/{category}/{ownerKey}/{fileName}";
    }

    private void DeleteManagedUpload(string? url)
    {
        if (string.IsNullOrWhiteSpace(url) || !url.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
            return;

        var webRoot = environment.WebRootPath;
        if (string.IsNullOrWhiteSpace(webRoot))
            webRoot = Path.Combine(environment.ContentRootPath, "wwwroot");

        var relativePath = url.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(webRoot, relativePath));
        var uploadsRoot = Path.GetFullPath(Path.Combine(webRoot, "uploads")) + Path.DirectorySeparatorChar;

        // Chỉ xoá file do chính ứng dụng quản lý trong wwwroot/uploads.
        if (!fullPath.StartsWith(uploadsRoot, StringComparison.OrdinalIgnoreCase))
            return;

        try
        {
            if (System.IO.File.Exists(fullPath))
                System.IO.File.Delete(fullPath);
        }
        catch (IOException)
        {
            // Không làm hỏng request chỉ vì file cũ đang bị khoá; DB vẫn là nguồn dữ liệu chính.
        }
        catch (UnauthorizedAccessException)
        {
            // Tương tự: bỏ qua cleanup, không rollback cấu hình mới.
        }
    }

    private static string? ValidateFile(
        IFormFile? file,
        IReadOnlySet<string> allowedExtensions,
        long maxBytes,
        string label)
    {
        if (file is null || file.Length <= 0)
            return $"Vui lòng chọn {label}.";

        if (file.Length > maxBytes)
            return $"{char.ToUpperInvariant(label[0])}{label[1..]} vượt quá giới hạn {maxBytes / (1024 * 1024)} MB.";

        var extension = Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(extension) || !allowedExtensions.Contains(extension))
            return $"Định dạng {label} không được hỗ trợ.";

        return null;
    }

    private static CoupleDto ToCoupleDto(
        Couple couple,
        Guid currentUserId,
        IReadOnlyList<InteractionTypeDto> interactionTypes)
    {
        var currentUser = couple.User1Id == currentUserId ? couple.User1 : couple.User2;
        var partner = couple.User1Id == currentUserId ? couple.User2 : couple.User1;
        var daysTogether = Math.Max(1, (DateTime.UtcNow.Date - couple.StartDate.Date).Days + 1);

        return new CoupleDto(
            couple.Id,
            couple.StartDate,
            daysTogether,
            couple.SiteName,
            couple.HeaderText,
            couple.HeroTitle,
            couple.LoveQuote,
            couple.SidebarNote,
            couple.BackgroundImageUrl,
            couple.BackgroundMusicUrl,
            ToDto(currentUser),
            ToDto(partner),
            interactionTypes);
    }

    private static UserDto ToDto(User user) =>
        new(user.Id, user.Username, user.DisplayName, user.Avatar);
}
