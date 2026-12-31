<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import api from "../../services/api";
import { resolveMediaUrl } from "../../utils/media";
import { getApiErrorMessage } from "../../types/api";
import type { NewYearGreeting, NewYearLuckyEnvelope, NewYearPayload, NewYearStats } from "../new-year/types";
import "../new-year/styles.css";

interface HolidayThemeConfig {
  badge: string;
  envelopeTitle: string;
  openBtn: string;
  letterHeading: string;
  wishesHeading: string;
  galleryHeading: string;
  giftHeading: string;
  giftSubheading: string;
  giftFrontLabel: string;
  finaleHeading: string;
  bgGradient: string;
  envelopeGradient: string;
  accent: string;
  particleMode: "hearts" | "snow" | "lantern-glow" | "confetti";
}

const holidayThemes: Record<string, HolidayThemeConfig> = {
  valentine: {
    badge: "💘 Happy Valentine's Day 14/02",
    envelopeTitle: "Thư Tình Valentine",
    openBtn: "💖 Mở Thư Tình & Bắt Đầu 💖",
    letterHeading: "💌 LỜI YÊU THƯƠNG VALENTINE",
    wishesHeading: "🌹 Điều anh muốn nhắn nhủ em",
    galleryHeading: "📸 KHOẢNH KHẮC NGỌT NGÀO CỦA HAI ĐỨA",
    giftHeading: "🎁 MỞ HỘP QUÀ BÍ MẬT VALENTINE",
    giftSubheading: "Chạm vào hộp quà để mở điều bất ngờ từ",
    giftFrontLabel: "Hộp Quà Tình Yêu",
    finaleHeading: "💖 Mưa Trái Tim & Lời Cảm Ơn",
    bgGradient:
      "radial-gradient(circle at top right, rgba(255, 182, 205, 0.72) 0%, transparent 45%), radial-gradient(circle at bottom left, rgba(255, 224, 235, 0.85) 0%, transparent 45%), #fff7fa",
    envelopeGradient: "linear-gradient(150deg, #f43f5e 0%, #db2777 55%, #9d174d 100%)",
    accent: "#db2777",
    particleMode: "hearts",
  },
  christmas: {
    badge: "🎄 Merry Christmas — Đêm Noel Ấm Áp",
    envelopeTitle: "Thiệp Giáng Sinh",
    openBtn: "❄️ Mở Thiệp Giáng Sinh ❄️",
    letterHeading: "🎄 LỜI CHÚC GIÁNG SINH AN LÀNH",
    wishesHeading: "✨ Điều ước dưới cây thông Noel",
    galleryHeading: "📸 KỶ NIỆM MÙA ĐÔNG ẤM ÁP",
    giftHeading: "🎁 MỞ QUÀ GIÁNG SINH DƯỚI CÂY THÔNG",
    giftSubheading: "Ông già Noel gửi hộp quà bí mật từ",
    giftFrontLabel: "Hộp Quà Noel",
    finaleHeading: "❄️ Đêm Tuyết Rơi & Lời Chúc An Lành",
    bgGradient:
      "radial-gradient(circle at top right, rgba(186, 230, 253, 0.7) 0%, transparent 45%), radial-gradient(circle at bottom left, rgba(254, 205, 211, 0.65) 0%, transparent 45%), #f8fbff",
    envelopeGradient: "linear-gradient(150deg, #dc2626 0%, #b91c1c 55%, #166534 100%)",
    accent: "#b91c1c",
    particleMode: "snow",
  },
  "mid-autumn": {
    badge: "🏮 Tết Trung Thu — Đêm Trăng Rằm",
    envelopeTitle: "Thiệp Trung Thu",
    openBtn: "🌕 Mở Thiệp Trăng Rằm 🌕",
    letterHeading: "🏮 LỜI CHÚC TRUNG THU ĐOÀN VIÊN",
    wishesHeading: "🌕 Điều ước dưới ánh trăng rằm",
    galleryHeading: "📸 NHỮNG KHOẢNH KHẮC DỊU DÀNG",
    giftHeading: "🥮 MỞ HỘP QUÀ TRUNG THU",
    giftSubheading: "Chạm để mở bánh & quà bất ngờ từ",
    giftFrontLabel: "Hộp Quà Trăng Rằm",
    finaleHeading: "🏮 Đêm Đèn Lồng & Trăng Rằm",
    bgGradient:
      "radial-gradient(circle at top right, rgba(254, 240, 138, 0.75) 0%, transparent 45%), radial-gradient(circle at bottom left, rgba(253, 186, 116, 0.55) 0%, transparent 45%), #fffdf5",
    envelopeGradient: "linear-gradient(150deg, #d97706 0%, #b45309 55%, #7c2d12 100%)",
    accent: "#b45309",
    particleMode: "lantern-glow",
  },
  anniversary: {
    badge: "🎂 Happy Anniversary — Kỷ Niệm Yêu Nhau",
    envelopeTitle: "Thiệp Kỷ Niệm",
    openBtn: "🎉 Mở Thiệp Kỷ Niệm 🎉",
    letterHeading: "💐 LỜI NHẮN NGÀY KỶ NIỆM",
    wishesHeading: "💍 Lời hứa cho chặng đường tiếp theo",
    galleryHeading: "📸 HÀNH TRÌNH YÊU THƯƠNG CỦA TỤI MÌNH",
    giftHeading: "🎁 MỞ QUÀ KỶ NIỆM ĐẶC BIỆT",
    giftSubheading: "Chạm để mở món quà kỷ niệm từ",
    giftFrontLabel: "Quà Kỷ Niệm",
    finaleHeading: "🎉 Chúc Mừng Ngày Đặc Biệt Của Hai Đứa",
    bgGradient:
      "radial-gradient(circle at top right, rgba(233, 213, 255, 0.75) 0%, transparent 45%), radial-gradient(circle at bottom left, rgba(255, 228, 230, 0.8) 0%, transparent 45%), #fdf9ff",
    envelopeGradient: "linear-gradient(150deg, #ec4899 0%, #a855f7 55%, #6d28d9 100%)",
    accent: "#9333ea",
    particleMode: "confetti",
  },
};

