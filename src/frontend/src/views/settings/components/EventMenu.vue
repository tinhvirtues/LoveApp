<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useLoveStore } from "../../../stores/love";
import { getApiErrorMessage } from "../../../types/api";

type EventTypeKey = "new-year" | "valentine" | "christmas" | "mid-autumn" | "anniversary";

interface EventPreset {
  type: EventTypeKey;
  icon: string;
  label: string;
  title: string;
  desc: string;
}

const presets: EventPreset[] = [
  {
    type: "new-year",
    icon: "🧧",
    label: "Năm mới",
    title: "Năm mới / Tết",
    desc: "Giao diện Năm mới hiện tại (phong bì 3D, nhìn lại năm qua, lì xì, đèn trời, pháo hoa).",
  },
  {
    type: "valentine",
    icon: "💘",
    label: "Valentine",
    title: "Valentine 14/02",
    desc: "Giao diện Lễ Tình Nhân lãng mạn với mưa trái tim 60fps, thư tình, album & hộp quà bí mật.",
  },
  {
    type: "mid-autumn",
    icon: "🏮",
    label: "Trung thu",
    title: "Tết Trung Thu",
    desc: "Giao diện đêm trăng rằm ấm áp, thả đèn lồng điều ước, album kỷ niệm & hộp quà.",
  },
  {
    type: "christmas",
    icon: "🎄",
    label: "Giáng sinh",
    title: "Giáng sinh (Noel)",
    desc: "Giao diện đêm Noel với tuyết rơi 60fps, thiệp chúc Giáng sinh & mở hộp quà dưới cây thông.",
  },
  {
    type: "anniversary",
    icon: "🎂",
    label: "Kỷ niệm",
    title: "Kỷ niệm / Sinh nhật",
    desc: "Giao diện kỷ niệm ngày yêu hoặc sinh nhật với bộ đếm ngày, album kỷ niệm & pháo hoa.",
  },
];

const love = useLoveStore();
const menuEnabled = ref(true);
const menuLabel = ref("Năm mới");
const menuIcon = ref("🧧");
const eventType = ref<EventTypeKey>("new-year");

const loading = ref(true);
const saving = ref(false);
const message = ref("");
const error = ref("");

const canManage = computed(() => love.eventMenu.canManage);
const loadError = computed(() => love.eventMenu.error);
const previewRoute = computed(() =>
  eventType.value === "new-year" ? "/new-year" : `/event/${eventType.value}`,
);

async function reload() {
  loading.value = true;
  await love.loadEventMenu();
  menuEnabled.value = love.eventMenu.menuEnabled;
  menuLabel.value = love.eventMenu.menuLabel;
  menuIcon.value = love.eventMenu.menuIcon;
  eventType.value = love.eventMenu.eventType;
  loading.value = false;
}

onMounted(reload);

function pickPreset(preset: EventPreset) {
  eventType.value = preset.type;
  menuLabel.value = preset.label;
  menuIcon.value = preset.icon;
}

async function save(revertOnFail?: boolean) {
  if (!canManage.value || saving.value) return;
  saving.value = true;
  message.value = "";
  error.value = "";
  try {
    await love.updateEventMenu({
      menuEnabled: menuEnabled.value,
      menuLabel: menuLabel.value.trim() || "Năm mới",
      menuIcon: menuIcon.value.trim() || "🧧",
      eventType: eventType.value,
    });
    message.value = menuEnabled.value
      ? "✅ Đã bật và lưu cấu hình menu sự kiện! Sidebar đã cập nhật ngay."
      : "✅ Đã ẩn menu sự kiện khỏi Sidebar.";
  } catch (err: any) {
    if (revertOnFail) {
      menuEnabled.value = !menuEnabled.value;
    }
    const status = err?.response?.status;
    const baseMsg = getApiErrorMessage(err, "Không thể lưu cấu hình menu sự kiện.");
    error.value = status ? `${baseMsg} (HTTP ${status})` : baseMsg;
  } finally {
    saving.value = false;
  }
}

