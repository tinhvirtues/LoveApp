<script setup lang="ts">
import type { PropType } from "vue";
import type { LovePlace, MapPoint, MapLocation } from "../../../types/models";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const props = defineProps({
  places: { type: Array as PropType<LovePlace[]>, default: () => [] },
  selectedId: { type: String, default: "" },
  picker: { type: Boolean, default: false },
  position: { type: Object as PropType<MapPoint | null>, default: null },
  focusPoint: { type: Object as PropType<MapLocation | null>, default: null },
});
const emit = defineEmits<{
  select: [place: LovePlace];
  pick: [point: MapPoint];
}>();

// Zoom cố định vào miền Trung Việt Nam: không fitBounds theo hình dạng dài của cả nước.
// Ở khung ngang, fitBounds([8..23 độ Bắc]) làm bản đồ zoom quá xa.
const VIETNAM_CENTER: L.LatLngTuple = [16.05, 107.75];
const VIETNAM_ZOOM = 7;
const OSM_CREDIT =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';
const container = ref<HTMLElement | null>(null);
const hasPins = computed(() => props.places.some(isValidPlace));
let map: L.Map | null = null;
let markerLayer: L.LayerGroup | null = null;
let draftMarker: L.Marker | null = null;
let searchMarker: L.Marker | null = null;
let firstMarkersFitted = false;
let resizeTimer: number | null = null;

function isValidPlace(place: LovePlace | undefined | null): place is LovePlace {
  return (
    Number.isFinite(place?.latitude) &&
    Number.isFinite(place?.longitude) &&
    Math.abs(place.latitude) <= 90 &&
    Math.abs(place.longitude) <= 180
  );
}

// Các nội dung cá nhân không bao giờ được đưa vào HTML của icon.
function pinIcon(place: LovePlace, active = false) {
  const kind = place.status === "wishlist" ? "wish" : "visited";
  return L.divIcon({
    className: "love-leaflet-icon",
    html: `<span class="love-pin love-pin-${kind}${active ? " is-current" : ""}"><span class="love-pin-heart" aria-hidden="true">♥</span></span>`,
    iconSize: [42, 48],
    iconAnchor: [21, 45],
    popupAnchor: [0, -39],
  });
}
function draftIcon() {
  return L.divIcon({
    className: "love-leaflet-icon",
    html: '<span class="love-pin love-pin-draft"><span class="love-pin-heart" aria-hidden="true">✦</span></span>',
    iconSize: [42, 48],
    iconAnchor: [21, 45],
  });
}

// Luôn focus đúng mức zoom 7 khi bấm Việt Nam / lúc mới mở (nếu không có ghim).
function focusVietnam(animated = true) {
  if (!map) return;
  if (animated) map.flyTo(VIETNAM_CENTER, VIETNAM_ZOOM, { duration: 0.65 });
  else map.setView(VIETNAM_CENTER, VIETNAM_ZOOM, { animate: false });
}

// Chỉ nút "Các ghim" mới fitBounds theo dữ liệu; khác chức năng nút "Việt Nam".
function focusAllPins(animated = true) {
  if (!map || props.picker) return;
  const points: L.LatLngTuple[] = props.places
    .filter(isValidPlace)
    .map((place): L.LatLngTuple => [place.latitude, place.longitude]);
  if (!points.length) return focusVietnam(animated);
  if (points.length === 1) {
    if (animated) map.flyTo(points[0], 13, { duration: 0.65 });
    else map.setView(points[0], 13);
    return;
  }
  const bounds = L.latLngBounds(points);
  const options: L.FitBoundsOptions = {
    padding: [45, 45],
    maxZoom: 12,
  };
  if (animated) map.flyToBounds(bounds, { ...options, duration: 0.65 });
  else map.fitBounds(bounds, options);
}

function renderPlaces() {
  if (!map || !markerLayer) return;
  markerLayer.clearLayers();
  if (props.picker) return;
  let total = 0;
  for (const place of props.places) {
    if (!isValidPlace(place)) continue;
    total++;
    const marker = L.marker([place.latitude, place.longitude], {
      icon: pinIcon(place, place.id === props.selectedId),
      keyboard: true,
      title: place.name || "Địa điểm yêu thương",
    });
    const label = document.createElement("span");
    label.textContent = place.name || "Địa điểm yêu thương";
    marker.bindTooltip(label, { direction: "top", offset: [0, -35] });
    marker.on("click", () => emit("select", place));
    marker.addTo(markerLayer);
  }
  // Khi dữ liệu API trả về muộn, chỉ auto-fit lần đầu để không làm giật bản đồ.
  if (total > 0 && !firstMarkersFitted) {
    firstMarkersFitted = true;
    focusAllPins(false);
  }
}

function renderDraft() {
  if (!map) return;
  const pos = props.position;
  const valid =
    Number.isFinite(pos?.lat) &&
    Number.isFinite(pos?.lng) &&
    Math.abs(pos.lat) <= 90 &&
    Math.abs(pos.lng) <= 180;
  if (!valid) {
    if (draftMarker) {
      map.removeLayer(draftMarker);
      draftMarker = null;
    }
    return;
  }
  const point: L.LatLngTuple = [pos.lat, pos.lng];
  if (draftMarker) {
    draftMarker.setLatLng(point);
    return;
  }
  draftMarker = L.marker(point, {
    icon: draftIcon(),
    draggable: props.picker,
  }).addTo(map);
  if (props.picker) {
    draftMarker.on("dragend", () => {
      const p = draftMarker.getLatLng();
      emit("pick", {
        lat: Number(p.lat.toFixed(6)),
        lng: Number(p.lng.toFixed(6)),
      });
    });
  }
}

