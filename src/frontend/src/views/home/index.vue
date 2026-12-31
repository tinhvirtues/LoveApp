<script setup lang="ts">
import { computed, ref } from "vue";
import { getAvatarUrl, isImageUrl } from "../../utils/avatar";
import { resolveMediaUrl } from "../../utils/media";
import QuickActionButton from "../../components/QuickActionButton.vue";
import { useLoveStore } from "../../stores/love";

const love = useLoveStore();
const busy = ref("");

const heroStyle = computed(() => {
  const backgroundUrl = resolveMediaUrl(love.couple?.backgroundImageUrl);
  if (!backgroundUrl) return undefined;

  return {
    backgroundImage: `linear-gradient(rgba(255,255,255,.08), rgba(65,43,72,.22)), url(${JSON.stringify(backgroundUrl)})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };
});
const currentAvatarFailed = ref(false);
const partnerAvatarFailed = ref(false);

const currentAvatarUrl = computed(() => {
  return getAvatarUrl(love.couple?.currentUser?.avatar);
});

const partnerAvatarUrl = computed(() => {
  return getAvatarUrl(love.couple?.partner?.avatar);
});

async function send(item) {
  busy.value = item.code;
  try {
    await love.sendInteraction(item.code, item.defaultMessage);
  } finally {
    busy.value = "";
  }
}

const formattedStartDate = computed(() => {
  const startDate = love.couple?.startDate;

  if (!startDate) return "";

  const date = new Date(startDate);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
});
</script>

<template>
  <div v-if="love.couple" class="page dashboard-page">
    <section class="hero-card" :style="heroStyle">
      <div class="hero-sky"></div>
      <div class="hero-content">
        <p class="hero-script">{{ love.couple.heroTitle }}</p>

        <div class="couple-row">
          <!-- Người dùng hiện tại -->
          <div class="person-card">
            <div class="person-avatar">
              <img
                v-if="currentAvatarUrl && !currentAvatarFailed"
                :src="currentAvatarUrl"
                :alt="love.couple.currentUser.displayName"
                class="avatar-image"
                @error="currentAvatarFailed = true"
              />

              <span v-else class="avatar-fallback">
                {{
                  isImageUrl(love.couple.currentUser.avatar)
                    ? "🥰"
                    : love.couple.currentUser.avatar || "🥰"
                }}
              </span>
            </div>

            <strong> {{ love.couple.currentUser.displayName }} ♥ </strong>
          </div>

          <!-- Số ngày bên nhau -->
          <!-- Trái tim đếm ngày -->
          <div class="days-heart-wrap">
            <span class="heart-spark heart-spark-left" aria-hidden="true">
              ♥
            </span>

            <div
              class="days-heart"
              :aria-label="`${love.couple.daysTogether} ngày`"
            >
              <svg class="heart-shape" viewBox="0 0 200 180" aria-hidden="true">
                <defs>
                  <linearGradient
                    id="homeHeartGradient"
                    x1="0%"
                    y1="0%"
                    x2="25%"
                    y2="100%"
                  >
                    <stop offset="0%" stop-color="#ff93b2" />
                    <stop offset="45%" stop-color="#f95688" />
                    <stop offset="100%" stop-color="#ed4777" />
                  </linearGradient>
                </defs>

                <path
                  d="M100 168
           C82 151 15 107 15 65
           C15 32 39 17 66 17
           C82 17 93 27 100 38
           C107 27 118 17 134 17
           C161 17 185 32 185 65
           C185 107 118 151 100 168 Z"
                  fill="url(#homeHeartGradient)"
                  stroke="#ffc0d0"
                  stroke-width="4"
                />

                <path
                  d="M33 68 C32 43 47 29 67 29"
                  fill="none"
                  stroke="white"
                  stroke-opacity=".55"
                  stroke-width="7"
                  stroke-linecap="round"
                />
              </svg>

              <strong class="days-count">
                {{ love.couple.daysTogether }}
              </strong>

              <span class="days-subtitle"> Ngày </span>
            </div>

            <span class="heart-spark heart-spark-right" aria-hidden="true">
              ♥
            </span>
          </div>

          <!-- Người yêu -->
          <div class="person-card">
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

            <strong> {{ love.couple.partner.displayName }} ♥ </strong>
          </div>
        </div>

        <!-- Thẻ lời nhắn tình yêu -->
        <div
          v-if="love.couple.loveQuote || formattedStartDate"
          class="hero-quote"
        >
          <div class="quote-ornament" aria-hidden="true">
            <span class="ornament-line"></span>
            <span class="ornament-heart">♥</span>
            <span class="ornament-line"></span>
          </div>

          <p v-if="love.couple.loveQuote" class="quote-content">
            {{ love.couple.loveQuote }}
          </p>

          <div v-if="formattedStartDate" class="love-start-date">
            <span>
              📅💖:
              <strong>{{ formattedStartDate }}</strong>
            </span>
          </div>
        </div>
      </div>
    </section>

    <section class="section-block">
      <div class="section-heading">
        <div>
          <p class="eyebrow">Gửi yêu thương ngay</p>
          <h2>Thao tác nhanh</h2>
        </div>
        <RouterLink to="/interactions" class="text-link"
          >Xem tất cả →</RouterLink
        >
      </div>
      <div v-if="love.quickInteractionTypes.length" class="quick-grid">
        <QuickActionButton
          v-for="item in love.quickInteractionTypes"
          :key="item.code"
          :icon="item.icon"
          :label="item.label"
          :busy="busy === item.code"
          @click="send(item)"
        />
      </div>
      <div v-else class="empty-state">
        Chưa cấu hình thao tác nhanh trong PostgreSQL.
      </div>
    </section>

    <section class="mini-grid">
      <article class="mini-card">
        <span>💌</span>
        <div>
          <strong>{{ love.history.length }}</strong>
          <p>Khoảnh khắc tương tác đã lưu</p>
        </div>
      </article>
      <article class="mini-card">
        <span>🔔</span>
        <div>
          <strong>{{ love.unreadCount }}</strong>
          <p>Tương tác chưa đọc</p>
        </div>
      </article>
    </section>
  </div>

  <div v-else class="page loading-card">Đang tải dữ liệu... 💗</div>
</template>

<style scoped src="./styles.css"></style>
