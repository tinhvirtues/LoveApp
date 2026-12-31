import * as THREE from "three";
import type { BallConfig, ImageCrop } from "../types";

const imgCache = new Map<string, HTMLImageElement>();

export function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  const existing = imgCache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!url.startsWith("data:") && !url.startsWith("blob:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      imgCache.set(url, img);
      resolve(img);
    };
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

function drawFeatheredFace(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  crop: ImageCrop,
) {
  // Tạo canvas tạm để làm mờ viền (feather) giúp khuôn mặt hòa vào da 3D tự nhiên
  const temp = document.createElement("canvas");
  temp.width = 512;
  temp.height = 512;
  const tctx = temp.getContext("2d");
  if (!tctx) return;

  tctx.save();
  tctx.beginPath();
  tctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  tctx.clip();

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const minSide = Math.min(iw, ih);
  const scale = ((Math.max(rx, ry) * 2.15) / minSide) * crop.zoom;

  const drawW = iw * scale;
  const drawH = ih * scale;
  const ox = (crop.offsetX / 100) * rx * 2;
  const oy = (crop.offsetY / 100) * ry * 2;

  tctx.drawImage(img, cx - drawW / 2 + ox, cy - drawH / 2 + oy, drawW, drawH);
  tctx.restore();

  // Áp dụng radial alpha mask mềm ở mép khuôn mặt
  tctx.save();
  tctx.globalCompositeOperation = "destination-in";
  const mask = tctx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.62, cx, cy, Math.max(rx, ry));
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(0.78, "rgba(0,0,0,0.95)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  tctx.fillStyle = mask;
  tctx.fillRect(0, 0, 512, 512);
  tctx.restore();

  ctx.drawImage(temp, 0, 0);
}

/**
 * Tạo CanvasTexture 512x512 cho đầu nhân vật 3D.
 * Khuôn mặt nằm ở vùng chính giữa (u=0.5, v=0.5) để khớp với mặt trước của SphereGeometry.
 */
