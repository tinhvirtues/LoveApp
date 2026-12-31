<script setup lang="ts">
import type { PropType } from "vue";
import type { DiaryEntry } from "../../../types/models";
import { computed, ref, watch } from "vue";
import { moodMeta } from "../constants";
import { isValidIsoDate } from "../utils/dates";

const props = defineProps({ entries: { type: Array as PropType<DiaryEntry[]>, required: true } });
const emit = defineEmits<{ read: [entry: DiaryEntry] }>();
const today = new Date();
const month = ref(today.getMonth());
const year = ref(today.getFullYear());
const selected = ref("");
const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
let initializedFromEntries = false;

const byDate = computed(() => {
  const result = new Map<string, DiaryEntry[]>();
  for (const entry of props.entries) {
    if (!isValidIsoDate(entry.diaryDate)) continue;
    if (!result.has(entry.diaryDate)) result.set(entry.diaryDate, []);
    result.get(entry.diaryDate).push(entry);
  }
  return result;
});

watch(() => props.entries, (entries) => {
  if (!initializedFromEntries && entries.length) {
    const firstDate = entries.find((entry) => isValidIsoDate(entry.diaryDate))?.diaryDate;
    if (firstDate) {
      year.value = Number(firstDate.slice(0, 4));
      month.value = Number(firstDate.slice(5, 7)) - 1;
      initializedFromEntries = true;
    }
  }
  if (selected.value && !entries.some((e) => e.diaryDate === selected.value)) selected.value = "";
}, { immediate: true });

const cells = computed(() => {
  const offset = (new Date(year.value, month.value, 1).getDay() + 6) % 7;
  const lastDay = new Date(year.value, month.value + 1, 0).getDate();
  const list: Array<{ day: number; date: string; records: DiaryEntry[] } | null> = Array.from({ length: offset }, () => null);
  for (let d = 1; d <= lastDay; d++) {
    const date = `${year.value}-${String(month.value + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    list.push({ day: d, date, records: byDate.value.get(date) || [] });
  }
  return list;
});
const selectedEntries = computed(() => byDate.value.get(selected.value) || []);
const heading = computed(() => `Tháng ${month.value + 1}, ${year.value}`);
function changeMonth(diff: number) {
  const next = new Date(year.value, month.value + diff, 1);
  year.value = next.getFullYear();
  month.value = next.getMonth();
  selected.value = "";
}
function pickDay(cell: { day: number; date: string; records: DiaryEntry[] }) { selected.value = cell.date; }
</script>

<template>
  <section class="diary-calendar" aria-label="Lịch nhật ký">
    <div class="calendar-head">
      <button type="button" aria-label="Tháng trước" @click="changeMonth(-1)">‹</button>
      <h3>{{ heading }}</h3>
      <button type="button" aria-label="Tháng sau" @click="changeMonth(1)">›</button>
    </div>
    <div class="calendar-grid">
      <span v-for="day in weekdays" :key="day" class="calendar-weekday">{{ day }}</span>
      <template v-for="(cell, index) in cells" :key="cell?.date || `empty-${index}`">
        <span v-if="!cell" class="calendar-blank" aria-hidden="true"></span>
        <button v-else type="button" class="calendar-day"
          :class="{ 'has-entries': cell.records.length, selected: selected === cell.date }"
          :aria-label="`${cell.day}/${month + 1}/${year}, ${cell.records.length} bài nhật ký`"
          :aria-pressed="selected === cell.date" @click="pickDay(cell)">
          <span>{{ cell.day }}</span>
          <span class="calendar-emojis" aria-hidden="true">{{ cell.records.slice(0, 3).map(e => moodMeta(e.mood).icon).join(' ') }}</span>
        </button>
      </template>
    </div>
    <div v-if="selected" class="calendar-selected">
      <h4>{{ selected.split('-').reverse().join('/') }}</h4>
      <div v-if="selectedEntries.length" class="calendar-entries">
        <button v-for="entry in selectedEntries" :key="entry.id" type="button" @click="emit('read', entry)">
          <span>{{ moodMeta(entry.mood).icon }}</span>
          <span>{{ entry.title }}</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <p v-else>Ngày này chưa có bài nhật ký nào trong danh sách đã tải.</p>
    </div>
    <p class="calendar-note">Lịch hiển thị những bài đã tải. Bấm “Xem thêm nhật ký” để xem các bài cũ hơn.</p>
  </section>
</template>
