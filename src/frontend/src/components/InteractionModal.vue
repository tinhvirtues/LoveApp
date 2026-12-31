<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { getAvatarUrl, isImageUrl } from "../utils/avatar";
import { useLoveStore } from "../stores/love";
import GiftEffect from "./GiftEffect.vue";
import { FIREWORK_SHOW_MS, fireworkTemplateFromId } from "../utils/fireworkTemplates";
import { FLOWER_SHOW_MS, flowerTemplateFromId } from "../utils/flowerTemplates";

const love = useLoveStore();
const router = useRouter();
const meta = computed(() => love.interactionMeta(love.incoming?.type));

const showGiftEffect = ref(false);
let effectTimer = null;

watch(
  () => [love.incoming?.id, love.incoming?.type],
  ([id, type]) => {
    if (effectTimer) clearTimeout(effectTimer);
    showGiftEffect.value = Boolean(id) && ["flower", "firework"].includes(type);
    if (showGiftEffect.value) {
      effectTimer = setTimeout(() => { showGiftEffect.value = false; },
        type === "firework" ? FIREWORK_SHOW_MS : FLOWER_SHOW_MS);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => { if (effectTimer) clearTimeout(effectTimer); });

const partnerAvatarFailed = ref(false);

const partnerAvatarUrl = computed(() => {
  return getAvatarUrl(love.couple?.partner?.avatar);
});

const isScheduledGift = computed(() => Boolean(love.incoming?.scheduledGiftId));

function reply() {
  love.clearIncoming();
  router.push("/interactions");
}

function openScheduledGift() {
  const giftId = love.incoming?.scheduledGiftId;

  if (!giftId) return;

  love.clearIncoming();
  router.push(`/gifts/received/${giftId}`);
}
</script>

<template>
  <div
    v-if="love.incoming"
    class="modal-backdrop"
    @click.self="love.clearIncoming()"
  >
    <div v-if="showGiftEffect" class="incoming-gift-stage" aria-hidden="true">
      <GiftEffect
        :key="love.incoming.id"
        :kind="love.incoming.type"
        :variant="love.incoming.type === 'firework'
          ? fireworkTemplateFromId(love.incoming.id)
          : flowerTemplateFromId(love.incoming.id)"
      />
    </div>
    <section class="interaction-modal">
      <button class="modal-close" @click="love.clearIncoming()">×</button>
      <div class="person-avatar">
        <img
          v-if="partnerAvatarUrl && !partnerAvatarFailed"
          :src="partnerAvatarUrl"
          :alt="love.couple.partner.displayName"
          class="avatar-image"
          @error="partnerAvatarFailed = true"
        />

        <span v-else class="avatar-fallback">
          {{
            isImageUrl(love.couple.partner.avatar)
              ? "🥰"
              : love.couple.partner.avatar || "🥰"
          }}
        </span>
      </div>
      <div class="modal-hearts">💗 💕 💗</div>
      <h2 v-if="isScheduledGift">
        {{ love.incoming.sender.displayName }}
        đã gửi bạn một món quà bí mật 🎁
      </h2>

      <h2 v-else>
        {{ love.incoming.sender.displayName }} vừa
        {{ meta.label.toLowerCase() }} bạn!
      </h2>

      <p>{{ love.incoming.message }}</p>

      <button
        v-if="isScheduledGift"
        class="primary-btn"
        @click="openScheduledGift"
      >
        🎁 Mở món quà đặc biệt
      </button>

      <button v-else class="primary-btn" @click="reply">Tương tác lại</button>
    </section>
  </div>
</template>

<style scoped>
.interaction-modal {
  position: relative;
  overflow: hidden;
  z-index: 1;
}

/* Overlay may extend across backdrop; popup stays interactive on top. */
.incoming-gift-stage {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}
.interaction-modal > :not(.gift-effect) {
  position: revert-rule;
  z-index: 6;
}
</style>
