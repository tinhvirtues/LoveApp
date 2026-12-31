<script setup lang="ts">
import type { MapLocation } from "../../../types/models";
import type { MapSearchSuggestion } from "../services/geocode";
import { onBeforeUnmount, ref, useId } from "vue";
import {
  isMapSearchCanceled,
  mapSearchError,
  searchMapAddress,
  searchMapAddressManual,
} from "../services/geocode";

const props = withDefaults(
  defineProps<{
    placeholder?: string;
    compact?: boolean;
  }>(),
  {
    placeholder: "Tìm địa điểm, địa chỉ hoặc nhập Plus Code...",
    compact: false,
  },
);
const emit = defineEmits<{ choose: [location: MapLocation]; clear: [] }>();
const inputId = useId();
const listId = `${inputId}-options`;
const query = ref("");
const results = ref<MapSearchSuggestion[]>([]);
const loading = ref(false);
const error = ref("");
const searched = ref(false);

const activeIndex = ref(-1);
const selected = ref<MapLocation | null>(null);

const MIN_CHARACTERS = 3;
const DEBOUNCE_MS = 650;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let searchController: AbortController | null = null;
let requestVersion = 0;

function stopDebounce() {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}
function cancelSearch() {
  stopDebounce();
  searchController?.abort();
  searchController = null;
  ++requestVersion;
  loading.value = false;
}
async function findSuggestions(text: string) {
  const version = ++requestVersion;
  searchController?.abort();
  const controller = new AbortController();
  searchController = controller;
  loading.value = true;
  error.value = "";
  searched.value = false;
  try {
    const found = await searchMapAddress(text, { signal: controller.signal });
    if (version !== requestVersion || controller.signal.aborted) return;
    // Tránh hiện kết quả của từ khóa cũ khi người dùng đang gõ tiếp.
    if (query.value.trim().replace(/\s+/g, " ") !== text) return;
    results.value = found;
    activeIndex.value = -1;
    searched.value = true;
  } catch (err: unknown) {
    if (version !== requestVersion || isMapSearchCanceled(err)) return;
    error.value = mapSearchError(err);
  } finally {
    if (version === requestVersion) loading.value = false;
  }
}

/** Chỉ gọi Nominatim khi người dùng chủ động bấm hoặc Enter. */
async function searchManually() {
  const text = query.value.trim().replace(/\s+/g, " ");
  if (text.length < MIN_CHARACTERS) return;
  cancelSearch();
  const version = requestVersion;
  const controller = new AbortController();
  searchController = controller;
  loading.value = true;
  error.value = "";
  searched.value = false;
  results.value = [];
  try {
    const found = await searchMapAddressManual(text, {
      signal: controller.signal,
    });
    if (version !== requestVersion || controller.signal.aborted) return;
    if (query.value.trim().replace(/\s+/g, " ") !== text) return;
    results.value = found;
    activeIndex.value = -1;
    searched.value = true;
  } catch (err: unknown) {
    if (version !== requestVersion || isMapSearchCanceled(err)) return;
    error.value = mapSearchError(err);
  } finally {
    if (version === requestVersion) loading.value = false;
  }
}

function onTyping(event?: Event) {
  // Tránh gọi gợi ý khi bộ gõ tiếng Việt đang ghép ký tự.
  if (event instanceof InputEvent && event.isComposing) return;
  cancelSearch();
  results.value = [];
  activeIndex.value = -1;
  searched.value = false;
  if (selected.value) emit("clear");
  selected.value = null;
  error.value = "";
  const text = query.value.trim().replace(/\s+/g, " ");
  if (text.length < MIN_CHARACTERS) return;
  // Không gọi API theo từng phím gõ, chỉ khi ngừng nhập 450ms.
  debounceTimer = setTimeout(() => void findSuggestions(text), DEBOUNCE_MS);
}