type StepKey = "cover" | "letter" | "gallery" | "gifts" | "finale";
const steps: { key: StepKey; label: string }[] = [
  { key: "cover", label: "1. Mở thiệp" },
  { key: "letter", label: "2. Lời chúc" },
  { key: "gallery", label: "3. Kỷ niệm" },
  { key: "gifts", label: "4. Mở quà 3D" },
  { key: "finale", label: "5. Chúc mừng" },
];

const route = useRoute();
const eventType = computed(() => String(route.params.type || "valentine").toLowerCase());
const theme = computed(() => holidayThemes[eventType.value] ?? holidayThemes.valentine);

const loading = ref(true);
const error = ref("");
const canManage = ref(false);
const greeting = ref<NewYearGreeting | null>(null);
const stats = ref<NewYearStats>({ daysTogether: 1, momentsCount: 0, interactionsCount: 0, placesCount: 0 });

const activeStep = ref<StepKey>("cover");
const envelopeOpened = ref(false);
const photoIdx = ref(0);
const flippedIdx = ref<number | null>(null);
const lightboxImage = ref<{ url: string; title: string; subtitle: string } | null>(null);
const thankYouSent = ref(false);
const ambientCanvas = ref<HTMLCanvasElement | null>(null);
let rafId = 0;

const currentPhoto = computed(() => {
  const list = greeting.value?.photos ?? [];
  if (!list.length) return null;
  return list[photoIdx.value % list.length];
});

async function loadData() {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get<NewYearPayload>("/new-year");
    greeting.value = data.greeting;
    canManage.value = data.canManage;
    stats.value = data.stats;
  } catch (err) {
    error.value = getApiErrorMessage(err, "Không thể tải dữ liệu dịp lễ.");
  } finally {
    loading.value = false;
  }
}

function openCover() {
  envelopeOpened.value = true;
  window.setTimeout(() => {
    envelopeOpened.value = false;
    activeStep.value = "letter";
  }, 680);
}

function openGiftLightbox(item: NewYearLuckyEnvelope) {
  if (!item.imageUrl) return;
  lightboxImage.value = {
    url: resolveMediaUrl(item.imageUrl),
    title: item.label,
    subtitle: item.prizeText || item.fortuneText || "",
  };
}

async function sendThankYou() {
  await api.post("/new-year/thank-you", {
    message: `Vừa xem xong thiệp ${theme.value.envelopeTitle} và gửi một trái tim thật to! 💖`,
  });
  thankYouSent.value = true;
  window.setTimeout(() => (thankYouSent.value = false), 3000);
}

