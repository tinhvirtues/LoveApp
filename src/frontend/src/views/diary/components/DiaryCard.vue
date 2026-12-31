<script setup lang="ts">
import type { PropType } from "vue";
import type { DiaryEntry } from "../../../types/models";
import { moodMeta } from "../constants";
import { formatDate, formatUpdate } from "../utils/dates";

const props = defineProps({
  entry: { type: Object as PropType<DiaryEntry>, required: true },
  mine: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
});
const emit = defineEmits<{ read: [entry: DiaryEntry]; edit: [entry: DiaryEntry]; delete: [entry: DiaryEntry] }>();
</script>

<template>
  <article class="diary-card">
    <div class="card-top">
      <div class="card-mood" :class="`mood-${moodMeta(entry.mood).color}`" :title="moodMeta(entry.mood).label">
        {{ moodMeta(entry.mood).icon }}
      </div>
      <div class="card-date"><span aria-hidden="true">▦</span> {{ formatDate(entry.diaryDate) }}</div>
    </div>
    <span class="mood-caption">{{ moodMeta(entry.mood).label }}</span>
    <h3>{{ entry.title }}</h3>
    <p class="diary-content collapsed">{{ entry.content }}</p>
    <button class="expand-link" type="button" :aria-label="`Đọc thư ${entry.title}`" @click="emit('read', entry)">
      💌 Đọc thư →
    </button>
    <div class="card-footer">
      <div class="author-info">
        <span class="author-avatar" aria-hidden="true">{{ entry.createdBy?.displayName?.trim()?.charAt(0) || "♥" }}</span>
        <div class="author-text">
          <strong>{{ entry.createdBy?.displayName || "Người thương" }}</strong>
          <span v-if="entry.updatedAt && entry.updatedAt !== entry.createdAt" :title="formatUpdate(entry.updatedAt)">Đã chỉnh sửa</span>
          <span v-else>Người viết</span>
        </div>
      </div>
      <div v-if="mine" class="card-actions">
        <button type="button" :disabled="busy" :aria-label="`Sửa bài ${entry.title}`" title="Chỉnh sửa" @click="emit('edit', entry)">✎</button>
        <button type="button" :disabled="busy" :aria-label="`Xóa bài ${entry.title}`" title="Xóa nhật ký" @click="emit('delete', entry)">🗑</button>
      </div>
    </div>
  </article>
</template>
