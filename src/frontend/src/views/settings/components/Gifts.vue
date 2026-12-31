<script setup lang="ts">
import type { GiftSchedule, GiftSettings } from "../../../types/models";
import { computed, onMounted, reactive, ref } from "vue";
import api from "../../../services/api";
import { useLoveStore } from "../../../stores/love";
import { FLOWER_TEMPLATES } from "../../../utils/flowerTemplates";
import { FIREWORK_TEMPLATES } from "../../../utils/fireworkTemplates";

const love = useLoveStore();
const settings = ref<GiftSettings | null>(null);
const schedules = ref<GiftSchedule[]>([]);
const loading = ref(true);
const busy = ref(false);
const error = ref("");
const editingId = ref<string | null>(null);
const listFilter = ref("Pending");
const composer = ref<HTMLElement | null>(null);

const presentationOptions = [
  { value: "box", icon: "🎁", label: "Hộp quà", caption: "Một bất ngờ nho nhỏ" },
  { value: "letter", icon: "💌", label: "Thư tay", caption: "Ngọt ngào, riêng tư" },
  { value: "bouquet", icon: "💐", label: "Bó hoa", caption: "Lãng mạn, dịu dàng" },
];

const themeOptions = {
  flower: [
    { value: "rose", icon: "🌹", label: "Hoa hồng", note: "Tình yêu ngọt ngào" },
    { value: "tulip", icon: "🌷", label: "Tulip", note: "Dịu dàng trong trẻo" },
    { value: "sunflower", icon: "🌻", label: "Hướng dương", note: "Ấm áp rực rỡ" },
  ],
  firework: [
    { value: "pink", icon: "💗", label: "Hồng", note: "Lãng mạn" },
    { value: "gold", icon: "✨", label: "Vàng", note: "Lấp lánh" },
    { value: "lavender", icon: "💜", label: "Tím", note: "Mộng mơ" },
  ],
};

function vietnamParts(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

const tomorrow = () => vietnamParts(new Date(Date.now() + 86400000)).date;
const form = reactive({
  kind: "flower",
  presentation: "box",
  theme: "rose",
  message: "",
  date: tomorrow(),
  time: "07:00",
});

const canManage = computed(() => settings.value?.canManage === true);
const canSchedule = computed(() => settings.value?.canSchedule === true);
const currentThemes = computed(() => themeOptions[form.kind] || themeOptions.flower);
const selectedTheme = computed(() => currentThemes.value.find((item) => item.value === form.theme));
const selectedPresentation = computed(() => presentationOptions.find((item) => item.value === form.presentation));
const templateCount = computed(() => form.kind === "flower" ? FLOWER_TEMPLATES.length : FIREWORK_TEMPLATES.length);
const todayDate = computed(() => vietnamParts(new Date()).date);
const formatDateText = computed(() => {
  if (!form.date) return "Ngày đặc biệt";
  const [year, month, day] = form.date.split("-");
  return day && month && year ? `${day}/${month}/${year}` : "Ngày đặc biệt";
});
const previewMessage = computed(() => form.message.trim() || "Mình có một món quà nhỏ dành riêng cho cậu. Mong hôm nay thật dịu dàng và đáng nhớ…");
const pendingCount = computed(() => schedules.value.filter((item) => item.status === "Pending").length);
const deliveredCount = computed(() => schedules.value.filter((item) => item.status === "Delivered").length);
const filteredSchedules = computed(() => {
  const list = schedules.value.filter((item) => listFilter.value === "All" || item.status === listFilter.value);
  return [...list].sort((a, b) => listFilter.value === "Pending"
    ? Date.parse(a.sendAtUtc) - Date.parse(b.sendAtUtc)
    : Date.parse(b.sendAtUtc) - Date.parse(a.sendAtUtc));
});

function chooseKind(kind) {
  if (busy.value || form.kind === kind) return;
  form.kind = kind;
  form.theme = kind === "flower" ? "rose" : "pink";
}

function scheduleDateText(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Chưa có thời gian";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function statusText(status) {
  return { Pending: "Sắp gửi", Delivered: "Đã gửi", Canceled: "Đã hủy" }[status] || status;
}

function giftIcon(item) {
  if (item.kind === "firework") return "🎆";
  return themeOptions.flower.find((theme) => theme.value === item.theme)?.icon || "💐";
}

function presentLabel(value) {
  return presentationOptions.find((item) => item.value === value)?.label || "Món quà";
}

async function loadSchedules() {
  const { data } = await api.get("/gifts/scheduled");
  schedules.value = data;
}

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/gifts/settings");
    settings.value = data;
    if (data.canSchedule === true) await loadSchedules();
  } catch (err) {
    error.value = err.response?.data?.message || "Không thể tải cấu hình quà tặng.";
  } finally {
    loading.value = false;
  }
}

