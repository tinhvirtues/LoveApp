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
[Route("api/love-places")]
public sealed class LovePlacesController(AppDbContext db) : ControllerBase
{
    private static readonly HashSet<string> Statuses = new(StringComparer.Ordinal)
        { "visited", "wishlist" };
    private static readonly HashSet<string> Categories = new(StringComparer.Ordinal)
        { "date", "confession", "travel", "anniversary", "other" };

    // Các danh sách ghi nhận được truy vấn theo JWT/cặp đôi, không tin ID từ request.
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<LovePlaceDto>>> GetAll(
        [FromQuery] string? status = null,
        [FromQuery] Guid? diaryId = null,
        [FromQuery] Guid? momentId = null,
        CancellationToken ct = default)
    {
        if (!string.IsNullOrEmpty(status) && !Statuses.Contains(status))
            return BadRequest(new { message = "Trạng thái không hợp lệ." });

        var coupleId = await GetCoupleId(ct);
        if (coupleId is null)
            return NotFound(new { message = "Chưa ghép đôi tài khoản này." });

        var query = ReadQuery().Where(x => x.CoupleId == coupleId.Value);
        if (!string.IsNullOrEmpty(status)) query = query.Where(x => x.Status == status);
        if (diaryId.HasValue)
            query = query.Where(x => x.DiaryLinks.Any(link => link.DiaryEntryId == diaryId.Value));
        if (momentId.HasValue)
            query = query.Where(x => x.MomentLinks.Any(link => link.MomentId == momentId.Value));

        var results = await query
                .OrderByDescending(x => x.IsFavorite)
                .ThenByDescending(x => x.CreatedAt)
                .ThenByDescending(x => x.Id)
                .Take(500)
                .ToListAsync(ct);
        return Ok(results.Select(ToDto).ToList());
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<LovePlaceDto>> GetById(Guid id, CancellationToken ct)
    {
        var coupleId = await GetCoupleId(ct);
        if (coupleId is null) return NotFound();
        var place = await ReadQuery().SingleOrDefaultAsync(
            x => x.Id == id && x.CoupleId == coupleId.Value, ct);
        return place is null ? NotFound(new { message = "Không tìm thấy địa điểm." }) : Ok(ToDto(place));
    }

    // Tìm nhật ký/khoảnh khắc sẵn có để đính kèm vào địa điểm.
    [HttpGet("link-options")]
    public async Task<ActionResult<LovePlaceOptionsDto>> GetLinkOptions(
        [FromQuery] string? search = null, [FromQuery] int page = 1,
        CancellationToken ct = default)
    {
        var coupleId = await GetCoupleId(ct);
        if (coupleId is null) return NotFound(new { message = "Chưa ghép đôi tài khoản này." });
        if (page < 1 || page > 10000)
            return BadRequest(new { message = "Trang không hợp lệ." });
        search = search?.Trim();
        if (search?.Length > 100)
            return BadRequest(new { message = "Từ khóa tối đa 100 ký tự." });

        var diaryQuery = db.DiaryEntries.AsNoTracking().Where(x => x.CoupleId == coupleId.Value);
        var momentQuery = db.Moments.AsNoTracking().Where(x => x.CoupleId == coupleId.Value);
        if (!string.IsNullOrEmpty(search))
        {
            var escaped = search.Replace("\\", "\\\\").Replace("%", "\\%")
                .Replace("_", "\\_");
            var pattern = $"%{escaped}%";
            diaryQuery = diaryQuery.Where(x => EF.Functions.ILike(x.Title, pattern, "\\") ||
                EF.Functions.ILike(x.Content, pattern, "\\"));
            momentQuery = momentQuery.Where(x => EF.Functions.ILike(x.Caption, pattern, "\\"));
        }

        var diaries = await diaryQuery.OrderByDescending(x => x.DiaryDate)
            .ThenByDescending(x => x.CreatedAt).Skip((page - 1) * 30).Take(31)
            .Select(x => new LovePlaceDiaryDto(x.Id, x.Title, x.Mood, x.DiaryDate)).ToListAsync(ct);
        var moments = await momentQuery.OrderByDescending(x => x.MomentDate)
            .ThenByDescending(x => x.CreatedAt).Skip((page - 1) * 30).Take(31)
            .Select(x => new LovePlaceMomentDto(x.Id, x.ImageUrl, x.ThumbnailUrl,
                x.Caption, x.MomentDate)).ToListAsync(ct);
        return Ok(new LovePlaceOptionsDto(
            diaries.Take(30).ToList(), moments.Take(30).ToList(),
            diaries.Count > 30, moments.Count > 30));
    }

    [HttpPost]
    public async Task<ActionResult<LovePlaceDto>> Create(
        [FromBody] SaveLovePlaceDto request, CancellationToken ct)
    {
        var error = Validate(request);
        if (error is not null) return BadRequest(new { message = error });
        var userId = User.GetUserId();
        var coupleId = await GetCoupleId(ct);
        if (coupleId is null) return NotFound(new { message = "Chưa ghép đôi tài khoản này." });
        var linksError = await ValidateLinks(request, coupleId.Value, ct);
        if (linksError is not null) return BadRequest(new { message = linksError });

        var place = new LovePlace
        {
            CoupleId = coupleId.Value,
            CreatedById = userId,
            Name = request.Name!.Trim(),
            Address = request.Address?.Trim() ?? "",
            Latitude = request.Latitude!.Value,
            Longitude = request.Longitude!.Value,
            Status = request.Status!,
            Category = request.Category!,
            MemoryDate = request.MemoryDate,
            Note = request.Note?.Trim() ?? "",
        };
        place.DiaryLinks = Distinct(request.DiaryIds).Select(id =>
            new LovePlaceDiaryLink { DiaryEntryId = id }).ToList();
        place.MomentLinks = Distinct(request.MomentIds).Select(id =>
            new LovePlaceMomentLink { MomentId = id }).ToList();
        db.LovePlaces.Add(place);
        await db.SaveChangesAsync(ct);
        var result = await ReadQuery().SingleAsync(x => x.Id == place.Id, ct);
        return CreatedAtAction(nameof(GetById), new { id = place.Id }, ToDto(result));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<LovePlaceDto>> Update(
        Guid id, [FromBody] SaveLovePlaceDto request, CancellationToken ct)
    {
        var error = Validate(request);
        if (error is not null) return BadRequest(new { message = error });
        var userId = User.GetUserId();
        var place = await db.LovePlaces
            .Include(x => x.DiaryLinks).Include(x => x.MomentLinks)
            .SingleOrDefaultAsync(x => x.Id == id &&
                (x.Couple.User1Id == userId || x.Couple.User2Id == userId), ct);
        if (place is null) return NotFound(new { message = "Không tìm thấy địa điểm." });
        if (place.CreatedById != userId) return Forbid();
        var linksError = await ValidateLinks(request, place.CoupleId, ct);
        if (linksError is not null) return BadRequest(new { message = linksError });

        place.Name = request.Name!.Trim();
        place.Address = request.Address?.Trim() ?? "";
        place.Latitude = request.Latitude!.Value;
        place.Longitude = request.Longitude!.Value;
        place.Status = request.Status!;
        place.Category = request.Category!;
        place.MemoryDate = request.MemoryDate;
        place.Note = request.Note?.Trim() ?? "";
        place.UpdatedAt = DateTime.UtcNow;

        var diaryIds = Distinct(request.DiaryIds).ToHashSet();
        var existingDiaryIds = place.DiaryLinks.Select(x => x.DiaryEntryId).ToHashSet();
        db.LovePlaceDiaryLinks.RemoveRange(place.DiaryLinks.Where(x => !diaryIds.Contains(x.DiaryEntryId)).ToList());
        foreach (var diaryId in diaryIds.Except(existingDiaryIds))
            db.LovePlaceDiaryLinks.Add(new LovePlaceDiaryLink { LovePlaceId = id, DiaryEntryId = diaryId });

        var momentIds = Distinct(request.MomentIds).ToHashSet();
        var existingMomentIds = place.MomentLinks.Select(x => x.MomentId).ToHashSet();
        db.LovePlaceMomentLinks.RemoveRange(place.MomentLinks.Where(x => !momentIds.Contains(x.MomentId)).ToList());
        foreach (var momentId in momentIds.Except(existingMomentIds))
            db.LovePlaceMomentLinks.Add(new LovePlaceMomentLink { LovePlaceId = id, MomentId = momentId });

        await db.SaveChangesAsync(ct);
        var result = await ReadQuery().SingleAsync(x => x.Id == id, ct);
        return Ok(ToDto(result));
    }

    [HttpPatch("{id:guid}/favorite")]
    public async Task<ActionResult<LovePlaceDto>> SetFavorite(
    Guid id,
    [FromBody] SetLovePlaceFavoriteDto request,
    CancellationToken ct)
    {
        var userId = User.GetUserId();

        var place = await db.LovePlaces
            .SingleOrDefaultAsync(x =>
                x.Id == id &&
                (x.Couple.User1Id == userId ||
                 x.Couple.User2Id == userId), ct);

        if (place is null)
            return NotFound(new
            {
                message = "Không tìm thấy địa điểm."
            });

        place.IsFavorite = request.IsFavorite;
        place.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);

        var result = await ReadQuery()
            .SingleAsync(x => x.Id == id, ct);

        return Ok(ToDto(result));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var userId = User.GetUserId();
        var place = await db.LovePlaces.SingleOrDefaultAsync(x => x.Id == id &&
            (x.Couple.User1Id == userId || x.Couple.User2Id == userId), ct);
        if (place is null) return NotFound(new { message = "Không tìm thấy địa điểm." });
        if (place.CreatedById != userId) return Forbid();
        db.LovePlaces.Remove(place);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private IQueryable<LovePlace> ReadQuery() => db.LovePlaces.AsNoTracking()
        .AsSplitQuery()
        .Include(x => x.CreatedBy)
        .Include(x => x.DiaryLinks).ThenInclude(x => x.DiaryEntry)
        .Include(x => x.MomentLinks).ThenInclude(x => x.Moment);

    private async Task<Guid?> GetCoupleId(CancellationToken ct)
    {
        var userId = User.GetUserId();
        return await db.Couples.AsNoTracking()
            .Where(x => x.User1Id == userId || x.User2Id == userId)
            .Select(x => (Guid?)x.Id).SingleOrDefaultAsync(ct);
    }

    private async Task<string?> ValidateLinks(SaveLovePlaceDto request, Guid coupleId,
        CancellationToken ct)
    {
        var diaries = Distinct(request.DiaryIds);
        var moments = Distinct(request.MomentIds);
        if (diaries.Count > 20 || moments.Count > 20)
            return "Mỗi địa điểm chỉ liên kết tối đa 20 nhật ký và 20 ảnh.";
        if (diaries.Count > 0 && await db.DiaryEntries.CountAsync(
            x => x.CoupleId == coupleId && diaries.Contains(x.Id), ct) != diaries.Count)
            return "Một hoặc nhiều bài nhật ký không thuộc cặp đôi này hoặc đã bị xóa.";
        if (moments.Count > 0 && await db.Moments.CountAsync(
            x => x.CoupleId == coupleId && moments.Contains(x.Id), ct) != moments.Count)
            return "Một hoặc nhiều khoảnh khắc không thuộc cặp đôi này hoặc đã bị xóa.";
        return null;
    }

    private static List<Guid> Distinct(Guid[]? ids) => (ids ?? [])
        .Distinct().ToList();

    private static string? Validate(SaveLovePlaceDto? value)
    {
        if (value is null) return "Vui lòng nhập địa điểm.";
        if (string.IsNullOrWhiteSpace(value.Name)) return "Vui lòng nhập tên địa điểm.";
        if (value.Name.Trim().Length > 120) return "Tên địa điểm tối đa 120 ký tự.";
        if ((value.Address?.Trim().Length ?? 0) > 350) return "Địa chỉ tối đa 350 ký tự.";
        if ((value.Note?.Trim().Length ?? 0) > 5000) return "Câu chuyện tối đa 5000 ký tự.";
        if (!value.Latitude.HasValue || !double.IsFinite(value.Latitude.Value) ||
            value.Latitude.Value < -90 || value.Latitude.Value > 90 ||
            !value.Longitude.HasValue || !double.IsFinite(value.Longitude.Value) ||
            value.Longitude.Value < -180 || value.Longitude.Value > 180)
            return "Hãy chọn vị trí hợp lệ trên bản đồ.";
        if (value.Status is null || !Statuses.Contains(value.Status))
            return "Trạng thái không hợp lệ.";
        if (value.Category is null || !Categories.Contains(value.Category))
            return "Loại kỷ niệm không hợp lệ.";
        if ((value.DiaryIds?.Length ?? 0) > 20 || (value.MomentIds?.Length ?? 0) > 20)
            return "Mỗi địa điểm chỉ liên kết tối đa 20 nhật ký và 20 ảnh.";
        return null;
    }

    private static LovePlaceDto ToDto(LovePlace place) => new(
        place.Id, place.Name, place.Address, place.Latitude, place.Longitude,
        place.Status, place.Category, place.MemoryDate, place.Note,
        place.CreatedAt, place.UpdatedAt, 
        new UserDto(place.CreatedBy.Id, place.CreatedBy.Username,
            place.CreatedBy.DisplayName, place.CreatedBy.Avatar),
        place.IsFavorite,
        place.DiaryLinks.OrderByDescending(x => x.DiaryEntry.DiaryDate)
            .Select(x => new LovePlaceDiaryDto(x.DiaryEntry.Id, x.DiaryEntry.Title,
                x.DiaryEntry.Mood, x.DiaryEntry.DiaryDate)).ToList(),
        place.MomentLinks.OrderByDescending(x => x.Moment.MomentDate)
            .Select(x => new LovePlaceMomentDto(x.Moment.Id, x.Moment.ImageUrl,
                x.Moment.ThumbnailUrl, x.Moment.Caption, x.Moment.MomentDate)).ToList());

}
