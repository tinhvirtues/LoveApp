/**
 * Normalize EXIF orientation when decoding phone photos, then bake the visible
 * orientation into image pixels. The resulting file no longer needs EXIF to
 * display correctly in thumbnails, API image processors or other browsers.
 *
 * CSS transforms alone are NOT sufficient: the uploaded file would remain
 * upside down. This utility transforms the actual file before upload.
 */
const MAX_EDGE = 4096;

async function decodeImage(file: File): Promise<{ image: ImageBitmap | HTMLImageElement; width: number; height: number; dispose: () => void }> {
  // Modern browsers apply JPEG/HEIC EXIF orientation when decoding the bitmap.
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return {
        image: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        dispose: () => bitmap.close(),
      };
    } catch {
      // Older WebViews may not support createImageBitmap or its options.
    }
  }

  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Không đọc được định dạng ảnh này."));
      img.src = url;
    });
    // Current mobile browsers apply image EXIF orientation to HTMLImageElement.
    return {
      image: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      dispose: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function outputType(file: File) {
  if (file.type === "image/png") return "image/png";
  if (file.type === "image/webp") return "image/webp";
  return "image/jpeg";
}

function extensionFor(mime: string) {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
}

/** Rotate clockwise by 0/90/180/270 degrees and optionally mirror horizontally. */
export async function renderOrientedImage(file: File, { rotation = 0, flip = false }: { rotation?: number; flip?: boolean } = {}) {
  const decoded = await decodeImage(file);
  try {
    if (!decoded.width || !decoded.height) {
      throw new Error("Không xác định được kích thước ảnh.");
    }

    // Keep browser canvas memory bounded (especially important on iOS).
    const ratio = Math.min(1, MAX_EDGE / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * ratio));
    const height = Math.max(1, Math.round(decoded.height * ratio));
    const normalizedRotation = ((rotation % 360) + 360) % 360;
    const swap = normalizedRotation === 90 || normalizedRotation === 270;
    const canvas = document.createElement("canvas");
    canvas.width = swap ? height : width;
    canvas.height = swap ? width : height;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Thiết bị không hỗ trợ xử lý ảnh.");
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(flip ? -1 : 1, 1);
    ctx.rotate((normalizedRotation * Math.PI) / 180);
    ctx.drawImage(decoded.image, -width / 2, -height / 2, width, height);

    const mime = outputType(file);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Không thể xuất ảnh đã xoay."))),
        mime,
        0.94,
      );
    });
    const actualMime = blob.type || mime;
    const baseName = (file.name || "moment").replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.${extensionFor(actualMime)}`, {
      type: actualMime,
      lastModified: Date.now(),
    });
  } finally {
    decoded.dispose();
  }
}

export async function normalizePhonePhoto(file: File) {
  // GIFs must not be converted (conversion would discard animation).
  // PNG/WEBP without EXIF remain untouched until the user manually rotates.
  const isPhonePhoto = /\.(jpe?g|heic|heif)$/i.test(file.name || "") ||
    ["image/jpeg", "image/heic", "image/heif"].includes(file.type);
  return isPhonePhoto ? renderOrientedImage(file) : file;
}
