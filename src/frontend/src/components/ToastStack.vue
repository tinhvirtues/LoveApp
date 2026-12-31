<script setup lang="ts">
import { useLoveStore } from '../stores/love'

const love = useLoveStore()
</script>

<template>
  <div class="toast-stack">
    <button
      v-for="toast in love.toasts"
      :key="toast.id"
      class="toast"
      @click="love.removeToast(toast.id)"
    >
      {{ toast.message }}
    </button>
  </div>
</template>
