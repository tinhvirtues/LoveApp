<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import api from "../../services/api";
import { resolveMediaUrl } from "../../utils/media";
import { getApiErrorMessage } from "../../types/api";
import type {
  NewYearGreeting,
  NewYearLuckyEnvelope,
  NewYearPayload,
  NewYearStats,
} from "./types";
import "./styles.css";

type StageKey =
  | "envelope"
  | "wrapped"
  | "letter"
  | "gallery"
  | "lixi"
  | "lanterns"
  | "fireworks"
  | "admin";

const journeyOrder: StageKey[] = [
  "envelope",
  "wrapped",
  "letter",
  "gallery",
  "lixi",
  "lanterns",
  "fireworks",
];

const stageMeta: Record<StageKey, { short: string; label: string }> = {
  envelope: {
    short: "🧧 Phong bì",
    label: "Mở phong bì năm mới",
  },
  wrapped: {
    short: "✨ Năm qua",
    label: "Nhìn lại năm qua cùng nhau",
  },
  letter: { short: "💌 Lời chúc", label: "Lời chúc năm mới" },
  gallery: { short: "📸 Kỷ niệm", label: "Album khoảnh khắc" },
  lixi: { short: "🎴 Lì xì", label: " Rút bao lì xì đầu năm" },
  lanterns: {
    short: "🏮 Đèn trời",
    label: "Thả đèn trời điều ước",
  },
  fireworks: {
    short: "🎆 Pháo hoa",
    label: "Bắn pháo hoa đón giao thừa",
  },
  admin: { short: "⚙️ Admin", label: "Quản trị Chúc Mừng Năm Mới (tinhger)" },
};

const loading = ref(true);
const loadError = ref("");
const saving = ref(false);
const saveMessage = ref("");
const uploadingKey = ref("");

const canManage = ref(false);
const isUnlocked = ref(true);
const greeting = ref<NewYearGreeting | null>(null);
const stats = ref<NewYearStats>({
  daysTogether: 1,
  momentsCount: 0,
  interactionsCount: 0,
  placesCount: 0,
});

const activeStage = ref<StageKey>("envelope");
const petalsEnabled = ref(true);
const envelopeOpened = ref(false);

// Countdown
const cd = ref({ days: "00", hours: "00", mins: "00", secs: "00" });
let countdownTimer: number | null = null;

// Wrapped animated numbers
const animStats = ref<NewYearStats>({
  daysTogether: 0,
  momentsCount: 0,
  interactionsCount: 0,
  placesCount: 0,
});

// Typewriter letter
const typedLetter = ref("");
let typeTimer: number | null = null;

// Gallery slideshow
const photoIdx = ref(0);
const photoRenderKey = ref(0);
const slideAuto = ref(true);
const slideProgress = ref(0);
let slideTimer: number | null = null;

// Lucky red envelopes
const flippedLixiIndex = ref<number | null>(null);
const lightboxImage = ref<{
  url: string;
  title: string;
  subtitle: string;
} | null>(null);

// Sky lanterns
const newLanternText = ref("");
const sendingLantern = ref(false);

// Fireworks thank-you
const thankYouSent = ref(false);
const sendingThankYou = ref(false);

// Admin draft copy
const draft = ref<NewYearGreeting | null>(null);
const draftUnlockLocal = ref("");

// Canvas refs
const petalCanvas = ref<HTMLCanvasElement | null>(null);
const lanternCanvas = ref<HTMLCanvasElement | null>(null);
const fwCanvas = ref<HTMLCanvasElement | null>(null);

let rafPetal = 0;
let rafLantern = 0;
let rafFw = 0;

const progressPercent = computed(() => {
  const idx = journeyOrder.indexOf(activeStage.value);
  if (idx < 0) return 100;
  return Math.round(((idx + 1) / journeyOrder.length) * 100);
});

const currentPhoto = computed(() => {
  const list = greeting.value?.photos ?? [];
  if (!list.length) return null;
  return list[photoIdx.value % list.length];
});

const canEnterJourney = computed(() => {
  if (!greeting.value) return false;
  if (canManage.value) return true;
  return greeting.value.isEnabled && isUnlocked.value;
});

