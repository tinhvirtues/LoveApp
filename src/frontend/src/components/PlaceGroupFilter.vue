<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref } from "vue";

import type { LovePlace } from "../types/models";

type PlaceOption = Pick<LovePlace, "id" | "name" | "status"> & {
  isFavorite?: boolean;
};

const props = withDefaults(
  defineProps<{
    modelValue: string;
    places: PlaceOption[];
    loading?: boolean;
  }>(),
  {
    loading: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const isOpen = ref(false);
const search = ref("");

const rootEl = ref<HTMLElement | null>(null);
const triggerEl = ref<HTMLButtonElement | null>(null);
const menuEl = ref<HTMLElement | null>(null);
const searchEl = ref<HTMLInputElement | null>(null);

const menuStyle = ref<Record<string, string>>({});

function normalize(value: string) {
  return value
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

const sortedPlaces = computed(() =>
  [...props.places]
    .filter((p) => normalize(p.name).includes(normalize(search.value.trim())))
    .sort((a, b) => a.name.localeCompare(b.name, "vi")),
);

const groups = computed(() => [
  {
    key: "favorite",
    label: "Yêu thích",
    icon: "💖",
    places: sortedPlaces.value.filter((p) => p.isFavorite),
  },
  {
    key: "visited",
    label: "Đã đến",
    icon: "📍",
    places: sortedPlaces.value.filter(
      (p) => !p.isFavorite && p.status === "visited",
    ),
  },
  {
    key: "wishlist",
    label: "Muốn đến",
    icon: "💜",
    places: sortedPlaces.value.filter(
      (p) => !p.isFavorite && p.status === "wishlist",
    ),
  },
]);

const selectedPlace = computed(() =>
  props.places.find((p) => p.id === props.modelValue),
);

const selectedLabel = computed(() => {
  if (props.modelValue === "all") return "Tất cả địa điểm";
  if (props.modelValue === "unlinked") return "Chưa gắn địa điểm";

  return selectedPlace.value?.name || "Chọn địa điểm";
});

const selectedIcon = computed(() => {
  if (props.modelValue === "all") return "🌷";
  if (props.modelValue === "unlinked") return "🧩";
  if (selectedPlace.value?.isFavorite) return "💖";

  return selectedPlace.value?.status === "wishlist" ? "💜" : "📍";
});

const hasResults = computed(() =>
  groups.value.some((group) => group.places.length > 0),
);

function positionMenu() {
  const rect = triggerEl.value?.getBoundingClientRect();
  if (!rect) return;

  const width = Math.min(
    Math.max(rect.width, 340),
    420,
    window.innerWidth - 24,
  );

  const left = Math.max(
    12,
    Math.min(rect.left, window.innerWidth - width - 12),
  );

  const below = window.innerHeight - rect.bottom - 12;
  const above = rect.top - 12;
  const openUp = below < 260 && above > below;
  const available = openUp ? above : below;

  menuStyle.value = {
    position: "fixed",
    left: `${left}px`,
    width: `${width}px`,
    maxHeight: `${Math.max(140, Math.min(440, available - 12))}px`,
    ...(openUp
      ? { bottom: `${window.innerHeight - rect.top + 8}px` }
      : { top: `${rect.bottom + 8}px` }),
  };
}

async function toggleDropdown() {
  if (props.loading) return;

  if (isOpen.value) {
    closeDropdown();
    return;
  }

  search.value = "";
  isOpen.value = true;

  // Chờ Vue render dropdown qua Teleport
  await nextTick();

  // Cập nhật vị trí dropdown
  positionMenu();

  // Chờ Vue áp dụng style vị trí mới
  await nextTick();

  // Focus input nhưng KHÔNG tự động cuộn trang
  searchEl.value?.focus({
    preventScroll: true,
  });
}

function closeDropdown() {
  isOpen.value = false;
}

function selectValue(value: string) {
  emit("update:modelValue", value);
  closeDropdown();
}

function handleOutside(event: PointerEvent) {
  const target = event.target;
  if (!(target instanceof Node)) return;

  if (!rootEl.value?.contains(target) && !menuEl.value?.contains(target)) {
    closeDropdown();
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && isOpen.value) {
    event.preventDefault();

    closeDropdown();

    triggerEl.value?.focus({
      preventScroll: true,
    });
  }
}

function handleScroll(event: Event) {
  const target = event.target;

  if (target instanceof Node && menuEl.value?.contains(target)) {
    return;
  }

  if (isOpen.value) closeDropdown();
}

onMounted(() => {
  document.addEventListener("pointerdown", handleOutside);
  document.addEventListener("keydown", handleKeydown);
  window.addEventListener("resize", closeDropdown);
  window.addEventListener("scroll", handleScroll, true);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", handleOutside);
  document.removeEventListener("keydown", handleKeydown);
  window.removeEventListener("resize", closeDropdown);
  window.removeEventListener("scroll", handleScroll, true);
});
</script>

<template>
  <div ref="rootEl" class="place-filter">
    <label class="place-filter__label"> 📍 Nhóm địa điểm </label>

    <button
      ref="triggerEl"
      type="button"
      class="place-filter__trigger"
      :class="{ active: isOpen }"
      :aria-expanded="isOpen"
      :disabled="loading"
      @click="toggleDropdown"
    >
      <span class="place-filter__icon">
        {{ selectedIcon }}
      </span>

      <span class="place-filter__value">
        {{ selectedLabel }}
      </span>

      <span class="place-filter__arrow" :class="{ 'is-open': isOpen }">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
    </button>

    <Teleport to="body">
      <Transition name="place-dropdown">
        <div
          v-if="isOpen"
          ref="menuEl"
          class="place-filter__menu"
          :style="menuStyle"
        >
          <div class="place-filter__search">
            <span>⌕</span>

            <input
              ref="searchEl"
              v-model="search"
              type="text"
              placeholder="Tìm địa điểm yêu thương..."
              aria-label="Tìm trong các địa điểm đã lưu"
              @keydown.esc.stop.prevent="closeDropdown"
            />
          </div>

          <div class="place-filter__scroll">
            <div class="place-filter__quick">
              <button
                type="button"
                class="place-filter__option"
                :class="{ selected: modelValue === 'all' }"
                @click="selectValue('all')"
              >
                <span>🌷</span>
                <span>Tất cả địa điểm</span>
                <span v-if="modelValue === 'all'" class="check"> ✓ </span>
              </button>

              <button
                type="button"
                class="place-filter__option"
                :class="{ selected: modelValue === 'unlinked' }"
                @click="selectValue('unlinked')"
              >
                <span>🧩</span>
                <span>Chưa gắn địa điểm</span>
                <span v-if="modelValue === 'unlinked'" class="check"> ✓ </span>
              </button>
            </div>

            <template v-for="group in groups" :key="group.key">
              <div v-if="group.places.length" class="place-filter__group">
                <div class="place-filter__group-title">
                  <span> {{ group.icon }} {{ group.label }} </span>

                  <small> {{ group.places.length }} địa điểm </small>
                </div>

                <button
                  v-for="place in group.places"
                  :key="place.id"
                  type="button"
                  class="place-filter__option place-filter__place"
                  :class="{ selected: modelValue === place.id }"
                  @click="selectValue(place.id)"
                >
                  <span>
                    {{ group.icon }}
                  </span>

                  <span class="place-filter__place-name">
                    {{ place.name }}
                  </span>

                  <span v-if="modelValue === place.id" class="check"> ✓ </span>
                </button>
              </div>
            </template>

            <p v-if="!hasResults" class="place-filter__empty">
              Không tìm thấy địa điểm phù hợp ♡
            </p>
          </div>

          <div class="place-filter__footer">
            ♡ Những nơi lưu giữ kỷ niệm của chúng mình
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.place-filter {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 14px 0;
}

.place-filter__label {
  color: #ab6682;
  font-size: 13px;
  font-weight: 600;
}

.place-filter__trigger {
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(100%, 320px);
  min-height: 46px;
  padding: 8px 13px;
  border: 1px solid #edc6d5;
  border-radius: 14px;
  background: #fffafc;
  color: #71475b;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 4px 14px #d28ca012;
  transition: 0.2s ease;
}

.place-filter__trigger:hover,
.place-filter__trigger.active {
  background: #fff4f8;
  border-color: #e780a3;
  box-shadow: 0 0 0 3px #fbe2eb;
}

.place-filter__trigger:focus-visible {
  outline: 2px solid #df6c95;
  outline-offset: 2px;
}

.place-filter__trigger:disabled {
  opacity: 0.6;
  cursor: wait;
}

.place-filter__icon {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  border-radius: 10px;
  background: #fce5ed;
  font-size: 16px;
}

.place-filter__value {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.place-filter__arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  color: #c67896;
  transition:
    transform 0.25s ease,
    color 0.25s ease;
}

.place-filter__arrow svg {
  display: block;
  width: 18px;
  height: 18px;
}

.place-filter__arrow.is-open {
  transform: rotate(180deg);
  color: #db5d8d;
}

.place-filter__menu {
  z-index: 2000;
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 10px;
  overflow: hidden;
  border: 1px solid #f0d3df;
  border-radius: 18px;
  background: #fffdfd;
  box-shadow: 0 18px 45px #81516830;
  color: #684758;
}

.place-filter__search {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 12px;
  border: 1px solid #f0d7e1;
  border-radius: 12px;
  background: #fff8fb;
}

.place-filter__search span {
  color: #d16c91;
  font-size: 21px;
  line-height: 1;
}

.place-filter__search input {
  min-width: 0;
  flex: 1;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  color: #644654;
  font: inherit;
  font-size: 12px;
}

.place-filter__scroll {
  min-height: 0;
  overflow-y: auto;
  padding: 8px 2px;
}

.place-filter__quick {
  padding-bottom: 7px;
  border-bottom: 1px solid #f7e8ed;
}

.place-filter__group {
  padding: 8px 0 4px;
}

.place-filter__group-title {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px 9px;
  color: #c85f85;
  font-size: 12px;
  font-weight: 700;
}

.place-filter__group-title small {
  color: #b699a7;
  font-size: 10px;
  font-weight: 400;
}

.place-filter__option {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 38px;
  padding: 9px 12px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #755362;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: 0.18s ease;
}

.place-filter__option:hover {
  background: #fff0f5;
  color: #c45580;
}

.place-filter__option:focus-visible {
  outline: 2px solid #e78faf;
  outline-offset: -2px;
}

.place-filter__option.selected {
  background: #fdeaf1;
  color: #ba4a73;
  font-weight: 700;
}

.place-filter__place {
  padding-left: 15px;
}

.place-filter__place-name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.place-filter__option .check {
  margin-left: auto;
  color: #d45b87;
  font-weight: 700;
}

.place-filter__empty {
  padding: 20px 12px;
  color: #b28b9c;
  font-size: 12px;
  text-align: center;
}

.place-filter__footer {
  padding: 12px 6px 4px;
  border-top: 1px solid #f6e6ec;
  color: #ba91a3;
  font-size: 10px;
  text-align: center;
}

.place-dropdown-enter-active,
.place-dropdown-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.place-dropdown-enter-from,
.place-dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (max-width: 600px) {
  .place-filter {
    align-items: stretch;
    flex-direction: column;
    gap: 7px;
  }

  .place-filter__trigger {
    width: 100%;
  }
}
</style>
