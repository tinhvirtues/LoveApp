<script setup lang="ts">
import type { Moment, LovePlace } from "../../types/models";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import api from "../../services/api";
import { resolveMediaUrl } from "../../utils/media";
import {
  normalizePhonePhoto,
  renderOrientedImage,
} from "../../utils/imageOrientation";
import { useLoveStore } from "../../stores/love";
import { useAuthStore } from "../../stores/auth";
import { useRoute } from "vue-router";
import PlaceGroupFilter from "../../components/PlaceGroupFilter.vue";

const love = useLoveStore();
const route = useRoute();
const auth = useAuthStore();
const PAGE_SIZE = 12;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const galleryInput = ref<HTMLInputElement | null>(null);
const cameraInput = ref<HTMLInputElement | null>(null);
const loadMoreTrigger = ref<HTMLElement | null>(null);
const selectedFile = ref<File | null>(null);
const originalFile = ref<File | null>(null);
const imageRotation = ref(0);
const imageMirrored = ref(false);
const processingImage = ref(false);
const canAdjustImage = computed(() => originalFile.value?.type !== "image/gif");
const previewUrl = ref("");
const caption = ref("");
const momentDate = ref(todayInputValue());
const momentDateDisplay = computed(() => {
  const value = momentDate.value;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {
    return "dd/mm/yyyy";
  }

  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
});
const moments = ref<Moment[]>([]);
const nextCursor = ref<string | null>(null);
const hasMore = ref(true);
const loading = ref(false);
const saving = ref(false);
const errorMessage = ref("");
let observer: IntersectionObserver | null = null;

let loadGeneration = 0;
let openerElement: HTMLElement | null = null;
let oldBodyOverflow = "";
let imageRequestId = 0;

const selectedMoment = ref<Moment | null>(null);

const editDate = ref("");
const editCaption = ref("");

const editing = ref(false);
const deleting = ref(false);
const downloading = ref(false);

const detailError = ref("");
const modalCloseButton = ref<HTMLButtonElement | null>(null);

const detailBusy = computed(
  () => editing.value || deleting.value || downloading.value,
);

const canDelete = computed(
  () => selectedMoment.value?.createdBy?.id === auth.user?.id,
);

// Hiển thị dd/MM/yyyy khi chỉnh sửa
const editDateDisplay = computed(() => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate.value)) {
    return "dd/mm/yyyy";
  }

  const [year, month, day] = editDate.value.split("-");

  return `${day}/${month}/${year}`;
});

const canSave = computed(
  () => Boolean(selectedFile.value) && !saving.value && !processingImage.value,
);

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
  loadMoments(true);
}

function todayInputValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function openGallery() {
  galleryInput.value?.click();
}

function openCamera() {
  cameraInput.value?.click();
}

function revokePreview() {
  if (previewUrl.value?.startsWith("blob:")) {
    URL.revokeObjectURL(previewUrl.value);
  }
  previewUrl.value = "";
}

function updateImagePreview(file) {
  revokePreview();
  selectedFile.value = file;
  previewUrl.value = URL.createObjectURL(file);
}

async function onFileSelected(event: Event) {
  errorMessage.value = "";
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  // The same photo must be selectable again after a failed attempt.
  (event.target as HTMLInputElement).value = "";

  if (!file.type.startsWith("image/")) {
    errorMessage.value = "Vui lòng chọn một file ảnh.";
    return;
  }

  if (file.size > MAX_IMAGE_BYTES) {
    errorMessage.value = "Ảnh tối đa 10 MB.";
    return;
  }

  const requestId = ++imageRequestId;
  originalFile.value = null;
  selectedFile.value = null;
  imageRotation.value = 0;
  imageMirrored.value = false;
  revokePreview();
  processingImage.value = true;

  try {
    const normalized = await normalizePhonePhoto(file);
    if (requestId !== imageRequestId) return;
    if (normalized.size > MAX_IMAGE_BYTES) {
      throw new Error(
        "Ảnh sau khi xử lý vượt quá 10 MB. Vui lòng chọn ảnh khác.",
      );
    }
    originalFile.value = normalized;
    updateImagePreview(normalized);
  } catch (error) {
    if (requestId === imageRequestId) {
      errorMessage.value =
        error.message || "Không thể xử lý hướng ảnh trên thiết bị này.";
    }
  } finally {
    if (requestId === imageRequestId) processingImage.value = false;
  }
}

