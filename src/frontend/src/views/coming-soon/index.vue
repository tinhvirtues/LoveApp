<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const title = computed(() => route.meta.title || "Tính năng");
const icon = computed(() => route.meta.icon || "💗");
</script>

<template>
  <div class="page coming-page">
    <section class="coming-card">
      <div class="coming-icon">{{ icon }}</div>
      <p class="eyebrow">Tính năng đang phát triển</p>
      <h1>{{ title }}</h1>
      <p>
        Tính năng này đang được phát triển, bạn có thể gửi yêu thương trước khi
        tính năng chính thức ra mắt!
      </p>
      <RouterLink to="/interactions" class="primary-btn inline"
        >Gửi yêu thương trước 💕</RouterLink
      >
    </section>
  </div>
</template>
