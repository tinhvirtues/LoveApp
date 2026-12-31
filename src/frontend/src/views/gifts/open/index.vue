<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import api from "../../../services/api";
import GiftEffect from "../../../components/GiftEffect.vue";
import {
  FIREWORK_SHOW_MS,
  fireworkTemplateFromId,
} from "../../../utils/fireworkTemplates";
import { FLOWER_SHOW_MS, flowerTemplateFromId } from "../../../utils/flowerTemplates";

const route = useRoute();
const gift = ref(null);
const loading = ref(false);
const opening = ref(false);
const error = ref("");
const effectVisible = ref(false);
const effectKey = ref(0);
let effectTimer = null;

const isOpened = computed(() => gift.value?.isOpened === true);
const presentationInfo = computed(
  () =>
    ({
      box: { icon: "🎁", label: "Hộp quà bí mật" },
      letter: { icon: "💌", label: "Thư tay dành riêng" },
      bouquet: { icon: "💐", label: "Bó hoa bất ngờ" },
    })[gift.value?.presentation] || { icon: "🎁", label: "Một điều bất ngờ" },
);

const giftIcon = computed(() => {
  if (gift.value?.kind === "firework") return "🎆";
  return (
    { rose: "🌹", tulip: "🌷", sunflower: "🌻" }[gift.value?.theme] || "💐"
  );
});

const giftDate = computed(() => {
  if (!gift.value?.sendAtUtc) return "";
  const date = new Date(gift.value.sendAtUtc);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
});

const animationVariant = computed(() => {
  if (!gift.value) return "";
  return gift.value.kind === "firework"
    ? fireworkTemplateFromId(gift.value.id)
    : flowerTemplateFromId(gift.value.id);
});

function playGiftEffect() {
  if (!gift.value) return;
  if (effectTimer) clearTimeout(effectTimer);
  effectKey.value += 1;
  effectVisible.value = true;
  effectTimer = setTimeout(
    () => {
      effectVisible.value = false;
    },
    gift.value.kind === "firework" ? FIREWORK_SHOW_MS : FLOWER_SHOW_MS,
  );
}

async function loadGift() {
  if (effectTimer) clearTimeout(effectTimer);
  effectVisible.value = false;
  loading.value = true;
  error.value = "";
  gift.value = null;
  try {
    const { data } = await api.get(`/gifts/received/${route.params.id}`);
    gift.value = data;
  } catch (err) {
    error.value =
      err.response?.data?.message ||
      "Không tìm thấy quà hoặc quà chưa đến giờ nhận.";
  } finally {
    loading.value = false;
  }
}

async function openGift() {
  if (!gift.value || opening.value || isOpened.value) return;
  opening.value = true;
  error.value = "";
  try {
    const { data } = await api.post(`/gifts/received/${gift.value.id}/open`);
    gift.value = data;
    playGiftEffect();
  } catch (err) {
    error.value =
      err.response?.data?.message || "Không thể mở quà. Hãy thử lại.";
  } finally {
    opening.value = false;
  }
}

watch(() => route.params.id, loadGift, { immediate: true });
onBeforeUnmount(() => {
  if (effectTimer) clearTimeout(effectTimer);
});
</script>

