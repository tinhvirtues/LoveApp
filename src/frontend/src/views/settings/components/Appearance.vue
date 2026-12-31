<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { resolveMediaUrl } from "../../../utils/media";
import { useLoveStore } from "../../../stores/love";

const love = useLoveStore();

const backgroundInput = ref<HTMLInputElement | null>(null);
const musicInput = ref<HTMLInputElement | null>(null);
const backgroundFile = ref<File | null>(null);
const musicFile = ref<File | null>(null);
const backgroundPreviewUrl = ref("");
const musicPreviewUrl = ref("");
const backgroundBusy = ref(false);
const musicBusy = ref(false);
const errorMessage = ref("");

const savedBackgroundUrl = computed(() =>
  resolveMediaUrl(love.couple?.backgroundImageUrl),
);
const backgroundUrl = computed(
  () => backgroundPreviewUrl.value || savedBackgroundUrl.value,
);
const backgroundPreviewStyle = computed(() =>
  backgroundUrl.value
    ? { backgroundImage: `url(${JSON.stringify(backgroundUrl.value)})` }
    : undefined,
);
const savedMusicUrl = computed(() =>
  resolveMediaUrl(love.couple?.backgroundMusicUrl),
);
const musicUrl = computed(() => musicPreviewUrl.value || savedMusicUrl.value);

function revokeBlob(value) {
  if (value?.startsWith("blob:")) URL.revokeObjectURL(value);
}

function pickBackground() {
  backgroundInput.value?.click();
}

function pickMusic() {
  musicInput.value?.click();
}

function onBackgroundSelected(event: Event) {
  errorMessage.value = "";
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    errorMessage.value = "Vui lòng chọn file ảnh cho background.";
    (event.target as HTMLInputElement).value = "";
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    errorMessage.value = "Ảnh nền tối đa 10 MB.";
    (event.target as HTMLInputElement).value = "";
    return;
  }

  revokeBlob(backgroundPreviewUrl.value);
  backgroundFile.value = file;
  backgroundPreviewUrl.value = URL.createObjectURL(file);
}

function onMusicSelected(event: Event) {
  errorMessage.value = "";
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  const allowed = [".mp3", ".wav", ".ogg", ".m4a", ".webm"];
  const lowerName = file.name.toLowerCase();
  if (!allowed.some((extension) => lowerName.endsWith(extension))) {
    errorMessage.value = "Nhạc nền hỗ trợ MP3, WAV, OGG, M4A hoặc WEBM.";
    (event.target as HTMLInputElement).value = "";
    return;
  }
  if (file.size > 25 * 1024 * 1024) {
    errorMessage.value = "Nhạc nền tối đa 25 MB.";
    (event.target as HTMLInputElement).value = "";
    return;
  }

  revokeBlob(musicPreviewUrl.value);
  musicFile.value = file;
  musicPreviewUrl.value = URL.createObjectURL(file);
}

async function saveBackground() {
  if (!backgroundFile.value || backgroundBusy.value) return;
  backgroundBusy.value = true;
  errorMessage.value = "";
  try {
    const result = await love.uploadBackground(backgroundFile.value);
    love.pushToast(result?.message || "Đã cập nhật ảnh nền 🌷.");
    backgroundFile.value = null;
    revokeBlob(backgroundPreviewUrl.value);
    backgroundPreviewUrl.value = "";
    if (backgroundInput.value) backgroundInput.value.value = "";
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message || "Không thể cập nhật ảnh nền.";
  } finally {
    backgroundBusy.value = false;
  }
}

async function removeBackground() {
  if (backgroundBusy.value) return;
  backgroundBusy.value = true;
  errorMessage.value = "";
  try {
    const result = await love.removeBackground();
    love.pushToast(result?.message || "Đã xoá ảnh nền tuỳ chỉnh.");
    backgroundFile.value = null;
    revokeBlob(backgroundPreviewUrl.value);
    backgroundPreviewUrl.value = "";
    if (backgroundInput.value) backgroundInput.value.value = "";
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message || "Không thể xoá ảnh nền.";
  } finally {
    backgroundBusy.value = false;
  }
}

async function saveMusic() {
  if (!musicFile.value || musicBusy.value) return;
  musicBusy.value = true;
  errorMessage.value = "";
  try {
    const result = await love.uploadMusic(musicFile.value);
    love.pushToast(result?.message || "Đã cập nhật nhạc nền 🎵.");
    musicFile.value = null;
    revokeBlob(musicPreviewUrl.value);
    musicPreviewUrl.value = "";
    if (musicInput.value) musicInput.value.value = "";
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message || "Không thể cập nhật nhạc nền.";
  } finally {
    musicBusy.value = false;
  }
}