async function adjustImage({ rotate = 0, mirror = false }) {
  if (!originalFile.value || !canAdjustImage.value || processingImage.value)
    return;

  imageRotation.value = (imageRotation.value + rotate + 360) % 360;
  if (mirror) imageMirrored.value = !imageMirrored.value;
  const requestId = ++imageRequestId;
  processingImage.value = true;
  selectedFile.value = null; // never submit a file that differs from the preview controls

  try {
    const result = await renderOrientedImage(originalFile.value, {
      rotation: imageRotation.value,
      flip: imageMirrored.value,
    });
    if (requestId !== imageRequestId) return;
    if (result.size > MAX_IMAGE_BYTES) {
      throw new Error("Ảnh sau khi xoay vượt quá 10 MB.");
    }
    updateImagePreview(result);
    errorMessage.value = "";
  } catch (error) {
    if (requestId === imageRequestId) {
      errorMessage.value =
        error.message || "Không thể xoay ảnh. Hãy chọn lại ảnh.";
    }
  } finally {
    if (requestId === imageRequestId) processingImage.value = false;
  }
}

function clearComposer() {
  ++imageRequestId;
  selectedFile.value = null;
  originalFile.value = null;
  processingImage.value = false;
  imageRotation.value = 0;
  imageMirrored.value = false;
  caption.value = "";
  momentDate.value = todayInputValue();
  revokePreview();
  if (galleryInput.value) galleryInput.value.value = "";
  if (cameraInput.value) cameraInput.value.value = "";
}

async function saveMoment() {
  if (!canSave.value) return;

  saving.value = true;
  errorMessage.value = "";
  try {
    const form = new FormData();
    form.append("file", selectedFile.value);
    if (momentDate.value) form.append("momentDate", momentDate.value);
    form.append("caption", caption.value.trim());

    await api.post("/moments", form);
    clearComposer();
    await loadMoments(true);
    love.pushToast("📷 Đã lưu khoảnh khắc mới.");
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message || "Không thể lưu khoảnh khắc lúc này.";
  } finally {
    saving.value = false;
  }
}

async function loadMoments(reset = false) {
  if (loading.value && !reset) return;
  if (!reset && !hasMore.value) return;

  if (reset) {
    loadGeneration += 1;

    moments.value = [];
    nextCursor.value = null;
    hasMore.value = true;
  }

  const currentGeneration = loadGeneration;
  const cursor = nextCursor.value;

  loading.value = true;
  errorMessage.value = "";

  try {
    const { data } = await api.get<{
      items: Moment[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("/moments", {
      params: {
        pageSize: PAGE_SIZE,

        ...(cursor ? { cursor } : {}),

        ...(selectedPlace.value === "unlinked"
          ? { unlinked: true }
          : selectedPlace.value !== "all"
            ? { placeId: selectedPlace.value }
            : {}),
      },
    });

    // Bỏ qua response thuộc lượt tải cũ
    if (currentGeneration !== loadGeneration) return;

    const knownIds = new Set(moments.value.map((item) => item.id));

    const newItems = (data.items || []).filter(
      (item) => !knownIds.has(item.id),
    );

    moments.value.push(...newItems);

    nextCursor.value = data.nextCursor || null;
    hasMore.value = Boolean(data.hasMore && data.nextCursor);
  } catch (error) {
    if (currentGeneration === loadGeneration) {
      errorMessage.value =
        error.response?.data?.message || "Không thể tải album khoảnh khắc.";
    }
  } finally {
    if (currentGeneration === loadGeneration) {
      loading.value = false;
    }
  }
}

function formatMomentDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

async function setupInfiniteLoad() {
  await nextTick();
  if (!loadMoreTrigger.value || typeof IntersectionObserver === "undefined")
    return;

  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        loadMoments();
      }
    },
    { rootMargin: "320px 0px" },
  );
  observer.observe(loadMoreTrigger.value);
}

async function openMoment(item: Moment, event?: MouseEvent) {
  selectedMoment.value = item;

  editDate.value = item.momentDate;
  editCaption.value = item.caption || "";

  detailError.value = "";

  openerElement = (event?.currentTarget as HTMLElement | null) || null;

  // Khóa cuộn nền khi mở popup
  oldBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  window.addEventListener("keydown", onMomentKeydown);

  await nextTick();
  modalCloseButton.value?.focus();
}

function closeMoment() {
  if (detailBusy.value || !selectedMoment.value) return;

  selectedMoment.value = null;

  document.body.style.overflow = oldBodyOverflow;
  window.removeEventListener("keydown", onMomentKeydown);

  nextTick(() => openerElement?.focus());
}

function onMomentKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    closeMoment();
  }
}