function onToggleMenuEnabled() {
  save(true);
}
</script>

<template>
  <div class="page settings-subpage">
    <div style="margin-bottom: 14px;">
      <RouterLink to="/settings" class="back-link">← Quay lại Cài đặt</RouterLink>
    </div>

    <section class="page-title">
      <p class="eyebrow">Tùy biến theo từng dịp lễ ✨</p>
      <h1>Menu Sự kiện &amp; Dịp lễ</h1>
      <p>Bật/tắt menu đặc biệt trên thanh điều hướng và đổi tên, icon, giao diện theo từng dịp lễ trong năm.</p>
    </section>

    <div v-if="loading" class="settings-card">Đang tải cấu hình...</div>

    <div v-else-if="loadError" class="settings-card" style="display: flex; flex-direction: column; gap: 12px;">
      <p style="margin: 0; color: #be123c; font-weight: 700;">{{ loadError }}</p>
      <div>
        <button type="button" class="btn-save" @click="reload">🔄 Thử tải lại</button>
      </div>
    </div>

    <div v-else-if="!canManage" class="settings-card">
      <p style="margin: 0; color: var(--muted);">
        Chỉ tài khoản quản trị (<strong>tinhger</strong>) mới có quyền thay đổi cấu hình menu sự kiện.
      </p>
    </div>

    <div v-else class="event-menu-wrap">
      <!-- Toggle bật/tắt -->
      <div class="settings-card">
        <div class="event-toggle-row">
          <div>
            <h3 style="margin: 0 0 4px;">Hiển thị menu trên Sidebar</h3>
            <p style="margin: 0; font-size: 13px; color: var(--muted);">
              Khi tắt, mục sự kiện sẽ ẩn khỏi thanh menu của cả hai người (bật/tắt sẽ tự động lưu ngay).
            </p>
          </div>
          <label class="event-switch">
            <input
              v-model="menuEnabled"
              type="checkbox"
              :disabled="saving"
              @change="onToggleMenuEnabled"
            />
            <span class="event-switch-slider" />
          </label>
        </div>
        <p v-if="message" class="status-ok">{{ message }}</p>
        <p v-if="error" class="status-err">{{ error }}</p>
      </div>

      <!-- Chọn dịp lễ -->
      <div class="settings-card">
        <h3 style="margin: 0 0 4px;">Chọn giao diện dịp lễ</h3>
        <p style="margin: 0 0 14px; font-size: 13px; color: var(--muted);">
          Chọn nhanh dịp lễ để tự động đổi tên, icon và giao diện tương ứng:
        </p>

        <div class="preset-grid">
          <button
            v-for="p in presets"
            :key="p.type"
            type="button"
            class="preset-card"
            :class="{ active: eventType === p.type }"
            @click="pickPreset(p)"
          >
            <span class="preset-icon">{{ p.icon }}</span>
            <div class="preset-info">
              <strong>{{ p.title }}</strong>
              <small>{{ p.desc }}</small>
            </div>
          </button>
        </div>
      </div>

      <!-- Tùy chỉnh tên & icon -->
      <div class="settings-card">
        <h3 style="margin: 0 0 12px;">Tùy chỉnh tên &amp; icon hiển thị trên Menu</h3>

        <div class="custom-fields">
          <label class="field-group">
            <span>Icon (Emoji)</span>
            <input v-model="menuIcon" maxlength="16" class="field-input icon-input" placeholder="🧧" />
          </label>

          <label class="field-group" style="flex: 1;">
            <span>Tên menu hiển thị trên Sidebar</span>
            <input
              v-model="menuLabel"
              maxlength="40"
              class="field-input"
              placeholder="Ví dụ: Năm mới, Valentine 14/02, Noel..."
            />
          </label>
        </div>

        <!-- Live Preview -->
        <div class="sidebar-preview-box">
          <span style="font-size: 12px; color: var(--muted);">Xem trước trên Sidebar:</span>
          <div v-if="menuEnabled" class="sidebar-preview-pill">
            <span>{{ menuIcon || "🧧" }}</span>
            <span>{{ menuLabel || "Năm mới" }}</span>
          </div>
          <span v-else style="font-size: 12px; color: #be123c; font-weight: 600;">(Đang ẩn khỏi Sidebar)</span>
        </div>

        <p v-if="message" class="status-ok">{{ message }}</p>
        <p v-if="error" class="status-err">{{ error }}</p>

        <div class="action-row">
          <button type="button" class="btn-save" :disabled="saving" @click="save(false)">
            {{ saving ? "Đang lưu..." : "💾 Lưu cấu hình menu" }}
          </button>
          <RouterLink :to="previewRoute" class="btn-open">
            Mở trang "{{ menuLabel || "Sự kiện" }}" →
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped src="../styles.css"></style>
<style scoped>
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--rose-dark);
}
.event-menu-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.settings-card {
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid var(--line);
  border-radius: 22px;
  padding: 20px;
  box-shadow: 0 12px 32px rgba(185, 93, 120, 0.08);
}
.event-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.event-switch {
  position: relative;
  display: inline-block;
  width: 54px;
  height: 30px;
  flex-shrink: 0;
}
.event-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}
.event-switch-slider {
  position: absolute;
  inset: 0;
  cursor: pointer;
  border-radius: 999px;
  background: #e5d4db;
  transition: background 0.25s ease;
}
.event-switch-slider::before {
  content: "";
  position: absolute;
  height: 22px;
  width: 22px;
  left: 4px;
  bottom: 4px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18);
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}
.event-switch input:checked + .event-switch-slider {
  background: linear-gradient(135deg, #ff7d9c, #db4167);
}
.event-switch input:checked + .event-switch-slider::before {
  transform: translateX(24px);
}
.preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}
.preset-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  text-align: left;
  padding: 14px;
  border-radius: 18px;
  background: #fff9fb;
  border: 1.5px solid var(--line);
  transition: all 0.22s ease;
}
.preset-card:hover {
  border-color: #f9a8bf;
  transform: translateY(-2px);
}
.preset-card.active {
  background: #fff0f4;
  border-color: var(--rose);
  box-shadow: 0 10px 24px rgba(242, 95, 130, 0.16);
}
.preset-icon {
  font-size: 26px;
  line-height: 1;
}
.preset-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.preset-info strong {
  font-size: 14px;
  color: var(--ink);
}
.preset-info small {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.45;
}
.custom-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #5e5060;
}
.field-input {
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink);
  font-size: 14px;
}
.field-input:focus {
  outline: none;
  border-color: var(--rose);
}
.icon-input {
  width: 84px;
  text-align: center;
  font-size: 20px;
}
.sidebar-preview-box {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 14px;
  background: #fff8fa;
  border: 1px dashed #f3c6d4;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.sidebar-preview-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 12px;
  background: #fff0f4;
  border: 1px solid #ffd4df;
  color: var(--rose-dark);
  font-size: 13px;
  font-weight: 700;
}
.action-row {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.btn-save {
  padding: 11px 20px;
  border-radius: 14px;
  border: none;
  background: linear-gradient(135deg, #ff7d9c, #db4167);
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  box-shadow: 0 10px 24px rgba(219, 65, 103, 0.28);
}
.btn-open {
  padding: 10px 16px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--rose-dark);
  font-size: 13px;
  font-weight: 700;
}
.status-ok {
  margin: 12px 0 0;
  font-size: 13px;
  font-weight: 700;
  color: #047857;
}
.status-err {
  margin: 12px 0 0;
  font-size: 13px;
  font-weight: 700;
  color: #be123c;
}
</style>