function toDatetimeLocalValue(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function fetchData() {
  loading.value = true;
  loadError.value = "";
  try {
    const { data } = await api.get<NewYearPayload>("/new-year");
    greeting.value = data.greeting;
    stats.value = data.stats;
    canManage.value = data.canManage;
    isUnlocked.value = data.isUnlocked;
    draft.value = JSON.parse(JSON.stringify(data.greeting)) as NewYearGreeting;
    draftUnlockLocal.value = toDatetimeLocalValue(data.greeting.unlockAtUtc);
    updateCountdown();
  } catch (err) {
    loadError.value = getApiErrorMessage(
      err,
      "Không tải được dữ liệu Chúc Mừng Năm Mới.",
    );
  } finally {
    loading.value = false;
  }
}

function updateCountdown() {
  const targetIso = greeting.value?.unlockAtUtc;
  const targetMs = targetIso
    ? new Date(targetIso).getTime()
    : new Date("2027-01-01T00:00:00+07:00").getTime();
  const diff = Math.max(0, targetMs - Date.now());
  if (targetIso && diff === 0) {
    isUnlocked.value = true;
  }
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  cd.value = {
    days: String(d).padStart(2, "0"),
    hours: String(h).padStart(2, "0"),
    mins: String(m).padStart(2, "0"),
    secs: String(s).padStart(2, "0"),
  };
}

function goStage(stage: StageKey) {
  if (stage === "admin" && !canManage.value) return;
  if (stage !== "envelope" && stage !== "admin" && !canEnterJourney.value)
    return;
  activeStage.value = stage;
}

function openEnvelope() {
  if (!canEnterJourney.value) return;
  envelopeOpened.value = true;
  window.setTimeout(() => {
    envelopeOpened.value = false;
    goStage("wrapped");
  }, 760);
}

function runWrappedCountUp() {
  const target = stats.value;
  const start = performance.now();
  const dur = 920;
  function step(now: number) {
    const p = Math.min(1, (now - start) / dur);
    const ease = 1 - Math.pow(1 - p, 3);
    animStats.value = {
      daysTogether: Math.round(target.daysTogether * ease),
      momentsCount: Math.round(target.momentsCount * ease),
      interactionsCount: Math.round(target.interactionsCount * ease),
      placesCount: Math.round(target.placesCount * ease),
    };
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function startTypewriter() {
  if (typeTimer) clearInterval(typeTimer);
  const full = greeting.value?.letterBody ?? "";
  let idx = 0;
  typedLetter.value = "";
  typeTimer = window.setInterval(() => {
    idx += 2;
    typedLetter.value = full.slice(0, idx);
    if (idx >= full.length && typeTimer) {
      clearInterval(typeTimer);
      typeTimer = null;
    }
  }, 18);
}

function selectPhoto(i: number) {
  photoIdx.value = i;
  photoRenderKey.value++;
  slideProgress.value = 0;
}

function nextPhoto() {
  const len = greeting.value?.photos.length ?? 0;
  if (!len) return;
  selectPhoto((photoIdx.value + 1) % len);
}

function prevPhoto() {
  const len = greeting.value?.photos.length ?? 0;
  if (!len) return;
  selectPhoto((photoIdx.value - 1 + len) % len);
}

function openLixi(idx: number) {
  flippedLixiIndex.value = idx;
}

function resetLixi() {
  flippedLixiIndex.value = null;
}

function openLixiLightbox(item: NewYearLuckyEnvelope) {
  if (!item.imageUrl) return;
  lightboxImage.value = {
    url: resolveMediaUrl(item.imageUrl),
    title: item.label,
    subtitle: item.prizeText || item.fortuneText || "",
  };
}

// --- Ambient Falling Petals ---
const petals = Array.from({ length: 24 }, () => ({
  x: Math.random(),
  y: Math.random(),
  size: 4 + Math.random() * 5,
  vy: 0.0006 + Math.random() * 0.001,
  vx: (Math.random() - 0.5) * 0.0004,
  rot: Math.random() * Math.PI * 2,
  vrot: (Math.random() - 0.5) * 0.025,
  color:
    Math.random() > 0.35
      ? "rgba(242, 95, 130, 0.28)"
      : "rgba(251, 191, 36, 0.32)",
}));

function startPetalLoop() {
  const draw = () => {
    const cv = petalCanvas.value;
    if (cv) {
      const rect = cv.parentElement?.getBoundingClientRect();
      if (
        rect &&
        (cv.width !== Math.round(rect.width) ||
          cv.height !== Math.round(rect.height))
      ) {
        cv.width = Math.max(300, Math.round(rect.width));
        cv.height = Math.max(300, Math.round(rect.height));
      }
      const ctx = cv.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, cv.width, cv.height);
        if (
          petalsEnabled.value &&
          activeStage.value !== "fireworks" &&
          activeStage.value !== "lanterns"
        ) {
          for (const p of petals) {
            p.y += p.vy;
            p.x += p.vx + Math.sin(p.y * 8) * 0.00025;
            p.rot += p.vrot;
            if (p.y > 1.05) {
              p.y = -0.05;
              p.x = Math.random();
            }
            ctx.save();
            ctx.translate(p.x * cv.width, p.y * cv.height);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }
    rafPetal = requestAnimationFrame(draw);
  };
  rafPetal = requestAnimationFrame(draw);
}

// --- Sky Lanterns 60fps Canvas ---
interface LanternObj {
  text: string;
  x: number;
  y: number;
  vy: number;
  sway: number;
  scale: number;
}
const lanternObjs: LanternObj[] = [];
const skyStars = Array.from({ length: 65 }, () => ({
  x: Math.random(),
  y: Math.random() * 0.85,
  r: 0.7 + Math.random() * 1.4,
  ph: Math.random() * 6.28,
}));

function syncLanternCanvas() {
  const cv = lanternCanvas.value;
  if (!cv) return;
  const rect = cv.parentElement?.getBoundingClientRect();
  cv.width = Math.max(300, Math.round(rect?.width ?? 640));
  cv.height = Math.max(440, Math.round(rect?.height ?? 440));

  lanternObjs.length = 0;
  const list = greeting.value?.lanterns ?? [];
  list.forEach((l, i) => {
    lanternObjs.push({
      text: l.text,
      x: (0.16 + ((i * 0.23) % 0.68)) * cv.width,
      y: (0.22 + ((i * 0.19) % 0.68)) * cv.height,
      vy: 0.28 + Math.random() * 0.24,
      sway: Math.random() * Math.PI * 2,
      scale: 0.88 + Math.random() * 0.24,
    });
  });

  if (!rafLantern) {
    const loop = (now: number) => {
      if (activeStage.value === "lanterns" && lanternCanvas.value) {
        const c = lanternCanvas.value;
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, c.width, c.height);
          for (const st of skyStars) {
            const a = 0.3 + 0.6 * (0.5 + 0.5 * Math.sin(now * 0.002 + st.ph));
            ctx.fillStyle = `rgba(255, 245, 220, ${a})`;
            ctx.beginPath();
            ctx.arc(st.x * c.width, st.y * c.height, st.r, 0, Math.PI * 2);
            ctx.fill();
          }
          for (const l of lanternObjs) {
            l.y -= l.vy;
            l.sway += 0.015;
            const x = l.x + Math.sin(l.sway) * 14;
            if (l.y < -60) {
              l.y = c.height + 40;
              l.x = 0.15 * c.width + Math.random() * 0.7 * c.width;
            }
            const glow = ctx.createRadialGradient(
              x,
              l.y,
              4,
              x,
              l.y,
              42 * l.scale,
            );
            glow.addColorStop(0, "rgba(251, 191, 36, 0.55)");
            glow.addColorStop(0.5, "rgba(244, 63, 94, 0.18)");
            glow.addColorStop(1, "rgba(244, 63, 94, 0)");
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x, l.y, 42 * l.scale, 0, Math.PI * 2);
            ctx.fill();

            const lw = 24 * l.scale;
            const lh = 32 * l.scale;
            const grad = ctx.createLinearGradient(
              x,
              l.y - lh / 2,
              x,
              l.y + lh / 2,
            );
            grad.addColorStop(0, "#fb7185");
            grad.addColorStop(0.55, "#f59e0b");
            grad.addColorStop(1, "#fef08a");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x - lw / 2, l.y - lh / 2, lw, lh, [9, 9, 4, 4]);
            ctx.fill();

            ctx.font = "600 12px system-ui, sans-serif";
            ctx.fillStyle = "rgba(255, 241, 242, 0.92)";
            ctx.textAlign = "center";
            ctx.fillText(l.text.slice(0, 36), x, l.y + lh / 2 + 16);
          }
        }
      }
      rafLantern = requestAnimationFrame(loop);
    };
    rafLantern = requestAnimationFrame(loop);
  }
}

async function addLanternWish() {
  const text = newLanternText.value.trim();
  if (!text || sendingLantern.value) return;
  sendingLantern.value = true;
  try {
    const { data } = await api.post("/new-year/lanterns", { text });
    if (greeting.value) {
      greeting.value.lanterns = data.lanterns;
    }
    if (draft.value) {
      draft.value.lanterns = JSON.parse(JSON.stringify(data.lanterns));
    }
    const cv = lanternCanvas.value;
    if (cv) {
      lanternObjs.push({
        text,
        x: (0.25 + Math.random() * 0.5) * cv.width,
        y: cv.height - 16,
        vy: 0.35 + Math.random() * 0.2,
        sway: Math.random() * Math.PI * 2,
        scale: 1.05,
      });
    }
    newLanternText.value = "";
  } finally {
    sendingLantern.value = false;
  }
}

// --- 60fps Fireworks Engine ---
interface Rocket {
  x: number;
  y: number;
  tx: number;
  ty: number;
  color: string;
  shape: "ring" | "heart";
  trail: { x: number; y: number }[];
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  twinkle: boolean;
}

const rockets: Rocket[] = [];
const sparks: Spark[] = [];
let lastFwTime = performance.now();
let autoFwAcc = 0;

const fwPalettes: Record<string, string[]> = {
  "gold-rose": ["#fde047", "#f59e0b", "#ff7d9c", "#fb7185", "#ffffff"],
  "romantic-pink": ["#ff7d9c", "#fb7185", "#f472b6", "#fbcfe8", "#fde047"],
  "midnight-violet": ["#c084fc", "#818cf8", "#fde047", "#38bdf8", "#f472b6"],
};

function getPalette() {
  return (
    fwPalettes[greeting.value?.fireworkTheme ?? "gold-rose"] ??
    fwPalettes["gold-rose"]
  );
}

