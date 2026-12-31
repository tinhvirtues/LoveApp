<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import GiftEffect from "../../../../components/GiftEffect.vue";
import {
  FIREWORK_SHOW_MS,
  FIREWORK_TEMPLATES,
  randomFireworkTemplate,
} from "../../../../utils/fireworkTemplates";

const selected = ref(FIREWORK_TEMPLATES[0].id);
const playKey = ref(0);
const playing = ref(true);
const previewTheme = ref("rainbow");
let clearTimer = null;

function play(template = selected.value) {
  if (clearTimer) clearTimeout(clearTimer);
  selected.value = template;
  playing.value = true;
  playKey.value += 1; // remount to restart CSS animations
  clearTimer = setTimeout(() => {
    playing.value = false;
  }, FIREWORK_SHOW_MS);
}

function playRandom() {
  play(randomFireworkTemplate(selected.value));
}

onBeforeUnmount(() => {
  if (clearTimer) clearTimeout(clearTimer);
});
</script>

<template>
  <main class="page fireworks-showcase">
    <header class="showcase-heading">
      <div>
        <p class="eyebrow">🎆 Thử hiệu ứng trước khi gửi</p>
        <h1>Bầu trời pháo hoa</h1>
      </div>
      <RouterLink class="showcase-back" to="/interactions"
        >← Về tương tác</RouterLink
      >
    </header>

    <div class="fireworks-stage">
      <div class="fireworks-stars" aria-hidden="true"></div>
      <div class="fireworks-moon" aria-hidden="true">✦</div>
      <GiftEffect
        v-if="playing"
        :key="playKey"
        kind="firework"
        :variant="selected"
        :theme="previewTheme"
      />
      <div class="fireworks-horizon" aria-hidden="true"></div>
      <p class="fireworks-stage-caption">
        {{ FIREWORK_TEMPLATES.find((item) => item.id === selected)?.title }}
      </p>
    </div>

    <div class="fireworks-choices" role="group" aria-label="Chọn mẫu pháo hoa">
      <button
        v-for="item in FIREWORK_TEMPLATES"
        :key="item.id"
        class="fireworks-choice"
        :class="{ 'fireworks-choice--active': selected === item.id }"
        type="button"
        :aria-pressed="selected === item.id"
        @click="play(item.id)"
      >
        <span class="choice-title"
          ><span aria-hidden="true">{{ item.symbol }}</span>
          {{ item.title }}</span
        >
        <span class="choice-description">{{ item.description }}</span>
      </button>
      <button class="fireworks-random" type="button" @click="playRandom">
        🎲 Bắn ngẫu nhiên
      </button>
    </div>
    <div class="showcase-options">
      <label for="fireworks-theme">🎨 Màu sắc xem thử</label>
      <select id="fireworks-theme" v-model="previewTheme" @change="play()">
        <option value="rainbow">🌈 Nhiều màu</option>
        <option value="pink">💗 Hồng lãng mạn</option>
        <option value="gold">✨ Vàng ấm</option>
        <option value="lavender">💜 Tím pastel</option>
      </select>
      <small
        >Kiểu Thác vàng và Đại tiệc sắc màu có bảng màu đặc trưng riêng.</small
      >
    </div>
  </main>
</template>

<style scoped src="./styles.css"></style>