// Cập nhật ngày và nội dung ảnh
async function saveMomentEdit() {
  if (!selectedMoment.value || detailBusy.value) return;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate.value)) {
    detailError.value = "Vui lòng chọn ngày hợp lệ.";
    return;
  }

  editing.value = true;
  detailError.value = "";

  try {
    await api.put(`/moments/${selectedMoment.value.id}`, {
      momentDate: editDate.value,
      caption: editCaption.value.trim(),
    });

    selectedPlace.value = "all";
    editing.value = false;

    closeMoment();

    // Sắp xếp lại album sau khi đổi ngày
    await loadMoments(true);

    love.pushToast("💗 Đã cập nhật khoảnh khắc.");
  } catch (error) {
    detailError.value =
      error.response?.data?.message || "Không thể cập nhật khoảnh khắc.";
  } finally {
    editing.value = false;
  }
}

// Xóa khoảnh khắc
async function deleteMoment() {
  if (!selectedMoment.value || !canDelete.value || detailBusy.value) {
    return;
  }

  const confirmed = window.confirm(
    "Xóa khoảnh khắc này? Ảnh sẽ không thể khôi phục.",
  );

  if (!confirmed) return;

  deleting.value = true;
  detailError.value = "";

  try {
    await api.delete(`/moments/${selectedMoment.value.id}`);

    deleting.value = false;

    closeMoment();

    await loadMoments(true);

    love.pushToast("Đã xóa khoảnh khắc.");
  } catch (error) {
    detailError.value =
      error.response?.data?.message || "Không thể xóa khoảnh khắc.";
  } finally {
    deleting.value = false;
  }
}

async function downloadMoment() {
  if (!selectedMoment.value || detailBusy.value) return;

  const item = selectedMoment.value;

  downloading.value = true;
  detailError.value = "";

  try {
    // Gọi API để tải ảnh gốc
    const response = await api.get<Blob>(`/moments/${item.id}/download`, {
      responseType: "blob",
      timeout: 60000,
    });

    // Chuyển dữ liệu nhận được thành URL tạm
    const blobUrl = URL.createObjectURL(response.data);

    // Lấy phần mở rộng của ảnh gốc
    const extension =
      item.imageUrl.split("?")[0].split(".").pop()?.toLowerCase() || "";

    const allowedExtensions = ["jpg", "jpeg", "png", "webp", "gif"];

    const ext = allowedExtensions.includes(extension) ? extension : "bin";

    // Tạo tên file
    const fileName = `TinhGer_${item.momentDate}_${item.id}.${ext}`;

    // Tạo thẻ tải xuống tạm thời
    const link = document.createElement("a");

    link.href = blobUrl;
    link.download = fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();

    // Giải phóng bộ nhớ sau khi tải
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 30000);

    love.pushToast("📥 Đã gửi yêu cầu tải ảnh.");
  } catch (error) {
    detailError.value = "Không thể tải ảnh gốc. Vui lòng thử lại.";
  } finally {
    downloading.value = false;
  }
}

async function openLinkedMoment() {
  const id = route.query.moment;
  if (typeof id !== "string" || !/^[0-9a-fA-F-]{36}$/.test(id)) return;
  try {
    const { data } = await api.get<Moment>(
      `/moments/${encodeURIComponent(id)}`,
    );
    if (selectedMoment.value) closeMoment();
    await openMoment(data);
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message ||
      "Không thể mở khoảnh khắc được liên kết.";
  }
}
watch(
  () => route.query.moment,
  () => openLinkedMoment(),
);
onMounted(async () => {
  await Promise.all([loadMoments(true), loadPlaceOptions()]);

  await setupInfiniteLoad();
  await openLinkedMoment();
});

onBeforeUnmount(() => {
  ++imageRequestId; // invalidate any pending async image conversion
  observer?.disconnect();
  revokePreview();

  if (selectedMoment.value) {
    document.body.style.overflow = oldBodyOverflow;
    window.removeEventListener("keydown", onMomentKeydown);
  }
});
</script>

