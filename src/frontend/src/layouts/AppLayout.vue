<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRouter } from "vue-router";

import { getAvatarUrl, isImageUrl } from "../utils/avatar";
import { resolveMediaUrl } from "../utils/media";
import AppSidebar from "../components/AppSidebar.vue";
import ToastStack from "../components/ToastStack.vue";
import InteractionModal from "../components/InteractionModal.vue";
import { useAuthStore } from "../stores/auth";
import { useLoveStore } from "../stores/love";
import { startLoveHub, stopLoveHub } from "../services/signalr";
import {
  disablePushNotifications,
  enablePushNotifications,
  syncExistingPushSubscription,
} from "../services/push";

const auth = useAuthStore();
const love = useLoveStore();
const router = useRouter();

const hubState = ref("connecting");
const headerAvatarFailed = ref(false);
const backgroundAudio = ref<HTMLAudioElement | null>(null);
const musicPlaying = ref(false);
const musicMutedByUser = ref(localStorage.getItem("love_music_muted") === "1");
const notificationEnabled = ref(false);
const notificationBusy = ref(false);

const currentAvatarUrl = computed(() =>
  getAvatarUrl(love.couple?.currentUser?.avatar),
);

const backgroundImageUrl = computed(() =>
  resolveMediaUrl(love.couple?.backgroundImageUrl),
);

const backgroundMusicUrl = computed(() =>
  resolveMediaUrl(love.couple?.backgroundMusicUrl),
);

