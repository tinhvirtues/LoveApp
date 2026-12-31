<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import GiftEffect from "../../../../components/GiftEffect.vue";
import {
  FLOWER_SHOW_MS,
  FLOWER_TEMPLATES,
  randomFlowerTemplate,
} from "../../../../utils/flowerTemplates";

const selected = ref(FLOWER_TEMPLATES[0].id);
const selectedTheme = ref("rose");
const playKey = ref(0);
const playing = ref(true);
let clearTimer = null;

function play(template = selected.value) {
  if (clearTimer) clearTimeout(clearTimer);
  selected.value = template;
  playing.value = true;
  playKey.value += 1;
  clearTimer = setTimeout(() => {
    playing.value = false;
  }, FLOWER_SHOW_MS);
}

function playRandom() {
  play(randomFlowerTemplate(selected.value));
}

function changeTheme(theme) {
  selectedTheme.value = theme;
  play(selected.value);
}

onBeforeUnmount(() => {
  if (clearTimer) clearTimeout(clearTimer);
});
</script>

<template>
  <main class="page flowers-showcase">
    <header class="showcase-heading">
      <div>
        <p class="eyebrow">💐 Thử hiệu ứng trước khi gửi</p>
        <h1>Khu vườn hoa yêu thương</h1>
      </div>
      <RouterLink class="showcase-back" to="/interactions"
        >← Về tương tác</RouterLink
      >
    </header>

    <div class="flowers-stage">
      <div class="flowers-glow" aria-hidden="true"></div>
      <div class="flowers-ground" aria-hidden="true"></div>
      <GiftEffect
        v-if="playing"
        :key="playKey"
        kind="flower"
        :theme="selectedTheme"
        :variant="selected"
      />
      <p class="flowers-stage-caption">
        {{ FLOWER_TEMPLATES.find((item) => item.id === selected)?.title }}
      </p>
    </div>

    <div class="theme-choices" role="group" aria-label="Chọn loại hoa">
      <button
        class="theme-choice"
        :class="{ 'theme-choice--active': selectedTheme === 'rose' }"
        type="button"
        @click="changeTheme('rose')"
      >
        🌹 Hoa hồng
      </button>
      <button
        class="theme-choice"
        :class="{ 'theme-choice--active': selectedTheme === 'tulip' }"
        type="button"
        @click="changeTheme('tulip')"
      >
        🌷 Tulip
      </button>
      <button
        class="theme-choice"
        :class="{ 'theme-choice--active': selectedTheme === 'sunflower' }"
        type="button"
        @click="changeTheme('sunflower')"
      >
        🌻 Hướng dương
      </button>
    </div>

    <div class="flowers-choices" role="group" aria-label="Chọn mẫu hoa">
      <button
        v-for="item in FLOWER_TEMPLATES"
        :key="item.id"
        class="flowers-choice"
        :class="{ 'flowers-choice--active': selected === item.id }"
        type="button"
        :aria-pressed="selected === item.id"
        @click="play(item.id)"
      >
        <span class="flowers-choice-title"
          ><span aria-hidden="true">{{ item.symbol }}</span>
          {{ item.title }}</span
        >
        <span class="flowers-choice-description">{{ item.description }}</span>
      </button>
      <button class="flowers-random" type="button" @click="playRandom">
        🎲 Xem ngẫu nhiên
      </button>
    </div>
  </main>
</template>

<style scoped src="./styles.css"></style>