// Kết quả tìm kiếm: luôn bay tới địa chỉ và đánh dấu xem trước, KHÔNG tự lưu vào DB.
function focusSearchPoint(animated = true) {
  if (!map) return;
  const p = props.focusPoint;
  const valid =
    Number.isFinite(p?.lat) &&
    Number.isFinite(p?.lng) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180;
  if (!valid) {
    if (searchMarker) {
      map.removeLayer(searchMarker);
      searchMarker = null;
    }
    return;
  }
  // Form tạo địa điểm đã có ghim kéo thả riêng, không chồng thêm ghim thứ hai.
  if (!props.picker) {
    if (searchMarker) searchMarker.setLatLng([p.lat, p.lng]);
    else
      searchMarker = L.marker([p.lat, p.lng], {
        icon: draftIcon(),
        title: "Địa điểm vừa tìm thấy (chưa lưu)",
        zIndexOffset: 800,
      }).addTo(map);
  }
  if (animated) map.flyTo([p.lat, p.lng], 16, { duration: 0.65 });
  else map.setView([p.lat, p.lng], 16, { animate: false });
}

function flyToPlace(place: LovePlace): void {
  if (!map || !isValidPlace(place)) return;

  map.flyTo([place.latitude, place.longitude], 16, {
    duration: 0.75,
  });
}

watch(() => props.places, renderPlaces, { deep: true });
watch(
  () => props.selectedId,
  (id) => {
    renderPlaces();

    if (!id || !map || props.picker) return;

    const place = props.places.find((p) => p.id === id);

    if (isValidPlace(place)) {
      flyToPlace(place);
    }
  },
);
watch(() => props.position, renderDraft, { deep: true });
watch(
  () => props.focusPoint,
  () => focusSearchPoint(),
  { deep: true },
);

onMounted(async () => {
  await nextTick();
  if (!container.value) return;
  map = L.map(container.value, {
    zoomControl: false,
    scrollWheelZoom: false,
    zoomSnap: 0.5,
    minZoom: 3,
    maxZoom: 19,
  }).setView(VIETNAM_CENTER, VIETNAM_ZOOM);

  // Chỉ ẩn chữ/link Leaflet (prefix); ghi nguồn dữ liệu OSM/GSHHG vẫn hiển thị.
  map.attributionControl?.setPrefix(false);
  L.control
    .zoom({
      position: "topleft",
      zoomInTitle: "Phóng to",
      zoomOutTitle: "Thu nhỏ",
    })
    .addTo(map);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    minZoom: 3,
    maxZoom: 19,
    attribution: OSM_CREDIT,
  }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);

  if (props.picker) {
    map.on("click", ({ latlng }) =>
      emit("pick", {
        lat: Number(latlng.lat.toFixed(6)),
        lng: Number(latlng.lng.toFixed(6)),
      }),
    );
  }
  renderPlaces();
  renderDraft();
  if (
    props.picker &&
    Number.isFinite(props.position?.lat) &&
    Number.isFinite(props.position?.lng)
  ) {
    map.setView([props.position.lat, props.position.lng], 13);
  } else if (!firstMarkersFitted) {
    focusVietnam(false);
  }
  if (props.focusPoint) focusSearchPoint(false);
  resizeTimer = window.setTimeout(() => {
    if (!map) return;
    map.invalidateSize();
    if (!firstMarkersFitted && !props.position) focusVietnam(false);
  }, 100);
});

onBeforeUnmount(() => {
  if (resizeTimer != null) window.clearTimeout(resizeTimer);
  map?.remove();
  map = null;
  markerLayer = null;
  draftMarker = null;
  searchMarker = null;
});

defineExpose({
  flyToPlace,
});
</script>

<template>
  <div class="love-map-canvas-wrap">
    <div
      ref="container"
      class="love-map-canvas"
      :class="{ 'love-map-canvas-pick': picker }"
      :aria-label="
        picker
          ? 'Chọn vị trí bằng cách nhấn trên bản đồ'
          : 'Bản đồ các địa điểm yêu thương'
      "
    ></div>

    <div
      v-if="!picker"
      class="love-map-floating-actions"
      role="group"
      aria-label="Điều khiển bản đồ"
    >
      <button
        type="button"
        title="Trở về trung tâm Việt Nam (zoom 7)"
        @click="focusVietnam()"
      >
        🇻🇳 Việt Nam
      </button>
      <button
        type="button"
        :disabled="!hasPins"
        title="Xem tất cả ghim đang lọc"
        @click="focusAllPins()"
      >
        ♡ Các ghim
      </button>
    </div>
  </div>
  <p v-if="picker" class="love-map-map-hint">
    📍 Chạm vào bản đồ hoặc kéo ghim để chọn vị trí. Dùng nút + / − để phóng to,
    thu nhỏ.
  </p>
</template>
