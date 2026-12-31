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
[Route("api/diary")]
public sealed class DiaryController(AppDbContext db) : ControllerBase
{
    private const int MaxTitleLength = 120;
    private const int MaxContentLength = 10000;

    // Giữ cố định với danh sách tâm trạng trong DiaryView.vue.
    private static readonly HashSet<string> AllowedMoods = new(StringComparer.Ordinal)
    {
        "love", "happy", "grateful", "miss", "calm", "sad"
    };

    [HttpGet]
    public async Task<ActionResult<DiaryPageDto>> GetPage(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 12,
        [FromQuery] string? search = null,
        [FromQuery] string? mood = null,
        [FromQuery] Guid? placeId = null,
        [FromQuery] bool unlinked = false,
        CancellationToken cancellationToken = default)
    {
        if (page < 1 || page > 100000)
            return BadRequest(new { message = "Trang không hợp lệ." });

        pageSize = Math.Clamp(pageSize, 1, 30);
        search = search?.Trim();
        mood = mood?.Trim();

        if (search?.Length > 100)
            return BadRequest(new { message = "Từ khóa tìm kiếm tối đa 100 ký tự." });
        if (!string.IsNullOrEmpty(mood) && !AllowedMoods.Contains(mood))
            return BadRequest(new { message = "Tâm trạng không hợp lệ." });

        var coupleId = await GetCurrentCoupleIdAsync(cancellationToken);
        if (coupleId is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var query = db.DiaryEntries.AsNoTracking()
            .Where(x => x.CoupleId == coupleId.Value);

        // Lọc nhật ký theo địa điểm Love Map
        if (unlinked)
        {
            query = query.Where(x =>
                !db.LovePlaceDiaryLinks.Any(link =>
                    link.DiaryEntryId == x.Id));
        }
        else if (placeId is Guid selectedPlaceId)
        {
            query = query.Where(x =>
                db.LovePlaceDiaryLinks.Any(link =>
                    link.DiaryEntryId == x.Id &&
                    link.LovePlaceId == selectedPlaceId));
        }

        if (!string.IsNullOrWhiteSpace(mood))
            query = query.Where(x => x.Mood == mood);

        if (!string.IsNullOrWhiteSpace(search))
        {
            // Các ký tự LIKE đặc biệt trong tìm kiếm được coi là ký tự thường.
            var escaped = search.Replace("\\", "\\\\").Replace("%", "\\%")
                .Replace("_", "\\_");
            var pattern = $"%{escaped}%";
            query = query.Where(x =>
                EF.Functions.ILike(x.Title, pattern, "\\") ||
                EF.Functions.ILike(x.Content, pattern, "\\"));
        }

        var count = await query.CountAsync(cancellationToken);
        var items = await query
            .Include(x => x.CreatedBy)
            .OrderByDescending(x => x.DiaryDate)
            .ThenByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return Ok(new DiaryPageDto(
            items.Select(ToDto).ToList(),
            page,
            count,
            page * pageSize < count));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<DiaryEntryDto>> GetById(
        Guid id, CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        var entry = await db.DiaryEntries.AsNoTracking()
            .Include(x => x.CreatedBy)
            .SingleOrDefaultAsync(x => x.Id == id &&
                (x.Couple.User1Id == userId || x.Couple.User2Id == userId),
                cancellationToken);

        if (entry is null)
            return NotFound(new { message = "Không tìm thấy bài nhật ký." });
        return Ok(ToDto(entry));
    }

    [HttpPost]
    public async Task<ActionResult<DiaryEntryDto>> Create(
        [FromBody] SaveDiaryEntryDto request,
        CancellationToken cancellationToken)
    {
        var error = Validate(request);
        if (error is not null)
            return BadRequest(new { message = error });

        var userId = User.GetUserId();
        var coupleId = await GetCurrentCoupleIdAsync(cancellationToken);
        if (coupleId is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var author = await db.Users
            .SingleAsync(x => x.Id == userId, cancellationToken);
        var now = DateTime.UtcNow;
        var entry = new DiaryEntry
        {
            CoupleId = coupleId.Value,
            CreatedById = userId,
            CreatedBy = author,
            Title = request.Title!.Trim(),
            Content = request.Content!.Trim(),
            Mood = request.Mood!,
            DiaryDate = request.DiaryDate!.Value,
            CreatedAt = now,
            UpdatedAt = now
        };

        db.DiaryEntries.Add(entry);
        await db.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = entry.Id }, ToDto(entry));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<DiaryEntryDto>> Update(
        Guid id, [FromBody] SaveDiaryEntryDto request,
        CancellationToken cancellationToken)
    {
        var error = Validate(request);
        if (error is not null)
            return BadRequest(new { message = error });

        var userId = User.GetUserId();
        var entry = await db.DiaryEntries
            .Include(x => x.CreatedBy)
            .SingleOrDefaultAsync(x => x.Id == id &&
                (x.Couple.User1Id == userId || x.Couple.User2Id == userId),
                cancellationToken);

        if (entry is null)
            return NotFound(new { message = "Không tìm thấy bài nhật ký." });
        if (entry.CreatedById != userId)
            return Forbid();

        entry.Title = request.Title!.Trim();
        entry.Content = request.Content!.Trim();
        entry.Mood = request.Mood!;
        entry.DiaryDate = request.DiaryDate!.Value;
        entry.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        return Ok(ToDto(entry));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        var entry = await db.DiaryEntries.SingleOrDefaultAsync(x => x.Id == id &&
            (x.Couple.User1Id == userId || x.Couple.User2Id == userId),
            cancellationToken);

        if (entry is null)
            return NotFound(new { message = "Không tìm thấy bài nhật ký." });
        if (entry.CreatedById != userId)
            return Forbid();

        db.DiaryEntries.Remove(entry);
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private async Task<Guid?> GetCurrentCoupleIdAsync(CancellationToken ct)
    {
        var userId = User.GetUserId();
        return await db.Couples.AsNoTracking()
            .Where(x => x.User1Id == userId || x.User2Id == userId)
            .Select(x => (Guid?)x.Id)
            .SingleOrDefaultAsync(ct);
    }

    private static string? Validate(SaveDiaryEntryDto? request)
    {
        if (request is null)
            return "Vui lòng nhập thông tin nhật ký.";
        if (string.IsNullOrWhiteSpace(request.Title))
            return "Vui lòng nhập tiêu đề.";
        if (request.Title.Trim().Length > MaxTitleLength)
            return $"Tiêu đề tối đa {MaxTitleLength} ký tự.";
        if (string.IsNullOrWhiteSpace(request.Content))
            return "Vui lòng viết nội dung nhật ký.";
        if (request.Content.Trim().Length > MaxContentLength)
            return $"Nội dung tối đa {MaxContentLength} ký tự.";
        if (request.DiaryDate is null)
            return "Vui lòng chọn ngày viết nhật ký.";
        if (request.Mood is null || !AllowedMoods.Contains(request.Mood))
            return "Vui lòng chọn tâm trạng hợp lệ.";
        return null;
    }

    private static DiaryEntryDto ToDto(DiaryEntry entry) => new(
        entry.Id,
        entry.Title,
        entry.Content,
        entry.Mood,
        entry.DiaryDate,
        entry.CreatedAt,
        entry.UpdatedAt,
        new UserDto(entry.CreatedBy.Id, entry.CreatedBy.Username,
            entry.CreatedBy.DisplayName, entry.CreatedBy.Avatar));
}
