<script setup lang="ts">
import type {
  LovePlace,
  MapLocation,
  LinkedDiary,
  LinkedMoment,
  PlacePayload,
} from "../../types/models";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRoute } from "vue-router";
import { resolveMediaUrl } from "../../utils/media";
import api from "../../services/api";
import { useAuthStore } from "../../stores/auth";
import { useLoveStore } from "../../stores/love";
import { categoryMeta, displayDate, apiError } from "./utils/places";
import LoveMapCanvas from "./components/LoveMapCanvas.vue";
import PlaceAddressSearch from "./components/PlaceAddressSearch.vue";
import PlaceComposer from "./components/PlaceComposer.vue";
import PlaceDetailModal from "./components/PlaceDetailModal.vue";

const route = useRoute();
const auth = useAuthStore();
const love = useLoveStore();
const places = ref<LovePlace[]>([]);
const loading = ref(true);
const error = ref("");
const filter = ref<"all" | "visited" | "wishlist">("all");
const keyword = ref("");
const selectedId = ref("");
const detailOpen = ref(false);
const composerOpen = ref(false);
const editingPlace = ref<LovePlace | null>(null);
const searchedLocation = ref<MapLocation | null>(null);
const composerLocation = ref<MapLocation | null>(null);
const initialDiary = ref<LinkedDiary | null>(null);
const initialMoment = ref<LinkedMoment | null>(null);
const saveError = ref("");
const saving = ref(false);
const deleting = ref(false);
const attachmentInfo = ref("");
let loadVersion = 0;

const selected = computed(
  () => places.value.find((x) => x.id === selectedId.value) || null,
);
const filtered = computed(() =>
  places.value
    .filter(
      (x) =>
        (filter.value === "all" || x.status === filter.value) &&
        (!keyword.value.trim() ||
          [x.name, x.address, x.note].some((text) =>
            (text || "")
              .toLocaleLowerCase("vi")
              .includes(keyword.value.trim().toLocaleLowerCase("vi")),
          )),
    )
    .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite)),
);
const visitedCount = computed(
  () => places.value.filter((x) => x.status === "visited").length,
);
const wishlistCount = computed(
  () => places.value.filter((x) => x.status === "wishlist").length,
);
const linkedCount = computed(
  () =>
    places.value.filter((x) => x.diaries?.length || x.moments?.length).length,
);
const fromDiary = computed(() =>
  typeof route.query.diary === "string" ? route.query.diary : "",
);
const fromMoment = computed(() =>
  typeof route.query.moment === "string" ? route.query.moment : "",
);
const relatedPlaces = computed(() =>
  places.value.filter(
    (x) =>
      (fromDiary.value && x.diaries?.some((d) => d.id === fromDiary.value)) ||
      (fromMoment.value && x.moments?.some((m) => m.id === fromMoment.value)),
  ),
);
const mine = (place: LovePlace | null) =>
  String(place?.createdBy?.id || "").toLowerCase() ===
  String(auth.user?.id || "").toLowerCase();

const mapCanvas = ref<InstanceType<typeof LoveMapCanvas> | null>(null);
const mapPanel = ref<HTMLElement | null>(null);

const favoritePending = ref<Set<string>>(new Set());

function selectPlace(place: LovePlace) {
  selectedId.value = place.id;
  detailOpen.value = true;
}
function closeDetail() {
  if (!deleting.value) detailOpen.value = false;
}

