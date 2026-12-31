<script setup lang="ts">
import * as THREE from "three";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Chibi3DCharacter } from "../three/Chibi3DCharacter";
import { createBallTexture } from "../three/textures";
import type {
  AccessoryType,
  BallConfig,
  BallStyle,
  HairStyleType,
  PlayerConfig,
} from "../types";

const props = defineProps<{
  open: boolean;
  mode?: 'room' | 'ball';
  saving?: boolean;
  error?: string;
  p1: PlayerConfig;
  p2: PlayerConfig;
  ball: BallConfig;
  p1DefaultAvatar?: string | null;
  p2DefaultAvatar?: string | null;
}>();

const emit = defineEmits<{
  (e: "save"): void;
  (e: "close"): void;
  (e: "update:p1", value: PlayerConfig): void;
  (e: "update:p2", value: PlayerConfig): void;
  (e: "update:ball", value: BallConfig): void;
}>();

type TabKey = "p1" | "p2" | "ball";
const activeTab = ref<TabKey>(props.mode === "ball" ? "ball" : "p1");
const previewCanvas = ref<HTMLCanvasElement | null>(null);

const outfits = [
  { id: "casual", name: "Dạo phố", icon: "🧥", color: "#d68473" },
  { id: "sport", name: "Thể thao", icon: "👕", color: "#dc6584" },
  { id: "denim", name: "Denim", icon: "👖", color: "#6588a8" },
  { id: "garden", name: "Làm vườn", icon: "🌿", color: "#8a9d60" },
] as const;
const jerseyPalette = [
  { label: "Hồng dâu", value: "#f25f82" },
  { label: "Xanh trời", value: "#5aa9e6" },
  { label: "Tím mộng mơ", value: "#9d79ec" },
  { label: "Xanh mint", value: "#4bc38d" },
  { label: "Cam đào", value: "#ff8c69" },
  { label: "Vàng nắng", value: "#f4b942" },
];

const hairStyles: { label: string; value: HairStyleType }[] = [
  { label: "👦 Tóc ngắn", value: "short" },
  { label: "👩 Tóc bob", value: "bob" },
  { label: "👧 Buộc cao", value: "ponytail" },
  { label: "✨ Không tóc", value: "none" },
];

const accessories: { label: string; value: AccessoryType }[] = [
  { label: "Không", value: "none" },
  { label: "🐰 Tai thỏ", value: "bunny" },
  { label: "🐱 Tai mèo", value: "cat" },
  { label: "👑 Vương miện", value: "crown" },
  { label: "💖 Băng đô tim", value: "heart" },
];

const ballStyles: { label: string; value: BallStyle }[] = [
  { label: "⚽ Bóng Love 3D", value: "classic" },
  { label: "😄 Mặt toàn phần", value: "face-full" },
  { label: "🥅 Mặt + Ngũ giác", value: "face-soccer" },
];

const currentPlayer = computed(() => (activeTab.value === "p1" ? props.p1 : props.p2));

function updatePlayer(patch: Partial<PlayerConfig>) {
  if (activeTab.value === "p1") {
    emit("update:p1", { ...props.p1, ...patch });
  } else if (activeTab.value === "p2") {
    emit("update:p2", { ...props.p2, ...patch });
  }
}

function updatePlayerCrop(patch: Partial<PlayerConfig["crop"]>) {
  const cur = currentPlayer.value;
  updatePlayer({ crop: { ...cur.crop, ...patch } });
}

function updateBall(patch: Partial<BallConfig>) {
  emit("update:ball", { ...props.ball, ...patch });
}

function updateBallCrop(patch: Partial<BallConfig["crop"]>) {
  emit("update:ball", { ...props.ball, crop: { ...props.ball.crop, ...patch } });
}

