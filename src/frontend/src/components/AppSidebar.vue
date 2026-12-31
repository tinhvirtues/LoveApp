<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useLoveStore } from "../stores/love";

const route = useRoute();
const love = useLoveStore();

const items = computed(() => [
  { to: "/", icon: "🏠", label: "Trang chủ" },
  { to: "/new-year", icon: "🧧", label: "Năm mới" },
  { to: "/interactions", icon: "💗", label: "Tương tác" },
  { to: "/history", icon: "🕘", label: "Lịch sử", badge: love.unreadCount },
  { to: "/diary", icon: "📝", label: "Nhật ký" },
  { to: "/moments", icon: "📷", label: "Khoảnh khắc" },
  { to: "/love-map", icon: "🗺️", label: "Bản đồ" },
  { to: "/games", icon: "🎮", label: "Trò chơi" },
  { to: "/settings", icon: "⚙️", label: "Cài đặt" },
]);

const isActive = (to) =>
  to === "/" ? route.path === "/" : route.path.startsWith(to);
</script>

<template>
  <aside class="sidebar">
    <RouterLink to="/" class="brand">
      <span class="brand-heart">♥</span>
      <span>{{ love.couple?.siteName || "LoveTogether" }}</span>
    </RouterLink>

    <nav class="sidebar-nav">
      <RouterLink
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        class="nav-item"
        :class="{ active: isActive(item.to) }"
        :aria-label="item.label"
        :title="item.label"
      >
        <span class="nav-icon">{{ item.icon }}</span>
        <span>{{ item.label }}</span>
        <span v-if="item.badge" class="nav-badge">{{ item.badge }}</span>
      </RouterLink>
    </nav>

    <div v-if="love.couple?.sidebarNote" class="sidebar-note">
      <span>💞</span>
      <p>{{ love.couple.sidebarNote }}</p>
    </div>
  </aside>
</template>