function chooseResult(item: MapSearchSuggestion) {
  cancelSearch();
  results.value = [];
  activeIndex.value = -1;
  searched.value = false;
  error.value = "";
  // Photon đã trả tọa độ ngay trong kết quả gợi ý: chọn là ghim được.
  const location: MapLocation = {
    id: item.id,
    name: item.name,
    address: item.address,
    lat: item.lat,
    lng: item.lng,
  };
  selected.value = location;
  query.value = location.address || location.name;
  emit("choose", { ...location });
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return;
  if (event.key === "Escape") {
    cancelSearch();
    results.value = [];
    activeIndex.value = -1;
    return;
  }
  if (event.key === "ArrowDown" && results.value.length) {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % results.value.length;
  } else if (event.key === "ArrowUp" && results.value.length) {
    event.preventDefault();
    activeIndex.value =
      activeIndex.value <= 0 ? results.value.length - 1 : activeIndex.value - 1;
  } else if (event.key === "Enter") {
    event.preventDefault();
    if (activeIndex.value >= 0 && results.value[activeIndex.value]) {
      chooseResult(results.value[activeIndex.value]);
    } else if (results.value.length === 1) {
      chooseResult(results.value[0]);
    } else if (!loading.value && query.value.trim().length >= MIN_CHARACTERS) {
      // Enter chỉ kích hoạt Nominatim theo yêu cầu, không autocomplete.
      void searchManually();
    }
  }
}

function clearInput() {
  cancelSearch();
  query.value = "";
  results.value = [];
  selected.value = null;
  emit("clear");
  error.value = "";
  searched.value = false;
  activeIndex.value = -1;
}

onBeforeUnmount(() => {
  cancelSearch();
});
</script>

<template>
  <div
    class="love-geosearch"
    :class="{ 'love-geosearch-compact': props.compact }"
  >
    <div class="love-geosearch-row" role="search">
      <span class="love-geosearch-icon" aria-hidden="true">⌕</span>
      <input
        :id="inputId"
        v-model="query"
        type="search"
        :placeholder="props.placeholder"
        maxlength="180"
        autocomplete="off"
        spellcheck="false"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="results.length > 0"
        :aria-controls="listId"
        :aria-activedescendant="
          activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined
        "
        aria-label="Tìm địa điểm với gợi ý tự động từ OpenStreetMap"
        @input="onTyping"
        @compositionend="onTyping"
        @keydown="onKeydown"
      />
      <span v-if="loading" class="love-geosearch-busy" role="status">
        Đang tìm...
      </span>
      <button
        v-else-if="query"
        type="button"
        class="love-geosearch-reset"
        aria-label="Xóa từ khóa tìm kiếm"
        title="Xóa từ khóa"
        @click="clearInput"
      >
        ×
      </button>
      <span v-else class="love-geosearch-auto">Tự gợi ý ♡</span>
    </div>
    <p
      v-if="error"
      class="love-geosearch-message love-geosearch-error"
      role="alert"
    >
      {{ error }}
    </p>
    <button
      v-if="
        query.trim().length >= MIN_CHARACTERS && !loading && (error || searched)
      "
      class="love-geosearch-manual"
      type="button"
      @click="searchManually"
    >
      🔎 Tìm thủ công
    </button>
    <p
      v-else-if="searched && !results.length && !selected"
      class="love-geosearch-message"
      role="status"
    >
      Chưa tìm thấy địa chỉ. Thử nhập thêm phường, tỉnh hoặc tên địa điểm nhé.
    </p>
    <ul
      v-if="results.length"
      :id="listId"
      class="love-geosearch-results"
      role="listbox"
      aria-label="Các địa chỉ gợi ý"
    >
      <li
        v-for="(result, index) in results"
        :key="result.id"
        role="presentation"
      >
        <button
          :id="`${listId}-${index}`"
          type="button"
          role="option"
          :aria-selected="activeIndex === index"
          :class="{ 'is-active': activeIndex === index }"
          @mouseenter="activeIndex = index"
          @click="chooseResult(result)"
        >
          <span aria-hidden="true">💗</span>
          <span
            ><strong>{{ result.name }}</strong
            ><small>{{ result.address }}</small></span
          >
        </button>
      </li>
    </ul>
  </div>
</template>
