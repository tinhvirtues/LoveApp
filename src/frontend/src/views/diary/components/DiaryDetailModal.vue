<script setup lang="ts">
import type { PropType } from "vue";
import type { DiaryEntry } from "../../../types/models";
import { ref } from "vue";
import { moodMeta } from "../constants";
import { formatDate } from "../utils/dates";
import { useDialogBehavior } from "../composables/useDialogBehavior";

const props = defineProps({
  entry: { type: Object as PropType<DiaryEntry>, required: true },
  mine: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
});
const emit = defineEmits<{
  close: [];
  edit: [entry: DiaryEntry];
  delete: [entry: DiaryEntry];
}>();
const dialogRef = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
useDialogBehavior(
  dialogRef,
  () => emit("close"),
  () => true,
  closeButton,
);
</script>

<template>
  <div class="composer-backdrop detail-backdrop" @click.self="emit('close')">
    <section
      ref="dialogRef"
      class="detail-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-title"
      tabindex="-1"
    >
      <button
        ref="closeButton"
        class="detail-close"
        type="button"
        aria-label="Đóng chi tiết nhật ký"
        @click="emit('close')"
      >
        ×
      </button>
      <div class="detail-header">
        <p class="eyebrow">LOVE TOGETHER · NHẬT KÝ CỦA CHÚNG MÌNH</p>
        <div class="detail-emoji" :class="`mood-${moodMeta(entry.mood).color}`">
          {{ moodMeta(entry.mood).icon }}
        </div>
        <span class="detail-mood">{{ moodMeta(entry.mood).label }}</span>
        <h2 id="detail-title">{{ entry.title }}</h2>
        <p class="detail-date">▦ {{ formatDate(entry.diaryDate) }}</p>
      </div>
      <div class="detail-paper">
        <p class="detail-content">{{ entry.content }}</p>
        <p class="detail-signature">Thương thật nhiều ♡</p>
      </div>
      <div class="detail-footer">
        <div class="author-info">
          <span class="author-avatar" aria-hidden="true">{{
            entry.createdBy?.displayName?.trim()?.charAt(0) || "♥"
          }}</span>
          <div class="author-text">
            <strong>{{
              entry.createdBy?.displayName || "Người thương"
            }}</strong>
            <span>Người viết</span>
          </div>
        </div>
        <div v-if="mine" class="detail-actions">
          <button
            type="button"
            class="diary-secondary"
            :disabled="busy"
            @click="emit('edit', entry)"
          >
            ✎ Chỉnh sửa
          </button>
          <button
            type="button"
            class="detail-delete"
            :disabled="busy"
            @click="emit('delete', entry)"
            aria-label="Xóa thư"
          >
            🗑
          </button>
        </div>
      </div>
      <RouterLink
        class="detail-map-link"
        :to="{ path: '/love-map', query: { diary: entry.id } }"
        >📍 Xem hoặc gắn địa điểm trên bản đồ →</RouterLink
      >
      <p class="detail-bottom">♡ Một mảnh ký ức của chúng mình ♡</p>
    </section>
  </div>
</template>