<template>
  <div class="page gift-reception">
    <nav class="gift-breadcrumb" aria-label="Điều hướng">
      <RouterLink to="/history">← Lịch sử yêu thương</RouterLink>
      <span aria-hidden="true">/</span>
      <span>Món quà đặc biệt</span>
    </nav>

    <section v-if="loading" class="gift-feedback" role="status">
      <span class="feedback-icon">💌</span>
      <h1>Một món quà đang đến…</h1>
      <p>Đợi một chút nhé, có ai đó đang gửi thật nhiều yêu thương.</p>
    </section>

    <section v-else-if="error && !gift" class="gift-feedback">
      <span class="feedback-icon">🌷</span>
      <h1>Chưa thể mở quà</h1>
      <p>{{ error }}</p>
      <RouterLink class="gift-return" to="/history"
        >← Quay về lịch sử</RouterLink
      >
    </section>

    <section
      v-else-if="gift"
      class="gift-stage"
      :class="[`gift-stage--${gift.kind}`, { 'gift-stage--opened': isOpened }]"
    >
      <div class="stage-orbit stage-orbit--one" aria-hidden="true"></div>
      <div class="stage-orbit stage-orbit--two" aria-hidden="true"></div>
      <span class="stage-spark stage-spark--one" aria-hidden="true">✦</span>
      <span class="stage-spark stage-spark--two" aria-hidden="true">✧</span>
      <span class="stage-spark stage-spark--three" aria-hidden="true">✧</span>
      <span class="stage-spark stage-spark--four" aria-hidden="true">✦</span>

      <div class="stage-content">
        <div class="stage-topline">
          <span>✧ A LITTLE SURPRISE</span
          ><span>{{ presentationInfo.label }}</span>
        </div>

        <template v-if="!isOpened">
          <header class="gift-heading">
            <div class="gift-kicker">MỘT ĐIỀU NHỎ, MỘT TÌNH YÊU LỚN</div>
            <h1>Có một món quà<br /><em>chỉ dành cho bạn.</em></h1>
            <p>
              {{ gift.senderName }} đã để dành một bất ngờ nhỏ cho khoảnh khắc
              này.
            </p>
          </header>

          <div
            class="gift-artifact"
            :class="`gift-artifact--${gift.presentation}`"
            aria-hidden="true"
          >
            <div class="artifact-aura"></div>
            <div class="artifact-platform"></div>
            <div class="artifact-emblem">
              <div v-if="gift.presentation === 'box'" class="illustration-box">
                <span class="giftbox-base"></span>
                <span class="giftbox-ribbon"></span>
                <span class="giftbox-lid"></span>
                <span class="giftbox-bow giftbox-bow--left"></span>
                <span class="giftbox-bow giftbox-bow--right"></span>
                <span class="giftbox-knot"></span>
              </div>
              <div
                v-else-if="gift.presentation === 'letter'"
                class="illustration-letter"
              >
                <span class="envelope-paper">to my love ♡</span>
                <span class="envelope-body"></span>
                <span class="envelope-flap"></span>
                <span class="envelope-seal">♥</span>
              </div>
              <span v-else class="illustration-bouquet">💐</span>
            </div>
            <div class="artifact-decoration artifact-decoration--a">✦</div>
            <div class="artifact-decoration artifact-decoration--b">♥</div>
            <div class="artifact-decoration artifact-decoration--c">✧</div>
          </div>

          <div class="gift-open-area">
            <div class="gift-time">🕊️ Gửi vào {{ giftDate }}</div>
            <button
              class="open-gift-btn"
              type="button"
              :disabled="opening"
              @click="openGift"
            >
              {{ opening ? "Đang mở món quà…" : "Mở món quà của bạn" }}
              <span v-if="!opening" aria-hidden="true">✧</span>
            </button>
            <p>Chạm để khám phá điều bất ngờ bên trong ♡</p>
          </div>
        </template>

        <template v-else>
          <div class="gift-revealed">
            <span class="revealed-kicker">✦ BẤT NGỜ ĐÃ ĐƯỢC MỞ ✦</span>
            <div class="revealed-icon" aria-hidden="true">{{ giftIcon }}</div>
            <h1>
              {{ gift.kind === "flower" ? "Một vườn hoa" : "Một bầu trời"
              }}<br /><em>dành riêng cho bạn.</em>
            </h1>
            <p class="revealed-subtitle">
              Một chút yêu thương từ {{ gift.senderName }} 💗
            </p>

            <article class="gift-letter">
              <div class="letter-flower" aria-hidden="true">❀</div>
              <div class="letter-eyebrow">DÀNH RIÊNG CHO NGƯỜI MÌNH THƯƠNG</div>
              <span class="quote-mark" aria-hidden="true">“</span>
              <p>{{ gift.message }}</p>
              <div class="letter-divider" aria-hidden="true">♡</div>
              <div class="gift-signature">
                Với tất cả yêu thương,<br /><strong>{{
                  gift.senderName
                }}</strong>
              </div>
            </article>

            <div class="revealed-actions">
              <button class="replay-btn" type="button" @click="playGiftEffect">
                {{
                  gift.kind === "flower"
                    ? "🌷 Xem lại hoa"
                    : "🎆 Bắn pháo hoa lần nữa"
                }}
              </button>
              <RouterLink class="gift-history-link" to="/history"
                >Về lịch sử <span aria-hidden="true">→</span></RouterLink
              >
            </div>
            <p class="revealed-date">{{ giftDate }}</p>
          </div>
        </template>
        <p v-if="error" class="gift-error" role="alert">{{ error }}</p>
      </div>
    </section>

    <Teleport to="body">
      <div
        v-if="effectVisible && gift"
        :key="effectKey"
        class="gift-full-effect"
        :class="{ 'gift-full-effect--firework': gift.kind === 'firework' }"
        aria-hidden="true"
      >
        <GiftEffect
          :kind="gift.kind"
          :theme="gift.theme"
          :variant="animationVariant"
        />
      </div>
    </Teleport>
  </div>
</template>

<style scoped src="./styles.css"></style>