function handleFileUpload(event: Event, target: TabKey) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const result = typeof reader.result === "string" ? reader.result : null;
    if (!result) return;

    if (target === "ball") {
      emit("update:ball", {
        ...props.ball,
        imageUrl: result,
        style: props.ball.style === "classic" ? "face-soccer" : props.ball.style,
        crop: { zoom: 1.45, offsetX: 0, offsetY: 0 },
      });
    } else if (target === "p1") {
      emit("update:p1", {
        ...props.p1,
        imageUrl: result,
        crop: { zoom: 1.45, offsetX: 0, offsetY: 0 },
      });
    } else {
      emit("update:p2", {
        ...props.p2,
        imageUrl: result,
        crop: { zoom: 1.45, offsetX: 0, offsetY: 0 },
      });
    }
    input.value = "";
  };
  reader.readAsDataURL(file);
}

function pickBallImage(url: string | null | undefined) {
  if (!url) return;
  emit("update:ball", {
    ...props.ball,
    imageUrl: url,
    style: props.ball.style === "classic" ? "face-soccer" : props.ball.style,
    crop: { zoom: 1.45, offsetX: 0, offsetY: 0 },
  });
}

// --- 3D Preview Engine trong Modal ---
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let previewChar: Chibi3DCharacter | null = null;
let previewBall: THREE.Mesh | null = null;
let previewBallMat: THREE.MeshStandardMaterial | null = null;
let previewRaf = 0;
let dragYaw = 0;
let isDragging = false;
let lastPointerX = 0;

function init3DPreview() {
  const canvas = previewCanvas.value;
  if (!canvas || renderer) return;

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(220, 220, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#fff0f5");

  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
  camera.position.set(0, 1.15, 3.35);
  camera.lookAt(0, 0.92, 0);

  const hemi = new THREE.HemisphereLight("#ffffff", "#ffb8cb", 1.25);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight("#fffaf0", 1.35);
  dir.position.set(2.5, 4, 3.5);
  scene.add(dir);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.8, 0.08, 28),
    new THREE.MeshStandardMaterial({ color: "#ffd5e2", roughness: 0.6 }),
  );
  pedestal.position.y = -0.04;
  scene.add(pedestal);

  previewChar = new Chibi3DCharacter(props.mode === "room" ? "resident" : "shooter");
  scene.add(previewChar.root);

  previewBallMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35 });
  previewBall = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 26), previewBallMat);
  previewBall.position.set(0, 0.85, 0);
  previewBall.rotation.y = -Math.PI / 2;
  scene.add(previewBall);

  syncPreviewAssets();

  const animate = (now: number) => {
    const t = now / 1000;
    if (renderer && scene && camera && previewChar && previewBall) {
      const isBall = activeTab.value === "ball";
      previewChar.root.visible = !isBall;
      previewBall.visible = isBall;

      if (!isBall) {
        previewChar.root.rotation.y = dragYaw + Math.sin(t * 1.1) * 0.18;
        previewChar.updatePose("idle", 0, t);
      } else {
        previewBall.rotation.y = -Math.PI / 2 + dragYaw + t * 0.8;
      }
      renderer.render(scene, camera);
    }
    previewRaf = requestAnimationFrame(animate);
  };
  previewRaf = requestAnimationFrame(animate);
}

async function syncPreviewAssets() {
  if (!previewChar || !previewBallMat) return;
  if (activeTab.value === "ball") {
    const tex = await createBallTexture(props.ball);
    if (previewBallMat.map) previewBallMat.map.dispose();
    previewBallMat.map = tex;
    previewBallMat.needsUpdate = true;
  } else {
    await previewChar.applyConfig(currentPlayer.value);
  }
}

function dispose3DPreview() {
  cancelAnimationFrame(previewRaf);
  previewChar?.dispose();
  if (previewBallMat?.map) previewBallMat.map.dispose();
  renderer?.dispose();
  renderer = null;
  scene = null;
  camera = null;
  previewChar = null;
  previewBall = null;
  previewBallMat = null;
}