const appShellStyle = computed(() => {
  if (!backgroundImageUrl.value) return undefined;

  return {
    backgroundImage: `linear-gradient(rgba(255,249,251,.82), rgba(255,249,251,.84)), url(${JSON.stringify(backgroundImageUrl.value)})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundAttachment: "fixed",
  };
});

let syncTimer: number | null = null;
let syncingUnread = false;

async function enableNotifications() {
  if (notificationBusy.value) return;

  notificationBusy.value = true;
  try {
    const result = await enablePushNotifications();

    if (result.subscribed) {
      notificationEnabled.value = true;
      love.pushToast(
        "🔔 Đã bật Web Push. Bạn vẫn nhận thông báo khi Our Love đang đóng.",
      );
      return;
    }

    const messages = {
      "ios-needs-install":
        "📱 Trên iPhone: mở web bằng Safari → Chia sẻ → Thêm vào Màn hình chính. Sau đó mở Our Love từ icon và bấm 🔔 lại.",
      insecure: "Web Push cần HTTPS.",
      unsupported: "Thiết bị/trình duyệt này không hỗ trợ Web Push.",
      denied:
        "Thông báo đang bị chặn. Hãy bật lại trong Cài đặt → Thông báo → Our Love.",
      "not-granted": "Bạn chưa cho phép Our Love gửi thông báo.",
    };

    love.pushToast(messages[result.reason] || "Chưa thể bật thông báo.");
  } catch (error) {
    console.error("Không thể bật Web Push:", error);
    love.pushToast(
      error?.response?.data?.message ||
        "Không thể đăng ký Web Push. Hãy kiểm tra backend và thử lại.",
    );
  } finally {
    notificationBusy.value = false;
  }
}

async function toggleBackgroundMusic() {
  const audio = backgroundAudio.value;
  if (!audio || !backgroundMusicUrl.value) {
    love.pushToast("Chưa có nhạc nền. Bạn có thể thêm trong Cài đặt.");
    return;
  }

  if (!audio.paused) {
    audio.pause();
    musicMutedByUser.value = true;
    localStorage.setItem("love_music_muted", "1");
    return;
  }

  try {
    await audio.play();
    musicMutedByUser.value = false;
    localStorage.removeItem("love_music_muted");
  } catch {
    love.pushToast("Trình duyệt chưa cho phép phát nhạc. Hãy bấm lại nút 🎵.");
  }
}

async function tryAutoplayBackgroundMusic() {
  if (musicMutedByUser.value || !backgroundMusicUrl.value) return;

  await nextTick();
  const audio = backgroundAudio.value;
  if (!audio) return;

  try {
    await audio.play();
  } catch {
    // Browser có thể chặn autoplay. Người dùng vẫn có nút 🎵 để chủ động bật.
  }
}

async function syncUnreadInteractions() {
  if (!love.couple || syncingUnread) return;

  syncingUnread = true;
  try {
    await love.syncUnreadInteractions();
  } catch (error) {
    console.warn("Không thể đồng bộ interaction chưa đọc:", error);
  } finally {
    syncingUnread = false;
  }
}

function startFallbackSync() {
  stopFallbackSync();
  syncTimer = window.setInterval(syncUnreadInteractions, 10000);
}

function stopFallbackSync() {
  if (!syncTimer) return;
  window.clearInterval(syncTimer);
  syncTimer = null;
}

function handleWindowFocus() {
  syncUnreadInteractions();
}

function handleVisibilityChange() {
  if (document.visibilityState === "visible") syncUnreadInteractions();
}

async function logout() {
  stopFallbackSync();
  backgroundAudio.value?.pause();
  await stopLoveHub();

  try {
    await disablePushNotifications();
  } catch (error) {
    console.warn("Không thể gỡ Web Push khi đăng xuất:", error);
  }

  auth.logout();
  love.eventMenu.loaded = false;
  love.eventMenu.canManage = false;
  love.eventMenu.error = "";
  router.push("/login");
}

watch(currentAvatarUrl, () => {
  headerAvatarFailed.value = false;
});

watch(backgroundMusicUrl, async () => {
  musicPlaying.value = false;
  await nextTick();
  backgroundAudio.value?.load();
  await tryAutoplayBackgroundMusic();
});

onMounted(async () => {
  try {
    await love.initialize();
  } catch {
    hubState.value = "disconnected";
    love.pushToast("Không thể tải dữ liệu. Hãy kiểm tra backend.");
    return;
  }

  window.addEventListener("focus", handleWindowFocus);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  startFallbackSync();

  try {
    notificationEnabled.value = await syncExistingPushSubscription();
  } catch (error) {
    console.warn("Không thể đồng bộ Web Push subscription:", error);
  }

  try {
    await startLoveHub(
      auth.token,
      (interaction) => {
        love.receiveInteraction(interaction);
      },
      (state) => {
        hubState.value = state;
        if (state === "connected") syncUnreadInteractions();
      },
    );
  } catch {
    hubState.value = "disconnected";
    love.pushToast("Realtime chưa kết nối; đang dùng đồng bộ dự phòng.");
  }

  await syncUnreadInteractions();
  await tryAutoplayBackgroundMusic();
});

onBeforeUnmount(() => {
  stopFallbackSync();
  backgroundAudio.value?.pause();
  window.removeEventListener("focus", handleWindowFocus);
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  stopLoveHub();
});
</script>

<template>
  <div class="app-shell" :style="appShellStyle">
    <AppSidebar />

    <main class="main-area">
      <header class="topbar">
        <div>
          <div class="eyebrow">{{ love.couple?.headerText || "" }}</div>
          <strong class="mobile-brand">
            ♥ {{ love.couple?.siteName || "LoveTogether" }}
          </strong>
        </div>

        <div class="topbar-actions">
          <span
            class="connection-dot"
            :class="hubState"
            :title="`Realtime: ${hubState}`"
          ></span>

          <button
            class="icon-btn music-toggle"
            :class="{ active: musicPlaying }"
            :disabled="!backgroundMusicUrl"
            :title="
              backgroundMusicUrl
                ? musicPlaying
                  ? 'Tạm dừng nhạc nền'
                  : 'Phát nhạc nền'
                : 'Chưa có nhạc nền'
            "
            aria-label="Bật hoặc tắt nhạc nền"
            @click="toggleBackgroundMusic"
          >
            {{ musicPlaying ? "⏸️" : "🎵" }}
          </button>

          <button
            class="icon-btn notification-toggle"
            :class="{ active: notificationEnabled }"
            :disabled="notificationBusy"
            :title="notificationEnabled ? 'Web Push đã bật' : 'Bật Web Push'"
            aria-label="Bật thông báo Web Push"
            @click="enableNotifications"
          >
            {{ notificationBusy ? "…" : "🔔" }}
          </button>

          <div class="header-user">
            <img
              v-if="currentAvatarUrl && !headerAvatarFailed"
              :src="currentAvatarUrl"
              :alt="love.couple?.currentUser?.displayName || 'Avatar'"
              class="header-avatar"
              @error="headerAvatarFailed = true"
            />

            <span v-else class="header-avatar-fallback">
              {{
                isImageUrl(love.couple?.currentUser?.avatar)
                  ? "🥰"
                  : love.couple?.currentUser?.avatar || "🥰"
              }}
            </span>

            <strong>{{ love.couple?.currentUser?.displayName }}</strong>
          </div>

          <button class="ghost-btn" @click="logout">Đăng xuất</button>
        </div>
      </header>

      <RouterView />
    </main>

    <audio
      v-if="backgroundMusicUrl"
      ref="backgroundAudio"
      class="background-audio"
      :src="backgroundMusicUrl"
      loop
      preload="metadata"
      @play="musicPlaying = true"
      @pause="musicPlaying = false"
      @ended="musicPlaying = false"
    ></audio>

    <ToastStack />
    <InteractionModal />
  </div>
</template>
