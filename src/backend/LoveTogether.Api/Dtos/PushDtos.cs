namespace LoveTogether.Api.Dtos;

public sealed record PushSubscriptionKeysRequest(
    string P256dh,
    string Auth);

public sealed record SavePushSubscriptionRequest(
    string Endpoint,
    PushSubscriptionKeysRequest Keys);

public sealed record RemovePushSubscriptionRequest(
    string Endpoint);