function onPointerDown(e: PointerEvent) {
  isDragging = true;
  lastPointerX = e.clientX;
}
function onPointerMove(e: PointerEvent) {
  if (!isDragging) return;
  const dx = e.clientX - lastPointerX;
  lastPointerX = e.clientX;
  dragYaw += dx * 0.015;
}
function onPointerUp() {
  isDragging = false;
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      dragYaw = 0;
      await nextTick();
      init3DPreview();
      syncPreviewAssets();
    } else {
      dispose3DPreview();
    }
  },
);

watch(
  () => [activeTab.value, props.p1, props.p2, props.ball],
  () => {
    if (props.open) syncPreviewAssets();
  },
  { deep: true },
);

onMounted(() => {
  if (props.open) init3DPreview();
});

onBeforeUnmount(() => {
  dispose3DPreview();
});
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="penalty-modal-backdrop" @click.self="emit('close')">
      <div class="penalty-modal-card" :class="{ wardrobe: mode === 'room' }">
        <div class="penalty-modal-head">
          <div>
            <p class="eyebrow">{{ mode === "room" ? "Ngoại hình dùng chung" : "Tùy chỉnh Penalty" }}</p>
            <h3>{{ mode === "room" ? "Phòng thay đồ của hai bạn" : "Tùy chỉnh trái bóng" }}</h3>
          </div>
          <button type="button" class="icon-btn" aria-label="Đóng" @click="emit('close')">✕</button>
        </div>

        <div v-if="mode !== 'ball'" class="custom-tabs">
          <button
            type="button"
            class="custom-tab"
            :class="{ active: activeTab === 'p1' }"
            @click="activeTab = 'p1'"
          >
            🧑 {{ p1.name || "Người 1" }}
          </button>
          <button
            type="button"
            class="custom-tab"
            :class="{ active: activeTab === 'p2' }"
            @click="activeTab = 'p2'"
          >
            🧤 {{ p2.name || "Người 2" }}
          </button>
          <button
            type="button"
            class="custom-tab"
            v-if="mode !== 'room'" :class="{ active: activeTab === 'ball' }"
            @click="activeTab = 'ball'"
          >
            ⚽ Trái bóng
          </button>
        </div>

        <div class="penalty-modal-scroll">
          <div class="custom-body">
            <div class="preview-box">
              <canvas
                ref="previewCanvas"
                width="220"
                height="220"
                class="preview-canvas"
                @pointerdown="onPointerDown"
                @pointermove="onPointerMove"
                @pointerup="onPointerUp"
                @pointerleave="onPointerUp"
              />
              <p class="preview-hint">
                Kéo trái/phải để xoay 3D 360° ✨
              </p>
            </div>

            <div v-if="activeTab !== 'ball'" class="custom-controls">
              <section v-if="mode === 'room'" class="outfit-section">
                <h4>Chọn trang phục</h4>
                <div class="outfits">
                  <button v-for="outfit in outfits" :key="outfit.id" type="button"
                    :aria-pressed="(currentPlayer.outfit ?? 'casual') === outfit.id"
                    :style="{ '--outfit-color': outfit.color }"
                    @click="updatePlayer({ outfit: outfit.id, jerseyColor: outfit.color })">
                    <span aria-hidden="true">{{ outfit.icon }}</span>{{ outfit.name }}
                  </button>
                </div>
              </section>
              <label class="field-group">
                <span>Tên hiển thị</span>
                <input
                  type="text"
                  class="penalty-input"
                  maxlength="24"
                  :value="currentPlayer.name"
                  @input="updatePlayer({ name: ($event.target as HTMLInputElement).value })"
                />
              </label>

              <div class="field-group">
                <span>Chọn Avatar / Ảnh khuôn mặt</span>
                <div class="avatar-picker-grid">
                  <button
                    v-if="p1DefaultAvatar"
                    type="button"
                    class="avatar-choice"
                    :class="{ selected: currentPlayer.imageUrl === p1DefaultAvatar }"
                    @click="updatePlayer({ imageUrl: p1DefaultAvatar, crop: { zoom: 1.45, offsetX: 0, offsetY: 0 } })"
                  >
                    <img :src="p1DefaultAvatar" alt="Avatar của bạn" />
                    <span>Của bạn</span>
                  </button>

                  <button
                    v-if="p2DefaultAvatar"
                    type="button"
                    class="avatar-choice"
                    :class="{ selected: currentPlayer.imageUrl === p2DefaultAvatar }"
                    @click="updatePlayer({ imageUrl: p2DefaultAvatar, crop: { zoom: 1.45, offsetX: 0, offsetY: 0 } })"
                  >
                    <img :src="p2DefaultAvatar" alt="Avatar người ấy" />
                    <span>Người ấy</span>
                  </button>

                  <button
                    type="button"
                    class="avatar-choice"
                    :class="{ selected: !currentPlayer.imageUrl }"
                    @click="updatePlayer({ imageUrl: null })"
                  >
                    <div class="avatar-emoji-thumb">😊</div>
                    <span>Chibi 3D</span>
                  </button>

                  <label class="avatar-choice upload-tile">
                    <div class="avatar-emoji-thumb">📷</div>
                    <span>Tải ảnh</span>
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      @change="handleFileUpload($event, activeTab)"
                    />
                  </label>
                </div>
              </div>

              <div v-if="currentPlayer.imageUrl" class="crop-sliders">
                <label>
                  <span>Phóng to sát mặt ({{ currentPlayer.crop.zoom.toFixed(2) }}x)</span>
                  <input
                    type="range"
                    min="1"
                    max="2.8"
                    step="0.05"
                    :value="currentPlayer.crop.zoom"
                    @input="updatePlayerCrop({ zoom: Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>
                <label>
                  <span>Chỉnh trái / phải</span>
                  <input
                    type="range"
                    min="-40"
                    max="40"
                    step="1"
                    :value="currentPlayer.crop.offsetX"
                    @input="updatePlayerCrop({ offsetX: Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>
                <label>
                  <span>Chỉnh lên / xuống</span>
                  <input
                    type="range"
                    min="-40"
                    max="40"
                    step="1"
                    :value="currentPlayer.crop.offsetY"
                    @input="updatePlayerCrop({ offsetY: Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>
              </div>

              <div class="field-group">
                <span>Kiểu tóc 3D</span>
                <div class="chip-row">
                  <button
                    v-for="hs in hairStyles"
                    :key="hs.value"
                    type="button"
                    class="option-chip"
                    :class="{ active: (currentPlayer.hairStyle ?? 'short') === hs.value }"
                    @click="updatePlayer({ hairStyle: hs.value })"
                  >
                    {{ hs.label }}
                  </button>
                </div>
              </div>

              <div class="field-group">
                <span>Màu áo đấu 3D</span>
                <div class="color-dots">
                  <button
                    v-for="c in jerseyPalette"
                    :key="c.value"
                    type="button"
                    class="color-dot"
                    :style="{ background: c.value }"
                    :class="{ selected: currentPlayer.jerseyColor === c.value }"
                    :title="c.label"
                    @click="updatePlayer({ jerseyColor: c.value })"
                  />
                </div>
              </div>

              <div class="field-group">
                <span>Phụ kiện 3D dễ thương</span>
                <div class="chip-row">
                  <button
                    v-for="acc in accessories"
                    :key="acc.value"
                    type="button"
                    class="option-chip"
                    :class="{ active: currentPlayer.accessory === acc.value }"
                    @click="updatePlayer({ accessory: acc.value })"
                  >
                    {{ acc.label }}
                  </button>
                </div>
              </div>
            </div>

            <div v-else class="custom-controls">
              <div class="field-group">
                <span>Kiểu trái bóng 3D</span>
                <div class="chip-row">
                  <button
                    v-for="st in ballStyles"
                    :key="st.value"
                    type="button"
                    class="option-chip"
                    :class="{ active: ball.style === st.value }"
                    @click="updateBall({ style: st.value })"
                  >
                    {{ st.label }}
                  </button>
                </div>
              </div>

              <div class="field-group">
                <span>Chọn ảnh mặt cho trái bóng 3D</span>
                <div class="avatar-picker-grid">
                  <button
                    v-if="p1.imageUrl"
                    type="button"
                    class="avatar-choice"
                    :class="{ selected: ball.imageUrl === p1.imageUrl && ball.style !== 'classic' }"
                    @click="pickBallImage(p1.imageUrl)"
                  >
                    <img :src="p1.imageUrl" :alt="p1.name" />
                    <span>{{ p1.name }}</span>
                  </button>

                  <button
                    v-if="p2.imageUrl"
                    type="button"
                    class="avatar-choice"
                    :class="{ selected: ball.imageUrl === p2.imageUrl && ball.style !== 'classic' }"
                    @click="pickBallImage(p2.imageUrl)"
                  >
                    <img :src="p2.imageUrl" :alt="p2.name" />
                    <span>{{ p2.name }}</span>
                  </button>

                  <button
                    type="button"
                    class="avatar-choice"
                    :class="{ selected: ball.style === 'classic' }"
                    @click="updateBall({ style: 'classic' })"
                  >
                    <div class="avatar-emoji-thumb">⚽</div>
                    <span>Bóng Love</span>
                  </button>

                  <label class="avatar-choice upload-tile">
                    <div class="avatar-emoji-thumb">📷</div>
                    <span>Tải ảnh</span>
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      @change="handleFileUpload($event, 'ball')"
                    />
                  </label>
                </div>
              </div>

              <div v-if="ball.imageUrl && ball.style !== 'classic'" class="crop-sliders">
                <label>
                  <span>Phóng to sát mặt ({{ ball.crop.zoom.toFixed(2) }}x)</span>
                  <input
                    type="range"
                    min="1"
                    max="2.8"
                    step="0.05"
                    :value="ball.crop.zoom"
                    @input="updateBallCrop({ zoom: Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>
                <label>
                  <span>Chỉnh trái / phải</span>
                  <input
                    type="range"
                    min="-40"
                    max="40"
                    step="1"
                    :value="ball.crop.offsetX"
                    @input="updateBallCrop({ offsetX: Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>
                <label>
                  <span>Chỉnh lên / xuống</span>
                  <input
                    type="range"
                    min="-40"
                    max="40"
                    step="1"
                    :value="ball.crop.offsetY"
                    @input="updateBallCrop({ offsetY: Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        <p v-if="error" role="alert">{{ error }}</p>
        <div class="penalty-modal-foot">
          <button type="button" class="primary-rose-btn" :disabled="saving" @click="mode === 'room' ? emit('save') : emit('close')">
            {{ mode === "room" ? (saving ? "Đang lưu…" : "Lưu ngoại hình") : "Xong" }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.wardrobe { width: min(940px, 96vw); background: #fffaf3; border: 1px solid #eedbcc; }
.wardrobe .preview-box { background: radial-gradient(ellipse at 50% 30%, #fffaf0, #eed9d9); border-radius: 24px; }
.wardrobe .custom-tab { flex: 1; }
.outfit-section { background: #fff; border: 1px solid #f0e1d5; border-radius: 18px; padding: 14px; margin-bottom: 12px; }
.outfit-section h4 { margin: 0 0 12px; }
.outfits { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 8px; }
.outfits button { text-align: left; padding: 10px; border-radius: 12px; color: #432f36; background: #fff8f1; border: 1px solid #ead9cf; font: inherit; cursor: pointer; }
.outfits button[aria-pressed="true"] { border-color: #a15269; box-shadow: inset 0 0 0 1px #a15269; }
.outfits span { display: inline-grid; place-items: center; background: var(--outfit-color); width: 2em; height: 2em; border-radius: 50%; margin-right: .45em; }

.penalty-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(56, 47, 59, 0.5);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 16px;
}

.penalty-modal-card {
  width: 100%;
  max-width: 740px;
  max-height: 90vh;
  background: #ffffff;
  border-radius: 28px;
  border: 1px solid var(--line);
  box-shadow: 0 28px 60px rgba(56, 47, 59, 0.25);
  padding: 22px 24px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow: hidden;
}

.penalty-modal-scroll {
  overflow-y: auto;
  padding-right: 4px;
  flex: 1 1 auto;
}

.penalty-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}

.penalty-modal-head h3 {
  margin: 0;
  font-size: 21px;
  color: var(--ink);
}

.custom-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  background: var(--rose-pale);
  padding: 5px;
  border-radius: 16px;
  flex-shrink: 0;
}

.custom-tab {
  border: 0;
  background: transparent;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 700;
  color: var(--muted);
  transition: 0.18s ease;
}

.custom-tab.active {
  background: #ffffff;
  color: var(--rose-dark);
  box-shadow: 0 4px 12px rgba(242, 95, 130, 0.14);
}

.custom-body {
  display: grid;
  grid-template-columns: 230px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.preview-box {
  display: grid;
  gap: 8px;
  justify-items: center;
  padding: 12px;
  border-radius: 22px;
  background: #fff8fa;
  border: 1px solid var(--line);
  position: sticky;
  top: 0;
}

.preview-canvas {
  border-radius: 16px;
  width: 100%;
  height: auto;
  cursor: grab;
  touch-action: none;
}

.preview-canvas:active {
  cursor: grabbing;
}

.preview-hint {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
  text-align: center;
}

.custom-controls {
  display: grid;
  gap: 14px;
}

.field-group {
  display: grid;
  gap: 7px;
}

.field-group > span {
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
}

.penalty-input {
  width: 100%;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #fffbfc;
  color: var(--ink);
  font-size: 14px;
}

.penalty-input:focus {
  outline: none;
  border-color: var(--rose);
}

.avatar-picker-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.avatar-choice {
  display: grid;
  justify-items: center;
  gap: 5px;
  padding: 7px 9px;
  border-radius: 16px;
  border: 1.5px solid var(--line);
  background: #fffbfc;
  cursor: pointer;
  min-width: 70px;
  transition: 0.15s ease;
}

.avatar-choice:hover {
  border-color: #f6a6ba;
  background: #fff3f6;
}

.avatar-choice.selected {
  border-color: var(--rose);
  background: #ffe8ee;
  box-shadow: 0 4px 12px rgba(242, 95, 130, 0.18);
}

.avatar-choice img,
.avatar-emoji-thumb {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid #ffffff;
  box-shadow: 0 2px 8px rgba(56, 47, 59, 0.12);
}

.avatar-emoji-thumb {
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, #ffe3ea, #fff5f8);
  font-size: 20px;
}

.avatar-choice span {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink);
  max-width: 66px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.crop-sliders {
  display: grid;
  gap: 8px;
  padding: 12px;
  border-radius: 16px;
  background: #fff7f9;
  border: 1px solid var(--line);
}

.crop-sliders label {
  display: grid;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}

.crop-sliders input[type="range"] {
  accent-color: var(--rose);
  width: 100%;
}

.color-dots {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.color-dot {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 3px solid #ffffff;
  box-shadow: 0 0 0 1.5px var(--line);
  transition: transform 0.15s ease;
}

.color-dot.selected {
  transform: scale(1.15);
  box-shadow: 0 0 0 2.5px var(--rose-dark);
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.option-chip {
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--ink);
  padding: 7px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.option-chip.active {
  background: #ffe3ea;
  border-color: var(--rose);
  color: var(--rose-dark);
}

.penalty-modal-foot {
  display: flex;
  justify-content: flex-end;
  padding-top: 10px;
  border-top: 1px solid var(--line);
  flex-shrink: 0;
}

.primary-rose-btn {
  border: 0;
  padding: 11px 22px;
  border-radius: 14px;
  color: white;
  font-size: 14px;
  font-weight: 700;
  background: linear-gradient(135deg, #ff7a9b, #e8446c);
  box-shadow: 0 10px 24px rgba(232, 68, 108, 0.28);
}

@media (max-width: 680px) {
  .custom-body {
    grid-template-columns: 1fr;
  }

  .preview-box {
    position: static;
    max-width: 240px;
    margin: 0 auto;
  }
}
</style>
