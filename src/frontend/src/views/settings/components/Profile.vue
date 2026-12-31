<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { getAvatarUrl, isImageUrl } from "../../../utils/avatar";
import { useLoveStore } from "../../../stores/love";

const love = useLoveStore();
const avatarInput = ref<HTMLInputElement | null>(null);
const avatarFile = ref<File | null>(null);
const previewUrl = ref("");
const saving = ref(false);
const removing = ref(false);
const errorMessage = ref("");

const currentAvatarUrl = computed(
  () => previewUrl.value || getAvatarUrl(love.couple?.currentUser?.avatar),
);
const partnerAvatarUrl = computed(() => getAvatarUrl(love.couple?.partner?.avatar));

function clearPreview() {
  if (previewUrl.value?.startsWith("blob:")) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = "";
}

function chooseAvatar() {
  avatarInput.value?.click();
}

function onAvatarSelected(event: Event) {
  errorMessage.value = "";
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    errorMessage.value = "Vui lòng chọn file ảnh.";
    (event.target as HTMLInputElement).value = "";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    errorMessage.value = "Ảnh đại diện tối đa 5 MB.";
    (event.target as HTMLInputElement).value = "";
    return;
  }

  clearPreview();
  avatarFile.value = file;
  previewUrl.value = URL.createObjectURL(file);
}

async function saveAvatar() {
  if (!avatarFile.value || saving.value) return;

  saving.value = true;
  errorMessage.value = "";
  try {
    const result = await love.uploadAvatar(avatarFile.value);
    love.pushToast(result?.message || "Đã cập nhật ảnh đại diện 💗.");
    avatarFile.value = null;
    clearPreview();
    if (avatarInput.value) avatarInput.value.value = "";
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message || "Không thể cập nhật ảnh đại diện.";
  } finally {
    saving.value = false;
  }
}

async function removeAvatar() {
  if (removing.value) return;

  removing.value = true;
  errorMessage.value = "";
  try {
    const result = await love.removeAvatar();
    love.pushToast(result?.message || "Đã xoá ảnh đại diện tuỳ chỉnh.");
    avatarFile.value = null;
    clearPreview();
    if (avatarInput.value) avatarInput.value.value = "";
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message || "Không thể xoá ảnh đại diện.";
  } finally {
    removing.value = false;
  }
}

onBeforeUnmount(clearPreview);
</script>

<template>
  <div class="page profile-settings-page">
    <nav class="settings-breadcrumb" aria-label="Điều hướng cài đặt">
      <RouterLink to="/settings">⚙️ Cài đặt</RouterLink>
      <span aria-hidden="true">›</span>
      <span aria-current="page">Ảnh đại diện</span>
    </nav>

    <section class="page-title">
      <p class="eyebrow">Góc nhỏ của hai đứa 💞</p>
      <h1>Ảnh đại diện</h1>
      <p>Đổi ảnh của bạn. Mỗi tài khoản tự quản lý ảnh đại diện của chính mình.</p>
    </section>

    <section v-if="love.couple" class="profile-card">
      <div class="profile-main">
        <div class="avatar-editor">
          <img
            v-if="currentAvatarUrl"
            :src="currentAvatarUrl"
            :alt="love.couple.currentUser.displayName"
          />
          <span v-else>
            {{
              isImageUrl(love.couple.currentUser.avatar)
                ? "🥰"
                : love.couple.currentUser.avatar || "🥰"
            }}
          </span>
        </div>

        <div class="profile-copy">
          <small>Ảnh của bạn</small>
          <h2>{{ love.couple.currentUser.displayName }}</h2>
          <p>Hỗ trợ JPG, PNG, WEBP, GIF. Dung lượng tối đa 5 MB.</p>

          <input
            ref="avatarInput"
            class="file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            @change="onAvatarSelected"
          />

          <div class="profile-actions">
            <button class="primary-btn" type="button" @click="chooseAvatar">
              📷 Chọn ảnh
            </button>
            <button
              v-if="avatarFile"
              class="soft-btn"
              type="button"
              :disabled="saving"
              @click="saveAvatar"
            >
              {{ saving ? "Đang tải lên..." : "Lưu ảnh mới" }}
            </button>
            <button
              v-if="isImageUrl(love.couple.currentUser.avatar)"
              class="danger-btn"
              type="button"
              :disabled="removing || saving"
              @click="removeAvatar"
            >
              {{ removing ? "Đang xoá..." : "Xoá ảnh" }}
            </button>
          </div>
          <p v-if="avatarFile" class="selected-file">
            Đã chọn: <strong>{{ avatarFile.name }}</strong>
          </p>
          <p v-if="errorMessage" class="form-message error" role="alert">
            {{ errorMessage }}
          </p>
        </div>
      </div>

      <div class="partner-preview">
        <div class="partner-avatar">
          <img
            v-if="partnerAvatarUrl"
            :src="partnerAvatarUrl"
            :alt="love.couple.partner.displayName"
          />
          <span v-else>
            {{
              isImageUrl(love.couple.partner.avatar)
                ? "🥰"
                : love.couple.partner.avatar || "🥰"
            }}
          </span>
        </div>
        <div>
          <small>Người ấy</small>
          <strong>{{ love.couple.partner.displayName }}</strong>
          <p>Người ấy có thể đăng nhập tài khoản của mình để đổi ảnh.</p>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped src="./Profile.css"></style>