async function saveSettings() {
  if (busy.value || !canManage.value) return;
  busy.value = true;
  error.value = "";
  try {
    const { data } = await api.put("/gifts/settings", {
      flowerEnabled: settings.value.flowerEnabled,
      fireworkEnabled: settings.value.fireworkEnabled,
    });
    settings.value = data;
    await love.loadCouple();
    love.pushToast("Đã cập nhật quyền tương tác 💗");
  } catch (err) {
    error.value = err.response?.data?.message || "Không thể lưu cấu hình.";
  } finally {
    busy.value = false;
  }
}

function resetForm() {
  editingId.value = null;
  Object.assign(form, {
    kind: "flower",
    presentation: "box",
    theme: "rose",
    message: "",
    date: tomorrow(),
    time: "07:00",
  });
}

function editSchedule(item) {
  editingId.value = item.id;
  const vn = vietnamParts(new Date(item.sendAtUtc));
  Object.assign(form, {
    kind: item.kind,
    presentation: item.presentation,
    theme: item.theme,
    message: item.message ?? "",
    date: vn.date,
    time: vn.time,
  });
  error.value = "";
  composer.value?.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function submitSchedule() {
  if (busy.value || !canSchedule.value) return;
  if (!form.date || !form.time || !form.message.trim()) {
    error.value = "Hãy chọn ngày, giờ và viết một lời nhắn trước khi hẹn gửi.";
    return;
  }

  const scheduledTime = new Date(`${form.date}T${form.time}:00+07:00`);
  if (Number.isNaN(scheduledTime.getTime()) || scheduledTime.getTime() <= Date.now()) {
    error.value = "Thời gian nhận quà cần ở trong tương lai (giờ Việt Nam).";
    return;
  }

  busy.value = true;
  error.value = "";
  try {
    const payload = {
      kind: form.kind,
      presentation: form.presentation,
      theme: form.theme,
      message: form.message.trim(),
      sendAt: `${form.date}T${form.time}:00+07:00`,
    };
    if (editingId.value) {
      await api.put(`/gifts/scheduled/${editingId.value}`, payload);
    } else {
      await api.post("/gifts/scheduled", payload);
    }
    await loadSchedules();
    resetForm();
    listFilter.value = "Pending";
    love.pushToast("Đã hẹn gửi món quà yêu thương 💝");
  } catch (err) {
    error.value = err.response?.data?.message || "Không thể lưu lịch hẹn gửi quà.";
  } finally {
    busy.value = false;
  }
}

async function cancelSchedule(item) {
  if (busy.value || !canSchedule.value || item.status !== "Pending") return;
  if (!window.confirm("Bạn chắc chắn muốn hủy món quà hẹn gửi này?")) return;
  busy.value = true;
  error.value = "";
  try {
    await api.delete(`/gifts/scheduled/${item.id}`);
    await loadSchedules();
    if (editingId.value === item.id) resetForm();
    love.pushToast("Đã hủy lịch gửi quà.");
  } catch (err) {
    error.value = err.response?.data?.message || "Không thể hủy lịch.";
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page gift-studio">
    <header class="studio-hero">
      <div class="hero-copy">
        <span class="hero-eyebrow"><span class="hero-spark">✦</span> TINHGER · LITTLE SURPRISES</span>
        <h1>Một bất ngờ,<br /><em>đúng lúc người ấy cần.</em></h1>
        <p>Gói lời yêu thương vào một món quà, chọn thời điểm thật đặc biệt. TinhGer sẽ thay bạn gửi đi khi đến giờ.</p>
        <div class="hero-tags" aria-label="Thông tin quà tặng">
          <span>💐 {{ FLOWER_TEMPLATES.length }} mẫu hoa</span>
          <span>🎆 {{ FIREWORK_TEMPLATES.length }} mẫu pháo hoa</span>
          <span>💌 Gửi đúng hẹn</span>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <div class="art-glow"></div>
        <div class="art-star art-star--one">✧</div>
        <div class="art-star art-star--two">✦</div>
        <div class="art-star art-star--three">✧</div>
        <div class="art-envelope">💌</div>
        <div class="art-flower">🌹</div>
        <div class="art-heart">💗</div>
      </div>
    </header>

    <p v-if="loading" class="studio-state" role="status">Đang chuẩn bị góc quà yêu thương… 💗</p>
    <div v-else-if="!settings" class="studio-panel studio-state">
      <div class="state-icon">💌</div>
      <h2>Chưa tải được góc quà</h2>
      <p>{{ error || "Không thể tải thông tin. Hãy thử lại nhé." }}</p>
      <button type="button" class="retry-button" @click="load">Thử lại ↗</button>
    </div>
    <div v-else-if="!canSchedule" class="studio-panel studio-state">
      <div class="state-icon">🔒</div>
      <h2>Góc quà riêng tư</h2>
      <p>Tài khoản của bạn chưa được phép tạo quà hẹn gửi. Vui lòng thử tải lại trang sau khi backend được cập nhật.</p>
    </div>

    <template v-else>
      <section class="studio-overview" aria-label="Tổng quan quà đã hẹn">
        <div class="overview-item">
          <span class="overview-symbol">🕊️</span>
          <div><strong>{{ pendingCount }}</strong><small>Đang chờ gửi</small></div>
        </div>
        <div class="overview-divider"></div>
        <div class="overview-item">
          <span class="overview-symbol">💝</span>
          <div><strong>{{ deliveredCount }}</strong><small>Quà đã trao</small></div>
        </div>
        <div class="overview-note">Mỗi người đều có thể gửi quà. Bạn chỉ chỉnh sửa hoặc hủy lịch do chính mình tạo.</div>
      </section>

      <div class="studio-columns">
        <section ref="composer" class="studio-panel composer-panel" aria-labelledby="compose-heading">
          <div class="panel-header">
            <div>
              <div class="panel-kicker">01 / THIẾT KẾ MÓN QUÀ</div>
              <h2 id="compose-heading">{{ editingId ? "Chỉnh sửa bất ngờ" : "Tạo một bất ngờ mới" }}</h2>
              <p>Từng chi tiết nhỏ sẽ làm món quà trở nên thật đặc biệt.</p>
            </div>
            <span class="panel-corner" aria-hidden="true">✺</span>
          </div>

          <form class="gift-form" @submit.prevent="submitSchedule">
            <fieldset class="field-section">
              <legend><span class="field-number">1</span> Chọn món quà</legend>
              <div class="kind-grid">
                <button type="button" class="kind-tile kind-tile--flower" :class="{ 'is-selected': form.kind === 'flower' }" :disabled="busy" :aria-pressed="form.kind === 'flower'" @click="chooseKind('flower')">
                  <span class="kind-tile-icon" aria-hidden="true">💐</span>
                  <span class="kind-tile-name">Tặng hoa</span>
                  <span class="kind-tile-desc">Một vườn hoa dành riêng cho người ấy</span>
                  <span class="kind-tile-check" aria-hidden="true">✓</span>
                </button>
                <button type="button" class="kind-tile kind-tile--firework" :class="{ 'is-selected': form.kind === 'firework' }" :disabled="busy" :aria-pressed="form.kind === 'firework'" @click="chooseKind('firework')">
                  <span class="kind-tile-icon" aria-hidden="true">🎆</span>
                  <span class="kind-tile-name">Pháo hoa</span>
                  <span class="kind-tile-desc">Thắp sáng bầu trời của hai người</span>
                  <span class="kind-tile-check" aria-hidden="true">✓</span>
                </button>
              </div>
              <div class="template-note">
                <span>✨ Tự chọn 1 trong {{ templateCount }} hiệu ứng khi gửi</span>
                <RouterLink :to="form.kind === 'flower' ? '/flowers-preview' : '/fireworks-preview'">Xem thử mẫu <span aria-hidden="true">↗</span></RouterLink>
              </div>
            </fieldset>

            <fieldset class="field-section">
              <legend><span class="field-number">2</span> Chọn cách xuất hiện</legend>
              <div class="presentation-grid">
                <button v-for="item in presentationOptions" :key="item.value" type="button" class="presentation-tile" :class="{ 'is-selected': form.presentation === item.value }" :disabled="busy" :aria-pressed="form.presentation === item.value" @click="form.presentation = item.value">
                  <span class="presentation-icon" aria-hidden="true">{{ item.icon }}</span>
                  <strong>{{ item.label }}</strong>
                  <small>{{ item.caption }}</small>
                </button>
              </div>
            </fieldset>

            <fieldset class="field-section">
              <legend><span class="field-number">3</span> Sắc màu yêu thương</legend>
              <div class="theme-grid">
                <button v-for="theme in currentThemes" :key="theme.value" type="button" class="theme-pill" :class="{ 'is-selected': form.theme === theme.value }" :disabled="busy" :aria-pressed="form.theme === theme.value" @click="form.theme = theme.value">
                  <span aria-hidden="true">{{ theme.icon }}</span>
                  <span>{{ theme.label }}</span>
                </button>
              </div>
            </fieldset>

            <fieldset class="field-section">
              <legend><span class="field-number">4</span> Chọn thời khắc đặc biệt</legend>
              <div class="date-grid">
                <label class="form-label">Ngày nhận
                  <input v-model="form.date" type="date" :min="todayDate" lang="vi-VN" required :disabled="busy" />
                </label>
                <label class="form-label">Giờ nhận · Việt Nam (UTC+7)
                  <input v-model="form.time" type="time" required :disabled="busy" />
                </label>
              </div>
              <p class="field-hint">🕰️ Quà sẽ xuất hiện đúng lịch đã đặt. Đây là lịch gửi một lần, không phải lịch lặp.</p>
            </fieldset>

            <fieldset class="field-section field-section--last">
              <legend><span class="field-number">5</span> Lời nhắn chỉ dành cho người ấy</legend>
              <label class="visually-hidden" for="gift-message-input">Lời chúc bí mật</label>
              <textarea id="gift-message-input" v-model="form.message" rows="5" maxlength="500" required :disabled="busy" placeholder="Cảm ơn vì đã đến bên mình… Một điều nhỏ xíu nhưng tất cả là dành cho cậu. 💕"></textarea>
              <div class="message-meta"><span>💌 Lời nhắn sẽ được giữ bí mật đến khi mở quà</span><span>{{ form.message.length }} / 500</span></div>
            </fieldset>

            <p v-if="error" class="studio-error" role="alert">{{ error }}</p>
            <div class="form-actions">
              <button type="submit" class="save-gift-btn" :disabled="busy">{{ busy ? "Đang lưu món quà…" : editingId ? "💗 Lưu chỉnh sửa" : "💝 Hẹn gửi bất ngờ" }} <span aria-hidden="true">→</span></button>
              <button v-if="editingId" class="reset-gift-btn" type="button" :disabled="busy" @click="resetForm">Hủy chỉnh sửa</button>
            </div>
          </form>
        </section>

        <aside class="studio-sidebar" aria-label="Xem trước quà và thiết lập">
          <section class="preview-panel" :class="`preview-panel--${form.kind}`">
            <div class="preview-head"><span>✦ XEM TRƯỚC MÓN QUÀ</span><span class="preview-live">● Trực tiếp</span></div>
            <div class="preview-art" aria-hidden="true">
              <div class="preview-ring preview-ring--one"></div>
              <div class="preview-ring preview-ring--two"></div>
              <div class="preview-twinkle preview-twinkle--a">✧</div>
              <div class="preview-twinkle preview-twinkle--b">✦</div>
              <div class="preview-emoji">{{ selectedPresentation?.icon }}</div>
              <div class="preview-mini">{{ selectedTheme?.icon }}</div>
            </div>
            <div class="preview-letter">
              <span class="preview-letter-kicker">Dành cho người đặc biệt 💗</span>
              <h3>{{ form.kind === "flower" ? "Một vườn hoa yêu thương" : "Cả bầu trời lấp lánh" }}</h3>
              <p>{{ previewMessage }}</p>
              <div class="preview-signature">Gửi đi cùng thật nhiều yêu thương ♡</div>
            </div>
            <div class="preview-footer"><span>🎀 {{ selectedPresentation?.label }} · {{ selectedTheme?.label }}</span><strong>{{ formatDateText }} · {{ form.time || '--:--' }}</strong></div>
            <p class="preview-disclaimer">Hình minh họa món quà. Hiệu ứng hoa/pháo hoa thực tế sẽ xuất hiện khi mở quà.</p>
          </section>

          <section v-if="canManage" class="studio-panel permission-panel">
            <div class="panel-kicker">02 / QUYỀN TƯƠNG TÁC · ADMIN</div>
            <h2>Cho yêu thương bay xa</h2>
            <p>Cho phép cả hai gửi những hiệu ứng ngay trên trang Tương tác.</p>
            <label class="permission-row"><span><strong>💐 Tặng hoa</strong><small>Bật hiệu ứng gửi hoa</small></span><input v-model="settings.flowerEnabled" type="checkbox" :disabled="busy" /></label>
            <label class="permission-row"><span><strong>🎆 Bắn pháo hoa</strong><small>Bật hiệu ứng pháo hoa</small></span><input v-model="settings.fireworkEnabled" type="checkbox" :disabled="busy" /></label>
            <button class="permission-save" type="button" :disabled="busy" @click="saveSettings">Lưu quyền tương tác ↗</button>
          </section>
        </aside>
      </div>

      <section class="studio-panel timeline-panel" aria-labelledby="timeline-heading">
        <div class="timeline-heading">
          <div><div class="panel-kicker">{{ canManage ? "03" : "02" }} / NHỮNG ĐIỀU ĐANG CHỜ</div><h2 id="timeline-heading">Hành trình những món quà</h2><p>Chỉ những món quà do bạn hẹn gửi mới hiển thị tại đây. Mỗi người tự quản lý quà của mình.</p></div>
          <div class="timeline-filters" role="group" aria-label="Lọc trạng thái quà">
            <button v-for="filter in [{ value: 'Pending', label: 'Sắp gửi' }, { value: 'Delivered', label: 'Đã gửi' }, { value: 'All', label: 'Tất cả' }]" :key="filter.value" type="button" :aria-pressed="listFilter === filter.value" :class="{ 'is-active': listFilter === filter.value }" @click="listFilter = filter.value">{{ filter.label }}</button>
          </div>
        </div>

        <div v-if="!filteredSchedules.length" class="timeline-empty"><span>💌</span><h3>Chưa có món quà nào ở đây</h3><p>{{ listFilter === 'Pending' ? 'Hãy lên lịch gửi một bất ngờ đầu tiên nhé.' : 'Những món quà của bạn sẽ xuất hiện ở đây.' }}</p></div>
        <div v-else class="schedule-grid">
          <article v-for="item in filteredSchedules" :key="item.id" class="schedule-card" :class="`schedule-card--${item.kind}`">
            <div class="schedule-top"><span class="schedule-big-icon" aria-hidden="true">{{ giftIcon(item) }}</span><span class="status-pill" :class="`status-pill--${item.status}`">{{ statusText(item.status) }}</span></div>
            <h3>{{ item.kind === "flower" ? "Hoa dành cho người ấy" : "Pháo hoa đêm đặc biệt" }}</h3>
            <div class="schedule-time">📅 {{ scheduleDateText(item.sendAtUtc) }}</div>
            <div class="schedule-type">{{ presentLabel(item.presentation) }} <span>·</span> {{ themeOptions[item.kind]?.find((theme) => theme.value === item.theme)?.label || "Chủ đề yêu thương" }}</div>
            <p class="schedule-message">“{{ item.message }}”</p>
            <div v-if="item.status === 'Pending'" class="schedule-actions">
              <button type="button" :disabled="busy" @click="editSchedule(item)">✎ Chỉnh sửa</button>
              <button type="button" class="cancel-btn" :disabled="busy" @click="cancelSchedule(item)">Hủy lịch</button>
            </div>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped src="./Gifts.css"></style>