async function loadPlaces(focusLink = false) {
  const id = ++loadVersion;
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get<LovePlace[]>("/love-places");
    if (loadVersion !== id) return;
    places.value = data || [];
    if (focusLink) focusRelated();
    else if (
      selectedId.value &&
      !places.value.some((x) => x.id === selectedId.value)
    ) {
      selectedId.value = "";
      detailOpen.value = false;
    }
  } catch (err) {
    if (loadVersion === id)
      error.value = apiError(err, "Không thể tải bản đồ tình yêu.");
  } finally {
    if (loadVersion === id) loading.value = false;
  }
}
function focusRelated() {
  if (!fromDiary.value && !fromMoment.value) return;
  const hit = relatedPlaces.value[0];
  if (hit) {
    filter.value = "all";
    keyword.value = "";
    selectedId.value = hit.id;
    detailOpen.value = true;
    attachmentInfo.value = "";
  } else {
    attachmentInfo.value =
      "Kỷ niệm này chưa được gắn lên bản đồ. Có thể tạo một địa điểm mới để liên kết.";
  }
}
async function loadAttachment() {
  initialDiary.value = null;
  initialMoment.value = null;
  if (fromDiary.value) {
    const { data } = await api.get(
      `/diary/${encodeURIComponent(fromDiary.value)}`,
    );
    initialDiary.value = {
      id: data.id,
      title: data.title,
      mood: data.mood,
      diaryDate: data.diaryDate,
    };
  }
  if (fromMoment.value) {
    const { data } = await api.get(
      `/moments/${encodeURIComponent(fromMoment.value)}`,
    );
    initialMoment.value = data;
  }
}
function onAddressFound(location: MapLocation) {
  searchedLocation.value = location;
  // Lúc người dùng chọn kết quả, bản đồ tự flyTo đến đúng địa chỉ.
}
async function newPlace(location: MapLocation | null = null) {
  editingPlace.value = null;
  composerLocation.value =
    location && Number.isFinite(location.lat) ? location : null;
  saveError.value = "";
  try {
    await loadAttachment();
  } catch (err) {
    error.value = apiError(err, "Không thể lấy kỷ niệm cần liên kết.");
    return;
  }
  detailOpen.value = false;
  await nextTick();
  composerOpen.value = true;
}
async function editPlace(place: LovePlace) {
  if (!mine(place)) return;
  composerLocation.value = null;
  try {
    // Khi đi từ Nhật ký/Khoảnh khắc, cho phép gắn luôn vào một ghim sẵn có.
    await loadAttachment();
  } catch (err) {
    error.value = apiError(err, "Không thể lấy kỷ niệm cần liên kết.");
    return;
  }
  detailOpen.value = false;
  await nextTick();
  editingPlace.value = place;
  saveError.value = "";
  composerOpen.value = true;
}
function closeComposer() {
  if (!saving.value) composerOpen.value = false;
}
async function savePlace(payload: PlacePayload) {
  if (saving.value) return;
  saving.value = true;
  saveError.value = "";
  try {
    const isEdit = Boolean(editingPlace.value?.id);
    const { data } = isEdit
      ? await api.put(`/love-places/${editingPlace.value.id}`, payload)
      : await api.post("/love-places", payload);
    composerOpen.value = false;
    attachmentInfo.value = "";
    love.pushToast(
      isEdit ? "✏️ Đã cập nhật địa điểm." : "💗 Đã ghim một kỷ niệm mới!",
    );
    await loadPlaces();
    selectedId.value = data.id;
    searchedLocation.value = null;
    composerLocation.value = null;
    await nextTick();
    detailOpen.value = true;
  } catch (err) {
    saveError.value = apiError(
      err,
      "Không thể lưu địa điểm, vui lòng thử lại.",
    );
  } finally {
    saving.value = false;
  }
}
async function deletePlace(place: LovePlace) {
  if (!mine(place) || deleting.value) return;
  if (
    !window.confirm(
      `Xóa địa điểm “${place.name}”? Các bài nhật ký và ảnh được liên kết sẽ KHÔNG bị xóa.`,
    )
  )
    return;
  deleting.value = true;
  try {
    await api.delete(`/love-places/${place.id}`);
    detailOpen.value = false;
    selectedId.value = "";
    love.pushToast("🗑️ Đã xóa ghim địa điểm.");
    await loadPlaces();
  } catch (err) {
    error.value = apiError(err, "Không thể xóa địa điểm.");
  } finally {
    deleting.value = false;
  }
}

async function toggleFavorite(place: LovePlace) {
  if (favoritePending.value.has(place.id)) return;

  favoritePending.value.add(place.id);

  try {
    const { data } = await api.patch<LovePlace>(
      `/love-places/${place.id}/favorite`,
      {
        isFavorite: !place.isFavorite,
      },
    );

    places.value = places.value.map((item) =>
      item.id === place.id ? data : item,
    );

    love.pushToast(
      data.isFavorite
        ? "💖 Đã thêm vào địa điểm yêu thích."
        : "💔 Đã bỏ yêu thích địa điểm.",
    );
  } catch (err) {
    error.value = apiError(err, "Không thể cập nhật yêu thích.");
  } finally {
    favoritePending.value.delete(place.id);
  }
}

