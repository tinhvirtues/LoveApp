<script setup lang="ts">
import type { DiaryEntry, DiaryPage, LovePlace } from "../../types/models";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import api from "../../services/api";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth";
import { useLoveStore } from "../../stores/love";
import { MAX_CONTENT, MAX_TITLE, PAGE_SIZE } from "./constants";
import { isValidIsoDate, todayString } from "./utils/dates";
import DiaryFilters from "./components/DiaryFilters.vue";
import DiaryCard from "./components/DiaryCard.vue";
import DiaryComposer from "./components/DiaryComposer.vue";
import DiaryDetailModal from "./components/DiaryDetailModal.vue";
import DiaryTimeline from "./components/DiaryTimeline.vue";
import DiaryCalendar from "./components/DiaryCalendar.vue";
import PlaceGroupFilter from "../../components/PlaceGroupFilter.vue";

const route = useRoute();
const auth = useAuthStore();
const love = useLoveStore();
const entries = ref<DiaryEntry[]>([]);
const page = ref(1);
const totalCount = ref(0);
const hasMore = ref(false);
const loading = ref(false);
const loadingMore = ref(false);
const listError = ref("");
const searchInput = ref("");
const activeSearch = ref("");
const activeMood = ref("");
const viewMode = ref<"letters" | "timeline" | "calendar">("letters"); // letters | timeline | calendar

const composerOpen = ref(false);
const detailEntry = ref<DiaryEntry | null>(null);
const editingId = ref<string | null>(null);
const formTitle = ref("");
const formContent = ref("");
const formDate = ref(todayString());
const formMood = ref("love");
const formError = ref("");
const saving = ref(false);
const deletingId = ref<string | null>(null);
let loadToken = 0;

const places = ref<LovePlace[]>([]);
const selectedPlace = ref("all");
const placeLoading = ref(false);
const placeError = ref("");

async function loadPlaceOptions() {
  placeLoading.value = true;
  placeError.value = "";

  try {
    const { data } = await api.get<LovePlace[]>("/love-places");

    places.value = data || [];
  } catch {
    placeError.value = "Không thể tải nhóm địa điểm.";
  } finally {
    placeLoading.value = false;
  }
}

function choosePlace(placeId: string) {
  if (selectedPlace.value === placeId) return;

  selectedPlace.value = placeId;
  fetchEntries(true);
}

const isFiltered = computed(() =>
  Boolean(
    activeSearch.value || activeMood.value || selectedPlace.value !== "all",
  ),
);
const canSubmit = computed(
  () =>
    Boolean(
      formTitle.value.trim() &&
      formContent.value.trim() &&
      isValidIsoDate(formDate.value) &&
      formMood.value,
    ) &&
    formTitle.value.trim().length <= MAX_TITLE &&
    formContent.value.trim().length <= MAX_CONTENT &&
    !saving.value,
);

function isMine(entry: DiaryEntry) {
  return (
    String(entry.createdBy?.id || "").toLowerCase() ===
    String(auth.user?.id || "").toLowerCase()
  );
}
function errorText(error: any, fallback: string) {
  if (error?.response?.status === 403)
    return "Bạn chỉ có thể chỉnh sửa hoặc xóa bài do mình viết.";
  if (error?.response?.status === 401)
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  return error?.response?.data?.message || fallback;
}

async function fetchEntries(reset = false) {
  if (reset) {
    loadToken += 1;
    page.value = 1;
    entries.value = [];
    totalCount.value = 0;
    hasMore.value = false;
    loadingMore.value = false;
  } else if (loading.value || loadingMore.value || !hasMore.value) {
    return;
  }
  const token = loadToken;
  const requestedPage = reset ? 1 : page.value + 1;
  if (reset) loading.value = true;
  else loadingMore.value = true;
  listError.value = "";
  try {
    const { data } = await api.get<DiaryPage>("/diary", {
      params: {
        page: requestedPage,
        pageSize: PAGE_SIZE,

        ...(activeSearch.value ? { search: activeSearch.value } : {}),

        ...(activeMood.value ? { mood: activeMood.value } : {}),

        ...(selectedPlace.value === "unlinked"
          ? { unlinked: true }
          : selectedPlace.value !== "all"
            ? { placeId: selectedPlace.value }
            : {}),
      },
    });
    if (token !== loadToken) return;
    const known = new Set(entries.value.map((entry) => entry.id));
    entries.value = [
      ...entries.value,
      ...(data.items || []).filter((entry) => !known.has(entry.id)),
    ];
    page.value = requestedPage;
    totalCount.value = data.totalCount ?? entries.value.length;
    hasMore.value = Boolean(data.hasMore);
  } catch (error) {
    if (token === loadToken)
      listError.value = errorText(
        error,
        "Không thể tải nhật ký. Vui lòng thử lại.",
      );
  } finally {
    if (token === loadToken) {
      loading.value = false;
      loadingMore.value = false;
    }
  }
}
function submitSearch() {
  const next = searchInput.value.trim().slice(0, 100);
  searchInput.value = next;
  if (activeSearch.value === next) return;
  activeSearch.value = next;
  fetchEntries(true);
}
function chooseMood(mood: string) {
  if (activeMood.value === mood) return;
  activeMood.value = mood;
  fetchEntries(true);
}
function clearFilters() {
  searchInput.value = "";
  activeSearch.value = "";
  activeMood.value = "";
  selectedPlace.value = "all";

  fetchEntries(true);
}