<template>
  <div class="page moments-page">
    <section class="moments-heading">
      <div>
        <p class="eyebrow">Album của hai đứa 📷</p>
        <h1>Khoảnh khắc</h1>
        <p class="moments-subtitle">Lưu lại những bức ảnh và câu chuyện nhỏ!</p>
      </div>
    </section>

    <section class="moment-composer">
      <div class="moment-composer-copy">
        <span class="composer-icon">💞</span>
        <div>
          <h2>Lưu một kỷ niệm mới</h2>
          <p>Chụp ngay bằng điện thoại hoặc chọn ảnh đã có.</p>
        </div>
      </div>

      <input
        ref="galleryInput"
        class="moment-file-input"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        @change="onFileSelected"
      />
      <input
        ref="cameraInput"
        class="moment-file-input"
        type="file"
        accept="image/*"
        capture="environment"
        @change="onFileSelected"
      />

      <p
        v-if="processingImage && !previewUrl"
        class="moment-processing"
        role="status"
      >
        Đang đọc và chỉnh đúng hướng ảnh…
      </p>
      <div v-if="previewUrl" class="moment-draft-grid">
        <div class="moment-preview-wrap">
          <img
            :src="previewUrl"
            alt="Ảnh khoảnh khắc đang chọn"
            class="moment-preview"
          />
          <button
            class="moment-preview-remove"
            type="button"
            @click="clearComposer"
          >
            ×
          </button>
          <div
            v-if="canAdjustImage"
            class="moment-image-tools"
            aria-label="Chỉnh hướng ảnh"
          >
            <button
              type="button"
              :disabled="processingImage || saving"
              title="Xoay trái 90 độ"
              @click="adjustImage({ rotate: -90 })"
            >
              ↶ 90°
            </button>
            <button
              type="button"
              :disabled="processingImage || saving"
              title="Xoay ảnh 180 độ"
              @click="adjustImage({ rotate: 180 })"
            >
              ↻ 180°
            </button>
            <button
              type="button"
              :disabled="processingImage || saving"
              title="Xoay phải 90 độ"
              @click="adjustImage({ rotate: 90 })"
            >
              ↷ 90°
            </button>
            <button
              type="button"
              :disabled="processingImage || saving"
              title="Lật ngang ảnh"
              @click="adjustImage({ mirror: true })"
            >
              ⇋ Lật
            </button>
          </div>
        </div>

        <div class="moment-fields">
          <label>
            <span>Ngày kỷ niệm</span>

            <div class="moment-date-input">
              <div class="moment-date-display" aria-hidden="true">
                <span :class="{ placeholder: !momentDate }">
                  {{ momentDateDisplay }}
                </span>

                <span class="moment-date-icon">📅</span>
              </div>

              <input
                v-model="momentDate"
                type="date"
                lang="vi-VN"
                class="moment-date-native"
                :disabled="saving"
                aria-label="Chọn ngày kỷ niệm"
              />
            </div>

            <small>Nếu để trống, hệ thống sẽ dùng ngày hôm nay.</small>
          </label>

          <label>
            <span>Nội dung ảnh</span>
            <textarea
              v-model="caption"
              maxlength="1000"
              rows="4"
              placeholder="Một chiều mưa hai đứa trốn đi uống tà tưa..."
            ></textarea>
            <small>{{ caption.length }}/1000 ký tự</small>
          </label>

          <button
            class="primary-btn moment-save-btn"
            type="button"
            :disabled="!canSave"
            @click="saveMoment"
          >
            {{
              saving
                ? "Đang lưu..."
                : processingImage
                  ? "Đang xử lý ảnh..."
                  : "Lưu khoảnh khắc 💗"
            }}
          </button>
        </div>
      </div>

      <div v-else class="moment-picker-actions">
        <button class="primary-btn" type="button" @click="openCamera">
          📸 Chụp ảnh
        </button>
        <button class="moment-soft-btn" type="button" @click="openGallery">
          🖼️ Chọn từ thư viện
        </button>
        <span>JPG, PNG, WEBP, GIF · tối đa 10 MB.</span>
      </div>
    </section>

    <p v-if="errorMessage" class="moment-error" role="alert">
      {{ errorMessage }}
    </p>

    <section class="moments-album" aria-live="polite">
      <div class="section-heading moments-album-heading">
        <div>
          <p class="eyebrow">Mới nhất trước</p>
          <h2>Album kỷ niệm</h2>
        </div>
        <span v-if="moments.length" class="moment-count"
          >{{ moments.length }} ảnh đã tải</span
        >
      </div>

      <PlaceGroupFilter
        :model-value="selectedPlace"
        :places="places"
        :loading="placeLoading"
        @update:model-value="choosePlace"
      />

      <p v-if="placeError" class="moment-error">
        {{ placeError }}
      </p>

      <div v-if="moments.length" class="moments-grid">
        <article v-for="item in moments" :key="item.id" class="moment-card">
          <button
            class="moment-image-wrap moment-image-button"
            type="button"
            :aria-label="`Xem và sửa khoảnh khắc ngày ${formatMomentDate(item.momentDate)}`"
            @click="openMoment(item, $event)"
          >
            <img
              :src="resolveMediaUrl(item.thumbnailUrl || item.imageUrl)"
              :alt="item.caption || `Khoảnh khắc ngày ${item.momentDate}`"
              class="moment-image"
              loading="lazy"
              decoding="async"
            />
          </button>

          <div class="moment-card-body">
            <div class="moment-card-meta">
              <strong>{{ formatMomentDate(item.momentDate) }}</strong>
              <span>{{ item.createdBy?.displayName }}</span>
            </div>
            <p v-if="item.caption" class="moment-caption">{{ item.caption }}</p>
            <p v-else class="moment-caption empty-caption">
              Một kỷ niệm không cần lời 💗
            </p>
          </div>
        </article>
      </div>

      <div v-else-if="!loading" class="moments-empty">
        <span>📷</span>

        <h3>
          {{
            selectedPlace === "all"
              ? "Album đang chờ bức ảnh đầu tiên"
              : "Không có khoảnh khắc phù hợp"
          }}
        </h3>

        <p>
          {{
            selectedPlace === "all"
              ? "Chụp hoặc chọn một tấm hình để bắt đầu nhé."
              : "Địa điểm này chưa có ảnh được liên kết."
          }}
        </p>

        <button
          v-if="selectedPlace !== 'all'"
          type="button"
          class="moment-soft-btn"
          @click="choosePlace('all')"
        >
          Xem tất cả khoảnh khắc
        </button>
      </div>

      <div ref="loadMoreTrigger" class="moment-load-zone">
        <span v-if="loading" class="moment-loading"
          >Đang mở thêm kỷ niệm... 💕</span
        >
        <button
          v-else-if="hasMore"
          class="moment-soft-btn"
          type="button"
          @click="loadMoments()"
        >
          Xem thêm
        </button>
        <span v-else-if="moments.length" class="moment-end"
          >Đã xem hết album 💗</span
        >
      </div>
    </section>

    <Teleport to="body">
      <div
        v-if="selectedMoment"
        class="moment-modal-backdrop"
        @click.self="closeMoment"
      >
        <section
          class="moment-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="moment-modal-title"
        >
          <button
            ref="modalCloseButton"
            class="moment-modal-close"
            type="button"
            :disabled="detailBusy"
            aria-label="Đóng cửa sổ xem ảnh"
            @click="closeMoment"
          >
            ×
          </button>

          <!-- Ảnh gốc -->
          <div class="moment-modal-photo">
            <img
              :src="resolveMediaUrl(selectedMoment.imageUrl)"
              :alt="selectedMoment.caption || 'Ảnh kỷ niệm'"
            />
          </div>

          <!-- Thông tin chỉnh sửa -->
          <form class="moment-modal-info" @submit.prevent="saveMomentEdit">
            <h2 id="moment-modal-title">Chi tiết khoảnh khắc 💗</h2>

            <p class="moment-modal-author">
              Đăng bởi {{ selectedMoment.createdBy?.displayName }}
            </p>
            <RouterLink
              class="moment-map-link"
              :to="{ path: '/love-map', query: { moment: selectedMoment.id } }"
            >
              📍 Xem hoặc gắn địa điểm trên bản đồ →
            </RouterLink>

            <label for="moment-edit-date"> Ngày kỷ niệm </label>

            <div class="moment-edit-date-box">
              <span aria-hidden="true"> {{ editDateDisplay }} 📅 </span>

              <input
                id="moment-edit-date"
                v-model="editDate"
                type="date"
                lang="vi-VN"
                :disabled="detailBusy"
                required
              />
            </div>

            <label for="moment-edit-caption"> Nội dung ảnh </label>

            <textarea
              id="moment-edit-caption"
              v-model="editCaption"
              rows="5"
              maxlength="1000"
              :disabled="detailBusy"
              placeholder="Viết một điều đáng nhớ..."
            ></textarea>

            <small> {{ editCaption.length }}/1000 ký tự </small>

            <p v-if="detailError" class="moment-error" role="alert">
              {{ detailError }}
            </p>

            <div class="moment-modal-actions">
              <button class="primary-btn" type="submit" :disabled="detailBusy">
                {{ editing ? "Đang lưu..." : "Lưu thay đổi" }}
              </button>

              <button
                class="moment-download-btn"
                type="button"
                :disabled="detailBusy"
                @click="downloadMoment"
              >
                <span>⬇</span>
                {{ downloading ? "Đang tải..." : "Tải ảnh gốc" }}
              </button>

              <button
                v-if="canDelete"
                class="moment-delete-btn"
                type="button"
                :disabled="detailBusy"
                @click="deleteMoment"
              >
                {{ deleting ? "Đang xóa..." : "Xóa ảnh" }}
              </button>
            </div>
          </form>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<style scoped src="./styles.css"></style>
