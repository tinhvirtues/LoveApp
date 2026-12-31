import type { AccessoryType, BallConfig, ImageCrop, PlayerConfig, ShotTargetIndex } from "../types";

const imageCache = new Map<string, HTMLImageElement>();
const loadingUrls = new Set<string>();

export function getCachedImage(url: string | null): HTMLImageElement | null {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }
  if (!loadingUrls.has(url)) {
    loadingUrls.add(url);
    const img = new Image();
    if (!url.startsWith("data:") && !url.startsWith("blob:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      imageCache.set(url, img);
      loadingUrls.delete(url);
    };
    img.onerror = () => {
      loadingUrls.delete(url);
    };
    img.src = url;
  }
  return null;
}

export function drawCroppedCircleImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  radius: number,
  crop: ImageCrop,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const minSide = Math.min(iw, ih);
  const scale = ((radius * 2) / minSide) * crop.zoom;

  const drawW = iw * scale;
  const drawH = ih * scale;
  const ox = (crop.offsetX / 100) * radius * 2;
  const oy = (crop.offsetY / 100) * radius * 2;

  ctx.drawImage(img, cx - drawW / 2 + ox, cy - drawH / 2 + oy, drawW, drawH);
  ctx.restore();
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  type: AccessoryType,
  headX: number,
  headY: number,
  headR: number,
) {
  if (type === "none") return;
  ctx.save();

  if (type === "bunny") {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(headX + side * headR * 0.48, headY - headR * 0.85);
      ctx.rotate(side * 0.18);
      ctx.fillStyle = "#fff5f8";
      ctx.strokeStyle = "#f25f82";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -headR * 0.42, headR * 0.22, headR * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffb8cb";
      ctx.beginPath();
      ctx.ellipse(0, -headR * 0.4, headR * 0.11, headR * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (type === "cat") {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(headX + side * headR * 0.55, headY - headR * 0.72);
      ctx.rotate(side * 0.3);
      ctx.fillStyle = "#ffe2e9";
      ctx.strokeStyle = "#db4167";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-headR * 0.28, headR * 0.1);
      ctx.lineTo(0, -headR * 0.46);
      ctx.lineTo(headR * 0.28, headR * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ff9bb5";
      ctx.beginPath();
      ctx.moveTo(-headR * 0.14, headR * 0.04);
      ctx.lineTo(0, -headR * 0.28);
      ctx.lineTo(headR * 0.14, headR * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (type === "crown") {
    const cy = headY - headR * 0.96;
    ctx.fillStyle = "#ffd66b";
    ctx.strokeStyle = "#d4941a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(headX - headR * 0.45, cy + headR * 0.22);
    ctx.lineTo(headX - headR * 0.5, cy - headR * 0.25);
    ctx.lineTo(headX - headR * 0.2, cy);
    ctx.lineTo(headX, cy - headR * 0.4);
    ctx.lineTo(headX + headR * 0.2, cy);
    ctx.lineTo(headX + headR * 0.5, cy - headR * 0.25);
    ctx.lineTo(headX + headR * 0.45, cy + headR * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f25f82";
    ctx.beginPath();
    ctx.arc(headX, cy + headR * 0.02, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === "heart") {
    ctx.strokeStyle = "#f25f82";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(headX, headY - headR * 0.15, headR * 0.95, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    const hx = headX;
    const hy = headY - headR * 1.24;
    ctx.fillStyle = "#ff5e88";
    ctx.beginPath();
    ctx.moveTo(hx, hy + 8);
    ctx.bezierCurveTo(hx - 12, hy - 4, hx - 10, hy - 14, hx, hy - 6);
    ctx.bezierCurveTo(hx + 10, hy - 14, hx + 12, hy - 4, hx, hy + 8);
    ctx.fill();
  }

  ctx.restore();
}

export interface ChibiDrawOptions {
  x: number;
  y: number;
  scale?: number;
  role: "shooter" | "keeper";
  pose?: "idle" | "kick" | "dive-left" | "dive-right" | "jump" | "sad";
  poseProgress?: number; // 0..1
  tilt?: number;
}

export function drawChibiPlayer(
  ctx: CanvasRenderingContext2D,
  player: PlayerConfig,
  opts: ChibiDrawOptions,
) {
  const scale = opts.scale ?? 1;
  const pose = opts.pose ?? "idle";
  const p = opts.poseProgress ?? 0;

  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.scale(scale, scale);

  // Bóng dưới chân
  ctx.fillStyle = "rgba(56, 47, 59, 0.16)";
  ctx.beginPath();
  ctx.ellipse(0, 44, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  let bodyTilt = opts.tilt ?? 0;
  let bobY = 0;

  if (pose === "idle") {
    bobY = Math.sin(p * Math.PI * 2) * 2.2;
  } else if (pose === "jump") {
    bobY = -Math.abs(Math.sin(p * Math.PI * 3)) * 16;
  } else if (pose === "dive-left") {
    bodyTilt = -0.68 * Math.min(1, p * 1.4);
    bobY = -Math.sin(Math.min(1, p) * Math.PI) * 18;
  } else if (pose === "dive-right") {
    bodyTilt = 0.68 * Math.min(1, p * 1.4);
    bobY = -Math.sin(Math.min(1, p) * Math.PI) * 18;
  } else if (pose === "kick") {
    bodyTilt = -0.15 * Math.sin(p * Math.PI);
  }

  ctx.translate(0, bobY);
  ctx.rotate(bodyTilt);

  // Chân
  const kickAngle = pose === "kick" ? Math.sin(p * Math.PI) * 0.9 : 0;
  ctx.lineCap = "round";

  // Chân trái
  ctx.save();
  ctx.translate(-8, 22);
  ctx.fillStyle = "#382f3b";
  ctx.fillRect(-4, 0, 8, 16);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(0, 18, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Chân phải (chân sút)
  ctx.save();
  ctx.translate(8, 22);
  ctx.rotate(-kickAngle);
  ctx.fillStyle = "#382f3b";
  ctx.fillRect(-4, 0, 8, 16);
  ctx.fillStyle = player.jerseyColor;
  ctx.beginPath();
  ctx.ellipse(2, 18, 7.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Áo đấu (thân)
  ctx.fillStyle = player.jerseyColor;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-17, -6, 34, 30, 12);
  ctx.fill();
  ctx.stroke();

  // Trái tim nhỏ trước ngực
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.bezierCurveTo(-7, 7, -6, 1, 0, 6);
  ctx.bezierCurveTo(6, 1, 7, 7, 0, 14);
  ctx.fill();

  // Tay & Găng tay (nếu là thủ môn thì găng to hồng/trắng)
  const armSpread = opts.role === "keeper" ? 0.85 : 0.35;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 16, 2);
    const wave = pose === "jump" ? -side * 1.1 : side * armSpread;
    ctx.rotate(wave);
    ctx.fillStyle = player.skinTone;
    ctx.beginPath();
    ctx.roundRect(-3.5, 0, 7, 15, 4);
    ctx.fill();

    if (opts.role === "keeper") {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#f25f82";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 16, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Đầu Chibi
  const headX = 0;
  const headY = -28;
  const headR = 23;

  // Viền đầu
  ctx.fillStyle = player.skinTone;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const img = getCachedImage(player.imageUrl);
  if (img) {
    drawCroppedCircleImage(ctx, img, headX, headY, headR - 1.5, player.crop);
    // Má hồng nhẹ overlay cho dễ thương
    ctx.fillStyle = "rgba(255, 130, 165, 0.22)";
    ctx.beginPath();
    ctx.ellipse(headX - 11, headY + 6, 4.5, 2.6, 0, 0, Math.PI * 2);
    ctx.ellipse(headX + 11, headY + 6, 4.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Tóc mái cute
    ctx.fillStyle = "#4d3a47";
    ctx.beginPath();
    ctx.arc(headX, headY - 4, headR - 1, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();

    // Mắt
    ctx.fillStyle = "#382f3b";
    if (pose === "jump") {
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "#382f3b";
      ctx.beginPath();
      ctx.arc(headX - 7, headY + 1, 3.2, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(headX + 7, headY + 1, 3.2, Math.PI, 0);
      ctx.stroke();
    } else if (pose === "sad") {
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "#382f3b";
      ctx.beginPath();
      ctx.moveTo(headX - 10, headY - 1);
      ctx.lineTo(headX - 5, headY + 2);
      ctx.moveTo(headX + 10, headY - 1);
      ctx.lineTo(headX + 5, headY + 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(headX - 7, headY + 1, 3, 0, Math.PI * 2);
      ctx.arc(headX + 7, headY + 1, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(headX - 8, headY, 1.1, 0, Math.PI * 2);
      ctx.arc(headX + 6, headY, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Má hồng
    ctx.fillStyle = "rgba(242, 95, 130, 0.35)";
    ctx.beginPath();
    ctx.ellipse(headX - 11, headY + 6, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(headX + 11, headY + 6, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Miệng
    ctx.strokeStyle = "#db4167";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (pose === "sad") {
      ctx.arc(headX, headY + 12, 4, Math.PI * 1.15, Math.PI * 1.85);
    } else {
      ctx.arc(headX, headY + 6, 4.2, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    ctx.stroke();
  }

  drawAccessory(ctx, player.accessory, headX, headY, headR);

  ctx.restore();
}

export function drawPenaltyBall(
  ctx: CanvasRenderingContext2D,
  ball: BallConfig,
  x: number,
  y: number,
  radius: number,
  rotation = 0,
  groundY?: number,
) {
  ctx.save();

  // Bóng đổ trên mặt cỏ
  if (groundY !== undefined) {
    const dist = Math.max(0, groundY - y);
    const shadowScale = Math.max(0.35, 1 - dist / 220);
    ctx.fillStyle = `rgba(56, 47, 59, ${0.22 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(x, groundY + radius * 0.78, radius * 1.05 * shadowScale, radius * 0.34 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(x, y);
  ctx.rotate(rotation);

  const img = getCachedImage(ball.imageUrl);
  const useFace = ball.style !== "classic" && img !== null;

  if (useFace && img) {
    // Nền tròn trắng
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    drawCroppedCircleImage(ctx, img, 0, 0, radius - 1, ball.crop);

    // Nếu là face-soccer: vẽ đường nét ngũ giác bóng đá mờ xung quanh
    if (ball.style === "face-soccer") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.clip();

      ctx.strokeStyle = "rgba(56, 47, 59, 0.55)";
      ctx.lineWidth = Math.max(1.5, radius * 0.08);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * radius * 0.92;
        const py = Math.sin(a) * radius * 0.92;
        ctx.fillStyle = "rgba(56, 47, 59, 0.5)";
        ctx.beginPath();
        ctx.arc(px, py, radius * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * radius * 0.5, Math.sin(a) * radius * 0.5);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
      ctx.restore();
    }
  } else {
    // Bóng đá pastel dễ thương
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Ngũ giác giữa màu hồng dâu đậm
    ctx.fillStyle = "#f25f82";
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const px = Math.cos(a) * radius * 0.38;
      const py = Math.sin(a) * radius * 0.38;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#db4167";
    ctx.lineWidth = Math.max(1.4, radius * 0.07);
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * radius * 0.36, Math.sin(a) * radius * 0.36);
      ctx.lineTo(Math.cos(a) * radius * 0.95, Math.sin(a) * radius * 0.95);
      ctx.stroke();
    }
  }

  // Hiệu ứng 3D highlight & viền
  const grad = ctx.createRadialGradient(-radius * 0.32, -radius * 0.32, radius * 0.1, 0, 0, radius);
  grad.addColorStop(0, "rgba(255,255,255,0.48)");
  grad.addColorStop(0.55, "rgba(255,255,255,0)");
  grad.addColorStop(1, "rgba(56,47,59,0.22)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(219, 65, 103, 0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

export interface GoalGeometry {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  zones: { index: ShotTargetIndex; x: number; y: number; label: string }[];
}

export function getGoalGeometry(w: number, h: number): GoalGeometry {
  const goalW = Math.min(w * 0.66, 460);
  const goalH = Math.min(h * 0.31, 172);
  const left = (w - goalW) / 2;
  const right = left + goalW;
  const top = h * 0.19;
  const bottom = top + goalH;

  const zones: { index: ShotTargetIndex; x: number; y: number; label: string }[] = [
    { index: 0, x: left + goalW * 0.16, y: top + goalH * 0.3, label: "↖ Trái cao" },
    { index: 1, x: left + goalW * 0.16, y: top + goalH * 0.74, label: "↙ Trái thấp" },
    { index: 2, x: left + goalW * 0.5, y: top + goalH * 0.48, label: "⬆ Giữa" },
    { index: 3, x: left + goalW * 0.84, y: top + goalH * 0.74, label: "↘ Phải thấp" },
    { index: 4, x: left + goalW * 0.84, y: top + goalH * 0.3, label: "↗ Phải cao" },
  ];

  return { left, right, top, bottom, width: goalW, height: goalH, zones };
}

export function drawStadiumAndGoal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bannerText: string,
  netShake = 0,
  time = 0,
) {
  // Bầu trời pastel hồng kem hoàng hôn lãng mạn
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.48);
  skyGrad.addColorStop(0, "#ffd6e4");
  skyGrad.addColorStop(0.55, "#fff0f5");
  skyGrad.addColorStop(1, "#ffe6ee");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h * 0.48);

  // Ánh đèn sân vận động dịu nhẹ từ 2 góc
  for (const [lx, dir] of [
    [w * 0.08, 1],
    [w * 0.92, -1],
  ] as const) {
    const beam = ctx.createRadialGradient(lx, 18, 6, lx + dir * 120, h * 0.36, 260);
    beam.addColorStop(0, "rgba(255, 255, 255, 0.55)");
    beam.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, w, h * 0.55);

    ctx.fillStyle = "#fff8fb";
    ctx.beginPath();
    ctx.arc(lx, 18, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Đám mây bồng bềnh
  ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
  const cloudDrift = (time * 10) % (w + 160);
  for (const [bx, by, br] of [
    [cloudDrift - 80, h * 0.09, 22],
    [w - cloudDrift * 0.6 + 60, h * 0.13, 18],
  ]) {
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.arc(bx + br * 0.9, by - 4, br * 0.8, 0, Math.PI * 2);
    ctx.arc(bx + br * 1.7, by + 2, br * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Khán đài & khán giả nhún nhảy cổ vũ
  const horizonY = h * 0.46;
  ctx.fillStyle = "#ffc9d9";
  ctx.fillRect(0, horizonY - 46, w, 46);

  const crowdColors = ["#ff8fab", "#ffd166", "#9d79ec", "#65bf88", "#ffffff"];
  for (let i = 0; i < 28; i++) {
    const cx = 18 + (i * (w - 36)) / 27;
    const bounce = Math.abs(Math.sin(time * 3.5 + i * 0.7)) * 4;
    ctx.fillStyle = crowdColors[i % crowdColors.length];
    ctx.beginPath();
    ctx.arc(cx, horizonY - 35 - bounce, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#f25f82";
  ctx.beginPath();
  ctx.roundRect(w * 0.1, horizonY - 27, w * 0.8, 22, 11);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 11px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(bannerText, w / 2, horizonY - 16);

  // Mặt sân cỏ pastel xanh mint dễ thương
  const grassGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  grassGrad.addColorStop(0, "#9ae0b4");
  grassGrad.addColorStop(1, "#6bc88f");
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // Sọc cỏ ngang
  ctx.fillStyle = "rgba(255, 255, 255, 0.13)";
  const stripeCount = 6;
  const stripeH = (h - horizonY) / stripeCount;
  for (let i = 0; i < stripeCount; i += 2) {
    ctx.fillRect(0, horizonY + i * stripeH, w, stripeH);
  }

  // Vòng cấm địa & cung tròn 16m50
  ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.14, horizonY + 12);
  ctx.lineTo(w * 0.06, h * 0.74);
  ctx.lineTo(w * 0.94, h * 0.74);
  ctx.lineTo(w * 0.86, horizonY + 12);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h * 0.74, 48, 0, Math.PI, false);
  ctx.stroke();

  // Chấm phạt đền
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.82, 7.5, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Khung thành 3D nhẹ
  const g = getGoalGeometry(w, h);
  const shakeX = Math.sin(time * 38) * netShake * 6;
  const depth = 16;

  // Bóng khung thành trên cỏ
  ctx.fillStyle = "rgba(44, 110, 73, 0.18)";
  ctx.fillRect(g.left - 4, g.bottom - 3, g.width + 8, 7);

  // Lưới phía sau có chiều sâu
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
  ctx.beginPath();
  ctx.moveTo(g.left, g.top);
  ctx.lineTo(g.left + depth + shakeX * 0.4, g.top + depth * 0.5);
  ctx.lineTo(g.right - depth + shakeX * 0.4, g.top + depth * 0.5);
  ctx.lineTo(g.right, g.top);
  ctx.lineTo(g.right, g.bottom);
  ctx.lineTo(g.left, g.bottom);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.68)";
  ctx.lineWidth = 1.2;
  const cols = 14;
  const rows = 7;
  for (let i = 1; i < cols; i++) {
    const lx = g.left + (g.width / cols) * i + shakeX * 0.5;
    ctx.beginPath();
    ctx.moveTo(lx, g.top);
    ctx.lineTo(lx, g.bottom);
    ctx.stroke();
  }
  for (let j = 1; j < rows; j++) {
    const ly = g.top + (g.height / rows) * j;
    ctx.beginPath();
    ctx.moveTo(g.left + shakeX * 0.4, ly);
    ctx.lineTo(g.right + shakeX * 0.4, ly);
    ctx.stroke();
  }
  ctx.restore();

  // Thanh chống sau khung thành
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(g.left, g.top);
  ctx.lineTo(g.left + depth, g.top + depth * 0.5);
  ctx.lineTo(g.left + depth, g.bottom);
  ctx.moveTo(g.right, g.top);
  ctx.lineTo(g.right - depth, g.top + depth * 0.5);
  ctx.lineTo(g.right - depth, g.bottom);
  ctx.stroke();

  // Cột dọc & Xà ngang chính
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 7.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(g.left, g.bottom);
  ctx.lineTo(g.left, g.top);
  ctx.lineTo(g.right, g.top);
  ctx.lineTo(g.right, g.bottom);
  ctx.stroke();

  // Viền hồng nhẹ cho cột gôn thêm cute
  ctx.strokeStyle = "rgba(242, 95, 130, 0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawBallTrail(
  ctx: CanvasRenderingContext2D,
  trail: { x: number; y: number; r: number }[],
) {
  if (trail.length < 2) return;
  for (let i = 0; i < trail.length; i++) {
    const pt = trail[i];
    const alpha = ((i + 1) / trail.length) * 0.32;
    ctx.fillStyle = `rgba(255, 130, 165, ${alpha})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawAimingArc(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  isKeeper = false,
) {
  ctx.save();
  ctx.strokeStyle = isKeeper ? "rgba(58, 134, 255, 0.65)" : "rgba(242, 95, 130, 0.72)";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  const ctrlX = (fromX + toX) / 2;
  const ctrlY = Math.min(fromY, toY) - 48;
  ctx.quadraticCurveTo(ctrlX, ctrlY, toX, toY);
  ctx.stroke();
  ctx.restore();
}

export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
) {
  ctx.save();
  ctx.font = "700 12px Inter, sans-serif";
  const textW = ctx.measureText(text).width;
  const boxW = textW + 18;
  const boxH = 26;
  const bx = x - boxW / 2;
  const by = y - boxH;

  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.strokeStyle = "#f4a4b8";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#382f3b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, by + boxH / 2 + 0.5);
  ctx.restore();
}