function openDetail(entry: DiaryEntry) {
  detailEntry.value = entry;
}
function closeDetail() {
  detailEntry.value = null;
}
async function openComposer(entry: DiaryEntry | null = null) {
  if (detailEntry.value) {
    closeDetail();
    await nextTick();
  }
  editingId.value = entry?.id || null;
  formTitle.value = entry?.title || "";
  formContent.value = entry?.content || "";
  formDate.value = entry?.diaryDate || todayString();
  formMood.value = entry?.mood || "love";
  formError.value = "";
  composerOpen.value = true;
}
function closeComposer() {
  if (!saving.value) composerOpen.value = false;
}
async function saveEntry() {
  if (!canSubmit.value) return;
  saving.value = true;
  formError.value = "";
  const isEditing = Boolean(editingId.value);
  try {
    const payload = {
      title: formTitle.value.trim(),
      content: formContent.value.trim(),
      diaryDate: formDate.value,
      mood: formMood.value,
    };
    if (isEditing) await api.put(`/diary/${editingId.value}`, payload);
    else await api.post("/diary", payload);
    composerOpen.value = false;
    searchInput.value = "";
    activeSearch.value = "";
    activeMood.value = "";
    selectedPlace.value = "all";
    love.pushToast(
      isEditing
        ? "✏️ Đã cập nhật nhật ký."
        : "💌 Đã lưu một trang nhật ký mới.",
    );
    await fetchEntries(true);
  } catch (error) {
    formError.value = errorText(
      error,
      "Không thể lưu bài nhật ký. Vui lòng thử lại.",
    );
  } finally {
    saving.value = false;
  }
}
async function deleteEntry(entry: DiaryEntry) {
  if (!isMine(entry) || deletingId.value) return;
  if (
    !window.confirm(
      `Bạn có chắc muốn xóa bài “${entry.title}”? Hành động này không thể hoàn tác.`,
    )
  )
    return;
  deletingId.value = entry.id;
  listError.value = "";
  try {
    await api.delete(`/diary/${entry.id}`);
    if (detailEntry.value?.id === entry.id) closeDetail();
    love.pushToast("🗑️ Đã xóa bài nhật ký.");
    await fetchEntries(true);
  } catch (error) {
    listError.value = errorText(error, "Không thể xóa bài nhật ký.");
  } finally {
    deletingId.value = null;
  }
}
async function openLinkedEntry() {
  const id = route.query.entry;
  if (typeof id !== "string" || !/^[0-9a-fA-F-]{36}$/.test(id)) return;
  try {
    const { data } = await api.get<DiaryEntry>(
      `/diary/${encodeURIComponent(id)}`,
    );
    detailEntry.value = data;
  } catch (error) {
    listError.value = errorText(
      error,
      "Không thể mở bài nhật ký được liên kết.",
    );
  }
}
watch(
  () => route.query.entry,
  () => openLinkedEntry(),
);
onMounted(() => {
  fetchEntries(true);
  loadPlaceOptions();
  openLinkedEntry();
});
onBeforeUnmount(() => {
  loadToken += 1;
});
</script>

