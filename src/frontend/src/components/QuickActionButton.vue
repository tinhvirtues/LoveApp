<script setup lang="ts">
defineProps({
  icon: String,
  label: String,
  busy: Boolean,
});

defineEmits(["click"]);
</script>

<template>
  <button class="quick-action" :disabled="busy" @click="$emit('click')">
    <span class="quick-icon">{{ icon }}</span>
    <span>{{ label }}</span>
  </button>
</template>
