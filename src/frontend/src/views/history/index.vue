<script setup lang="ts">
import { computed, onMounted } from "vue";
import { getAvatarUrl, isImageUrl } from "../../utils/avatar";
import { useLoveStore } from "../../stores/love";

const love = useLoveStore();
const items = computed(() => love.history);

function dateText(value) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function onAvatarError(event: Event) {
  const img = event.target as HTMLImageElement | null;
  if (!img) return;

  img.style.display = "none";

  const fallback = document.createElement("span");
  fallback.className = "history-avatar-emoji";
  fallback.textContent = "🥰";

  img.parentElement?.appendChild(fallback);
}

onMounted(async () => {
  await love.loadHistory();
  if (love.unreadCount) await love.markAllRead();
});
</script>

<template>
  <div class="page">
    <section class="page-title">
      <p class="eyebrow">Những điều đáng nhớ</p>
      <h1>Lịch sử tương tác</h1>
      <p>Những khoảnh khắc nhỏ tạo nên hành trình yêu thương của chúng ta 💗</p>
    </section>

    <section class="history-card">
      <div v-if="!items.length" class="empty-state">
        Chưa có tương tác nào. Hãy gửi điều đầu tiên nhé 💌
      </div>
      <article v-for="item in items" :key="item.id" class="history-row">
        <div class="history-icon">
          {{ love.interactionMeta(item.type).icon }}
        </div>
        <div class="history-avatar">
          <img
            v-if="isImageUrl(item.sender?.avatar)"
            :src="getAvatarUrl(item.sender.avatar)"
            :alt="item.sender.displayName"
            class="history-avatar-image"
            @error="onAvatarError"
          />

          <span v-else class="history-avatar-emoji">
            {{ item.sender?.avatar || "🥰" }}
          </span>
        </div>
        <div class="history-content">
          <strong
            >{{ item.sender.displayName }} →
            {{ item.receiver.displayName }}</strong
          >
          <p>{{ item.message }}</p>

          <RouterLink
            v-if="
              item.scheduledGiftId &&
              item.receiver.id === love.couple?.currentUser?.id
            "
            :to="`/gifts/received/${item.scheduledGiftId}`"
            class="gift-history-link"
          >
            🎁 Xem món quà đã nhận →
          </RouterLink>
        </div>
        <time>{{ dateText(item.createdAt) }}</time>
      </article>
    </section>
  </div>
</template>

<style scoped src="./styles.css"></style>
