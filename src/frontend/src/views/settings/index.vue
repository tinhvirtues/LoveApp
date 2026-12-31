<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useLoveStore } from "../../stores/love";
import api from "../../services/api";

const love = useLoveStore();

// Bản thân ngày bắt đầu được trả về từ GET /api/couples/me (PostgreSQL).
// Định dạng theo múi giờ VN để không bị lùi ngày khi server trả UTC.
const startDateLabel = computed(() => {
  if (!love.couple?.startDate) return "Chưa thiết lập";

  const date = new Date(love.couple.startDate);
  if (Number.isNaN(date.getTime())) return "Chưa thiết lập";

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
});

const canScheduleGifts = ref(false);
const canManageGifts = ref(false);

onMounted(async () => {
  try {
    const { data } = await api.get("/gifts/settings");
    canScheduleGifts.value = data.canSchedule === true;
    canManageGifts.value = data.canManage === true;
  } catch {
    canScheduleGifts.value = false;
    canManageGifts.value = false;
  }
  await love.loadEventMenu();
});
</script>

<template>
  <div class="page settings-index">
    <section class="page-title">
      <p class="eyebrow">Góc nhỏ của hai đứa 💞</p>
      <h1>Cài đặt</h1>
      <p>Chọn thông tin bạn muốn thay đổi cho góc yêu thương của hai người.</p>
    </section>

    <div v-if="love.couple" class="settings-intro">
      <div class="intro-icon" aria-hidden="true">💗</div>
      <div class="intro-text">
        <span>Không gian chung của</span>
        <strong
          >{{ love.couple.currentUser.displayName }} &
          {{ love.couple.partner.displayName }}</strong
        >
        <small
          >Thiết lập chung sẽ đồng bộ cho cả hai; avatar được lưu riêng từng tài
          khoản.</small
        >
      </div>
      <span class="intro-heart" aria-hidden="true">♥</span>
    </div>

    <div class="settings-section-heading">
      <h2>Thiết lập cá nhân & cho hai người</h2>
      <p>Chọn một mục để mở trang cài đặt riêng</p>
    </div>

    <div class="settings-grid">
      <RouterLink
        to="/settings/start-date"
        class="settings-tile settings-tile--active"
      >
        <span class="tile-icon" aria-hidden="true">💝</span>
        <div class="tile-body">
          <div class="tile-title">
            <h3>Ngày bắt đầu yêu</h3>
            <span class="tile-arrow" aria-hidden="true">↗</span>
          </div>
          <p>Chỉnh sửa ngày kỷ niệm và tính số ngày bên nhau.</p>
          <div class="tile-value">
            <span aria-hidden="true">📅</span>
            <span>{{ startDateLabel }}</span>
            <span class="tile-cta">Chỉnh sửa →</span>
          </div>
        </div>
      </RouterLink>

      <RouterLink
        to="/settings/profile"
        class="settings-tile settings-tile--active"
      >
        <span class="tile-icon" aria-hidden="true">🧸</span>
        <div class="tile-body">
          <div class="tile-title">
            <h3>Hồ sơ và ảnh đại diện</h3>
            <span class="tile-arrow" aria-hidden="true">↗</span>
          </div>
          <p>Đổi ảnh đại diện của tài khoản đang đăng nhập.</p>
          <div class="tile-value">
            <span aria-hidden="true">📷</span>
            <span>Ảnh của {{ love.couple?.currentUser?.displayName }}</span>
            <span class="tile-cta">Chỉnh sửa →</span>
          </div>
        </div>
      </RouterLink>

      <RouterLink
        to="/settings/appearance"
        class="settings-tile settings-tile--active"
      >
        <span class="tile-icon" aria-hidden="true">🎨</span>
        <div class="tile-body">
          <div class="tile-title">
            <h3>Giao diện và nhạc nền</h3>
            <span class="tile-arrow" aria-hidden="true">↗</span>
          </div>
          <p>Tùy chỉnh background website và nhạc nền dùng chung.</p>
          <div class="tile-value">
            <span aria-hidden="true">🎵</span>
            <span>{{
              love.couple?.backgroundMusicUrl
                ? "Đã có nhạc nền"
                : "Chưa có nhạc nền"
            }}</span>
            <span class="tile-cta">Chỉnh sửa →</span>
          </div>
        </div>
      </RouterLink>

      <RouterLink
        v-if="canScheduleGifts"
        to="/settings/gifts"
        class="settings-tile settings-tile--active"
      >
        <span class="tile-icon" aria-hidden="true">🎁</span>

        <div class="tile-body">
          <div class="tile-title">
            <h3>Quản lý quà yêu thương</h3>
            <span class="tile-arrow" aria-hidden="true">↗</span>
          </div>

          <p v-if="canManageGifts">
            Chuẩn bị quà hẹn gửi và quản lý quyền Tặng hoa, Bắn pháo hoa cho cả hai.
          </p>
          <p v-else>
            Tự tay chuẩn bị hoa, pháo hoa và những lời nhắn bất ngờ theo lịch.
          </p>

          <div class="tile-value">
            <span>💐 🎆</span>
            <span class="tile-cta">{{ canManageGifts ? "Quản lý →" : "Gửi quà →" }}</span>
          </div>
        </div>
      </RouterLink>

      <RouterLink
        v-if="love.eventMenu.canManage"
        to="/settings/event-menu"
        class="settings-tile settings-tile--active"
      >
        <span class="tile-icon" aria-hidden="true">{{ love.eventMenu.menuIcon }}</span>

        <div class="tile-body">
          <div class="tile-title">
            <h3>Menu Sự kiện &amp; Dịp lễ</h3>
            <span class="tile-arrow" aria-hidden="true">↗</span>
          </div>

          <p>
            Bật/tắt menu trên Sidebar, đổi tên và giao diện cho Năm mới, Valentine, Trung thu, Noel hoặc Kỷ niệm.
          </p>

          <div class="tile-value">
            <span>{{ love.eventMenu.menuEnabled ? "🟢 Đang bật" : "⚪ Đang ẩn" }} · {{ love.eventMenu.menuLabel }}</span>
            <span class="tile-cta">Cấu hình →</span>
          </div>
        </div>
      </RouterLink>
    </div>

    <p class="settings-footnote">💕 Mỗi kỷ niệm đều đáng được nâng niu.</p>
  </div>
</template>

<style scoped src="./styles.css"></style>
