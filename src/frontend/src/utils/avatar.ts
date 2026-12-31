import { resolveMediaUrl } from "./media";

export function isImageUrl(value: unknown) {
  if (typeof value !== "string") return false;

  const avatar = value.trim().replace(/\\/g, "/");
  if (!avatar) return false;

  return (
    /^(https?:\/\/|\/\/|\/|data:image\/|blob:)/i.test(avatar) ||
    /^(uploads|upload|images|avatars|storage)\//i.test(avatar) ||
    /\.(jpg|jpeg|png|gif|webp|svg|avif)(\?.*)?$/i.test(avatar)
  );
}

export function getAvatarUrl(value: unknown) {
  if (!isImageUrl(value)) return "";
  return resolveMediaUrl(value);
}