function launchRocket(
  tx?: number,
  ty?: number,
  shape: "ring" | "heart" = "ring",
) {
  const cv = fwCanvas.value;
  if (!cv) return;
  const targetX = tx ?? cv.width * (0.16 + Math.random() * 0.68);
  const targetY = ty ?? cv.height * (0.16 + Math.random() * 0.34);
  const colors = getPalette();
  rockets.push({
    x: targetX + (Math.random() - 0.5) * 80,
    y: cv.height + 10,
    tx: targetX,
    ty: targetY,
    color: colors[Math.floor(Math.random() * colors.length)],
    shape,
    trail: [],
  });
}

function explodeRocket(
  x: number,
  y: number,
  baseColor: string,
  shape: "ring" | "heart",
) {
  const colors = getPalette();
  if (shape === "heart") {
    for (let i = 0; i < 72; i++) {
      const t = (Math.PI * 2 * i) / 72;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = -(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      );
      sparks.push({
        x,
        y,
        vx: hx * 0.24,
        vy: hy * 0.24,
        alpha: 1,
        decay: 0.01 + Math.random() * 0.005,
        size: 2.5,
        color: i % 4 === 0 ? "#fde047" : "#ff7d9c",
        twinkle: true,
      });
    }
    return;
  }
  const count = 64;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
    const speed = 1.4 + Math.random() * 4.8;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      alpha: 1,
      decay: 0.011 + Math.random() * 0.01,
      size: 1.8 + Math.random() * 2.2,
      color:
        Math.random() > 0.3
          ? baseColor
          : colors[Math.floor(Math.random() * colors.length)],
      twinkle: Math.random() > 0.5,
    });
  }
}

function launchSalvo() {
  const cv = fwCanvas.value;
  if (!cv) return;
  [0.2, 0.38, 0.58, 0.78].forEach((rx, idx) => {
    window.setTimeout(
      () =>
        launchRocket(
          cv.width * rx,
          cv.height * (0.2 + Math.random() * 0.2),
          "ring",
        ),
      idx * 190,
    );
  });
}

function launchHeart() {
  const cv = fwCanvas.value;
  if (!cv) return;
  launchRocket(cv.width * 0.5, cv.height * 0.34, "heart");
}

function onFwClick(e: MouseEvent) {
  const cv = fwCanvas.value;
  if (!cv) return;
  const rect = cv.getBoundingClientRect();
  launchRocket(
    e.clientX - rect.left,
    e.clientY - rect.top,
    Math.random() > 0.75 ? "heart" : "ring",
  );
}

