<script setup lang="ts">
import { ref } from "vue";
import { useLoveStore } from "../stores/love";
import { useWardrobe } from "../services/wardrobe";
import api from "../services/api";
import { resolveMediaUrl } from "../utils/media";
import Editor from "./penalty/components/CustomizerModal.vue";
import type { PlayerConfig, BallConfig } from "./penalty/types";
const love = useLoveStore();
const { first, second, ready, error, load, hasSaved } = useWardrobe();
const draft1 = ref(first.value), draft2 = ref(second.value);
const ball: BallConfig = { style:"classic", imageUrl:null, crop:{ zoom:1, offsetX:0, offsetY:0 } };
const editing = ref(false), saving = ref(false), message = ref("");
function open() {
  draft1.value = first.value;
  draft2.value = second.value;
  message.value = "";
  editing.value = true;
}
async function save() {
  if (!love.couple || saving.value) return;
  saving.value = true;
  const changes: Record<string,PlayerConfig> = {};
  // Include the initial looks so both accounts see the same characters.
  for (const [user, draft, original] of [[love.couple.currentUser, draft1.value, first.value], [love.couple.partner, draft2.value, second.value]] as const) {
    if (!hasSaved(user.id) || JSON.stringify(original) !== JSON.stringify(draft)) changes[user.id] = draft;
  }
  try {
    if (Object.keys(changes).length) await api.post("/home-game/wardrobe", changes);
    editing.value = false;
    message.value = "Đã lưu ngoại hình cho các trò chơi.";
    await load();
  } catch { message.value = "Chưa lưu được ngoại hình. Hãy kiểm tra kết nối hoặc chọn ảnh nhỏ hơn rồi thử lại."; }
  finally { saving.value = false; }
}
</script>
<template>
  <section class="page wardrobe-page"><RouterLink to="/games">← Trò chơi</RouterLink><div class="wardrobe-card"><h1>Phòng thay đồ</h1>
    <p>Ngoại hình của hai bạn dùng chung trong Ngôi Nhà và Penalty.</p>
    <button v-if="error" @click="load">{{ error }} Thử lại</button>
    <button v-else class="primary-rose-btn" :disabled="!ready || saving" @click="open">{{ ready ? "Thay đồ cho hai bạn" : "Đang tải…" }}</button>
    <p v-if="!editing" role="status">{{ message }}</p>
    </div>
    <Editor mode="room" :open="editing" :saving="saving" :error="message" :p1="draft1" :p2="draft2" :ball="ball"
      :p1-default-avatar="resolveMediaUrl(love.couple?.currentUser.avatar)" :p2-default-avatar="resolveMediaUrl(love.couple?.partner.avatar)"
      @update:p1="draft1=$event" @update:p2="draft2=$event" @save="save" @close="!saving && (editing=false)" />
  </section>
</template>

<style scoped>
.wardrobe-page { display: grid; justify-items: start; gap: 16px; }
.wardrobe-card { width: min(100%, 720px); padding: clamp(22px, 6vw, 54px); border: 1px solid #efd9d3; border-radius: 28px; background: linear-gradient(135deg, #fff9ed, #f7d9df); color: #533745; box-sizing: border-box; }
.wardrobe-card h1 { margin: 0; font-size: clamp(28px, 6vw, 50px); }
.wardrobe-card p { margin: .65rem 0 1.35rem; }
.wardrobe-card button { border: 0; border-radius: 999px; padding: .8em 1.2em; background: #913d59; color: white; font-weight: 700; }
.wardrobe-card button:disabled { opacity: .55; }
</style>
