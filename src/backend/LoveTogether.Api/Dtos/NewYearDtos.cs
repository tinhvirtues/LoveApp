namespace LoveTogether.Api.Dtos;

public sealed record NewYearWishDto(string Icon, string Text);

public sealed record NewYearPhotoDto(
    string Id,
    string ImageUrl,
    string Title,
    string Caption,
    string Date);

public sealed record NewYearLuckyEnvelopeDto(
    string Id,
    string Label,
    string Emoji,
    string ContentType, // "text" | "image" | "both"
    string PrizeText,
    string FortuneText,
    string? ImageUrl);

public sealed record NewYearLanternDto(
    string Id,
    string Text,
    string Author,
    DateTimeOffset CreatedAtUtc);

public sealed record NewYearGreetingDto(
    bool IsEnabled,
    DateTimeOffset? UnlockAtUtc,
    string YearLabel,
    string Title,
    string Subtitle,
    string SenderDisplayName,
    string ReceiverDisplayName,
    string LetterBody,
    string Signature,
    string HighlightTitle,
    string FireworkSubline,
    string FireworkTheme,
    List<NewYearWishDto> Wishes,
    List<NewYearPhotoDto> Photos,
    List<NewYearLuckyEnvelopeDto> LuckyEnvelopes,
    List<NewYearLanternDto> Lanterns,
    DateTimeOffset UpdatedAtUtc);

public sealed record UpdateNewYearGreetingRequest(
    bool IsEnabled,
    DateTimeOffset? UnlockAtUtc,
    string YearLabel,
    string Title,
    string Subtitle,
    string SenderDisplayName,
    string ReceiverDisplayName,
    string LetterBody,
    string Signature,
    string HighlightTitle,
    string FireworkSubline,
    string FireworkTheme,
    List<NewYearWishDto>? Wishes,
    List<NewYearPhotoDto>? Photos,
    List<NewYearLuckyEnvelopeDto>? LuckyEnvelopes,
    List<NewYearLanternDto>? Lanterns);

public sealed record AddNewYearLanternRequest(string Text);

public sealed record NewYearThankYouRequest(string? Message);

public sealed record UpdateEventMenuRequest(
    bool MenuEnabled,
    string? MenuLabel,
    string? MenuIcon,
    string? EventType);