function initFwCanvas() {
  const cv = fwCanvas.value;
  if (!cv) return;
  const rect = cv.parentElement?.getBoundingClientRect();
  cv.width = Math.max(300, Math.round(rect?.width ?? 640));
  cv.height = Math.max(440, Math.round(rect?.height ?? 440));
  launchSalvo();

  if (!rafFw) {
    lastFwTime = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(2, (now - lastFwTime) / 16.67);
      lastFwTime = now;
      const c = fwCanvas.value;
      if (activeStage.value === "fireworks" && c) {
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "rgba(10, 6, 20, 0.2)";
          ctx.fillRect(0, 0, c.width, c.height);

          autoFwAcc += dt;
          if (autoFwAcc > 48) {
            autoFwAcc = 0;
            launchRocket(
              undefined,
              undefined,
              Math.random() > 0.8 ? "heart" : "ring",
            );
          }

          for (let i = rockets.length - 1; i >= 0; i--) {
            const r = rockets[i];
            r.trail.push({ x: r.x, y: r.y });
            if (r.trail.length > 8) r.trail.shift();
            const dx = r.tx - r.x;
            const dy = r.ty - r.y;
            r.x += dx * 0.11 * dt;
            r.y += dy * 0.11 * dt;

            for (let t = 0; t < r.trail.length; t++) {
              ctx.fillStyle = r.color;
              ctx.globalAlpha = ((t + 1) / r.trail.length) * 0.7;
              ctx.beginPath();
              ctx.arc(r.trail[t].x, r.trail[t].y, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;

            if (Math.hypot(dx, dy) < 14) {
              explodeRocket(r.tx, r.ty, r.color, r.shape);
              rockets.splice(i, 1);
            }
          }

          for (let i = sparks.length - 1; i >= 0; i--) {
            const s = sparks[i];
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.vy += 0.048 * dt;
            s.vx *= Math.pow(0.982, dt);
            s.vy *= Math.pow(0.982, dt);
            s.alpha -= s.decay * dt;
            if (s.alpha <= 0) {
              sparks.splice(i, 1);
              continue;
            }
            const flicker = s.twinkle ? 0.65 + Math.random() * 0.35 : 1;
            ctx.globalAlpha = Math.max(0, s.alpha * flicker);
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      rafFw = requestAnimationFrame(frame);
    };
    rafFw = requestAnimationFrame(frame);
  }
}

async function sendThankYou() {
  if (sendingThankYou.value) return;
  sendingThankYou.value = true;
  try {
    await api.post("/new-year/thank-you", {});
    thankYouSent.value = true;
    launchHeart();
    launchSalvo();
    window.setTimeout(() => {
      thankYouSent.value = false;
    }, 3200);
  } finally {
    sendingThankYou.value = false;
  }
}

// --- Admin Helpers ---
async function uploadAdminImage(
  event: Event,
  onSuccess: (url: string) => void,
  key: string,
) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  uploadingKey.value = key;
  try {
    const fd = new FormData();
    fd.append("file", file);
    const { data } = await api.post<{ url: string }>("/new-year/upload", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    onSuccess(data.url);
  } catch (err) {
    alert(getApiErrorMessage(err, "Upload ảnh thất bại."));
  } finally {
    uploadingKey.value = "";
    input.value = "";
  }
}

function addAdminWish() {
  if (!draft.value) return;
  draft.value.wishes.push({ icon: "✨", text: "Điều ước mới cho hai đứa" });
}

function addAdminPhoto() {
  if (!draft.value) return;
  draft.value.photos.push({
    id: crypto.randomUUID(),
    imageUrl: "",
    title: "Khoảnh khắc mới",
    caption: "",
    date: new Date().toLocaleDateString("vi-VN"),
  });
}

function addAdminLixi() {
  if (!draft.value || draft.value.luckyEnvelopes.length >= 6) return;
  draft.value.luckyEnvelopes.push({
    id: crypto.randomUUID(),
    label: `Lì Xì #${draft.value.luckyEnvelopes.length + 1}`,
    emoji: "🧧",
    contentType: "both",
    prizeText: "Một món quà bất ngờ từ anh!",
    fortuneText: "Quẻ Đại Cát!",
    imageUrl: "",
  });
}

async function saveAdmin() {
  if (!draft.value || saving.value) return;
  saving.value = true;
  saveMessage.value = "";
  try {
    const payload = {
      ...draft.value,
      unlockAtUtc: draftUnlockLocal.value
        ? new Date(draftUnlockLocal.value).toISOString()
        : null,
    };
    const { data } = await api.put<{
      greeting: NewYearGreeting;
      message: string;
    }>("/new-year", payload);
    greeting.value = data.greeting;
    draft.value = JSON.parse(JSON.stringify(data.greeting)) as NewYearGreeting;
    draftUnlockLocal.value = toDatetimeLocalValue(data.greeting.unlockAtUtc);
    isUnlocked.value =
      !data.greeting.unlockAtUtc ||
      new Date() >= new Date(data.greeting.unlockAtUtc);
    saveMessage.value = "✅ Đã lưu thành công! Nội dung mới đã áp dụng ngay.";
    window.setTimeout(() => (saveMessage.value = ""), 3500);
  } catch (err) {
    saveMessage.value = `❌ ${getApiErrorMessage(err, "Không thể lưu cấu hình.")}`;
  } finally {
    saving.value = false;
  }
}

watch(activeStage, async (stage) => {
  await nextTick();
  if (stage === "wrapped") runWrappedCountUp();
  if (stage === "letter") startTypewriter();
  if (stage === "gallery") {
    photoRenderKey.value++;
    slideProgress.value = 0;
  }
  if (stage === "lanterns") syncLanternCanvas();
  if (stage === "fireworks") initFwCanvas();
});

onMounted(() => {
  fetchData();
  startPetalLoop();
  countdownTimer = window.setInterval(updateCountdown, 1000);
  slideTimer = window.setInterval(() => {
    if (
      activeStage.value === "gallery" &&
      slideAuto.value &&
      (greeting.value?.photos.length ?? 0) > 1
    ) {
      slideProgress.value += 2;
      if (slideProgress.value >= 100) nextPhoto();
    }
  }, 100);
});

onBeforeUnmount(() => {
  if (countdownTimer) clearInterval(countdownTimer);
  if (typeTimer) clearInterval(typeTimer);
  if (slideTimer) clearInterval(slideTimer);
  if (rafPetal) cancelAnimationFrame(rafPetal);
  if (rafLantern) cancelAnimationFrame(rafLantern);
  if (rafFw) cancelAnimationFrame(rafFw);
});
</script>

<template>
  <div class="ny-page">
    <canvas ref="petalCanvas" class="ny-petal-canvas" />

    <div class="ny-inner">
      <!-- Top Navigation Pills -->
      <div class="ny-topbar">
        <div class="ny-step-pills">
          <button
            v-for="st in journeyOrder"
            :key="st"
            class="ny-pill"
            :class="{ active: activeStage === st }"
            :disabled="st !== 'envelope' && !canEnterJourney"
            @click="goStage(st)"
          >
            {{ stageMeta[st].short }}
          </button>
          <button
            v-if="canManage"
            class="ny-pill admin-pill"
            :class="{ active: activeStage === 'admin' }"
            @click="goStage('admin')"
          >
            ⚙️ Admin (tinhger)
          </button>
        </div>

        <button class="ny-pill" @click="petalsEnabled = !petalsEnabled">
          🌸 Hoa rơi: {{ petalsEnabled ? "Bật" : "Tắt" }}
        </button>
      </div>

      <!-- Progress Bar -->
      <div
        v-if="activeStage !== 'admin'"
        style="display: flex; flex-direction: column; gap: 6px"
      >
        <div style="font-size: 12px; font-weight: 700; color: var(--rose-dark)">
          {{ stageMeta[activeStage].label }}
        </div>
        <div class="ny-progress-track">
          <div
            class="ny-progress-fill"
            :style="{ width: `${progressPercent}%` }"
          />
        </div>
      </div>

      <!-- Loading / Error -->
      <div
        v-if="loading"
        class="ny-card"
        style="text-align: center; padding: 48px"
      >
        Đang chuẩn bị không khí năm mới... ✨
      </div>
      <div
        v-else-if="loadError"
        class="ny-card"
        style="text-align: center; color: #be123c"
      >
        {{ loadError }}
      </div>

      <!-- Hidden state for non-admin -->
      <div
        v-else-if="greeting && !greeting.isEnabled && !canManage"
        class="ny-card ny-stage-enter"
        style="text-align: center; padding: 48px 24px"
      >
        <div style="font-size: 46px; margin-bottom: 10px">🧧</div>
        <h2 style="margin: 0 0 8px">
          Món quà năm mới đang được bí mật chuẩn bị...
        </h2>
        <p style="margin: 0; color: var(--muted)">
          Quay lại sau một chút nhé! 💖
        </p>
      </div>

      <!-- Main Stages -->
      <template v-else-if="greeting">
        <!-- STAGE 1: ENVELOPE & COUNTDOWN -->
        <section
          v-if="activeStage === 'envelope'"
          class="ny-stage-enter ny-envelope-center"
        >
          <span class="ny-badge">✨ {{ greeting.subtitle }}</span>
          <h1 class="ny-hero-title">{{ greeting.title }}</h1>

          <div v-if="greeting.unlockAtUtc && !isUnlocked" class="ny-countdown">
            <div class="ny-cd-box">
              <div class="ny-cd-val">{{ cd.days }}</div>
              <div class="ny-cd-lbl">Ngày</div>
            </div>
            <div class="ny-cd-box">
              <div class="ny-cd-val">{{ cd.hours }}</div>
              <div class="ny-cd-lbl">Giờ</div>
            </div>
            <div class="ny-cd-box">
              <div class="ny-cd-val">{{ cd.mins }}</div>
              <div class="ny-cd-lbl">Phút</div>
            </div>
            <div class="ny-cd-box">
              <div class="ny-cd-val" style="color: #d97706">{{ cd.secs }}</div>
              <div class="ny-cd-lbl">Giây</div>
            </div>
          </div>

          <div class="ny-envelope-wrap" :class="{ opened: envelopeOpened }">
            <div class="ny-envelope-body">
              <div class="ny-envelope-flap"><span class="ny-seal">♥</span></div>
              <div class="ny-peek">
                💌 Đang mở hành trình năm mới của hai đứa...
              </div>

              <div
                style="
                  font-size: 11px;
                  letter-spacing: 0.22em;
                  text-transform: uppercase;
                  color: #fde68a;
                  font-weight: 700;
                "
              >
                Thiệp Chúc Xuân {{ greeting.yearLabel }}
              </div>
              <div style="font-size: 22px; font-weight: 900; margin-top: 6px">
                Gửi {{ greeting.receiverDisplayName }} 💖
              </div>
              <div style="font-size: 13px; opacity: 0.9; margin: 4px 0 18px">
                Từ: <strong>{{ greeting.senderDisplayName }}</strong>
              </div>

              <button
                class="ny-btn-gold"
                style="width: 100%; padding: 13px 18px; font-size: 14px"
                :disabled="!canEnterJourney"
                @click="openEnvelope"
              >
                {{
                  canEnterJourney
                    ? "✨ Mở Thiệp & Bắt Đầu ✨"
                    : "⏳ Chờ đến giờ giao thừa để mở"
                }}
              </button>
            </div>
          </div>
        </section>

        <!-- STAGE 2: YEAR WRAPPED -->
        <section
          v-else-if="activeStage === 'wrapped'"
          class="ny-stage-enter"
          style="display: flex; flex-direction: column; gap: 16px"
        >
          <div
            class="ny-card"
            style="display: flex; flex-direction: column; gap: 20px"
          >
            <div style="text-align: center">
              <div class="ny-badge">✨ NHÌN LẠI NĂM QUA</div>
              <h2 style="margin: 10px 0 4px; font-size: 24px; font-weight: 900">
                Một năm thật đáng nhớ của tụi mình
              </h2>
            </div>

            <div class="ny-stats-grid">
              <div class="ny-stat-card">
                <div style="font-size: 28px">💞</div>
                <div class="ny-stat-num">{{ animStats.daysTogether }}</div>
                <div style="font-size: 12px; color: var(--muted)">
                  Ngày bên nhau
                </div>
              </div>
              <div class="ny-stat-card">
                <div style="font-size: 28px">📷</div>
                <div class="ny-stat-num">{{ animStats.momentsCount }}</div>
                <div style="font-size: 12px; color: var(--muted)">
                  Khoảnh khắc đã lưu
                </div>
              </div>
              <div class="ny-stat-card">
                <div style="font-size: 28px">💌</div>
                <div class="ny-stat-num">{{ animStats.interactionsCount }}</div>
                <div style="font-size: 12px; color: var(--muted)">
                  Tương tác yêu thương
                </div>
              </div>
              <div class="ny-stat-card">
                <div style="font-size: 28px">🗺️</div>
                <div class="ny-stat-num">{{ animStats.placesCount }}</div>
                <div style="font-size: 12px; color: var(--muted)">
                  Địa điểm hẹn hò
                </div>
              </div>
            </div>

            <div
              style="
                padding: 16px;
                border-radius: 18px;
                background: linear-gradient(90deg, #fff0f4, #fef3c7);
                border: 1px solid var(--line);
                display: flex;
                align-items: center;
                gap: 12px;
              "
            >
              <span style="font-size: 28px">🏆</span>
              <div>
                <div
                  style="
                    font-size: 12px;
                    font-weight: 700;
                    color: var(--rose-dark);
                  "
                >
                  Kỷ niệm đáng nhớ nhất năm
                </div>
                <div style="font-size: 15px; font-weight: 800">
                  {{ greeting.highlightTitle }}
                </div>
              </div>
            </div>
          </div>

          <div class="ny-nav-footer">
            <button class="ny-btn-ghost" @click="goStage('envelope')">
              ← Phong bì
            </button>
            <button class="ny-btn-primary" @click="goStage('letter')">
              Đọc lời chúc năm mới →
            </button>
          </div>
        </section>

        <!-- STAGE 3: GREETING LETTER -->
        <section
          v-else-if="activeStage === 'letter'"
          class="ny-stage-enter"
          style="display: flex; flex-direction: column; gap: 16px"
        >
          <div
            class="ny-card"
            style="display: flex; flex-direction: column; gap: 18px"
          >
            <div
              style="
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                border-bottom: 1px solid var(--line);
                padding-bottom: 14px;
              "
            >
              <div>
                <div
                  style="
                    font-size: 12px;
                    font-weight: 800;
                    color: var(--rose-dark);
                  "
                >
                  💌 LỜI CHÚC NĂM MỚI
                </div>
                <h2 style="margin: 4px 0 0; font-size: 22px; font-weight: 900">
                  {{ greeting.title }}
                </h2>
              </div>
              <button class="ny-pill" @click="startTypewriter">
                ✨ Chạy lại hiệu ứng chữ
              </button>
            </div>

            <p class="ny-letter-text">{{ typedLetter }}</p>

            <div v-if="greeting.wishes.length">
              <div
                style="
                  font-size: 12px;
                  font-weight: 800;
                  color: var(--rose-dark);
                  margin-bottom: 10px;
                "
              >
                🌸 Điều ước năm mới cho hai đứa
              </div>
              <div class="ny-wishes-grid">
                <div
                  v-for="(w, i) in greeting.wishes"
                  :key="i"
                  class="ny-wish-item"
                >
                  <span style="font-size: 18px">{{ w.icon }}</span>
                  <span>{{ w.text }}</span>
                </div>
              </div>
            </div>

            <div
              style="
                border-top: 1px solid var(--line);
                padding-top: 12px;
                font-size: 13px;
                color: var(--muted);
              "
            >
              Ký tên:
              <strong style="color: var(--rose-dark); font-size: 14px">{{
                greeting.signature
              }}</strong>
            </div>
          </div>

          <div class="ny-nav-footer">
            <button class="ny-btn-ghost" @click="goStage('wrapped')">
              ← Nhìn lại năm qua
            </button>
            <button class="ny-btn-primary" @click="goStage('gallery')">
              Xem album ảnh kỷ niệm →
            </button>
          </div>
        </section>

        <!-- STAGE 4: PHOTO MEMORIES SLIDESHOW -->
        <section
          v-else-if="activeStage === 'gallery'"
          class="ny-stage-enter"
          style="display: flex; flex-direction: column; gap: 16px"
        >
          <div
            class="ny-card"
            style="display: flex; flex-direction: column; gap: 16px"
          >
            <div
              style="
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
              "
            >
              <div>
                <div
                  style="
                    font-size: 12px;
                    font-weight: 800;
                    color: var(--rose-dark);
                  "
                >
                  📸 ALBUM KỶ NIỆM
                </div>
                <h2 style="margin: 2px 0 0; font-size: 20px; font-weight: 900">
                  Những khoảnh khắc đẹp nhất
                </h2>
              </div>
              <div style="display: flex; gap: 8px; align-items: center">
                <button class="ny-pill" @click="slideAuto = !slideAuto">
                  {{ slideAuto ? "⏸ Đang tự chạy" : "▶ Tự chạy" }}
                </button>
                <span v-if="greeting.photos.length" class="ny-badge"
                  >{{ photoIdx + 1 }} / {{ greeting.photos.length }}</span
                >
              </div>
            </div>

            <div v-if="currentPhoto" class="ny-gallery-layout">
              <div class="ny-polaroid">
                <div class="ny-photo-frame">
                  <img
                    v-if="currentPhoto.imageUrl"
                    :key="photoRenderKey"
                    :src="resolveMediaUrl(currentPhoto.imageUrl)"
                    :alt="currentPhoto.title"
                    class="ny-photo-img"
                  />
                  <div
                    v-else
                    style="
                      height: 100%;
                      display: grid;
                      place-items: center;
                      color: var(--rose-dark);
                      font-weight: 700;
                    "
                  >
                    📷 Chưa có ảnh — Admin có thể tải ảnh lên ở tab Admin
                  </div>
                </div>
                <div
                  class="ny-progress-track"
                  style="height: 4px; margin: 10px 0 8px"
                >
                  <div
                    class="ny-progress-fill"
                    :style="{ width: `${slideProgress}%` }"
                  />
                </div>
                <div
                  style="
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                  "
                >
                  <span
                    style="
                      font-size: 12px;
                      font-weight: 700;
                      color: var(--rose-dark);
                    "
                    >📅 {{ currentPhoto.date }}</span
                  >
                  <div style="display: flex; gap: 6px">
                    <button
                      class="ny-btn-ghost"
                      style="padding: 4px 10px"
                      @click="prevPhoto"
                    >
                      ‹
                    </button>
                    <button
                      class="ny-btn-ghost"
                      style="padding: 4px 10px"
                      @click="nextPhoto"
                    >
                      ›
                    </button>
                  </div>
                </div>
              </div>

              <div style="display: flex; flex-direction: column; gap: 12px">
                <div
                  style="
                    padding: 16px;
                    border-radius: 18px;
                    background: #fff8fa;
                    border: 1px solid var(--line);
                  "
                >
                  <div
                    style="
                      font-size: 12px;
                      font-weight: 700;
                      color: var(--rose-dark);
                    "
                  >
                    Ghi chú kỷ niệm
                  </div>
                  <h3 style="margin: 6px 0; font-size: 17px">
                    {{ currentPhoto.title }}
                  </h3>
                  <p
                    style="
                      margin: 0;
                      font-size: 13px;
                      color: var(--muted);
                      line-height: 1.6;
                    "
                  >
                    {{
                      currentPhoto.caption ||
                      "Một khoảnh khắc thật đáng yêu của tụi mình!"
                    }}
                  </p>
                </div>
                <div class="ny-thumbs">
                  <button
                    v-for="(p, idx) in greeting.photos"
                    :key="p.id"
                    class="ny-thumb"
                    :class="{ active: idx === photoIdx }"
                    @click="selectPhoto(idx)"
                  >
                    <img
                      v-if="p.imageUrl"
                      :src="resolveMediaUrl(p.imageUrl)"
                      :alt="p.title"
                    />
                  </button>
                </div>
              </div>
            </div>
            <div
              v-else
              style="text-align: center; padding: 36px; color: var(--muted)"
            >
              Chưa có ảnh trong album năm mới.
            </div>
          </div>

          <div class="ny-nav-footer">
            <button class="ny-btn-ghost" @click="goStage('letter')">
              ← Lời chúc
            </button>
            <button class="ny-btn-gold" @click="goStage('lixi')">
              🎴 Rút lì xì đầu năm →
            </button>
          </div>
        </section>

        <!-- STAGE 5: LUCKY RED ENVELOPES 3D (SUPPORTS IMAGE + TEXT!) -->
        <section
          v-else-if="activeStage === 'lixi'"
          class="ny-stage-enter"
          style="display: flex; flex-direction: column; gap: 16px"
        >
          <div
            class="ny-card"
            style="display: flex; flex-direction: column; gap: 18px"
          >
            <div
              style="
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
              "
            >
              <div>
                <div
                  style="
                    font-size: 12px;
                    font-weight: 800;
                    color: var(--rose-dark);
                  "
                >
                  🎴 RÚT LÌ XÌ & QUẺ ĐẦU NĂM
                </div>
                <h2 style="margin: 2px 0 0; font-size: 20px; font-weight: 900">
                  Chạm để mở bao lì xì từ {{ greeting.senderDisplayName }}
                </h2>
              </div>
              <button class="ny-pill" @click="resetLixi">
                🔄 Xáo lại bao lì xì
              </button>
            </div>

            <div class="ny-lixi-grid">
              <div
                v-for="(item, idx) in greeting.luckyEnvelopes"
                :key="item.id"
                class="ny-flip-scene"
              >
                <div
                  class="ny-flip-card"
                  :class="{ flipped: flippedLixiIndex === idx }"
                  @click="openLixi(idx)"
                >
                  <!-- Front -->
                  <div class="ny-flip-face ny-flip-front">
                    <div
                      style="
                        width: 58px;
                        height: 58px;
                        border-radius: 50%;
                        background: rgba(253, 224, 71, 0.2);
                        border: 2px solid rgba(253, 224, 71, 0.8);
                        display: grid;
                        place-items: center;
                        font-size: 30px;
                        margin-bottom: 12px;
                      "
                    >
                      {{ item.emoji || "🧧" }}
                    </div>
                    <div
                      style="
                        font-size: 11px;
                        letter-spacing: 0.16em;
                        text-transform: uppercase;
                        color: #fde68a;
                        font-weight: 700;
                      "
                    >
                      Bao Lì Xì #{{ idx + 1 }}
                    </div>
                    <div
                      style="font-size: 17px; font-weight: 900; margin-top: 4px"
                    >
                      {{ item.label }}
                    </div>
                    <div
                      style="
                        margin-top: 14px;
                        font-size: 11px;
                        padding: 5px 12px;
                        border-radius: 999px;
                        background: rgba(255, 255, 255, 0.16);
                      "
                    >
                      Chạm để mở ✨
                    </div>
                  </div>

                  <!-- Back: Supports Image, Text, or Both with Pop-in Animation -->
                  <div class="ny-flip-face ny-flip-back">
                    <img
                      v-if="
                        (item.contentType === 'image' ||
                          item.contentType === 'both') &&
                        item.imageUrl
                      "
                      :src="resolveMediaUrl(item.imageUrl)"
                      :alt="item.label"
                      class="ny-lixi-reveal-img"
                      @click.stop="openLixiLightbox(item)"
                    />
                    <div
                      v-else-if="item.contentType === 'image'"
                      style="font-size: 36px"
                    >
                      🎁
                    </div>

                    <template
                      v-if="
                        item.contentType === 'text' ||
                        item.contentType === 'both'
                      "
                    >
                      <div
                        style="
                          font-size: 11px;
                          font-weight: 800;
                          color: var(--rose-dark);
                          text-transform: uppercase;
                        "
                      >
                        {{ item.label }}
                      </div>
                      <div
                        style="
                          font-size: 14px;
                          font-weight: 900;
                          line-height: 1.4;
                        "
                      >
                        {{ item.prizeText }}
                      </div>
                      <div
                        v-if="item.fortuneText"
                        style="font-size: 12px; color: var(--muted)"
                      >
                        {{ item.fortuneText }}
                      </div>
                    </template>

                    <button
                      v-if="
                        item.imageUrl &&
                        (item.contentType === 'image' ||
                          item.contentType === 'both')
                      "
                      class="ny-pill"
                      style="
                        margin-top: 2px;
                        font-size: 11px;
                        padding: 4px 10px;
                      "
                      @click.stop="openLixiLightbox(item)"
                    >
                      🔍 Phóng to ảnh
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="ny-nav-footer">
            <button class="ny-btn-ghost" @click="goStage('gallery')">
              ← Album ảnh
            </button>
            <button class="ny-btn-primary" @click="goStage('lanterns')">
              🏮 Thả đèn trời điều ước →
            </button>
          </div>
        </section>

        <!-- STAGE 6: SKY LANTERNS -->
        <section
          v-else-if="activeStage === 'lanterns'"
          class="ny-stage-enter"
          style="display: flex; flex-direction: column; gap: 14px"
        >
          <div class="ny-night-stage ny-lantern-bg">
            <canvas ref="lanternCanvas" class="ny-stage-canvas" />

            <div
              class="ny-stage-overlay"
              style="
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-wrap: wrap;
                gap: 8px;
              "
            >
              <div>
                <div
                  style="
                    font-size: 11px;
                    font-weight: 800;
                    letter-spacing: 0.16em;
                    color: #fde047;
                  "
                >
                  🏮 THẢ ĐÈN TRỜI ĐIỀU ƯỚC
                </div>
                <div style="font-size: 18px; font-weight: 900; color: #fff">
                  Gửi điều ước năm mới lên bầu trời đêm
                </div>
              </div>
              <span
                class="ny-pill"
                style="
                  background: rgba(255, 255, 255, 0.14);
                  color: #fde68a;
                  border-color: rgba(255, 255, 255, 0.2);
                "
              >
                {{ greeting.lanterns.length }} đèn trời
              </span>
            </div>

            <div
              class="ny-stage-overlay"
              style="
                background: linear-gradient(
                  to top,
                  rgba(0, 0, 0, 0.75),
                  transparent
                );
              "
            >
              <form
                style="
                  display: flex;
                  gap: 8px;
                  flex-wrap: wrap;
                  max-width: 620px;
                  margin: 0 auto;
                "
                @submit.prevent="addLanternWish"
              >
                <input
                  v-model="newLanternText"
                  type="text"
                  maxlength="120"
                  placeholder="Viết điều ước của em cho năm mới..."
                  class="ny-input"
                  style="
                    flex: 1;
                    min-width: 220px;
                    background: rgba(255, 255, 255, 0.15);
                    color: #fff;
                    border-color: rgba(255, 255, 255, 0.25);
                  "
                />
                <button
                  type="submit"
                  class="ny-btn-gold"
                  :disabled="sendingLantern || !newLanternText.trim()"
                >
                  🏮 {{ sendingLantern ? "Đang thả..." : "Thả đèn lên trời" }}
                </button>
              </form>
            </div>
          </div>

          <div class="ny-nav-footer">
            <button class="ny-btn-ghost" @click="goStage('lixi')">
              ← Rút lì xì
            </button>
            <button class="ny-btn-gold" @click="goStage('fireworks')">
              🎆 Màn cuối: Bắn pháo hoa →
            </button>
          </div>
        </section>

        <!-- STAGE 7: INTERACTIVE 60FPS FIREWORKS -->
        <section
          v-else-if="activeStage === 'fireworks'"
          class="ny-stage-enter"
          style="display: flex; flex-direction: column; gap: 14px"
        >
          <div class="ny-night-stage ny-fw-bg">
            <canvas
              ref="fwCanvas"
              class="ny-stage-canvas"
              style="cursor: crosshair"
              @click="onFwClick"
            />

            <div
              class="ny-stage-overlay"
              style="
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-wrap: wrap;
                gap: 8px;
                pointer-events: none;
              "
            >
              <span
                class="ny-pill"
                style="
                  background: rgba(0, 0, 0, 0.45);
                  color: #fbcfe8;
                  border-color: rgba(255, 255, 255, 0.16);
                "
              >
                ✨ Chạm bầu trời để bắn pháo hoa!
              </span>
              <div style="display: flex; gap: 8px; pointer-events: auto">
                <button
                  class="ny-btn-gold"
                  style="padding: 7px 14px; font-size: 12px"
                  @click="launchSalvo"
                >
                  🎆 Bắn loạt lớn
                </button>
                <button
                  class="ny-btn-primary"
                  style="padding: 7px 14px; font-size: 12px"
                  @click="launchHeart"
                >
                  💖 Pháo trái tim
                </button>
              </div>
            </div>

            <div
              class="ny-stage-overlay"
              style="
                text-align: center;
                pointer-events: none;
                user-select: none;
              "
            >
              <div
                style="
                  font-size: 12px;
                  letter-spacing: 0.28em;
                  text-transform: uppercase;
                  color: #fde047;
                  font-weight: 800;
                "
              >
                Happy New Year {{ greeting.yearLabel }}
              </div>
              <div
                style="
                  font-size: clamp(24px, 4vw, 38px);
                  font-weight: 900;
                  color: #fff;
                  text-shadow: 0 4px 24px rgba(242, 95, 130, 0.85);
                  margin-top: 4px;
                "
              >
                {{ greeting.title }}
              </div>
              <p
                style="
                  color: rgba(255, 228, 236, 0.92);
                  max-width: 480px;
                  margin: 8px auto 0;
                  font-size: 14px;
                "
              >
                {{ greeting.fireworkSubline }}
              </p>
            </div>

            <div
              class="ny-stage-overlay"
              style="
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-wrap: wrap;
                gap: 10px;
                background: linear-gradient(
                  to top,
                  rgba(0, 0, 0, 0.75),
                  transparent
                );
              "
            >
              <button
                class="ny-pill"
                style="
                  background: rgba(255, 255, 255, 0.14);
                  color: #fff;
                  border-color: rgba(255, 255, 255, 0.2);
                "
                @click="goStage('lanterns')"
              >
                ← Thả đèn trời
              </button>
              <button
                class="ny-btn-primary"
                :disabled="sendingThankYou"
                @click="sendThankYou"
              >
                {{
                  thankYouSent
                    ? "💖 Đã gửi lời iu đến ${greeting.senderDisplayName}!"
                    : `❤️ Gửi lời iu đến ${greeting.senderDisplayName}`
                }}
              </button>
            </div>
          </div>
        </section>

        <!-- STAGE 8: ADMIN PANEL (tinhger) -->
        <section
          v-else-if="activeStage === 'admin' && canManage && draft"
          class="ny-stage-enter ny-card"
          style="display: flex; flex-direction: column; gap: 18px"
        >
          <div
            style="
              display: flex;
              flex-wrap: wrap;
              justify-content: space-between;
              align-items: center;
              gap: 12px;
              border-bottom: 1px solid var(--line);
              padding-bottom: 14px;
            "
          >
            <div>
              <div
                style="
                  font-size: 12px;
                  font-weight: 800;
                  color: var(--rose-dark);
                "
              >
                👑 QUẢN TRỊ NĂM MỚI — ADMIN (tinhger)
              </div>
              <h2 style="margin: 2px 0 0; font-size: 20px; font-weight: 900">
                Tùy chỉnh nội dung, ảnh, bao lì xì & pháo hoa
              </h2>
            </div>
            <div style="display: flex; gap: 8px">
              <button class="ny-btn-ghost" @click="goStage('envelope')">
                👁️ Xem thử
              </button>
              <button
                class="ny-btn-primary"
                :disabled="saving"
                @click="saveAdmin"
              >
                {{ saving ? "Đang lưu..." : "💾 Lưu cấu hình" }}
              </button>
            </div>
          </div>

          <div
            v-if="saveMessage"
            style="
              padding: 10px 14px;
              border-radius: 14px;
              background: #ecfdf5;
              border: 1px solid #a7f3d0;
              color: #065f46;
              font-size: 13px;
              font-weight: 700;
            "
          >
            {{ saveMessage }}
          </div>

          <div class="ny-admin-grid">
            <!-- Left: General + Letter + Wishes -->
            <div class="ny-admin-box">
              <div
                style="
                  font-weight: 800;
                  color: var(--rose-dark);
                  font-size: 14px;
                "
              >
                1. Thông tin chung & Lời chúc
              </div>

              <div
                style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px"
              >
                <label class="ny-field">
                  Năm hiển thị
                  <input v-model="draft.yearLabel" class="ny-input" />
                </label>
                <label class="ny-field">
                  Trạng thái hiển thị
                  <select v-model="draft.isEnabled" class="ny-select">
                    <option :value="true">Đang bật cho cả hai</option>
                    <option :value="false">Tạm ẩn (Chỉ Admin thấy)</option>
                  </select>
                </label>
              </div>

              <label class="ny-field">
                Tiêu đề năm mới
                <input v-model="draft.title" class="ny-input" />
              </label>

              <label class="ny-field">
                Dòng phụ mở đầu
                <input v-model="draft.subtitle" class="ny-input" />
              </label>

              <div
                style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px"
              >
                <label class="ny-field">
                  Tên người gửi
                  <input v-model="draft.senderDisplayName" class="ny-input" />
                </label>
                <label class="ny-field">
                  Tên người nhận
                  <input v-model="draft.receiverDisplayName" class="ny-input" />
                </label>
              </div>

              <label class="ny-field">
                Giờ mở khóa (để trống = mở ngay)
                <input
                  v-model="draftUnlockLocal"
                  type="datetime-local"
                  class="ny-input"
                />
              </label>

              <label class="ny-field">
                Kỷ niệm nổi bật nhất năm (Màn 2)
                <input v-model="draft.highlightTitle" class="ny-input" />
              </label>

              <label class="ny-field">
                Nội dung lá thư chúc năm mới (Màn 3)
                <textarea
                  v-model="draft.letterBody"
                  rows="4"
                  class="ny-textarea"
                />
              </label>

              <label class="ny-field">
                Chữ ký cuối thư
                <input v-model="draft.signature" class="ny-input" />
              </label>

              <div
                style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px"
              >
                <label class="ny-field">
                  Màu pháo hoa (Màn 7)
                  <select v-model="draft.fireworkTheme" class="ny-select">
                    <option value="gold-rose">Vàng Kim & Hồng Rose</option>
                    <option value="romantic-pink">Hồng Phấn & Trái Tim</option>
                    <option value="midnight-violet">Tím Sao Đêm & Vàng</option>
                  </select>
                </label>
                <label class="ny-field">
                  Câu chúc dưới pháo hoa
                  <input v-model="draft.fireworkSubline" class="ny-input" />
                </label>
              </div>

              <div
                style="
                  display: flex;
                  justify-content: space-between;
                  align-items: center;
                  margin-top: 4px;
                "
              >
                <span
                  style="
                    font-size: 13px;
                    font-weight: 800;
                    color: var(--rose-dark);
                  "
                  >Điều ước (Màn 3)</span
                >
                <button class="ny-pill" @click="addAdminWish">
                  + Thêm điều ước
                </button>
              </div>
              <div
                v-for="(w, idx) in draft.wishes"
                :key="idx"
                style="display: flex; gap: 6px"
              >
                <input
                  v-model="w.icon"
                  class="ny-input"
                  style="width: 54px; text-align: center"
                />
                <input v-model="w.text" class="ny-input" style="flex: 1" />
                <button
                  class="ny-btn-ghost"
                  style="padding: 6px 10px"
                  @click="draft.wishes.splice(idx, 1)"
                >
                  ✕
                </button>
              </div>
            </div>

            <!-- Right: Album Photos + Lucky Envelopes (Image / Text / Both) -->
            <div class="ny-admin-box">
              <div
                style="
                  display: flex;
                  justify-content: space-between;
                  align-items: center;
                "
              >
                <span
                  style="
                    font-weight: 800;
                    color: var(--rose-dark);
                    font-size: 14px;
                  "
                  >2. Album ảnh kỷ niệm (Màn 4)</span
                >
                <button class="ny-pill" @click="addAdminPhoto">
                  + Thêm ảnh
                </button>
              </div>

              <div
                style="
                  display: flex;
                  flex-direction: column;
                  gap: 10px;
                  max-height: 290px;
                  overflow-y: auto;
                "
              >
                <div
                  v-for="(p, idx) in draft.photos"
                  :key="p.id"
                  class="ny-sub-item"
                >
                  <div style="display: flex; gap: 8px; align-items: center">
                    <img
                      v-if="p.imageUrl"
                      :src="resolveMediaUrl(p.imageUrl)"
                      style="
                        width: 56px;
                        height: 42px;
                        object-fit: cover;
                        border-radius: 8px;
                        border: 1px solid var(--line);
                      "
                    />
                    <input
                      v-model="p.title"
                      placeholder="Tiêu đề ảnh"
                      class="ny-input"
                      style="flex: 1"
                    />
                    <button
                      class="ny-btn-ghost"
                      style="padding: 6px 10px"
                      @click="draft.photos.splice(idx, 1)"
                    >
                      Xóa
                    </button>
                  </div>
                  <div
                    style="
                      display: grid;
                      grid-template-columns: 1fr 120px;
                      gap: 6px;
                    "
                  >
                    <input
                      v-model="p.caption"
                      placeholder="Chú thích kỷ niệm"
                      class="ny-input"
                    />
                    <input
                      v-model="p.date"
                      placeholder="dd/MM/yyyy"
                      class="ny-input"
                    />
                  </div>
                  <div style="display: flex; gap: 6px; align-items: center">
                    <input
                      v-model="p.imageUrl"
                      placeholder="URL ảnh hoặc tải ảnh lên..."
                      class="ny-input"
                      style="flex: 1"
                    />
                    <label class="ny-pill" style="cursor: pointer">
                      {{
                        uploadingKey === `photo-${idx}`
                          ? "Đang tải..."
                          : "📤 Tải ảnh"
                      }}
                      <input
                        type="file"
                        accept="image/*"
                        style="display: none"
                        @change="
                          uploadAdminImage(
                            $event,
                            (url) => (p.imageUrl = url),
                            `photo-${idx}`,
                          )
                        "
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div
                style="
                  display: flex;
                  justify-content: space-between;
                  align-items: center;
                  border-top: 1px solid var(--line);
                  padding-top: 12px;
                "
              >
                <span
                  style="
                    font-weight: 800;
                    color: var(--rose-dark);
                    font-size: 14px;
                  "
                  >3. Bao Lì Xì 3D — Ảnh / Nội dung (Màn 5)</span
                >
                <button class="ny-pill" @click="addAdminLixi">
                  + Thêm bao
                </button>
              </div>

              <div
                style="
                  display: flex;
                  flex-direction: column;
                  gap: 10px;
                  max-height: 360px;
                  overflow-y: auto;
                "
              >
                <div
                  v-for="(lx, idx) in draft.luckyEnvelopes"
                  :key="lx.id"
                  class="ny-sub-item"
                >
                  <div style="display: flex; gap: 6px; align-items: center">
                    <input
                      v-model="lx.emoji"
                      class="ny-input"
                      style="width: 52px; text-align: center"
                    />
                    <input
                      v-model="lx.label"
                      placeholder="Tên bao lì xì"
                      class="ny-input"
                      style="flex: 1"
                    />
                    <select
                      v-model="lx.contentType"
                      class="ny-select"
                      style="width: 125px"
                    >
                      <option value="both">Ảnh + Chữ</option>
                      <option value="image">Chỉ Ảnh</option>
                      <option value="text">Chỉ Chữ</option>
                    </select>
                    <button
                      v-if="draft.luckyEnvelopes.length > 1"
                      class="ny-btn-ghost"
                      style="padding: 6px 10px"
                      @click="draft.luckyEnvelopes.splice(idx, 1)"
                    >
                      ✕
                    </button>
                  </div>

                  <template v-if="lx.contentType !== 'image'">
                    <input
                      v-model="lx.prizeText"
                      placeholder="Nội dung quà / lời nhắn khi mở bao..."
                      class="ny-input"
                    />
                    <input
                      v-model="lx.fortuneText"
                      placeholder="Lời quẻ đầu năm (tuỳ chọn)"
                      class="ny-input"
                    />
                  </template>

                  <div
                    v-if="lx.contentType !== 'text'"
                    style="display: flex; gap: 6px; align-items: center"
                  >
                    <img
                      v-if="lx.imageUrl"
                      :src="resolveMediaUrl(lx.imageUrl)"
                      style="
                        width: 44px;
                        height: 44px;
                        object-fit: cover;
                        border-radius: 8px;
                        border: 1px solid var(--line);
                      "
                    />
                    <input
                      v-model="lx.imageUrl"
                      placeholder="URL ảnh quà / QR lì xì..."
                      class="ny-input"
                      style="flex: 1"
                    />
                    <label class="ny-pill" style="cursor: pointer">
                      {{
                        uploadingKey === `lixi-${idx}`
                          ? "Đang tải..."
                          : "📤 Tải ảnh"
                      }}
                      <input
                        type="file"
                        accept="image/*"
                        style="display: none"
                        @change="
                          uploadAdminImage(
                            $event,
                            (url) => (lx.imageUrl = url),
                            `lixi-${idx}`,
                          )
                        "
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>

    <!-- Lightbox modal for zooming Lucky Envelope Image -->
    <div v-if="lightboxImage" class="ny-lightbox" @click="lightboxImage = null">
      <div class="ny-lightbox-card" @click.stop>
        <img :src="lightboxImage.url" :alt="lightboxImage.title" />
        <h3 style="margin: 12px 0 4px; color: var(--rose-dark)">
          {{ lightboxImage.title }}
        </h3>
        <p
          v-if="lightboxImage.subtitle"
          style="margin: 0 0 12px; font-size: 13px; color: var(--muted)"
        >
          {{ lightboxImage.subtitle }}
        </p>
        <button class="ny-btn-primary" @click="lightboxImage = null">
          Đóng
        </button>
      </div>
    </div>
  </div>
</template>
