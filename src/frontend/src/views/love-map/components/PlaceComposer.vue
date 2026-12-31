<script setup lang="ts">
import type { PropType } from "vue";
import type {
  LovePlace,
  MapLocation,
  MapPoint,
  LinkedDiary,
  LinkedMoment,
  LinkOptions,
  LovePlaceCategory,
  PlacePayload,
} from "../../../types/models";
import { computed, onMounted, ref } from "vue";
import api from "../../../services/api";
import { resolveMediaUrl } from "../../../utils/media";
import { useDialogBehavior } from "../../diary/composables/useDialogBehavior";
import LoveMapCanvas from "./LoveMapCanvas.vue";
import PlaceAddressSearch from "./PlaceAddressSearch.vue";
import {
  CATEGORIES,
  displayDate,
  parseDisplayDate,
  todayIso,
} from "../utils/places";

const props = defineProps({
  place: { type: Object as PropType<LovePlace | null>, default: null },
  suggestedLocation: {
    type: Object as PropType<MapLocation | null>,
    default: null,
  },
  initialDiary: { type: Object as PropType<LinkedDiary | null>, default: null },
  initialMoment: {
    type: Object as PropType<LinkedMoment | null>,
    default: null,
  },
  saving: { type: Boolean, default: false },
  error: { type: String, default: "" },
});
const emit = defineEmits<{ close: []; submit: [payload: PlacePayload] }>();
const modalRef = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
useDialogBehavior(
  modalRef,
  () => emit("close"),
  () => !props.saving,
  closeButton,
);

const name = ref(props.place?.name || props.suggestedLocation?.name || "");
const address = ref(
  props.place?.address || props.suggestedLocation?.address || "",
);
const status = ref<"visited" | "wishlist">(props.place?.status || "visited");
const category = ref<LovePlaceCategory>(props.place?.category || "date");
const dateText = ref(
  displayDate(
    props.place?.memoryDate || (status.value === "visited" ? todayIso() : ""),
  ),
);
const note = ref(props.place?.note || "");
const position = ref<MapPoint | null>(
  props.place
    ? { lat: props.place.latitude, lng: props.place.longitude }
    : props.suggestedLocation
      ? { lat: props.suggestedLocation.lat, lng: props.suggestedLocation.lng }
      : null,
);
const searchFocusPoint = ref<MapLocation | null>(
  props.suggestedLocation || null,
);
const diaryIds = ref([
  ...new Set([
    ...(props.place?.diaries || []).map((x) => x.id),
    ...(props.initialDiary ? [props.initialDiary.id] : []),
  ]),
]);
const momentIds = ref([
  ...new Set([
    ...(props.place?.moments || []).map((x) => x.id),
    ...(props.initialMoment ? [props.initialMoment.id] : []),
  ]),
]);
const selectedDiaries = ref([
  ...new Map(
    [
      ...(props.place?.diaries || []),
      ...(props.initialDiary ? [props.initialDiary] : []),
    ].map((x) => [x.id, x]),
  ).values(),
]);
const selectedMoments = ref([
  ...new Map(
    [
      ...(props.place?.moments || []),
      ...(props.initialMoment ? [props.initialMoment] : []),
    ].map((x) => [x.id, x]),
  ).values(),
]);
const options = ref<LinkOptions>({
  diaries: [],
  moments: [],
  hasMoreDiaries: false,
  hasMoreMoments: false,
});
const optionPage = ref(0);
const search = ref("");
const optionsLoading = ref(false);
const optionsError = ref("");
const localError = ref("");
let requestVersion = 0;
const canSubmit = computed(
  () => name.value.trim() && position.value && !props.saving,
);
const parsedDate = computed(() =>
  dateText.value.trim() ? parseDisplayDate(dateText.value) : null,
);

