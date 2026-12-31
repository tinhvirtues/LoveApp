<script setup lang="ts">
import type { PropType } from "vue";
import type { DiaryEntry } from "../../../types/models";
import DiaryCard from "./DiaryCard.vue";
import { formatDate } from "../utils/dates";

defineProps({
  entries: { type: Array as PropType<DiaryEntry[]>, required: true },
  isMine: { type: Function as PropType<(entry: DiaryEntry) => boolean>, required: true },
  busy: { type: Boolean, default: false },
});
const emit = defineEmits<{ read: [entry: DiaryEntry]; edit: [entry: DiaryEntry]; delete: [entry: DiaryEntry] }>();
</script>

<template>
  <div class="diary-timeline">
    <div v-for="entry in entries" :key="entry.id" class="timeline-item">
      <div class="timeline-date">{{ formatDate(entry.diaryDate) }}</div>
      <DiaryCard :entry="entry" :mine="isMine(entry)" :busy="busy"
        @read="emit('read', $event)" @edit="emit('edit', $event)" @delete="emit('delete', $event)" />
    </div>
  </div>
</template>
