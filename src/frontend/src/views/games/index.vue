<script setup lang="ts">
import { useRouter } from "vue-router";

const router = useRouter();

const games = [
  {
    id: "home", title: "Ngôi Nhà Của Chúng Mình", badge: "Mới ✨", icon: "🏡",
    description: "Cùng nhau xây và trang trí ngôi nhà nhỏ từ hai thiết bị.",
    tags: ["3D", "2 người Online", "Xây nhà"], available: true, to: "/games/home",
  },
  {
    id: "penalty",
    title: "Đá Penalty Tình Yêu 3D",
    badge: "Mới ✨",
    icon: "⚽",
    description:
      "Tạo nhân vật 3D & trái bóng từ ảnh của hai bạn. Hỗ trợ 2 người chung máy, 2 người Online qua SignalR và đấu Bot!",
    tags: ["3D WebGL", "2P Online", "Tạo mặt 3D"],
    available: true,
    to: "/games/penalty",
  },
  {
    id: "truth-or-dare",
    title: "Vòng Quay Thử Thách",
    badge: "Sắp ra mắt",
    icon: "🎡",
    description:
      "Quay chọn thử thách dễ thương, câu hỏi thật lòng hoặc phần thưởng hẹn hò cho hai người.",
    tags: ["2 Người", "Vui nhộn"],
    available: false,
    to: "",
  },
  {
    id: "couple-quiz",
    title: "Đoán Ý Người Ấy",
    badge: "Sắp ra mắt",
    icon: "🧠",
    description:
      "Cùng trả lời câu hỏi về kỷ niệm và sở thích của nhau để xem độ ăn ý của hai bạn đạt bao nhiêu %!",
    tags: ["Cặp đôi", "Ăn ý"],
    available: false,
    to: "",
  },
];

function openGame(to: string, available: boolean) {
  if (!available || !to) return;
  router.push(to);
}
</script>

<template>
  <section class="page games-page">
    <div class="page-title">
      <p class="eyebrow">Couple Playground</p>
      <h1>🎮 Trò chơi Cặp Đôi</h1><RouterLink to="/games/wardrobe">Phòng thay đồ</RouterLink>
      <p>Góc giải trí nhỏ xinh dành riêng cho hai bạn — chơi cùng nhau mọi lúc mọi nơi!</p>
    </div>

    <div class="games-grid">
      <article
        v-for="game in games"
        :key="game.id"
        class="game-card"
        :class="{ disabled: !game.available }"
        @click="openGame(game.to, game.available)"
      >
        <div class="game-card-top">
          <div class="game-icon-box">{{ game.icon }}</div>
          <span class="game-badge" :class="{ hot: game.available }">
            {{ game.badge }}
          </span>
        </div>

        <h2>{{ game.title }}</h2>
        <p>{{ game.description }}</p>

        <div class="game-tags">
          <span v-for="tag in game.tags" :key="tag" class="game-tag">
            {{ tag }}
          </span>
        </div>

        <div class="game-card-foot">
          <button
            v-if="game.available"
            type="button"
            class="play-game-btn"
            @click.stop="openGame(game.to, true)"
          >
            Vào chơi ngay ➜
          </button>
          <span v-else class="coming-label">Đang phát triển... 🌷</span>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.games-page {
  display: grid;
  gap: 22px;
}

.games-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 18px;
}

.game-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 22px;
  border-radius: 26px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid var(--line);
  box-shadow: var(--shadow);
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.game-card:hover:not(.disabled) {
  transform: translateY(-3px);
  border-color: #f6b8c7;
  box-shadow: 0 22px 48px rgba(242, 95, 130, 0.18);
}

.game-card.disabled {
  opacity: 0.78;
  cursor: default;
}

.game-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.game-icon-box {
  width: 56px;
  height: 56px;
  border-radius: 18px;
  display: grid;
  place-items: center;
  font-size: 28px;
  background: linear-gradient(145deg, #ffe4ec, #fff6f9);
  border: 1px solid #fad2de;
}

.game-badge {
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  background: #f6edf0;
  color: var(--muted);
}

.game-badge.hot {
  background: linear-gradient(135deg, #ffe3ea, #ffd0dd);
  color: var(--rose-dark);
}

.game-card h2 {
  margin: 0;
  font-size: 19px;
  color: var(--ink);
}

.game-card p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--muted);
}

.game-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.game-tag {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: var(--rose-pale);
  color: var(--rose-dark);
}

.game-card-foot {
  margin-top: auto;
  padding-top: 8px;
}

.play-game-btn {
  width: 100%;
  border: 0;
  padding: 11px 16px;
  border-radius: 14px;
  color: white;
  font-size: 14px;
  font-weight: 700;
  background: linear-gradient(135deg, #ff7a9b, #e8446c);
  box-shadow: 0 10px 22px rgba(232, 68, 108, 0.26);
}

.coming-label {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
}
</style>
