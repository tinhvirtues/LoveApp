<script setup lang="ts">
import type { PropType } from "vue";
import type { LovePlace } from "../../../types/models";
import { ref } from "vue";
import { useDialogBehavior } from "../../diary/composables/useDialogBehavior";
import { resolveMediaUrl } from "../../../utils/media";
import { categoryMeta, displayDate } from "../utils/places";

const props = defineProps({
  place: { type: Object as PropType<LovePlace>, required: true },
  mine: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
});
const emit = defineEmits<{
  close: [];
  edit: [place: LovePlace];
  delete: [place: LovePlace];
}>();
const dialogRef = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
useDialogBehavior(
  dialogRef,
  () => emit("close"),
  () => !props.busy,
  closeButton,
);
</script>

<template>
  <Teleport to="body">
    <div class="love-modal-backdrop" @click.self="!busy && emit('close')">
      <section
        ref="dialogRef"
        class="love-modal love-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="love-place-title"
        tabindex="-1"
      >
        <button
          ref="closeButton"
          class="love-close"
          type="button"
          :disabled="busy"
          aria-label="Đóng"
          @click="emit('close')"
        >
          ×
        </button>
        <div v-if="place.moments?.length" class="love-cover-gallery">
          <img
            :src="
              resolveMediaUrl(
                place.moments[0].thumbnailUrl || place.moments[0].imageUrl,
              )
            "
            :alt="place.moments[0].caption || place.name"
          />
          <div class="love-cover-tag">
            📷 {{ place.moments.length }} khoảnh khắc
          </div>
        </div>
        <div v-else class="love-detail-illustration">
          {{ categoryMeta(place.category).icon }} 💗
        </div>
        <p class="love-eyebrow">
          {{
            place.status === "wishlist"
              ? "💜 CHÚNG MÌNH MUỐN ĐẾN"
              : "📍 NƠI CHÚNG MÌNH ĐÃ ĐẾN"
          }}
        </p>
        <h2 id="love-place-title">{{ place.name }}</h2>
        <p class="love-detail-category">
          {{ categoryMeta(place.category).icon }}
          {{ categoryMeta(place.category).label }}
          <span v-if="place.memoryDate"
            >· 📅 {{ displayDate(place.memoryDate) }}</span
          >
        </p>
        <p v-if="place.address" class="love-detail-address">
          📍 {{ place.address }}
        </p>
        <p v-if="place.note" class="love-detail-story">{{ place.note }}</p>
        <section class="love-detail-links">
          <h3>
            💌 Nhật ký liên quan <span>({{ place.diaries?.length || 0 }})</span>
          </h3>
          <div v-if="place.diaries?.length" class="love-diary-links">
            <RouterLink
              v-for="entry in place.diaries"
              :key="entry.id"
              :to="{ path: '/diary', query: { entry: entry.id } }"
              class="love-related-diary"
            >
              <span>📝</span
              ><span
                ><strong>{{ entry.title }}</strong
                ><small>{{ displayDate(entry.diaryDate) }}</small></span
              ><span aria-hidden="true">↗</span>
            </RouterLink>
          </div>
          <p v-else class="love-no-links">Chưa liên kết bài nhật ký.</p>
          <h3>
            📷 Khoảnh khắc liên quan
            <span>({{ place.moments?.length || 0 }})</span>
          </h3>
          <div v-if="place.moments?.length" class="love-related-photos">
            <RouterLink
              v-for="item in place.moments"
              :key="item.id"
              :to="{ path: '/moments', query: { moment: item.id } }"
              :title="item.caption || 'Xem khoảnh khắc'"
            >
              <img
                :src="resolveMediaUrl(item.thumbnailUrl || item.imageUrl)"
                :alt="item.caption || 'Khoảnh khắc'"
                loading="lazy"
              />
            </RouterLink>
          </div>
          <p v-else class="love-no-links">Chưa liên kết khoảnh khắc.</p>
        </section>
        <footer class="love-detail-footer">
          <span
            >Viết bởi {{ place.createdBy?.displayName || "Người thương" }}</span
          >
          <div v-if="mine" class="love-detail-actions">
            <button
              type="button"
              class="love-ghost-btn"
              :disabled="busy"
              @click="emit('edit', place)"
            >
              ✎ Sửa
            </button>
            <button
              type="button"
              class="love-danger-btn"
              :disabled="busy"
              @click="emit('delete', place)"
            >
              🗑 Xóa
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>