async function removeMusic() {
  if (musicBusy.value) return;
  musicBusy.value = true;
  errorMessage.value = "";
  try {
    const result = await love.removeMusic();
    love.pushToast(result?.message || "Đã xoá nhạc nền.");
    musicFile.value = null;
    revokeBlob(musicPreviewUrl.value);
    musicPreviewUrl.value = "";
    if (musicInput.value) musicInput.value.value = "";
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message || "Không thể xoá nhạc nền.";
  } finally {
    musicBusy.value = false;
  }
}

onBeforeUnmount(() => {
  revokeBlob(backgroundPreviewUrl.value);
  revokeBlob(musicPreviewUrl.value);
});
</script>

<template>
  <div class="page appearance-settings-page">
    <nav class="settings-breadcrumb" aria-label="Điều hướng cài đặt">
      <RouterLink to="/settings">⚙️ Cài đặt</RouterLink>
      <span aria-hidden="true">›</span>
      <span aria-current="page">Giao diện & nhạc nền</span>
    </nav>

    <section class="page-title">
      <p class="eyebrow">Không gian của hai đứa 🎨</p>
      <h1>Giao diện & nhạc nền</h1>
      <p>Ảnh nền và nhạc nền được dùng chung cho cả hai tài khoản.</p>
    </section>

    <div v-if="love.couple" class="appearance-stack">
      <section class="appearance-card">
        <div class="card-heading">
          <span>🖼️</span>
          <div>
            <h2>Background website</h2>
            <p>Ảnh sẽ phủ nền ứng dụng và được hiển thị cả ở khu vực trang chủ.</p>
          </div>
        </div>

        <div
          class="background-preview"
          :class="{ empty: !backgroundUrl }"
          :style="backgroundPreviewStyle"
        >
          <span v-if="!backgroundUrl">💕 Chưa có ảnh nền tuỳ chỉnh</span>
        </div>

        <input
          ref="backgroundInput"
          class="file-input"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          @change="onBackgroundSelected"
        />

        <div class="card-actions">
          <button class="primary-btn" type="button" @click="pickBackground">
            🖼️ Chọn ảnh nền
          </button>
          <button
            v-if="backgroundFile"
            class="soft-btn"
            type="button"
            :disabled="backgroundBusy"
            @click="saveBackground"
          >
            {{ backgroundBusy ? "Đang tải..." : "Lưu background" }}
          </button>
          <button
            v-if="love.couple.backgroundImageUrl"
            class="danger-btn"
            type="button"
            :disabled="backgroundBusy"
            @click="removeBackground"
          >
            Xoá background
          </button>
        </div>
        <p class="hint">JPG, PNG, WEBP, GIF · tối đa 10 MB.</p>
      </section>

      <section class="appearance-card">
        <div class="card-heading">
          <span>🎵</span>
          <div>
            <h2>Nhạc nền</h2>
            <p>
              Có thể bỏ trống. Trình duyệt có thể chặn tự phát; khi đó dùng nút
              🎵 ở thanh trên để bật nhạc.
            </p>
          </div>
        </div>

        <div class="music-preview" :class="{ empty: !musicUrl }">
          <audio v-if="musicUrl" :src="musicUrl" controls preload="metadata"></audio>
          <span v-else>Không có nhạc nền — website vẫn hoạt động bình thường.</span>
        </div>

        <input
          ref="musicInput"
          class="file-input"
          type="file"
          accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/webm,.m4a"
          @change="onMusicSelected"
        />

        <div class="card-actions">
          <button class="primary-btn" type="button" @click="pickMusic">
            🎶 Chọn nhạc
          </button>
          <button
            v-if="musicFile"
            class="soft-btn"
            type="button"
            :disabled="musicBusy"
            @click="saveMusic"
          >
            {{ musicBusy ? "Đang tải..." : "Lưu nhạc nền" }}
          </button>
          <button
            v-if="love.couple.backgroundMusicUrl"
            class="danger-btn"
            type="button"
            :disabled="musicBusy"
            @click="removeMusic"
          >
            Xoá nhạc nền
          </button>
        </div>
        <p class="hint">MP3, WAV, OGG, M4A, WEBM · tối đa 25 MB.</p>
      </section>

      <p v-if="errorMessage" class="form-message error" role="alert">
        {{ errorMessage }}
      </p>
    </div>
  </div>
</template>

<style scoped src="./Appearance.css"></style>