export async function createHeadTexture(
  imageUrl: string | null,
  crop: ImageCrop,
  skinTone: string,
  hairColor = "#3d2c35",
): Promise<THREE.CanvasTexture> {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  // Nền màu da đồng nhất
  ctx.fillStyle = skinTone || "#ffe2d4";
  ctx.fillRect(0, 0, 512, 512);

  let loaded: HTMLImageElement | null = null;
  if (imageUrl) {
    try {
      loaded = await loadHtmlImage(imageUrl);
    } catch {
      loaded = null;
    }
  }

  if (loaded) {
    // Khuôn mặt chính giữa texture (u=0.5 -> x=256, v=0.52 -> y=268)
    drawFeatheredFace(ctx, loaded, 256, 268, 96, 114, crop);

    // Má hồng 3D nhẹ nhàng hai bên
    for (const sx of [-54, 54]) {
      const blush = ctx.createRadialGradient(256 + sx, 296, 2, 256 + sx, 296, 24);
      blush.addColorStop(0, "rgba(255, 110, 145, 0.34)");
      blush.addColorStop(1, "rgba(255, 110, 145, 0)");
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(256 + sx, 296, 24, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Mặt Chibi 3D mặc định siêu nét
    // Tóc mái lượn sóng
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.moveTo(110, 120);
    ctx.quadraticCurveTo(186, 190, 256, 158);
    ctx.quadraticCurveTo(326, 190, 402, 120);
    ctx.lineTo(402, 80);
    ctx.lineTo(110, 80);
    ctx.closePath();
    ctx.fill();

    // Mắt to long lanh
    for (const sx of [-42, 42]) {
      ctx.strokeStyle = "#674636";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(243 + sx, 221);
      ctx.quadraticCurveTo(256 + sx, 214, 269 + sx, 220);
      ctx.stroke();
      const iris = ctx.createLinearGradient(0, 234, 0, 272);
      iris.addColorStop(0, "#382822");
      iris.addColorStop(1, "#9b6543");
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.ellipse(256 + sx, 252, 15, 19, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(256 + sx - 5, 245, 5.5, 0, Math.PI * 2);
      ctx.arc(256 + sx + 5, 258, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Má hồng
    for (const sx of [-62, 62]) {
      const blush = ctx.createRadialGradient(256 + sx, 286, 2, 256 + sx, 286, 26);
      blush.addColorStop(0, "rgba(242, 95, 130, 0.48)");
      blush.addColorStop(1, "rgba(242, 95, 130, 0)");
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(256 + sx, 286, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mũi nhỏ & miệng cười
    ctx.fillStyle = "#f4a79d";
    ctx.beginPath();
    ctx.arc(256, 276, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#db4167";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(256, 290, 20, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tạo CanvasTexture 512x512 cho Trái bóng 3D (có thể ghép mặt từ ảnh tải lên).
 */
export async function createBallTexture(ball: BallConfig): Promise<THREE.CanvasTexture> {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 512, 512);

  let loaded: HTMLImageElement | null = null;
  if (ball.imageUrl && ball.style !== "classic") {
    try {
      loaded = await loadHtmlImage(ball.imageUrl);
    } catch {
      loaded = null;
    }
  }

  if (loaded && ball.style !== "classic") {
    // Vẽ khuôn mặt ở cả mặt trước (x=256) và mặt sau (x=0 / x=512) để khi bóng xoay vẫn thấy mặt đẹp!
    const drawFaceAt = (cx: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, 256, 135, 0, Math.PI * 2);
      ctx.clip();

      const iw = loaded!.naturalWidth || loaded!.width;
      const ih = loaded!.naturalHeight || loaded!.height;
      const minSide = Math.min(iw, ih);
      const scale = (270 / minSide) * ball.crop.zoom;
      const drawW = iw * scale;
      const drawH = ih * scale;
      const ox = (ball.crop.offsetX / 100) * 260;
      const oy = (ball.crop.offsetY / 100) * 260;

      ctx.drawImage(loaded!, cx - drawW / 2 + ox, 256 - drawH / 2 + oy, drawW, drawH);
      ctx.restore();
    };

    if (ball.style === "face-full") {
      // Nền hồng pastel nhẹ
      const bg = ctx.createLinearGradient(0, 0, 0, 512);
      bg.addColorStop(0, "#ffe4ec");
      bg.addColorStop(1, "#ffd0de");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);

      drawFaceAt(256);
      drawFaceAt(0);
      drawFaceAt(512);
    } else {
      // face-soccer: khuôn mặt ở giữa + các mảng ngũ giác hồng dâu / than
      drawFaceAt(256);
      drawFaceAt(0);
      drawFaceAt(512);

      ctx.strokeStyle = "rgba(56, 47, 59, 0.5)";
      ctx.lineWidth = 4;
      for (const cx of [0, 256, 512]) {
        ctx.beginPath();
        ctx.arc(cx, 256, 136, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Ngũ giác trang trí ở cực trên/dưới
      ctx.fillStyle = "#f25f82";
      for (let x = 64; x < 512; x += 128) {
        ctx.beginPath();
        ctx.arc(x, 76, 36, 0, Math.PI * 2);
        ctx.arc(x, 436, 36, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Bóng đá Love pastel cổ điển sắc nét
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = "#f3c1cf";
    ctx.lineWidth = 4;
    for (let y = 64; y < 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    const spots = [
      [128, 128],
      [384, 128],
      [256, 256],
      [0, 256],
      [512, 256],
      [128, 384],
      [384, 384],
    ];
    ctx.fillStyle = "#f25f82";
    for (const [sx, sy] of spots) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const px = sx + Math.cos(a) * 46;
        const py = sy + Math.sin(a) * 46;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tạo texture mặt sân cỏ sọc xanh mint + vạch vôi sắc nét.
 */
export function createPitchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  const stripeCount = 12;
  const stripeH = 1024 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#7cd49c" : "#6cc78e";
    ctx.fillRect(0, i * stripeH, 1024, stripeH);
  }

  // Họa tiết cỏ nhẹ
  ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
  for (let i = 0; i < 1800; i++) {
    const x = (i * 197) % 1024;
    const y = (i * 313) % 1024;
    ctx.fillRect(x, y, 2, 4);
  }

  // Vạch vôi vòng cấm địa
  ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
  ctx.lineWidth = 8;
  ctx.strokeRect(140, 60, 744, 420);

  // Vạch 5m50
  ctx.strokeRect(300, 60, 424, 170);

  // Cung tròn 16m50
  ctx.beginPath();
  ctx.arc(512, 480, 125, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Chấm phạt đền
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(512, 390, 12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tạo banner chữ cho biển quảng cáo sân vận động.
 */
export function createBannerTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, "#f25f82");
  grad.addColorStop(0.5, "#ff7fa0");
  grad.addColorStop(1, "#f25f82");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 1008, 112);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 42px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 512, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