// 60fps Holiday Ambient Particles
const particles = Array.from({ length: 34 }, () => ({
  x: Math.random(),
  y: Math.random(),
  size: 5 + Math.random() * 8,
  vy: 0.0008 + Math.random() * 0.0014,
  vx: (Math.random() - 0.5) * 0.0006,
  rot: Math.random() * Math.PI * 2,
  vrot: (Math.random() - 0.5) * 0.03,
  hue: ["#f43f5e", "#f59e0b", "#a855f7", "#38bdf8", "#ec4899"][Math.floor(Math.random() * 5)],
}));

function startParticles() {
  const draw = () => {
    const cv = ambientCanvas.value;
    if (cv) {
      const rect = cv.parentElement?.getBoundingClientRect();
      if (rect && (cv.width !== Math.round(rect.width) || cv.height !== Math.round(rect.height))) {
        cv.width = Math.max(300, Math.round(rect.width));
        cv.height = Math.max(360, Math.round(rect.height));
      }
      const ctx = cv.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, cv.width, cv.height);
        const mode = theme.value.particleMode;
        for (const p of particles) {
          p.y += mode === "lantern-glow" ? -p.vy * 0.7 : p.vy;
          p.x += p.vx + Math.sin(p.y * 7) * 0.0003;
          p.rot += p.vrot;
          if (p.y > 1.06) { p.y = -0.05; p.x = Math.random(); }
          if (p.y < -0.06) { p.y = 1.05; p.x = Math.random(); }

          const px = p.x * cv.width;
          const py = p.y * cv.height;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(p.rot);

          if (mode === "snow") {
            ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
            ctx.fill();
          } else if (mode === "hearts") {
            ctx.fillStyle = "rgba(244, 63, 94, 0.28)";
            ctx.font = `${Math.round(p.size + 6)}px system-ui`;
            ctx.fillText("♥", -p.size / 2, p.size / 2);
          } else if (mode === "lantern-glow") {
            const g = ctx.createRadialGradient(0, 0, 1, 0, 0, p.size * 1.4);
            g.addColorStop(0, "rgba(251, 191, 36, 0.55)");
            g.addColorStop(1, "rgba(251, 191, 36, 0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 1.4, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = p.hue;
            ctx.globalAlpha = 0.35;
            ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.55);
          }
          ctx.restore();
        }
      }
    }
    rafId = requestAnimationFrame(draw);
  };
  rafId = requestAnimationFrame(draw);
}

watch(eventType, () => {
  activeStep.value = "cover";
  flippedIdx.value = null;
});

onMounted(() => {
  loadData();
  startParticles();
});

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId);
});
</script>

