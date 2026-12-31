<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useLoveStore } from "../../../stores/love";

const love = useLoveStore();
const selectedDate = ref("");
const saving = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

// API /api/couples/me trả DateTime theo UTC; luôn đổi sang ngày Việt Nam
// để input type="date" không bị lệch ngày do múi giờ.
function dateInVietnam(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const getPart = (type) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
}

function formatVietnamDate(dateYmd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd || "")) return "Chưa có ngày";
  const [year, month, day] = dateYmd.split("-");
  return `${day}/${month}/${year}`;
}

function isImageUrl(value) {
  return typeof value === "string" && /^(https?:\/\/|\/)/i.test(value.trim());
}

function getAvatarUrl(value) {
  if (!isImageUrl(value)) return "";

  const avatar = value.trim();

  if (/^https?:\/\//i.test(avatar)) {
    return avatar;
  }

  const apiBaseUrl = import.meta.env.VITE_API_URL || window.location.origin;

  return new URL(avatar, apiBaseUrl).href;
}

const today = dateInVietnam(new Date());
const savedDate = computed(() => dateInVietnam(love.couple?.startDate));
const hasChanges = computed(
  () => Boolean(selectedDate.value) && selectedDate.value !== savedDate.value,
);
const chosenDateLabel = computed(() => formatVietnamDate(selectedDate.value));

watch(
  savedDate,
  (value) => {
    selectedDate.value = value;
    errorMessage.value = "";
  },
  { immediate: true },
);

function resetSelection() {
  selectedDate.value = savedDate.value;
  errorMessage.value = "";
  successMessage.value = "";
}

async function saveStartDate() {
  errorMessage.value = "";
  successMessage.value = "";

  if (!love.couple?.id) {
    errorMessage.value =
      "Chưa tải được thông tin cặp đôi. Vui lòng tải lại trang.";
    return;
  }

  if (!selectedDate.value) {
    errorMessage.value = "Vui lòng chọn ngày bắt đầu yêu.";
    return;
  }

  if (selectedDate.value > today) {
    errorMessage.value = "Ngày bắt đầu yêu không được lớn hơn ngày hiện tại.";
    return;
  }

  if (!hasChanges.value) return;

  saving.value = true;
  try {
    // Ngày người dùng chọn là 00:00 tại Việt Nam (+07:00).
    // Gửi thời gian UTC có Z để System.Text.Json đọc DateTimeKind.Utc
    // và Npgsql lưu an toàn vào cột timestamp with time zone.
    const startDateUtc = new Date(
      `${selectedDate.value}T00:00:00+07:00`,
    ).toISOString();
    const result = await love.updateStartDate(startDateUtc);
    successMessage.value =
      result?.message || "Đã lưu ngày bắt đầu yêu thành công! 💕";
    love.pushToast(`💕 Đã cập nhật ngày bắt đầu yêu: ${chosenDateLabel.value}`);
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message ||
      "Không thể cập nhật ngày bắt đầu. Vui lòng thử lại.";
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="page settings-page">
    <nav class="settings-breadcrumb" aria-label="Điều hướng cài đặt">
      <RouterLink to="/settings">⚙️ Cài đặt</RouterLink>
      <span aria-hidden="true">›</span>
      <span aria-current="page">Ngày bắt đầu yêu</span>
    </nav>

    <section class="page-title">
      <p class="eyebrow">Góc nhỏ của hai đứa 💞</p>
      <h1>Ngày bắt đầu yêu</h1>
      <p>Giữ lại ngày đặc biệt bắt đầu hành trình yêu thương của chúng mình.</p>
    </section>

    <section v-if="love.couple" class="settings-card">
      <div class="settings-heading">
        <div class="settings-heading-icon" aria-hidden="true">💝</div>
        <div>
          <h2>Chỉnh sửa ngày kỷ niệm</h2>
          <p>Ngày được lưu chung cho cả hai tài khoản.</p>
        </div>
      </div>

      <form class="settings-form" @submit.prevent="saveStartDate">
        <div class="settings-date-input" :class="{ 'is-disabled': saving }">
          <div class="settings-date-input-display" aria-hidden="true">
            <span :class="{ placeholder: !selectedDate }">
              {{ selectedDate ? chosenDateLabel : "dd/mm/yyyy" }}
            </span>

            <span class="settings-date-input-icon">📅</span>
          </div>

          <input
            id="start-date"
            v-model="selectedDate"
            class="settings-date-input-native"
            type="date"
            lang="vi-VN"
            :max="today"
            :disabled="saving"
            required
            aria-label="Chọn ngày bắt đầu yêu"
            @input="
              errorMessage = '';
              successMessage = '';
            "
          />
        </div>

        <div class="settings-date-preview">
          <span aria-hidden="true">📅</span>
          <div>
            <small>Ngày kỷ niệm đã chọn</small>
            <strong>{{ chosenDateLabel }}</strong>
          </div>
        </div>

        <p class="settings-saved">
          Ngày đang lưu trong hệ thống:
          <strong>{{ formatVietnamDate(savedDate) }}</strong>
        </p>
        <p v-if="errorMessage" class="settings-error" role="alert">
          {{ errorMessage }}
        </p>
        <p v-if="successMessage" class="settings-success" role="status">
          {{ successMessage }}
        </p>

        <div class="settings-actions">
          <button
            class="primary-btn"
            type="submit"
            :disabled="saving || !hasChanges"
          >
            {{ saving ? "Đang lưu..." : "💕 Lưu ngày bắt đầu" }}
          </button>
          <button
            class="settings-cancel"
            type="button"
            :disabled="saving || !hasChanges"
            @click="resetSelection"
          >
            Hủy thay đổi
          </button>
        </div>
      </form>
    </section>

    <div v-else class="settings-loading" role="status">
      Đang tải thông tin cặp đôi... 💗
    </div>
  </div>
</template>

<style scoped src="./StartDate.css"></style>
