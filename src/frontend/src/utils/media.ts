export function resolveMediaUrl(value: unknown) {
  if (typeof value !== "string") return "";

  const mediaPath = value.trim().replace(/\\/g, "/");
  if (!mediaPath) return "";

  if (/^(data:|blob:)/i.test(mediaPath)) return mediaPath;
  if (/^https?:\/\//i.test(mediaPath)) return mediaPath;
  if (mediaPath.startsWith("//")) {
    return `${window.location.protocol}${mediaPath}`;
  }

  const apiBaseUrl = import.meta.env.VITE_API_URL || window.location.origin;
  const apiOrigin = new URL(apiBaseUrl, window.location.origin).origin;

  return new URL(mediaPath.replace(/^\/+/, ""), `${apiOrigin}/`).href;
}