function pickCoordinates(point: MapPoint) {
  position.value = point;
  localError.value = "";
}
function applySearchResult(result: MapLocation) {
  pickCoordinates({ lat: result.lat, lng: result.lng });
  searchFocusPoint.value = result;
  address.value = result.address;
  if (!name.value.trim()) name.value = result.name;
}
function useNativeDate(event: Event) {
  dateText.value = displayDate((event.target as HTMLInputElement).value);
}
function updateStatus(next: "visited" | "wishlist") {
  status.value = next;
  if (next === "wishlist") dateText.value = "";
  else if (!dateText.value) dateText.value = displayDate(todayIso());
}
async function searchLinks(reset = true) {
  const version = ++requestVersion;
  const nextPage = reset ? 1 : optionPage.value + 1;
  optionsLoading.value = true;
  optionsError.value = "";
  try {
    const { data } = await api.get<LinkOptions>("/love-places/link-options", {
      params: {
        search: search.value.trim().slice(0, 100) || undefined,
        page: nextPage,
      },
    });
    if (version !== requestVersion) return;
    optionPage.value = nextPage;
    options.value = reset
      ? data
      : {
          diaries: [...options.value.diaries, ...(data.diaries || [])],
          moments: [...options.value.moments, ...(data.moments || [])],
          hasMoreDiaries: data.hasMoreDiaries,
          hasMoreMoments: data.hasMoreMoments,
        };
  } catch (err) {
    if (version === requestVersion)
      optionsError.value =
        err.response?.data?.message ||
        "Không tải được bài viết và ảnh để liên kết.";
  } finally {
    if (version === requestVersion) optionsLoading.value = false;
  }
}
function toggleDiary(item: LinkedDiary) {
  if (diaryIds.value.includes(item.id)) {
    diaryIds.value = diaryIds.value.filter((x) => x !== item.id);
    selectedDiaries.value = selectedDiaries.value.filter(
      (x) => x.id !== item.id,
    );
  } else if (diaryIds.value.length < 20) {
    diaryIds.value = [...diaryIds.value, item.id];
    selectedDiaries.value = [...selectedDiaries.value, item];
  }
}
function toggleMoment(item: LinkedMoment) {
  if (momentIds.value.includes(item.id)) {
    momentIds.value = momentIds.value.filter((x) => x !== item.id);
    selectedMoments.value = selectedMoments.value.filter(
      (x) => x.id !== item.id,
    );
  } else if (momentIds.value.length < 20) {
    momentIds.value = [...momentIds.value, item.id];
    selectedMoments.value = [...selectedMoments.value, item];
  }
}
function submit() {
  localError.value = "";
  if (!name.value.trim())
    return void (localError.value = "Vui lòng nhập tên địa điểm.");
  if (!position.value)
    return void (localError.value = "Hãy đặt ghim trên bản đồ.");
  if (dateText.value.trim() && !parsedDate.value)
    return void (localError.value =
      "Ngày không hợp lệ, vui lòng nhập dd/MM/yyyy.");
  emit("submit", {
    name: name.value.trim(),
    address: address.value.trim(),
    latitude: position.value.lat,
    longitude: position.value.lng,
    status: status.value,
    category: category.value,
    memoryDate: parsedDate.value,
    note: note.value.trim(),
    diaryIds: diaryIds.value,
    momentIds: momentIds.value,
  });
}
onMounted(() => searchLinks(true));
</script>