function goToPlace(place: LovePlace): void {
  detailOpen.value = false;

  if (selectedId.value === place.id) {
    // Cho phép bấm lại cùng một địa điểm.
    mapCanvas.value?.flyToPlace(place);
  } else {
    // Watch selectedId trong LoveMapCanvas sẽ tự focus.
    selectedId.value = place.id;
  }

  // Cuộn về bản đồ khi danh sách nằm bên dưới.
  mapPanel.value?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}
watch(
  () => [route.query.diary, route.query.moment],
  () => {
    detailOpen.value = false;
    attachmentInfo.value = "";
    focusRelated();
  },
);
onMounted(() => loadPlaces(true));
onBeforeUnmount(() => {
  ++loadVersion;
});
</script>

<template>
  <div class="page love-map-page">
    <header class="love-map-hero">
      <div>
        <p class="love-eyebrow">ĐỊA ĐIỂM ĐÃ ĐẾN 📍</p>
        <h1>Bản đồ</h1>
        <p>
          Lưu lại địa điểm từng nơi hai đứa đã đi qua, và những nơi muốn đến..
        </p>
      </div>
      <button type="button" class="love-primary-btn" @click="newPlace()">
        + Thêm địa điểm
      </button>
    </header>
    <section class="love-map-stats" aria-label="Thống kê địa điểm">
      <div>
        <span>📍 Đã đến</span><strong>{{ visitedCount }}</strong>
      </div>
      <div>
        <span>💜 Muốn đến</span><strong>{{ wishlistCount }}</strong>
      </div>
      <div>
        <span>💌 Có kỷ niệm</span><strong>{{ linkedCount }}</strong>
      </div>
    </section>
    <div v-if="fromDiary || fromMoment" class="love-context-banner">
      <span>🔗</span>
      <p>
        {{
          attachmentInfo ||
          `Có ${relatedPlaces.length} địa điểm liên kết với kỷ niệm bạn vừa mở.`
        }}
      </p>
      <button type="button" @click="newPlace()">
        + Thêm địa điểm liên kết
      </button>
    </div>
    <div class="love-toolbar">
      <div class="love-tabs" role="group" aria-label="Lọc địa điểm">
        <button
          type="button"
          :class="{ active: filter === 'all' }"
          @click="filter = 'all'"
        >
          Tất cả
        </button>
        <button
          type="button"
          :class="{ active: filter === 'visited' }"
          @click="filter = 'visited'"
        >
          📍 Đã đến
        </button>
        <button
          type="button"
          :class="{ active: filter === 'wishlist' }"
          @click="filter = 'wishlist'"
        >
          💜 Muốn đến
        </button>
      </div>
      <label class="love-search"
        ><span aria-hidden="true">⌕</span>
        <input
          v-model="keyword"
          placeholder="Tìm trong những địa điểm đã lưu..."
          aria-label="Tìm địa điểm"
        />
      </label>
    </div>
    <div v-if="error" class="love-error love-page-error" role="alert">
      {{ error }}
      <button type="button" @click="loadPlaces(true)">Thử lại</button>
    </div>
    <p v-if="loading" class="love-map-loading" role="status">
      ♡ Đang tải những nơi chốn yêu thương...
    </p>
    <section
      class="love-map-workspace"
      aria-label="Bản đồ và danh sách địa điểm"
    >
      <div ref="mapPanel" class="love-map-map-panel">
        <div class="love-map-panel-heading">
          <strong>💗 Những dấu chân của chúng mình</strong>
        </div>
        <PlaceAddressSearch @choose="onAddressFound" />
        <div
          v-if="searchedLocation"
          class="love-geosearch-selected"
          role="status"
        >
          <div>
            <strong>📍 {{ searchedLocation.name }}</strong
            ><small>{{ searchedLocation.address }}</small>
          </div>
          <button type="button" @click="newPlace(searchedLocation)">
            💗 Ghim nơi này
          </button>
          <button
            type="button"
            class="love-geosearch-clear"
            aria-label="Xóa kết quả đang xem"
            @click="searchedLocation = null"
          >
            ×
          </button>
        </div>
        <LoveMapCanvas
          ref="mapCanvas"
          :places="filtered"
          :selected-id="selectedId"
          :focus-point="searchedLocation"
          @select="selectPlace"
        />
        <div class="love-map-legend">
          <span>💗 Đã đến</span><span>💜 Muốn đến</span>
        </div>
      </div>
      <div class="love-map-list-panel">
        <div class="love-map-panel-heading">
          <strong>Các vị trí đã lưu</strong>
          <span>{{ filtered.length }} địa điểm</span>
        </div>
        <div v-if="!filtered.length && !loading" class="love-map-empty">
          <div>💌</div>
          <h2>Chưa có địa điểm phù hợp</h2>
          <p>Ghim nơi hẹn hò đầu tiên hoặc thử bộ lọc khác nhé!</p>
          <button type="button" class="love-primary-btn" @click="newPlace()">
            Thêm nơi đầu tiên ♡
          </button>
        </div>
        <div v-else class="love-place-list">
          <article
            v-for="place in filtered"
            :key="place.id"
            class="love-place-card"
            :class="{ selected: selectedId === place.id }"
          >
            <!-- Nội dung card: bấm để đọc chi tiết -->
            <button
              type="button"
              class="love-place-card-read"
              @click="selectPlace(place)"
            >
              <div class="love-place-card-top">
                <span>
                  {{ categoryMeta(place.category).icon }}
                  {{ categoryMeta(place.category).label }}
                </span>

                <span>
                  {{
                    place.status === "wishlist" ? "💜 Muốn đến" : "📍 Đã đến"
                  }}
                </span>
              </div>

              <div class="love-place-card-main">
                <img
                  v-if="place.moments?.length"
                  :src="
                    resolveMediaUrl(
                      place.moments[0].thumbnailUrl ||
                        place.moments[0].imageUrl,
                    )
                  "
                  alt=""
                  loading="lazy"
                />

                <span v-else class="love-place-placeholder">
                  {{ categoryMeta(place.category).icon }}
                </span>

                <div>
                  <h3>
                    {{ place.name }}
                    <span v-if="place.isFavorite">💖</span>
                  </h3>

                  <p>
                    {{
                      place.note ||
                      place.address ||
                      "Một nơi đang chờ câu chuyện của hai đứa."
                    }}
                  </p>

                  <small>
                    {{
                      place.memoryDate
                        ? displayDate(place.memoryDate)
                        : "Chưa chọn ngày"
                    }}
                    · {{ place.diaries?.length || 0 }} thư ·
                    {{ place.moments?.length || 0 }} ảnh
                  </small>
                </div>
              </div>
            </button>

            <!-- Các thao tác độc lập -->
            <div class="love-place-card-actions">
              <button
                type="button"
                class="love-place-card-action"
                @click="selectPlace(place)"
              >
                ♡ Đọc kỷ niệm
              </button>

              <button
                type="button"
                class="love-place-card-go"
                @click="goToPlace(place)"
              >
                📍 Đi đến vị trí
              </button>

              <button
                type="button"
                class="love-place-card-favorite"
                :class="{ 'favorite-active': place.isFavorite }"
                :disabled="favoritePending.has(place.id)"
                :aria-pressed="!!place.isFavorite"
                @click="toggleFavorite(place)"
              >
                {{
                  favoritePending.has(place.id)
                    ? "Đang lưu..."
                    : place.isFavorite
                      ? "💖 Đã yêu thích"
                      : "♡ Yêu thích"
                }}
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>
    <PlaceDetailModal
      v-if="detailOpen && selected"
      :place="selected"
      :mine="mine(selected)"
      :busy="deleting"
      @close="closeDetail"
      @edit="editPlace"
      @delete="deletePlace"
    />
    <PlaceComposer
      v-if="composerOpen"
      :place="editingPlace"
      :suggested-location="composerLocation"
      :initial-diary="initialDiary"
      :initial-moment="initialMoment"
      :saving="saving"
      :error="saveError"
      @close="closeComposer"
      @submit="savePlace"
    />
  </div>
</template>

<style src="./styles.css"></style>
