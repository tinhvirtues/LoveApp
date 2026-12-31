<script setup lang="ts">
import { ref } from "vue";
import { useLoveStore } from "../../stores/love";
import { onBeforeUnmount } from "vue";
import GiftEffect from "../../components/GiftEffect.vue";
import {
  FIREWORK_SHOW_MS,
  FIREWORK_TEMPLATES,
  fireworkTemplateFromId,
} from "../../utils/fireworkTemplates";
import {
  FLOWER_SHOW_MS,
  FLOWER_TEMPLATES,
  flowerTemplateFromId,
} from "../../utils/flowerTemplates";

const love = useLoveStore();
const sending = ref("");
const customMessages = ref({});

function formatDefaultMessage(message) {
  const senderName =
    love.couple?.currentUser?.displayName ||
    love.couple?.currentUser?.username ||
    "Mình";

  return (message || "").replace(/\{sender\}/gi, senderName);
}

const activeGiftEffect = ref("");
const activeFireworkVariant = ref("");
const activeFlowerVariant = ref("");
const effectKey = ref(0);

let effectTimer = null;

function playGiftEffect(kind, interactionId) {
  if (effectTimer) clearTimeout(effectTimer);

  activeGiftEffect.value = kind;
  activeFireworkVariant.value =
    kind === "firework" ? fireworkTemplateFromId(interactionId) : "";
  activeFlowerVariant.value =
    kind === "flower" ? flowerTemplateFromId(interactionId) : "";
  effectKey.value += 1;

  effectTimer = setTimeout(
    () => {
      activeGiftEffect.value = "";
    },
    kind === "firework" ? FIREWORK_SHOW_MS : FLOWER_SHOW_MS,
  );
}

onBeforeUnmount(() => {
  if (effectTimer) clearTimeout(effectTimer);
});

async function send(item) {
  sending.value = item.code;
  try {
    const message = customMessages.value[item.code]?.trim() || null;

    const sentInteraction = await love.sendInteraction(item.code, message);

    customMessages.value[item.code] = "";

    if (item.code === "flower" || item.code === "firework") {
      playGiftEffect(item.code, sentInteraction.id);
    }
  } finally {
    sending.value = "";
  }
}
</script>

<template>
  <div class="page">
    <Teleport to="body">
      <div
        v-if="activeGiftEffect"
        class="gift-screen-effect"
        :class="{
          'gift-screen-effect--firework': activeGiftEffect === 'firework',
        }"
      >
        <GiftEffect
          :key="effectKey"
          :kind="activeGiftEffect"
          :variant="
            activeGiftEffect === 'firework'
              ? activeFireworkVariant
              : activeFlowerVariant
          "
        />

        <span class="gift-screen-message">
          {{
            activeGiftEffect === "flower"
              ? "Đã gửi một bó hoa yêu thương 💐"
              : "Một màn pháo hoa dành cho người ấy 🎆"
          }}
        </span>
      </div>
    </Teleport>
    <section class="page-title">
      <p class="eyebrow">Chạm nhẹ một chút</p>
      <h1>Tương tác với người yêu</h1>
      <p>Những hành động nhỏ nhưng chứa đựng thật nhiều yêu thương 💕</p>
    </section>

    <section class="effect-showcase" aria-label="Khám phá hiệu ứng quà tặng">
      <div class="effect-showcase__intro">
        <span class="effect-showcase__tag">✨ THỬ HIỆU ỨNG</span>
      </div>
      <div class="effect-showcase__cards">
        <RouterLink
          to="/flowers-preview"
          class="effect-preview-card effect-preview-card--flowers"
        >
          <span class="effect-preview-card__art" aria-hidden="true"
            >🌷<span>🌸</span>💐</span
          >
          <span class="effect-preview-card__copy">
            <strong>Tặng hoa</strong>
            <small
              >{{ FLOWER_TEMPLATES.length }} mẫu dịu dàng · 3 chủ đề hoa</small
            >
            <span class="effect-preview-card__action"
              >Xem thử hiệu ứng <span aria-hidden="true">→</span></span
            >
          </span>
        </RouterLink>
        <RouterLink
          to="/fireworks-preview"
          class="effect-preview-card effect-preview-card--fireworks"
        >
          <span class="effect-preview-card__art" aria-hidden="true"
            >🎇<span>✨</span>🎆</span
          >
          <span class="effect-preview-card__copy">
            <strong>Bắn pháo hoa</strong>
            <small
              >{{ FIREWORK_TEMPLATES.length }} mẫu rực rỡ · Nhiều bảng
              màu</small
            >
            <span class="effect-preview-card__action"
              >Xem thử hiệu ứng <span aria-hidden="true">→</span></span
            >
          </span>
        </RouterLink>
      </div>
    </section>

    <section v-if="love.interactionTypes.length" class="interaction-grid">
      <article
        v-for="item in love.interactionTypes"
        :key="item.code"
        class="interaction-card"
      >
        <div class="interaction-icon">{{ item.icon }}</div>
        <h3>{{ item.label }}</h3>
        <p>{{ item.description }}</p>
        <input
          v-model="customMessages[item.code]"
          :placeholder="formatDefaultMessage(item.defaultMessage)"
          maxlength="500"
        />
        <button
          class="primary-btn"
          :disabled="sending === item.code"
          @click="send(item)"
        >
          {{ sending === item.code ? "Đang gửi..." : "Gửi ngay" }}
        </button>
      </article>
    </section>
    <div v-else class="empty-state">
      Chưa có loại tương tác nào được bật trong PostgreSQL.
    </div>
  </div>
</template>

<style scoped src="./styles.css"></style>