<template>
  <Teleport to="body">
    <div class="love-modal-backdrop" @click.self="!saving && emit('close')">
      <section
        ref="modalRef"
        class="love-modal love-composer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="love-editor-title"
        tabindex="-1"
      >
        <button
          ref="closeButton"
          class="love-close"
          type="button"
          :disabled="saving"
          aria-label="Đóng"
          @click="emit('close')"
        >
          ×
        </button>
        <p class="love-eyebrow">ĐỊA ĐIỂM ĐÃ ĐẾN · 💗</p>
        <h2 id="love-editor-title">
          {{ place ? "Chỉnh sửa kỷ niệm" : "Thêm địa điểm yêu thương" }}
        </h2>
        <form class="love-editor-fields" @submit.prevent="submit">
          <label class="love-field"
            ><span>Tên địa điểm <span class="span-red-color">*</span></span>
            <input
              v-model="name"
              maxlength="120"
              required
              placeholder="Nơi hẹn hò đầu tiên..."
            />
          </label>
          <div class="love-field">
            <span>Trạng thái</span>
            <div class="love-choice-row">
              <button
                type="button"
                :class="['love-choice', { active: status === 'visited' }]"
                @click="updateStatus('visited')"
              >
                📍 Đã đến
              </button>
              <button
                type="button"
                :class="['love-choice', { active: status === 'wishlist' }]"
                @click="updateStatus('wishlist')"
              >
                💜 Muốn đến
              </button>
            </div>
          </div>
          <label class="love-field"
            >Dấu mốc
            <select v-model="category">
              <option
                v-for="item in CATEGORIES"
                :key="item.value"
                :value="item.value"
              >
                {{ item.icon }} {{ item.label }}
              </option>
            </select>
          </label>
          <div class="love-field">
            <span
              >Vị trí trên bản đồ <span class="span-red-color">*</span></span
            >
            <PlaceAddressSearch
              compact
              placeholder="Tìm địa chỉ, quán cà phê, tên đường..."
              @choose="applySearchResult"
            />
            <LoveMapCanvas
              :key="place?.id || 'new'"
              picker
              :position="position"
              :focus-point="searchFocusPoint"
              @pick="pickCoordinates"
            />
            <p class="love-coordinates">
              {{
                position
                  ? `${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}`
                  : "Chưa chọn tọa độ — chạm trên bản đồ để đặt ghim."
              }}
            </p>
          </div>
          <div class="love-field">
            <label for="love-date-text">{{
              status === "wishlist"
                ? "Ngày dự định (không bắt buộc)"
                : "Ngày kỷ niệm"
            }}</label>
            <div class="love-date-row">
              <input
                id="love-date-text"
                v-model="dateText"
                type="text"
                placeholder="dd/MM/yyyy"
                maxlength="10"
                inputmode="numeric"
              />
              <label class="love-native-date" title="Chọn ngày trên lịch"
                >📅
                <input
                  type="date"
                  :value="parsedDate || ''"
                  aria-label="Chọn ngày trên lịch"
                  @change="useNativeDate"
                />
              </label>
            </div>
          </div>
          <label class="love-field"
            >Câu chuyện của hai đứa
            <textarea
              v-model="note"
              maxlength="5000"
              rows="4"
              placeholder="Ngày ấy có điều gì đặc biệt...?"
            />
            <small>{{ note.length }}/5000 ký tự</small>
          </label>
          <section class="love-link-picker" aria-label="Liên kết kỷ niệm">
            <h3>💌 Gắn Nhật ký & Khoảnh khắc</h3>
            <p>
              Liên kết các bài và ảnh hai bạn đã lưu. Tối đa 20 mục mỗi loại.
            </p>
            <div class="love-search-row">
              <input
                v-model="search"
                maxlength="100"
                placeholder="Tìm tiêu đề nhật ký hoặc chú thích ảnh..."
                @keydown.enter.prevent="searchLinks(true)"
              />
              <button
                type="button"
                @click="searchLinks(true)"
                :disabled="optionsLoading"
              >
                {{ optionsLoading ? "Đang tìm" : "Tìm" }}
              </button>
            </div>
            <p v-if="optionsError" class="love-error" role="alert">
              {{ optionsError }}
            </p>
            <div
              v-if="selectedDiaries.length || selectedMoments.length"
              class="love-selected-tags"
            >
              <button
                v-for="item in selectedDiaries"
                :key="'d-' + item.id"
                type="button"
                @click="toggleDiary(item)"
                :title="`Bỏ liên kết ${item.title}`"
              >
                📝 {{ item.title }} ×
              </button>
              <button
                v-for="item in selectedMoments"
                :key="'m-' + item.id"
                type="button"
                @click="toggleMoment(item)"
              >
                📷 {{ item.caption || "Khoảnh khắc" }} ×
              </button>
            </div>
            <div class="love-option-columns">
              <div>
                <h4>📝 Nhật ký ({{ diaryIds.length }}/20)</h4>
                <p v-if="!options.diaries?.length" class="love-link-empty">
                  Chưa có bài phù hợp.
                </p>
                <label
                  v-for="item in options.diaries"
                  :key="item.id"
                  class="love-option-row"
                >
                  <input
                    type="checkbox"
                    :checked="diaryIds.includes(item.id)"
                    :disabled="
                      !diaryIds.includes(item.id) && diaryIds.length >= 20
                    "
                    @change="toggleDiary(item)"
                  />
                  <span
                    ><strong>{{ item.title }}</strong
                    ><small>{{
                      item.diaryDate?.split("-").reverse().join("/")
                    }}</small></span
                  >
                </label>
              </div>
              <div>
                <h4>📷 Khoảnh khắc ({{ momentIds.length }}/20)</h4>
                <p v-if="!options.moments?.length" class="love-link-empty">
                  Chưa có ảnh phù hợp.
                </p>
                <label
                  v-for="item in options.moments"
                  :key="item.id"
                  class="love-option-row love-photo-option"
                >
                  <input
                    type="checkbox"
                    :checked="momentIds.includes(item.id)"
                    :disabled="
                      !momentIds.includes(item.id) && momentIds.length >= 20
                    "
                    @change="toggleMoment(item)"
                  />
                  <img
                    :src="resolveMediaUrl(item.thumbnailUrl || item.imageUrl)"
                    alt=""
                    loading="lazy"
                  />
                  <span
                    ><strong>{{ item.caption || "Một khoảnh khắc đẹp" }}</strong
                    ><small>{{
                      item.momentDate?.split("-").reverse().join("/")
                    }}</small></span
                  >
                </label>
              </div>
            </div>
            <button
              v-if="options.hasMoreDiaries || options.hasMoreMoments"
              type="button"
              class="love-more-links"
              :disabled="optionsLoading"
              @click="searchLinks(false)"
            >
              {{ optionsLoading ? "Đang tải..." : "Xem thêm bài và ảnh cũ ↓" }}
            </button>
          </section>
          <p v-if="localError || error" class="love-error" role="alert">
            {{ localError || error }}
          </p>
          <div class="love-form-actions">
            <button
              type="button"
              class="love-ghost-btn"
              :disabled="saving"
              @click="emit('close')"
            >
              Hủy
            </button>
            <button
              type="submit"
              class="love-primary-btn"
              :disabled="!canSubmit"
            >
              {{ saving ? "Đang lưu..." : "♡ Lưu địa điểm" }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </Teleport>
</template>
