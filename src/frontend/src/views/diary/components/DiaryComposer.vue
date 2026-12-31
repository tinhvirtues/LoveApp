<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { MAX_CONTENT, MAX_TITLE, MOODS } from "../constants";
import { isoToVietnameseDate, vietnameseDateToIso } from "../utils/dates";
import { useDialogBehavior } from "../composables/useDialogBehavior";

const props = defineProps({
  editing: { type: Boolean, default: false },
  title: { type: String, default: "" },
  content: { type: String, default: "" },
  date: { type: String, default: "" },
  mood: { type: String, default: "love" },
  canSubmit: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  error: { type: String, default: "" },
});
const emit = defineEmits<{ "update:title": [value: string]; "update:content": [value: string]; "update:date": [value: string]; "update:mood": [value: string]; save: []; close: [] }>();
function onTitleInput(event: Event) { emit("update:title", (event.target as HTMLInputElement).value); }
function onContentInput(event: Event) { emit("update:content", (event.target as HTMLTextAreaElement).value); }
const dialogRef = ref<HTMLElement | null>(null);
const titleInput = ref<HTMLInputElement | null>(null);
const dateInput = ref<HTMLInputElement | null>(null);
const dateDisplay = ref(isoToVietnameseDate(props.date));
const dateTouched = ref(false);
const dateInvalid = computed(() => dateTouched.value && !props.date);

watch(() => props.date, (value) => {
  // Không thay đổi chuỗi đang nhập khi người dùng chưa nhập xong.
  if (value || document.activeElement !== dateInput.value) {
    dateDisplay.value = isoToVietnameseDate(value);
  }
});

function handleDateTyping(event: Event) {
  dateDisplay.value = (event.target as HTMLInputElement).value;
  emit("update:date", vietnameseDateToIso(dateDisplay.value));
}
function handleDateBlur() {
  dateTouched.value = true;
  if (props.date) dateDisplay.value = isoToVietnameseDate(props.date);
}
function handleCalendarChange(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  emit("update:date", value);
  dateDisplay.value = isoToVietnameseDate(value);
  dateTouched.value = !value;
}

useDialogBehavior(dialogRef, () => emit("close"), () => !props.saving, titleInput);
</script>

<template>
  <div class="composer-backdrop" @click.self="!saving && emit('close')">
    <section ref="dialogRef" class="composer-dialog" role="dialog" aria-modal="true" aria-labelledby="composer-title" tabindex="-1">
      <div class="composer-head">
        <div>
          <p class="eyebrow">GỬI VÀO NHỮNG TRANG THƯƠNG</p>
          <h2 id="composer-title">{{ editing ? "Chỉnh sửa nhật ký" : "Viết một trang nhật ký" }} 💗</h2>
        </div>
        <button type="button" class="close-composer" aria-label="Đóng" :disabled="saving" @click="emit('close')">×</button>
      </div>
      <form class="composer-form" @submit.prevent="emit('save')">
        <label for="diary-title">Tiêu đề <span>*</span></label>
        <input id="diary-title" ref="titleInput" :value="title" :maxlength="MAX_TITLE"
          placeholder="Hôm nay có điều gì đặc biệt..." required @input="onTitleInput" />
        <span class="field-counter">{{ title.length }}/{{ MAX_TITLE }}</span>

        <label for="diary-date">Ngày kỷ niệm <span>*</span></label>
        <div class="diary-date-field" :class="{ 'date-invalid': dateInvalid }">
          <input id="diary-date" ref="dateInput" :value="dateDisplay" type="text" inputmode="numeric"
            placeholder="dd/MM/yyyy" autocomplete="off" maxlength="10" required
            :aria-invalid="dateInvalid" aria-describedby="diary-date-help"
            @input="handleDateTyping" @blur="handleDateBlur" />
          <span class="diary-calendar-trigger">
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
              stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M7 3v4M17 3v4M3 10h18" />
            </svg>
            <input type="date" :value="date" aria-label="Chọn ngày kỷ niệm từ lịch"
              @change="handleCalendarChange" />
          </span>
        </div>
        <p id="diary-date-help" class="diary-date-help" :class="{ error: dateInvalid }">
          {{ dateInvalid ? "Ngày không hợp lệ. Vui lòng nhập dd/MM/yyyy." : "Định dạng ngày: dd/MM/yyyy" }}
        </p>

        <fieldset class="mood-picker">
          <legend>Hôm ấy mình cảm thấy...</legend>
          <div class="mood-options">
            <label v-for="m in MOODS" :key="m.code" :class="['mood-option', { selected: mood === m.code }]">
              <input :checked="mood === m.code" type="radio" name="diary-mood" :value="m.code"
                @change="emit('update:mood', m.code)" />
              <span class="mood-emoji">{{ m.icon }}</span>
              <span>{{ m.label }}</span>
            </label>
          </div>
        </fieldset>

        <label for="diary-content">Câu chuyện của bạn <span>*</span></label>
        <textarea id="diary-content" :value="content" rows="7" :maxlength="MAX_CONTENT"
          placeholder="Kể một chút về ngày hôm nay, điều làm bạn mỉm cười, hay lời muốn nói với người thương..."
          required @input="onContentInput"></textarea>
        <span class="field-counter">{{ content.length }}/{{ MAX_CONTENT }}</span>
        <p class="composer-hint">🔒 Nhật ký được lưu chung và chỉ hai tài khoản trong cặp đôi mới xem được.</p>
        <p v-if="error" class="composer-error" role="alert">{{ error }}</p>
        <div class="composer-actions">
          <button class="diary-secondary" type="button" :disabled="saving" @click="emit('close')">Hủy</button>
          <button class="diary-primary" type="submit" :disabled="!canSubmit">
            {{ saving ? "Đang lưu..." : editing ? "Lưu thay đổi ♡" : "Lưu trang nhật ký ♡" }}
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
