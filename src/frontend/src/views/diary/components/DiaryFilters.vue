<script setup lang="ts">
import { MOODS } from "../constants";

defineProps({ search: { type: String, default: "" }, mood: { type: String, default: "" } });
const emit = defineEmits<{ "update:search": [value: string]; search: []; "update:mood": [value: string] }>();
function onSearchInput(event: Event) { emit("update:search", (event.target as HTMLInputElement).value); }
</script>

<template>
  <div class="diary-filters">
    <form class="diary-search" role="search" @submit.prevent="emit('search')">
      <span aria-hidden="true">⌕</span>
      <input :value="search" aria-label="Tìm kiếm trong nhật ký" maxlength="100"
        placeholder="Tìm một kỷ niệm, câu chuyện..." @input="onSearchInput" />
      <button type="submit">Tìm</button>
    </form>
    <div class="mood-filters" aria-label="Lọc theo tâm trạng">
      <button type="button" :class="['filter-pill', { active: !mood }]" :aria-pressed="!mood"
        @click="emit('update:mood', '')">Tất cả</button>
      <button v-for="m in MOODS" :key="m.code" type="button"
        :class="['filter-pill', { active: mood === m.code }]" :aria-pressed="mood === m.code"
        @click="emit('update:mood', m.code)">{{ m.icon }} {{ m.label }}</button>
    </div>
  </div>
</template>