<template>
  <div class="ny-page" :style="{ background: theme.bgGradient }">
    <canvas ref="ambientCanvas" class="ny-petal-canvas" />

    <div class="ny-inner">
      <div class="ny-topbar">
        <div class="ny-step-pills">
          <button
            v-for="s in steps"
            :key="s.key"
            class="ny-pill"
            :class="{ active: activeStep === s.key }"
            @click="activeStep = s.key"
          >
            {{ s.label }}
          </button>
        </div>

        <div v-if="canManage" style="display: flex; gap: 6px; flex-wrap: wrap;">
          <RouterLink to="/new-year" class="ny-pill admin-pill">✏️ Sửa nội dung &amp; ảnh</RouterLink>
          <RouterLink to="/settings/event-menu" class="ny-pill">⚙️ Đổi dịp lễ</RouterLink>
        </div>
      </div>

      <div v-if="loading" class="ny-card" style="text-align: center; padding: 48px;">Đang chuẩn bị thiệp dịp lễ... ✨</div>
      <div v-else-if="error" class="ny-card" style="text-align: center; color: #be123c;">{{ error }}</div>

      <template v-else-if="greeting">
        <!-- 1. COVER -->
        <section v-if="activeStep === 'cover'" class="ny-stage-enter ny-envelope-center">
          <span class="ny-badge">{{ theme.badge }}</span>
          <h1 class="ny-hero-title">{{ greeting.title }}</h1>
          <p style="margin: 0; color: var(--muted); font-size: 14px;">{{ greeting.subtitle }}</p>

          <div class="ny-envelope-wrap" :class="{ opened: envelopeOpened }">
            <div class="ny-envelope-body" :style="{ background: theme.envelopeGradient }">
              <div class="ny-envelope-flap" :style="{ background: theme.envelopeGradient }">
                <span class="ny-seal">♥</span>
              </div>
              <div class="ny-peek">💌 Đang mở {{ theme.envelopeTitle }}...</div>

              <div style="font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; color: #fde68a; font-weight: 700;">
                {{ theme.envelopeTitle }}
              </div>
              <div style="font-size: 22px; font-weight: 900; margin-top: 6px;">
                Gửi {{ greeting.receiverDisplayName }} 💖
              </div>
              <div style="font-size: 13px; opacity: 0.9; margin: 4px 0 18px;">
                Từ: <strong>{{ greeting.senderDisplayName }}</strong>
              </div>
              <button class="ny-btn-gold" style="width: 100%; padding: 13px 18px;" @click="openCover">
                {{ theme.openBtn }}
              </button>
            </div>
          </div>
        </section>

        <!-- 2. LETTER -->
        <section v-else-if="activeStep === 'letter'" class="ny-stage-enter" style="display: flex; flex-direction: column; gap: 16px;">
          <div class="ny-card" style="display: flex; flex-direction: column; gap: 16px;">
            <div style="border-bottom: 1px solid var(--line); padding-bottom: 12px;">
              <div style="font-size: 12px; font-weight: 800;" :style="{ color: theme.accent }">{{ theme.letterHeading }}</div>
              <h2 style="margin: 4px 0 0; font-size: 22px; font-weight: 900;">{{ greeting.title }}</h2>
            </div>

            <p class="ny-letter-text">{{ greeting.letterBody }}</p>

            <div v-if="greeting.wishes.length">
              <div style="font-size: 12px; font-weight: 800; margin-bottom: 10px;" :style="{ color: theme.accent }">
                {{ theme.wishesHeading }}
              </div>
              <div class="ny-wishes-grid">
                <div v-for="(w, idx) in greeting.wishes" :key="idx" class="ny-wish-item">
                  <span style="font-size: 18px;">{{ w.icon }}</span>
                  <span>{{ w.text }}</span>
                </div>
              </div>
            </div>

            <div style="border-top: 1px solid var(--line); padding-top: 12px; font-size: 13px; color: var(--muted);">
              Ký tên: <strong :style="{ color: theme.accent }">{{ greeting.signature }}</strong>
            </div>
          </div>

          <div class="ny-nav-footer">
            <button class="ny-btn-ghost" @click="activeStep = 'cover'">← Mở lại thiệp</button>
            <button class="ny-btn-primary" @click="activeStep = 'gallery'">Xem ảnh kỷ niệm →</button>
          </div>
        </section>

        <!-- 3. GALLERY -->
        <section v-else-if="activeStep === 'gallery'" class="ny-stage-enter" style="display: flex; flex-direction: column; gap: 16px;">
          <div class="ny-card" style="display: flex; flex-direction: column; gap: 16px;">
            <div>
              <div style="font-size: 12px; font-weight: 800;" :style="{ color: theme.accent }">{{ theme.galleryHeading }}</div>
              <h2 style="margin: 2px 0 0; font-size: 20px; font-weight: 900;">{{ stats.daysTogether }} ngày bên nhau</h2>
            </div>

            <div v-if="currentPhoto" class="ny-gallery-layout">
              <div class="ny-polaroid">
                <div class="ny-photo-frame">
                  <img v-if="currentPhoto.imageUrl" :src="resolveMediaUrl(currentPhoto.imageUrl)" :alt="currentPhoto.title" class="ny-photo-img" />
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px;">
                  <span style="font-size: 12px; font-weight: 700;" :style="{ color: theme.accent }">📅 {{ currentPhoto.date }}</span>
                  <div style="display: flex; gap: 6px;">
                    <button class="ny-btn-ghost" style="padding: 4px 10px;" @click="photoIdx = (photoIdx - 1 + greeting.photos.length) % greeting.photos.length">‹</button>
                    <button class="ny-btn-ghost" style="padding: 4px 10px;" @click="photoIdx = (photoIdx + 1) % greeting.photos.length">›</button>
                  </div>
                </div>
              </div>

              <div style="display: flex; flex-direction: column; gap: 12px;">
                <div style="padding: 16px; border-radius: 18px; background: #fff8fa; border: 1px solid var(--line);">
                  <h3 style="margin: 0 0 6px; font-size: 17px;">{{ currentPhoto.title }}</h3>
                  <p style="margin: 0; font-size: 13px; color: var(--muted); line-height: 1.6;">{{ currentPhoto.caption }}</p>
                </div>
                <div class="ny-thumbs">
                  <button v-for="(p, idx) in greeting.photos" :key="p.id" class="ny-thumb" :class="{ active: idx === photoIdx }" @click="photoIdx = idx">
                    <img v-if="p.imageUrl" :src="resolveMediaUrl(p.imageUrl)" :alt="p.title" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="ny-nav-footer">
            <button class="ny-btn-ghost" @click="activeStep = 'letter'">← Lời chúc</button>
            <button class="ny-btn-gold" @click="activeStep = 'gifts'">🎁 Mở hộp quà bí mật →</button>
          </div>
        </section>

        <!-- 4. MYSTERY 3D GIFTS -->
        <section v-else-if="activeStep === 'gifts'" class="ny-stage-enter" style="display: flex; flex-direction: column; gap: 16px;">
          <div class="ny-card" style="display: flex; flex-direction: column; gap: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
              <div>
                <div style="font-size: 12px; font-weight: 800;" :style="{ color: theme.accent }">{{ theme.giftHeading }}</div>
                <h2 style="margin: 2px 0 0; font-size: 20px; font-weight: 900;">
                  {{ theme.giftSubheading }} {{ greeting.senderDisplayName }}
                </h2>
              </div>
              <button class="ny-pill" @click="flippedIdx = null">🔄 Đóng hộp quà</button>
            </div>

            <div class="ny-lixi-grid">
              <div v-for="(item, idx) in greeting.luckyEnvelopes" :key="item.id" class="ny-flip-scene">
                <div class="ny-flip-card" :class="{ flipped: flippedIdx === idx }" @click="flippedIdx = idx">
                  <div class="ny-flip-face ny-flip-front" :style="{ background: theme.envelopeGradient }">
                    <div style="font-size: 38px; margin-bottom: 10px;">{{ item.emoji || "🎁" }}</div>
                    <div style="font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #fde68a; font-weight: 700;">
                      {{ theme.giftFrontLabel }} #{{ idx + 1 }}
                    </div>
                    <div style="font-size: 17px; font-weight: 900; margin-top: 4px;">{{ item.label }}</div>
                  </div>
                  <div class="ny-flip-face ny-flip-back">
                    <img
                      v-if="(item.contentType === 'image' || item.contentType === 'both') && item.imageUrl"
                      :src="resolveMediaUrl(item.imageUrl)"
                      :alt="item.label"
                      class="ny-lixi-reveal-img"
                      @click.stop="openGiftLightbox(item)"
                    />
                    <template v-if="item.contentType === 'text' || item.contentType === 'both'">
                      <div style="font-size: 14px; font-weight: 900;">{{ item.prizeText }}</div>
                      <div v-if="item.fortuneText" style="font-size: 12px; color: var(--muted);">{{ item.fortuneText }}</div>
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="ny-nav-footer">
            <button class="ny-btn-ghost" @click="activeStep = 'gallery'">← Kỷ niệm</button>
            <button class="ny-btn-primary" @click="activeStep = 'finale'">Màn chúc mừng cuối →</button>
          </div>
        </section>

        <!-- 5. FINALE -->
        <section v-else-if="activeStep === 'finale'" class="ny-stage-enter ny-card" style="text-align: center; padding: 40px 24px; display: flex; flex-direction: column; align-items: center; gap: 14px;">
          <span class="ny-badge">{{ theme.badge }}</span>
          <h2 style="margin: 0; font-size: 28px; font-weight: 900;">{{ theme.finaleHeading }}</h2>
          <p style="margin: 0; max-width: 520px; color: var(--muted); line-height: 1.7;">
            {{ greeting.fireworkSubline }}
          </p>
          <div style="display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-top: 8px;">
            <button class="ny-btn-ghost" @click="activeStep = 'gifts'">← Xem lại hộp quà</button>
            <button class="ny-btn-primary" @click="sendThankYou">
              {{ thankYouSent ? "💖 Đã gửi tim cảm ơn!" : `❤️ Gửi tim cảm ơn đến ${greeting.senderDisplayName}` }}
            </button>
          </div>
        </section>
      </template>
    </div>

    <div v-if="lightboxImage" class="ny-lightbox" @click="lightboxImage = null">
      <div class="ny-lightbox-card" @click.stop>
        <img :src="lightboxImage.url" :alt="lightboxImage.title" />
        <h3 style="margin: 12px 0 4px;" :style="{ color: theme.accent }">{{ lightboxImage.title }}</h3>
        <p v-if="lightboxImage.subtitle" style="margin: 0 0 12px; font-size: 13px; color: var(--muted);">{{ lightboxImage.subtitle }}</p>
        <button class="ny-btn-primary" @click="lightboxImage = null">Đóng</button>
      </div>
    </div>
  </div>
</template>
