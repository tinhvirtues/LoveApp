import { ref, computed, watch } from "vue";
import { useLoveStore } from "../stores/love";
import { resolveMediaUrl } from "../utils/media";
import type { PlayerConfig } from "../views/penalty/types";
import api from "./api";

export function useWardrobe() {
  const love = useLoveStore();
  const profiles = ref<Record<string, PlayerConfig>>({});
  const ready = ref(false);
  const error = ref("");
  const legacy = (() => {
    try { return JSON.parse(localStorage.getItem("love_penalty_custom_v2") || "{}") || {}; }
    catch { return {}; }
  })();
  function player(partner: boolean): PlayerConfig {
    const id = partner ? "p2" : "p1";
    const user = partner ? love.couple?.partner : love.couple?.currentUser;
    const saved = user && profiles.value[user.id] || legacy[id];
    return {
      name: user?.displayName || (partner ? "Người ấy" : "Bạn"),
      imageUrl: resolveMediaUrl(user?.avatar) || null,
      crop: { zoom: 1.45, offsetX: 0, offsetY: 0 },
      jerseyColor: partner ? "#86b4ca" : "#e79786",
      accessory: partner ? "none" : "heart",
      hairStyle: partner ? "short" : "ponytail", skinTone: "#ffe2d4",
      ...saved, id
    };
  }
  async function load() {
    const id = love.couple?.id;
    ready.value = false;
    error.value = "";
    profiles.value = {};
    if (!id) return;
    try {
      const { data } = await api.get<Record<string, PlayerConfig>>("/home-game/wardrobe");
      if (love.couple?.id === id) { profiles.value = data; ready.value = true; }
    } catch { if (love.couple?.id === id) error.value = "Chưa tải được phòng thay đồ."; }
  }
  watch(() => love.couple?.id, load, { immediate: true });
  return { hasSaved: (id: string) => !!profiles.value[id], first: computed(() => player(false)), second: computed(() => player(true)), ready, error, load };
}