<template>
  <div class="page diary-page">
    <section class="diary-hero" aria-labelledby="diary-heading">
      <div class="hero-copy">
        <h1 id="diary-heading">
          Nhật ký của <em>chúng mình</em> <span aria-hidden="true">♡</span>
        </h1>
        <p></p>
        <button class="diary-primary" type="button" @click="openComposer()">
          <span aria-hidden="true">✎</span> Viết nhật ký mới
        </button>
      </div>
      <div class="hero-art" aria-hidden="true">
        <span class="hero-sparkle sparkle-one">✦</span>
        <span class="hero-sparkle sparkle-two">♡</span>
        <div class="diary-book">
          <span class="book-ribbon"></span>
          <span class="book-heart">♥</span>
          <span class="book-caption">Những ngày<br />cùng nhau</span>
          <span class="book-line line-one"></span>
          <span class="book-line line-two"></span>
        </div>
        <span class="hero-sparkle sparkle-three">✧</span>
      </div>
    </section>

    <section class="diary-workspace" aria-label="Danh sách nhật ký">
      <div class="workspace-heading">
        <div>
          <p class="eyebrow">NHỮNG TRANG KỶ NIỆM</p>
          <h2>Chuyện của chúng ta <span aria-hidden="true">💕</span></h2>
        </div>
        <span v-if="!loading && !listError" class="entry-count"
          >{{ totalCount }} bài viết</span
        >
      </div>

      <DiaryFilters
        v-model:search="searchInput"
        :mood="activeMood"
        @search="submitSearch"
        @update:mood="chooseMood"
      />

      <PlaceGroupFilter
        :model-value="selectedPlace"
        :places="places"
        :loading="placeLoading"
        @update:model-value="choosePlace"
      />

      <p v-if="placeError" class="diary-error">
        {{ placeError }}
      </p>

      <div
        class="diary-view-options"
        role="group"
        aria-label="Chế độ xem nhật ký"
      >
        <button
          v-for="mode in [
            { id: 'letters', icon: '💌', label: 'Lá thư' },
            { id: 'timeline', icon: '🕰️', label: 'Dòng thời gian' },
            { id: 'calendar', icon: '📅', label: 'Lịch kỷ niệm' },
          ]"
          :key="mode.id"
          type="button"
          :class="['diary-view-button', { selected: viewMode === mode.id }]"
          :aria-pressed="viewMode === mode.id"
          @click="viewMode = mode.id"
        >
          {{ mode.icon }} {{ mode.label }}
        </button>
      </div>

      <div v-if="listError" class="diary-error" role="alert">
        <span>{{ listError }}</span>
        <button type="button" @click="fetchEntries(entries.length === 0)">
          Thử lại
        </button>
      </div>
      <div
        v-if="loading"
        class="diary-loading"
        role="status"
        aria-live="polite"
      >
        <span class="loading-heart" aria-hidden="true">♡</span>
        Đang mở những trang nhật ký...
      </div>
      <div v-else-if="!entries.length && !listError" class="diary-empty">
        <div class="empty-illustration" aria-hidden="true">💌</div>
        <h3>
          {{
            isFiltered
              ? "Chưa tìm thấy trang nhật ký nào"
              : "Cuốn nhật ký đang chờ trang đầu tiên"
          }}
        </h3>
        <p>
          {{
            isFiltered
              ? "Hãy thử từ khóa hoặc tâm trạng khác nhé."
              : "Kể lại một ngày đáng nhớ, một lời nhắn hoặc một cảm xúc thật đẹp của chúng mình."
          }}
        </p>
        <p>
          {{
            isFiltered
              ? "Hãy thử địa điểm, từ khóa hoặc tâm trạng khác nhé."
              : "Kể lại một ngày đáng nhớ của chúng mình."
          }}
        </p>
        <button
          v-if="isFiltered"
          class="diary-secondary"
          type="button"
          @click="clearFilters"
        >
          Xóa bộ lọc
        </button>
        <button
          v-else
          class="diary-primary"
          type="button"
          @click="openComposer()"
        >
          Viết trang đầu tiên ♡
        </button>
      </div>
      <div
        v-else-if="entries.length && viewMode === 'letters'"
        class="diary-grid"
      >
        <DiaryCard
          v-for="entry in entries"
          :key="entry.id"
          :entry="entry"
          :mine="isMine(entry)"
          :busy="Boolean(deletingId)"
          @read="openDetail"
          @edit="openComposer"
          @delete="deleteEntry"
        />
      </div>
      <DiaryTimeline
        v-else-if="entries.length && viewMode === 'timeline'"
        :entries="entries"
        :is-mine="isMine"
        :busy="Boolean(deletingId)"
        @read="openDetail"
        @edit="openComposer"
        @delete="deleteEntry"
      />
      <DiaryCalendar
        v-else-if="entries.length && viewMode === 'calendar'"
        :entries="entries"
        @read="openDetail"
      />

      <div v-if="!loading && entries.length && hasMore" class="load-more-wrap">
        <button
          type="button"
          class="diary-secondary"
          :disabled="loadingMore"
          @click="fetchEntries()"
        >
          {{ loadingMore ? "Đang tải..." : "Xem thêm nhật ký ↓" }}
        </button>
      </div>
      <p v-if="entries.length && !hasMore && !loading" class="end-note">
        ♡ Mỗi trang viết là một phần ký ức của chúng mình ♡
      </p>
    </section>

    <DiaryDetailModal
      v-if="detailEntry"
      :entry="detailEntry"
      :mine="isMine(detailEntry)"
      :busy="Boolean(deletingId)"
      @close="closeDetail"
      @edit="openComposer"
      @delete="deleteEntry"
    />
    <DiaryComposer
      v-if="composerOpen"
      v-model:title="formTitle"
      v-model:content="formContent"
      v-model:date="formDate"
      v-model:mood="formMood"
      :editing="Boolean(editingId)"
      :can-submit="canSubmit"
      :saving="saving"
      :error="formError"
      @close="closeComposer"
      @save="saveEntry"
    />
  </div>
</template>

<style src="./styles.css"></style>
