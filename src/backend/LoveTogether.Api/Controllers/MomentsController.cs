using LoveTogether.Api.Data;
using LoveTogether.Api.Dtos;
using LoveTogether.Api.Extensions;
using LoveTogether.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats.Webp;
using SixLabors.ImageSharp.PixelFormats;
using SixLabors.ImageSharp.Processing;
using System.Globalization;
using System.Text;

namespace LoveTogether.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/moments")]
public sealed class MomentsController(
    AppDbContext db,
    IWebHostEnvironment environment) : ControllerBase
{
    private const long MaxImageBytes = 10 * 1024 * 1024;
    private const int MaxCaptionLength = 1000;

    private static readonly HashSet<string> ImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".gif"
    };

    [HttpGet]
    public async Task<ActionResult<MomentPageDto>> GetPage(
        [FromQuery] int pageSize = 12,
        [FromQuery] string? cursor = null,
        [FromQuery] Guid? placeId = null,
        [FromQuery] bool unlinked = false,
        CancellationToken cancellationToken = default)
    {
        var userId = User.GetUserId();
        pageSize = Math.Clamp(pageSize, 4, 30);

        var coupleId = await db.Couples
            .AsNoTracking()
            .Where(x => x.User1Id == userId || x.User2Id == userId)
            .Select(x => (Guid?)x.Id)
            .SingleOrDefaultAsync(cancellationToken);

        if (!coupleId.HasValue)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var query = db.Moments
            .AsNoTracking()
            .Include(x => x.CreatedBy)
            .Where(x => x.CoupleId == coupleId.Value);

        // Lọc khoảnh khắc theo địa điểm Love Map
        if (unlinked)
        {
            query = query.Where(x =>
                !db.LovePlaceMomentLinks.Any(link =>
                    link.MomentId == x.Id));
        }
        else if (placeId is Guid selectedPlaceId)
        {
            query = query.Where(x =>
                db.LovePlaceMomentLinks.Any(link =>
                    link.MomentId == x.Id &&
                    link.LovePlaceId == selectedPlaceId));
        }
        if (!string.IsNullOrWhiteSpace(cursor))
        {
            if (!TryDecodeCursor(cursor, out var cursorDate, out var cursorCreatedAt))
                return BadRequest(new { message = "Cursor không hợp lệ." });

            query = query.Where(x =>
                x.MomentDate < cursorDate ||
                (x.MomentDate == cursorDate && x.CreatedAt < cursorCreatedAt));
        }

        // Lấy dư 1 record để biết còn trang kế tiếp mà không phải COUNT toàn bảng.
        var rows = await query
            .OrderByDescending(x => x.MomentDate)
            .ThenByDescending(x => x.CreatedAt)
            .Take(pageSize + 1)
            .ToListAsync(cancellationToken);

        var hasMore = rows.Count > pageSize;
        if (hasMore)
            rows.RemoveAt(rows.Count - 1);

        var nextCursor = hasMore && rows.Count > 0
            ? EncodeCursor(rows[^1].MomentDate, rows[^1].CreatedAt)
            : null;

        return Ok(new MomentPageDto(
            rows.Select(ToDto).ToList(),
            nextCursor,
            hasMore));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<MomentDto>> GetById(Guid id, CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        var item = await db.Moments.AsNoTracking().Include(x => x.CreatedBy)
            .SingleOrDefaultAsync(x => x.Id == id &&
                (x.Couple.User1Id == userId || x.Couple.User2Id == userId), cancellationToken);
        if (item is null)
            return NotFound(new { message = "Không tìm thấy khoảnh khắc." });
        return Ok(ToDto(item));
    }

    [HttpPost]
    [RequestSizeLimit(11 * 1024 * 1024)]
    [Consumes("multipart/form-data")]
    public async Task<ActionResult<MomentDto>> Create(
         IFormFile file,
        [FromForm] DateOnly? momentDate,
        [FromForm] string? caption,
        CancellationToken cancellationToken)
    {
        var validationError = ValidateImage(file);
        if (validationError is not null)
            return BadRequest(new { message = validationError });

        var normalizedCaption = caption?.Trim() ?? string.Empty;
        if (normalizedCaption.Length > MaxCaptionLength)
            return BadRequest(new { message = $"Nội dung ảnh tối đa {MaxCaptionLength} ký tự." });

        var userId = User.GetUserId();
        var couple = await db.Couples
            .SingleOrDefaultAsync(
                x => x.User1Id == userId || x.User2Id == userId,
                cancellationToken);

        if (couple is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var user = await db.Users
            .AsNoTracking()
            .SingleAsync(x => x.Id == userId, cancellationToken);

        var selectedDate = momentDate ?? TodayInVietnam();
        (string imageUrl, string thumbnailUrl) saved;

        try
        {
            saved = await SaveImageAsync(
                file, couple.Id, cancellationToken);
        }
        catch (UnknownImageFormatException)
        {
            return BadRequest(new
            {
                message = "Không đọc được định dạng ảnh."
            });
        }
        catch (InvalidImageContentException)
        {
            return BadRequest(new
            {
                message = "File ảnh bị lỗi hoặc không hợp lệ."
            });
        }

        var item = new Moment
        {
            CoupleId = couple.Id,
            CreatedById = userId,
            ImageUrl = saved.imageUrl,
            ThumbnailUrl = saved.thumbnailUrl,
            Caption = normalizedCaption,
            MomentDate = selectedDate,
            CreatedAt = DateTime.UtcNow
        };

        db.Moments.Add(item);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            DeleteManagedUpload(saved.imageUrl);
            DeleteManagedUpload(saved.thumbnailUrl);
            throw;
        }

        item.CreatedBy = user;
        return Ok(ToDto(item));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<MomentDto>> Update(
    Guid id,
    [FromBody] UpdateMomentDto request,
    CancellationToken cancellationToken)
    {
        if (request.MomentDate is null)
            return BadRequest(new
            {
                message = "Vui lòng chọn ngày kỷ niệm."
            });

        var normalizedCaption = request.Caption?.Trim()
            ?? string.Empty;

        if (normalizedCaption.Length > MaxCaptionLength)
            return BadRequest(new
            {
                message = $"Nội dung tối đa {MaxCaptionLength} ký tự."
            });

        var userId = User.GetUserId();

        var item = await db.Moments
            .Include(x => x.CreatedBy)
            .SingleOrDefaultAsync(
                x => x.Id == id &&
                    (x.Couple.User1Id == userId ||
                     x.Couple.User2Id == userId),
                cancellationToken);

        if (item is null)
            return NotFound(new
            {
                message = "Không tìm thấy khoảnh khắc."
            });

        item.MomentDate = request.MomentDate.Value;
        item.Caption = normalizedCaption;

        await db.SaveChangesAsync(cancellationToken);

        return Ok(ToDto(item));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(
    Guid id,
    CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        var item = await db.Moments
            .SingleOrDefaultAsync(
                x => x.Id == id &&
                    (x.Couple.User1Id == userId ||
                     x.Couple.User2Id == userId),
                cancellationToken);

        if (item is null)
            return NotFound(new
            {
                message = "Không tìm thấy khoảnh khắc."
            });

        if (item.CreatedById != userId)
            return Forbid();

        db.Moments.Remove(item);

        await db.SaveChangesAsync(cancellationToken);

        DeleteManagedUpload(item.ImageUrl);
        DeleteManagedUpload(item.ThumbnailUrl);

        return NoContent();
    }

    private static MomentDto ToDto(Moment item) => new(
        item.Id,
        item.ImageUrl,
        item.ThumbnailUrl,
        item.Caption,
        item.MomentDate,
        item.CreatedAt,
        new UserDto(
            item.CreatedBy.Id,
            item.CreatedBy.Username,
            item.CreatedBy.DisplayName,
            item.CreatedBy.Avatar));

    private async Task<(string imageUrl, string thumbnailUrl)> SaveImageAsync(
    IFormFile file,
    Guid coupleId,
    CancellationToken cancellationToken)
    {
        var webRoot = environment.WebRootPath;

        if (string.IsNullOrWhiteSpace(webRoot))
            webRoot = Path.Combine(
                environment.ContentRootPath, "wwwroot");

        // Thư mục theo ngày đăng thực tế tại Việt Nam
        var dayFolder = TodayInVietnam()
            .ToString("yyyyMMdd", CultureInfo.InvariantCulture);

        var ownerKey = coupleId.ToString("N");

        var directory = Path.Combine(
            webRoot,
            "uploads",
            "moments",
            dayFolder,
            ownerKey);

        Directory.CreateDirectory(directory);

        var extension = Path.GetExtension(file.FileName)
            .ToLowerInvariant();

        var fileId = Guid.NewGuid().ToString("N");

        var fileName = fileId + extension;
        var thumbName = fileId + "_thumb.webp";

        var originalPath = Path.Combine(directory, fileName);
        var thumbnailPath = Path.Combine(directory, thumbName);

        try
        {
            // Lưu ảnh gốc
            await using (var stream = System.IO.File.Create(originalPath))
            {
                await file.CopyToAsync(stream, cancellationToken);
            }

            // Đọc ảnh gốc để tạo thumbnail
            using var image = await Image.LoadAsync<Rgba32>(
                originalPath, cancellationToken);

            // Chỉ lấy frame đầu tiên nếu ảnh là GIF
            using var thumbnail = image.Frames.CloneFrame(0);

            thumbnail.Mutate(context =>
            {
                context.AutoOrient();

                // Giữ nguyên tỷ lệ, không crop ảnh
                if (thumbnail.Width > 800 || thumbnail.Height > 800)
                {
                    context.Resize(new ResizeOptions
                    {
                        Mode = ResizeMode.Max,
                        Size = new Size(800, 800)
                    });
                }
            });

            // Lưu thumbnail dưới dạng WebP
            await thumbnail.SaveAsWebpAsync(
                thumbnailPath,
                new WebpEncoder { Quality = 76 },
                cancellationToken);
        }
        catch
        {
            if (System.IO.File.Exists(originalPath))
                System.IO.File.Delete(originalPath);

            if (System.IO.File.Exists(thumbnailPath))
                System.IO.File.Delete(thumbnailPath);

            throw;
        }

        var baseUrl =
            $"/uploads/moments/{dayFolder}/{ownerKey}";

        return (
            $"{baseUrl}/{fileName}",
            $"{baseUrl}/{thumbName}"
        );
    }

    [HttpGet("{id:guid}/download")]
    public async Task<IActionResult> Download(
    Guid id,
    CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();

        // Kiểm tra người dùng có thuộc couple sở hữu ảnh
        var item = await db.Moments
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.Id == id &&
                    (x.Couple.User1Id == userId ||
                     x.Couple.User2Id == userId),
                cancellationToken);

        if (item is null)
            return NotFound(new
            {
                message = "Không tìm thấy khoảnh khắc."
            });

        // Chỉ cho phép đọc file trong uploads/moments
        var imageUrl = item.ImageUrl.Replace('\\', '/');

        if (!imageUrl.StartsWith(
            "/uploads/moments/",
            StringComparison.OrdinalIgnoreCase))
        {
            return NotFound();
        }

        var webRoot = environment.WebRootPath;

        if (string.IsNullOrWhiteSpace(webRoot))
            webRoot = Path.Combine(
                environment.ContentRootPath, "wwwroot");

        var relativePath = imageUrl
            .TrimStart('/')
            .Replace('/', Path.DirectorySeparatorChar);

        var fullPath = Path.GetFullPath(
            Path.Combine(webRoot, relativePath));

        var momentsRoot = Path.GetFullPath(
            Path.Combine(webRoot, "uploads", "moments"))
            + Path.DirectorySeparatorChar;

        var comparison = OperatingSystem.IsWindows()
            ? StringComparison.OrdinalIgnoreCase
            : StringComparison.Ordinal;

        if (!fullPath.StartsWith(momentsRoot, comparison))
            return NotFound();

        if (!System.IO.File.Exists(fullPath))
            return NotFound(new
            {
                message = "File ảnh không còn tồn tại."
            });

        // Xác định định dạng file gốc
        var extension = Path.GetExtension(fullPath)
            .ToLowerInvariant();

        var contentType = extension switch
        {
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            ".gif" => "image/gif",
            _ => "application/octet-stream"
        };

        // Tên file khi người dùng download
        var fileName =
            $"TinhGer_{item.MomentDate:yyyy-MM-dd}_{item.Id:N}{extension}";

        return PhysicalFile(
            fullPath,
            contentType,
            fileName,
            enableRangeProcessing: true);
    }

    private void DeleteManagedUpload(string? url)
    {
        if (string.IsNullOrWhiteSpace(url) ||
            !url.StartsWith("/uploads/moments/", StringComparison.OrdinalIgnoreCase))
            return;

        var webRoot = environment.WebRootPath;
        if (string.IsNullOrWhiteSpace(webRoot))
            webRoot = Path.Combine(environment.ContentRootPath, "wwwroot");

        var relativePath = url.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(webRoot, relativePath));
        var momentsRoot = Path.GetFullPath(Path.Combine(webRoot, "uploads", "moments"))
            + Path.DirectorySeparatorChar;

        if (!fullPath.StartsWith(momentsRoot, StringComparison.OrdinalIgnoreCase))
            return;

        try
        {
            if (System.IO.File.Exists(fullPath))
                System.IO.File.Delete(fullPath);
        }
        catch (IOException)
        {
            // Cleanup best-effort; database remains the source of truth.
        }
        catch (UnauthorizedAccessException)
        {
            // Cleanup best-effort.
        }
    }

    private static string? ValidateImage(IFormFile? file)
    {
        if (file is null || file.Length <= 0)
            return "Vui lòng chọn hoặc chụp một ảnh.";

        if (file.Length > MaxImageBytes)
            return "Ảnh vượt quá giới hạn 10 MB.";

        var extension = Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(extension) || !ImageExtensions.Contains(extension))
            return "Ảnh chỉ hỗ trợ JPG, PNG, WEBP hoặc GIF.";

        if (!string.IsNullOrWhiteSpace(file.ContentType) &&
            !file.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
            return "File đã chọn không phải định dạng ảnh hợp lệ.";

        return null;
    }

    private static DateOnly TodayInVietnam()
    {
        try
        {
            var vietnam = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");
            return DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, vietnam));
        }
        catch (TimeZoneNotFoundException)
        {
            return DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        }
        catch (InvalidTimeZoneException)
        {
            return DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        }
    }

    private static string EncodeCursor(DateOnly date, DateTime createdAt)
    {
        var value = $"{date:yyyy-MM-dd}|{createdAt.ToUniversalTime():O}";
        return Convert.ToBase64String(Encoding.UTF8.GetBytes(value))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    private static bool TryDecodeCursor(
        string cursor,
        out DateOnly date,
        out DateTime createdAt)
    {
        date = default;
        createdAt = default;

        try
        {
            var normalized = cursor.Replace('-', '+').Replace('_', '/');
            normalized += new string('=', (4 - normalized.Length % 4) % 4);
            var decoded = Encoding.UTF8.GetString(Convert.FromBase64String(normalized));
            var parts = decoded.Split('|', 2);

            return parts.Length == 2 &&
                   DateOnly.TryParseExact(
                       parts[0],
                       "yyyy-MM-dd",
                       CultureInfo.InvariantCulture,
                       DateTimeStyles.None,
                       out date) &&
                   DateTime.TryParse(
                       parts[1],
                       CultureInfo.InvariantCulture,
                       DateTimeStyles.RoundtripKind,
                       out createdAt);
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
