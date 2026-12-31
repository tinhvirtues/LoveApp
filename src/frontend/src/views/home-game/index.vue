<script setup lang="ts">
import * as THREE from "three";
import { makeSignFace } from "./gardenSign";
import { addRoomFurniture } from "./roomFurniture";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { Chibi3DCharacter } from "../penalty/three/Chibi3DCharacter";

import { useWardrobe } from "../../services/wardrobe";
import { plantGarden } from "./garden";
import api from "../../services/api";
import {
  isLoveHubConnected,
  sendHomePresence,
  subscribeHomeGame,
  type HomeCellChange,
  type HomeRestPose,
  type HomeBuildItem,
  type SignDesign,
} from "../../services/signalr";

type BuildItem = HomeBuildItem;
const defaultSign: SignDesign = {
  text: "Nhà của chúng mình 💛",
  color: "#563825",
  font: "rounded",
};
const signDraft = ref<SignDesign>({ ...defaultSign });
const editingSign = ref<BuildItem | null>(null);
const signSelected = ref(false);
const signEditor = ref<HTMLElement | null>(null);

function editSign() {
  const item = itemAt(target());
  if (item?.kind !== "garden-sign") return;
  editingSign.value = item;
  signDraft.value = { ...(item.sign ?? defaultSign) };
  void nextTick(() => signEditor.value?.scrollIntoView({ block: "nearest" }));
}
async function saveSign() {
  const original = editingSign.value;
  if (!original) return;
  const current = itemAt(original);
  if (current?.kind !== "garden-sign") {
    editingSign.value = null;
    status.value = "Bảng đã được di chuyển hoặc xóa.";
    return;
  }
  if (await build(false, { ...current, sign: { ...signDraft.value } }))
    editingSign.value = null;
}
const items = [
  {
    kind: "garden-sign",
    icon: "🪧",
    label: "Bảng cắm cổng",
    group: "decor",
    colorable: false,
  },
  { kind: "block", icon: "🧊", label: "Khối", group: "build", colorable: true },
  { kind: "brick", icon: "🧱", label: "Gạch", group: "build", colorable: true },
  { kind: "wood", icon: "🪵", label: "Gỗ", group: "build", colorable: true },
  { kind: "stone", icon: "🪨", label: "Đá", group: "build", colorable: true },
  { kind: "glass", icon: "🔷", label: "Kính", group: "build", colorable: true },
  { kind: "slab", icon: "▰", label: "Tấm", group: "build", colorable: true },
  {
    kind: "stairs",
    icon: "🪜",
    label: "Bậc thang",
    group: "build",
    colorable: true,
  },
  { kind: "floor", icon: "🟫", label: "Sàn", group: "build", colorable: false },
  { kind: "wall", icon: "🧱", label: "Tường", group: "build", colorable: true },
  {
    kind: "window",
    icon: "🪟",
    label: "Cửa sổ",
    group: "build",
    colorable: false,
  },
  {
    kind: "door",
    icon: "🚪",
    label: "Cửa lớn",
    group: "build",
    colorable: false,
  },
  { kind: "roof", icon: "🏠", label: "Mái", group: "build", colorable: true },
  { kind: "table", icon: "🪑", label: "Bàn", group: "decor", colorable: false },
  { kind: "chair", icon: "🪑", label: "Ghế", group: "decor", colorable: true },
  { kind: "sofa", icon: "🛋️", label: "Sofa", group: "decor", colorable: true },
  { kind: "bed", icon: "🛏️", label: "Giường", group: "decor", colorable: true },
  {
    kind: "bookshelf",
    icon: "📚",
    label: "Kệ sách",
    group: "decor",
    colorable: true,
  },
  { kind: "lamp", icon: "💡", label: "Đèn", group: "decor", colorable: true },
  {
    kind: "flower",
    icon: "🌷",
    label: "Hoa",
    group: "decor",
    colorable: false,
  },
  {
    kind: "planter",
    icon: "🪴",
    label: "Chậu cây",
    group: "decor",
    colorable: true,
  },
  {
    kind: "fence",
    icon: "🚧",
    label: "Hàng rào",
    group: "decor",
    colorable: true,
  },
  {
    kind: "tile",
    icon: "◼",
    label: "Gạch lát",
    group: "build",
    colorable: false,
  },
  { kind: "rug", icon: "🟫", label: "Thảm", group: "decor", colorable: false },
  {
    kind: "counter",
    icon: "🪵",
    label: "Tủ bếp",
    group: "decor",
    colorable: false,
  },
  {
    kind: "sink",
    icon: "🚰",
    label: "Bồn rửa",
    group: "decor",
    colorable: false,
  },
  {
    kind: "fridge",
    icon: "🧊",
    label: "Tủ lạnh",
    group: "decor",
    colorable: false,
  },
  {
    kind: "wardrobe",
    icon: "🚪",
    label: "Tủ quần áo",
    group: "decor",
    colorable: false,
  },
  { kind: "tv", icon: "📺", label: "TV", group: "decor", colorable: false },
  {
    kind: "shower",
    icon: "🚿",
    label: "Buồng tắm",
    group: "decor",
    colorable: false,
  },
  {
    kind: "bench",
    icon: "🪑",
    label: "Ghế sân vườn",
    group: "decor",
    colorable: false,
  },
  {
    kind: "coffee-table",
    icon: "☕",
    label: "Bàn trà",
    group: "living",
    colorable: false,
  },
  {
    kind: "tv-console",
    icon: "📺",
    label: "Kệ TV",
    group: "living",
    colorable: false,
  },
  {
    kind: "curtains",
    icon: "🪟",
    label: "Rèm cửa",
    group: "living",
    colorable: false,
  },
  {
    kind: "toilet",
    icon: "🚽",
    label: "Bồn cầu",
    group: "bath",
    colorable: false,
  },
  {
    kind: "bathtub",
    icon: "🛁",
    label: "Bồn tắm",
    group: "bath",
    colorable: false,
  },
  {
    kind: "mirror",
    icon: "🪞",
    label: "Gương",
    group: "bath",
    colorable: false,
  },
  {
    kind: "nightstand",
    icon: "🗄️",
    label: "Tủ đầu giường",
    group: "bedroom",
    colorable: false,
  },
  {
    kind: "dresser",
    icon: "🗄️",
    label: "Tủ ngăn kéo",
    group: "bedroom",
    colorable: false,
  },
  {
    kind: "vanity",
    icon: "🪞",
    label: "Bàn trang điểm",
    group: "bedroom",
    colorable: false,
  },
];
const wallOptions = [
  { kind: "wall", label: "Kem", color: "#ffe3ca" },
  { kind: "wall-white", label: "Trắng", color: "#f7f4ee" },
  { kind: "wall-pink", label: "Hồng", color: "#f3b9c8" },
  { kind: "wall-blue", label: "Xanh", color: "#b8dce1" },
  { kind: "wall-brick", label: "Gạch", color: "#c97e70" },
  { kind: "wall-wood", label: "Gỗ", color: "#bd8b68" },
  { kind: "wall-stone", label: "Đá", color: "#aaa9a0" },
];
const category = ref("build");
const color = ref("#e9baa1");
const palette = [
  "#e9baa1",
  "#f3b9c8",
  "#f7f4ee",
  "#b8dce1",
  "#a8ce9e",
  "#c97e70",
  "#bd8b68",
  "#aaa9a0",
];
const rooms: Record<string, string[]> = {
  living: ["sofa", "chair", "tv", "rug", "lamp", "bookshelf"],
  bath: ["sink", "shower"],
  bedroom: ["bed", "wardrobe", "lamp", "rug"],
};
const visibleItems = computed(() =>
  items.filter(
    (item) =>
      item.group === category.value ||
      rooms[category.value]?.includes(item.kind),
  ),
);
const selectedItem = computed(() =>
  items.find((item) => item.kind === selected.value),
);
const selectedKind = computed(() =>
  selectedItem.value?.colorable
    ? `${selected.value}:${color.value.slice(1)}`
    : selected.value,
);
function chooseCategory(value: string) {
  category.value = value;
  selected.value = visibleItems.value[0].kind;
}
const fixedCell = ref<{ x: number; z: number } | null>(null);
const wardrobe = useWardrobe();
const container = ref<HTMLElement | null>(null);
const selected = ref("wall");
const level = ref(0);
const rotation = ref(0);
const busy = ref(false);
const status = ref("Đang tải khu nhà...");
const connected = ref(false);
const selectedLabel = computed(
  () => items.find((item) => item.kind === selected.value)?.label,
);
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let renderer: THREE.WebGLRenderer;
let player: Chibi3DCharacter;
let partner: Chibi3DCharacter;
let preview: THREE.Group;
let previewKey = "";
const partnerTarget = new THREE.Vector3();
let partnerRotation = 0;
let sendingPresence = false;
let objects: THREE.Group;
let resizeObserver: ResizeObserver;
let unsubscribe = () => {};
let frame = 0;
let timer = 0;
let lastFrame = 0;
let lastPresence = 0;
let wasMoving = false;
let lastPartner = 0;
let yaw = 0;
let pointerX: number | null = null;
let pointerStart: { x: number; y: number } | null = null;
let pointerMoved = false;
let pitch = 0.53;
let pointerY = 0;
const stick = ref({ x: 0, y: 0 });
let stickPointer: number | null = null;
function moveStick(event: PointerEvent) {
  if (stickPointer !== event.pointerId) return;
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const x = event.clientX - bounds.left - bounds.width / 2;
  const y = event.clientY - bounds.top - bounds.height / 2;
  const scale = Math.max(Math.hypot(x, y), 37);
  stick.value = { x: x / scale, y: y / scale };
}
function startStick(event: PointerEvent) {
  if (stickPointer !== null || event.button !== 0) return;
  stickPointer = event.pointerId;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  moveStick(event);
}
function stopStick(event?: PointerEvent) {
  if (event && event.pointerId !== stickPointer) return;
  stickPointer = null;
  stick.value = { x: 0, y: 0 };
}
let controls = { forward: false, back: false, left: false, right: false };
const blockActions = ref<HTMLElement | null>(null);
const actionAnchor = new THREE.Vector3();
const hasBlock = ref(false);
const openingKind = ref("");
const furnitureAction = ref<HomeRestPose>("idle");
const switchAction = ref("");
const furnitureSwitches: Record<string, [string, string]> = {
  lamp: ["Bật đèn", "Tắt đèn"],
  tv: ["Bật TV", "Tắt TV"],
  curtains: ["Kéo rèm ra", "Kéo rèm lại"],
  shower: ["Bật vòi sen", "Tắt vòi sen"],
};
const rest = ref<{ item: BuildItem; pose: HomeRestPose } | null>(null);
const restExit = new THREE.Vector3();
let lastRestPose: HomeRestPose = "idle";
let partnerRestPose: HomeRestPose = "idle";
function furniturePose(item?: BuildItem): HomeRestPose {
  const kind = item?.kind.split(":")[0];
  return kind === "bed"
    ? "sleep"
    : kind && ["sofa", "chair", "bench"].includes(kind)
      ? "sit"
      : "idle";
}
function leaveFurniture() {
  if (!rest.value) return;
  player.root.position.copy(restExit);
  rest.value = null;
}
function useFurniture() {
  const item = itemAt(target());
  const pose = furniturePose(item);
  if (!item || pose === "idle" || rest.value) return;

  const position = player.root.position;
  if (
    Math.hypot(position.x - item.x, position.z - item.z) > 3 ||
    Math.abs(position.y - item.y) > 0.5
  ) {
    status.value = "Hãy đến gần và đứng cùng tầng với đồ nội thất.";
    return;
  }
  restExit.copy(position);
  const heading = (item.rotation * Math.PI) / 2;
  const kind = item.kind.split(":")[0];
  const seatOffset = kind === "sofa" ? 0.15 : kind === "chair" ? 0.06 : 0.015;
  const offset = new THREE.Vector3(
    0,
    pose === "sleep" ? 0.69 : seatOffset,
    pose === "sleep" ? 0.9 : 0.2,
  );
  offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), heading);
  position.set(item.x, item.y, item.z).add(offset);
  player.root.rotation.y = heading;
  rest.value = { item, pose };
}

const worldItems = new Map<string, BuildItem>();
const renderedItems = new Map<string, THREE.Group>();
const cellUpdates = new Map<string, number>();
let changeCount = 0;
let snapshotChanges: Map<string, HomeCellChange> | null = null;
const cellKey = ({ x, y, z }: { x: number; y: number; z: number }) =>
  `${x}:${y}:${z}`;

let requestNumber = 0;
let destroyed = false;

function material(color: string) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
}
function box(
  group: THREE.Group,
  size: [number, number, number],
  position: [number, number, number],
  color: string,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material(color));
  mesh.position.set(...position);
  group.add(mesh);
  return mesh;
}
function createItem(item: BuildItem) {
  const group = new THREE.Group();
  const [variant, tint] = item.kind.split(":");
  const active = variant.endsWith("-active");
  const kind = active ? variant.slice(0, -7) : variant;
  const chosenColor = tint ? `#${tint}` : "#ffe3ca";
  if (["block", "brick", "wood", "stone", "glass"].includes(kind)) {
    box(group, [0.98, 0.98, 0.98], [0, 0.5, 0], chosenColor);
    if (["brick", "wood", "stone"].includes(kind)) {
      const seam = new THREE.Color(chosenColor).multiplyScalar(0.7).getStyle();
      for (let row = 1; row < 4; row++) {
        box(group, [0.98, 0.015, 1], [0, row * 0.245, 0], seam);
        box(group, [1, 0.015, 0.98], [0, row * 0.245, 0], seam);
      }
    }
    if (kind === "glass")
      group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.material.transparent = true;
          object.material.opacity = 0.5;
        }
      });
  }
  if (kind === "slab")
    box(group, [0.98, 0.48, 0.98], [0, 0.24, 0], chosenColor);
  if (kind === "stairs") {
    for (let step = 0; step < 4; step++) {
      const height = (step + 1) / 4;
      box(
        group,
        [1, height, 0.25],
        [0, height / 2, 0.375 - step * 0.25],
        chosenColor,
      );
    }
  }
  if (kind === "floor") box(group, [0.98, 0.16, 0.98], [0, 0.08, 0], "#c99471");
  if (kind.startsWith("wall")) {
    if (kind.startsWith("wall")) {
      const wallColor = tint
        ? chosenColor
        : wallOptions.find((option) => option.kind === kind)?.color ||
          "#ffe3ca";
      box(group, [0.98, 0.98, 0.18], [0, 0.5, 0], wallColor);
      if (["wall-brick", "wall-wood", "wall-stone"].includes(item.kind)) {
        const lineColor =
          item.kind === "wall-wood"
            ? "#a8795b"
            : item.kind === "wall-brick"
              ? "#e8c4b0"
              : "#d4d3cb";
        for (let row = 1; row < 4; row++)
          box(group, [0.98, 0.016, 0.19], [0, row * 0.245, 0], lineColor);
        if (item.kind !== "wall-wood") {
          for (let row = 0; row < 4; row++)
            for (const x of row % 2 ? [-0.25, 0.25] : [0])
              box(
                group,
                [0.014, 0.23, 0.19],
                [x, row * 0.245 + 0.12, 0],
                lineColor,
              );
        }
      }
    }
  }
  const opening = kind.replace(/-open$/, "");
  if (opening === "door" || opening === "window") {
    const door = opening === "door";
    const width = door ? 1.4 : 0.94;
    const height = door ? 2.42 : 0.75;
    const bottom = door ? 0 : 0.2;
    const frameColor = "#9a664a";
    for (const side of [-1, 1]) {
      box(
        group,
        [0.09, height, 0.2],
        [(side * width) / 2, bottom + height / 2, 0],
        frameColor,
      );
    }
    box(group, [width + 0.09, 0.09, 0.2], [0, bottom + height, 0], frameColor);
    if (!door)
      box(group, [width + 0.14, 0.08, 0.27], [0, bottom, 0], frameColor);
    const leaf = new THREE.Group();
    leaf.position.set(-width / 2 + 0.05, bottom, 0);
    leaf.rotation.y = kind.endsWith("-open") ? -Math.PI * 0.48 : 0;
    const panelWidth = width - 0.1;
    box(
      leaf,
      [panelWidth, height - 0.105, 0.075],
      [panelWidth / 2, height / 2, 0],
      door ? "#c28d62" : "#9cd6de",
    );
    box(
      leaf,
      [door ? 0.095 : 0.045, 0.06, 0.065],
      [panelWidth - 0.13, height / 2, 0.062],
      "#70523f",
    );
    if (door) {
      for (const y of [0.6, 1.65])
        box(
          leaf,
          [panelWidth - 0.25, 0.68, 0.025],
          [panelWidth / 2, y, 0.048],
          "#a47350",
        );
    } else {
      box(
        leaf,
        [0.035, height - 0.1, 0.11],
        [panelWidth / 2, height / 2, 0],
        frameColor,
      );
    }
    group.add(leaf);
  }
  if (kind === "tile" || kind === "rug") {
    const rug = kind === "rug";
    box(group, [0.98, 0.06, 0.98], [0, 0.03, 0], rug ? "#ab5668" : "#e8d9c6");
    box(group, [0.81, 0.012, 0.81], [0, 0.065, 0], rug ? "#e39cab" : "#f7eee3");
  }
  if (kind === "counter" || kind === "sink") {
    box(group, [0.92, 0.76, 0.66], [0, 0.38, 0], "#a77957");
    box(group, [0.98, 0.08, 0.73], [0, 0.79, 0], "#eee0d1");
    for (const side of [-1, 1])
      box(group, [0.14, 0.045, 0.065], [side * 0.24, 0.62, 0.35], "#e9c991");
    if (kind === "sink") {
      box(group, [0.52, 0.025, 0.38], [0, 0.84, 0.02], "#8da1a9");
      box(group, [0.05, 0.18, 0.05], [0, 0.92, -0.24], "#adbfc6");
      box(group, [0.05, 0.05, 0.16], [0, 1, -0.19], "#adbfc6");
    }
  }
  if (kind === "fridge" || kind === "wardrobe") {
    const fridge = kind === "fridge";
    box(
      group,
      [0.89, 1.72, 0.65],
      [0, 0.86, 0],
      fridge ? "#cfdfdf" : "#ae7c58",
    );
    for (const y of [0.53, 1.31])
      box(
        group,
        [0.82, 0.73, 0.055],
        [0, y, 0.35],
        fridge ? "#edf7f5" : "#c79870",
      );
    for (const y of [0.74, 1.41])
      box(group, [0.055, 0.24, 0.06], [0.27, y, 0.39], "#79584b");
  }
  if (kind === "tv") {
    box(group, [0.58, 0.07, 0.37], [0, 0.04, 0], "#60535b");
    box(group, [0.12, 0.16, 0.12], [0, 0.14, 0], "#60535b");
    box(group, [0.94, 0.55, 0.075], [0, 0.47, 0], "#353542");
    const screen = box(
      group,
      [0.84, 0.44, 0.01],
      [0, 0.48, 0.043],
      active ? "#5cbbd3" : "#26303a",
    );
    if (active) {
      screen.material.emissive.set("#3fafd3");
      screen.material.emissiveIntensity = 0.55;
      box(group, [0.76, 0.1, 0.008], [0, 0.33, 0.05], "#338584");
      box(group, [0.11, 0.1, 0.008], [0.22, 0.58, 0.05], "#ffe4a2");
    }
  }
  if (kind === "shower") {
    box(group, [0.95, 0.12, 0.95], [0, 0.06, 0], "#ecf1ef");
    box(group, [0.06, 1.85, 0.92], [-0.43, 0.98, 0], "#abd5df");
    box(group, [0.92, 1.85, 0.06], [0, 0.98, -0.43], "#c3e4e9");
    box(group, [0.075, 1.38, 0.075], [0.25, 0.85, -0.35], "#84989d");
    box(group, [0.3, 0.06, 0.23], [0.25, 1.58, -0.23], "#84989d");
    if (active) {
      for (const x of [0.17, 0.25, 0.33])
        for (const z of [-0.28, -0.17]) {
          const stream = box(
            group,
            [0.015, 1.37, 0.015],
            [x, 0.84, z],
            "#a5e5fb",
          );
          stream.material.transparent = true;
          stream.material.opacity = 0.68;
        }
    }
  }
  if (kind === "bench") {
    box(group, [0.96, 0.09, 0.51], [0, 0.43, 0], "#c08855");
    box(group, [0.96, 0.32, 0.09], [0, 0.64, -0.22], "#c08855");
    for (const x of [-0.34, 0.34])
      box(group, [0.11, 0.4, 0.44], [x, 0.2, 0], "#725b49");
  }
  if (kind === "roof") {
    box(group, [1, 0.2, 1], [0, 0.5, 0], tint ? chosenColor : "#e77d91");
  }
  if (item.kind === "table") {
    box(group, [0.8, 0.13, 0.8], [0, 0.7, 0], "#b47b5f");
    box(group, [0.2, 0.65, 0.2], [0, 0.34, 0], "#956047");
  }
  if (item.kind === "flower") {
    box(group, [0.45, 0.3, 0.45], [0, 0.15, 0], "#be8a6b");
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 12, 8),
      material("#f594b5"),
    );
    flower.position.y = 0.52;
    group.add(flower);
  }
  if (kind === "chair") {
    box(group, [0.85, 0.18, 0.7], [0, 0.42, 0], chosenColor);
    box(group, [0.85, 0.58, 0.16], [0, 0.72, -0.3], chosenColor);
    for (const x of [-0.32, 0.32])
      for (const z of [-0.25, 0.25])
        box(group, [0.1, 0.34, 0.1], [x, 0.17, z], "#98745f");
  }
  if (kind === "bed") {
    box(group, [1.65, 0.29, 2.46], [0, 0.24, 0], "#966548");
    box(group, [1.56, 0.22, 2.37], [0, 0.49, 0], "#fff8ed");
    box(group, [1.64, 1.05, 0.14], [0, 0.62, -1.18], "#a67455");
    box(group, [1.5, 0.05, 1.67], [0, 0.61, 0.32], chosenColor);
    box(group, [0.92, 0.11, 0.44], [0, 0.63, -0.83], "#fffaf1");
  }
  if (kind === "sofa") {
    box(group, [2.4, 0.43, 0.98], [0, 0.28, 0], chosenColor);
    box(group, [2.4, 0.69, 0.23], [0, 0.81, -0.43], chosenColor);
    for (const x of [-1.05, 1.05])
      box(group, [0.27, 0.32, 1.01], [x, 0.62, 0.04], chosenColor);
    for (const x of [-0.46, 0.46])
      box(group, [0.89, 0.13, 0.7], [x, 0.53, 0.05], chosenColor);
    for (const x of [-0.93, 0.93])
      for (const z of [-0.32, 0.32])
        box(group, [0.13, 0.15, 0.13], [x, 0.075, z], "#8a6148");
  }

  if (kind === "bookshelf") {
    box(group, [0.9, 0.95, 0.35], [0, 0.48, 0], chosenColor);
    for (let y = 0.25; y < 0.9; y += 0.3)
      box(group, [0.7, 0.2, 0.04], [0, y, 0.19], "#f5d8a7");
  }
  if (kind === "lamp") {
    box(group, [0.35, 0.08, 0.35], [0, 0.04, 0], "#a88468");
    box(group, [0.07, 0.7, 0.07], [0, 0.4, 0], "#a88468");
    const shade = box(group, [0.4, 0.3, 0.4], [0, 0.82, 0], chosenColor);
    if (active) {
      shade.material.emissive.set("#ffd385");
      shade.material.emissiveIntensity = 0.8;
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(0.7, 24),
        new THREE.MeshBasicMaterial({
          color: "#ffe395",
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
        }),
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.025;
      pool.raycast = () => {};
      group.add(pool);
    }
  }
  if (kind === "planter") {
    box(group, [0.45, 0.4, 0.45], [0, 0.2, 0], chosenColor);
    const plant = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 12, 10),
      material("#70ad78"),
    );
    plant.position.y = 0.62;
    group.add(plant);
  }
  if (kind === "fence") {
    for (const x of [-0.4, 0.4])
      box(group, [0.15, 0.9, 0.15], [x, 0.45, 0], chosenColor);
    for (const y of [0.3, 0.65])
      box(group, [0.85, 0.1, 0.1], [0, y, 0], chosenColor);
  }
  if (kind === "garden-sign") {
    box(group, [0.13, 1.36, 0.13], [0, 0.68, 0], "#855837");
    box(group, [1.65, 0.84, 0.13], [0, 1.31, 0], "#a77148");
    group.add(makeSignFace(item.sign ?? defaultSign));
  }
  addRoomFurniture(kind, group, box, active);
  group.position.set(item.x, item.y, item.z);
  group.rotation.y = (item.rotation * Math.PI) / 2;
  return group;
}
function clearGroup(group: THREE.Group) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m instanceof THREE.MeshBasicMaterial) m.map?.dispose();
        m.dispose();
      });
    }
  });
  group.clear();
}
function updateCell(change: HomeCellChange) {
  const key = cellKey(change);
  const previous = renderedItems.get(key);
  if (previous) {
    clearGroup(previous);
    objects.remove(previous);
    renderedItems.delete(key);
  }
  if (change.item) {
    worldItems.set(key, change.item);
    const group = createItem(change.item);
    renderedItems.set(key, group);
    objects.add(group);
  } else {
    worldItems.delete(key);
  }
}
function receiveCell(change: HomeCellChange) {
  cellUpdates.set(cellKey(change), ++changeCount);
  snapshotChanges?.set(cellKey(change), change);
  updateCell(change);
}
async function loadWorld() {
  const request = ++requestNumber;
  const pending = new Map<string, HomeCellChange>();
  snapshotChanges = pending;
  try {
    const { data } = await api.get<BuildItem[]>("/home-game");
    if (destroyed || request !== requestNumber) return;
    clearGroup(objects);
    worldItems.clear();
    renderedItems.clear();
    data.forEach((item) => updateCell({ ...item, item }));
    pending.forEach(updateCell);
    if (!busy.value) status.value = "Đã tải công trình";
  } catch {
    if (!destroyed && request === requestNumber)
      status.value = "Không tải được khu nhà. Hãy kiểm tra kết nối.";
  } finally {
    if (snapshotChanges === pending) snapshotChanges = null;
  }
}
function target() {
  if (fixedCell.value) return { ...fixedCell.value, y: level.value };
  const direction = new THREE.Vector3(0, 0, -1).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    yaw,
  );
  return {
    x: THREE.MathUtils.clamp(
      Math.round(player.root.position.x + direction.x * 3.5),
      -32,
      32,
    ),
    y: level.value,
    z: THREE.MathUtils.clamp(
      Math.round(player.root.position.z + direction.z * 3.5),
      -32,
      32,
    ),
  };
}
function itemAt(cell: { x: number; y: number; z: number }) {
  return worldItems.get(cellKey(cell));
}
function rotateBlock() {
  const cell = target();
  const item = itemAt(cell);
  if (item) void build(false, { ...item, rotation: (item.rotation + 1) % 4 });
  else rotation.value = (rotation.value + 1) % 4;
}
function toggleOpening() {
  const item = itemAt(target());
  if (!item || !/^(door|window)(-open)?$/.test(item.kind)) return;
  const kind = item.kind.endsWith("-open")
    ? item.kind.slice(0, -5)
    : item.kind + "-open";
  void build(false, { ...item, kind });
}
function furnitureSwitch(item?: BuildItem) {
  const variant = item?.kind.split(":")[0] ?? "";
  const active = variant.endsWith("-active");
  const base = active ? variant.slice(0, -7) : variant;
  const labels = furnitureSwitches[base];
  return labels ? { base, active, label: labels[active ? 1 : 0] } : null;
}
function toggleFurniture() {
  const item = itemAt(target());
  const action = furnitureSwitch(item);
  if (!item || !action) return;
  const position = player.root.position;
  if (
    Math.hypot(position.x - item.x, position.z - item.z) > 3 ||
    Math.abs(position.y - item.y) > 0.5
  ) {
    status.value = "Hãy đến gần và đứng cùng tầng với đồ nội thất.";
    return;
  }
  const tint = item.kind.split(":")[1];
  const kind =
    action.base + (action.active ? "" : "-active") + (tint ? ":" + tint : "");
  void build(false, { ...item, kind });
}
async function build(remove = false, replacement?: BuildItem) {
  if (busy.value || !player) return;
  busy.value = true;
  status.value = "Đang lưu...";
  const cell = replacement ?? target();
  const key = cellKey(cell);
  const before = cellUpdates.get(key);
  try {
    let item: BuildItem | null = null;
    if (remove) await api.delete("/home-game", { params: cell });
    else {
      const payload = replacement ?? {
        ...cell,
        kind: selectedKind.value,
        rotation: rotation.value,
        sign:
          selectedKind.value === "garden-sign" ? { ...signDraft.value } : null,
      };
      if (payload.sign && !payload.sign.text.trim()) {
        status.value = "Hãy nhập nội dung cho bảng.";
        return false;
      }
      item = (await api.put<BuildItem>("/home-game", payload)).data;
    }
    if (destroyed) return;
    if (cellUpdates.get(key) === before) receiveCell({ ...cell, item });
    status.value = "Đã lưu thay đổi";
    return true;
  } catch {
    status.value =
      "Không xác nhận được việc lưu. Hãy tải lại để kiểm tra trước khi thử lại.";
  } finally {
    busy.value = false;
  }
}
function setControl(key: keyof typeof controls, value: boolean) {
  controls[key] = value;
}
function key(event: KeyboardEvent, pressed: boolean) {
  if (
    event.target instanceof HTMLElement &&
    event.target.closest("input, textarea, select")
  )
    return;
  const map: Record<string, keyof typeof controls> = {
    w: "forward",
    arrowup: "forward",
    s: "back",
    arrowdown: "back",
    a: "left",
    arrowleft: "left",
    d: "right",
    arrowright: "right",
  };
  const control = map[event.key.toLowerCase()];
  if (control) {
    event.preventDefault();
    setControl(control, pressed);
  }
}
function onKeyDown(e: KeyboardEvent) {
  key(e, true);
}
function onKeyUp(e: KeyboardEvent) {
  key(e, false);
}
function resetControls() {
  controls = { forward: false, back: false, left: false, right: false };
  stopStick();
  cancelLook();
}
function startLook(e: PointerEvent) {
  pointerX = e.clientX;
  pointerStart = { x: e.clientX, y: e.clientY };
  pointerMoved = false;
  pointerY = e.clientY;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}
function moveLook(e: PointerEvent) {
  if (pointerX === null || !pointerStart) return;
  if (
    !pointerMoved &&
    Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) < 8
  )
    return;
  pointerMoved = true;
  yaw -= (e.clientX - pointerX) * 0.008;
  pitch = THREE.MathUtils.clamp(
    pitch + (e.clientY - pointerY) * 0.007,
    -0.68,
    1.38,
  );
  pointerX = e.clientX;
  pointerY = e.clientY;
}
function endLook(e: PointerEvent) {
  if (pointerStart && !pointerMoved && container.value) {
    const rect = container.value.getBoundingClientRect();
    const point = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      (-(e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(point, camera);
    const picked = ray.intersectObject(objects, true)[0]?.object;
    if (picked) {
      let block = picked;
      while (block.parent && block.parent !== objects) block = block.parent;
      const { x, y, z } = block.position;
      fixedCell.value = { x, z };
      level.value = y;
      cancelLook();
      return;
    }
    const hit = new THREE.Vector3();
    if (
      ray.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), -level.value),
        hit,
      ) &&
      Math.abs(hit.x) < 32.5 &&
      Math.abs(hit.z) < 32.5
    ) {
      fixedCell.value = { x: Math.round(hit.x), z: Math.round(hit.z) };
    }
  }
  pointerX = null;
  pointerStart = null;
}
function cancelLook() {
  pointerX = null;
  pointerStart = null;
}
function updatePreview() {
  const sign = selectedKind.value === "garden-sign" ? signDraft.value : null;
  const key = JSON.stringify([selectedKind.value, rotation.value, sign]);
  if (key === previewKey) return;
  clearGroup(preview);
  const model = createItem({
    x: 0,
    y: 0,
    z: 0,
    kind: selectedKind.value,
    rotation: rotation.value,
    sign,
  });
  model.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      const mats = Array.isArray(object.material)
        ? object.material
        : [object.material];
      mats.forEach((mat) => {
        mat.transparent = true;
        mat.opacity = 0.52;
        mat.depthWrite = false;
      });
    }
  });
  preview.add(model);
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: "#e34f81" }),
  );
  outline.position.y = 0.5;
  preview.add(outline);
  previewKey = key;
}
function crossesClosedDoor(from: THREE.Vector3, to: THREE.Vector3) {
  for (const item of worldItems.values()) {
    if (
      item.kind !== "door" ||
      from.y >= item.y + 2.42 ||
      from.y + 1.9 <= item.y
    )
      continue;
    const acrossX = item.rotation % 2 === 1;
    const plane = acrossX ? item.x : item.z;
    const start = (acrossX ? from.x : from.z) - plane;
    const end = (acrossX ? to.x : to.z) - plane;
    if (start === end || start * end > 0) continue;
    if (start === 0) continue; // Let a player leave if the door closed on their position.
    const along = acrossX ? item.z : item.x;
    const entry = (acrossX ? from.z : from.x) - along;
    const exit = (acrossX ? to.z : to.x) - along;
    if (
      Math.abs(THREE.MathUtils.lerp(entry, exit, start / (start - end))) < 0.8
    )
      return true;
  }
  return false;
}
const walkableHeights: Record<string, number> = {
  floor: 0.16,
  tile: 0.071,
  rug: 0.071,
  slab: 0.48,
  block: 0.99,
  brick: 0.99,
  wood: 0.99,
  stone: 0.99,
  glass: 0.99,
};
const stepHeight = 0.36;
function walkingHeight(x: number, z: number, feet: number) {
  const cellX = Math.round(x),
    cellZ = Math.round(z);
  let ground = 0;
  for (let y = 0; y <= Math.min(4, Math.floor(feet + stepHeight)); y++) {
    const item = itemAt({ x: cellX, y, z: cellZ });
    if (!item) continue;
    const kind = item.kind.split(":")[0];
    let height = walkableHeights[kind];
    if (kind === "stairs") {
      const localZ = [z - cellZ, x - cellX, cellZ - z, cellX - x][
        item.rotation
      ];
      height =
        (THREE.MathUtils.clamp(Math.floor((0.5 - localZ) * 4), 0, 3) + 1) / 4;
    }
    if (!height) continue;
    const top = y + height;
    if (top > feet + stepHeight) {
      if (y <= feet + 0.04) return null;
      continue;
    }
    ground = Math.max(ground, top);
  }
  return ground;
}

const nextPosition = new THREE.Vector3();
function animate(time: number) {
  if (destroyed) return;
  const delta = Math.min((time - (lastFrame || time)) / 1000, 0.05);
  lastFrame = time;
  const dx = Number(controls.right) - Number(controls.left) + stick.value.x,
    dz = Number(controls.back) - Number(controls.forward) + stick.value.y;
  const direction = new THREE.Vector3(dx, 0, dz).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    yaw,
  );
  const moving = direction.lengthSq() > 0.0064;
  if (rest.value) {
    const current = itemAt(rest.value.item);
    if (
      moving ||
      !current ||
      current.kind !== rest.value.item.kind ||
      current.rotation !== rest.value.item.rotation
    )
      leaveFurniture();
  }
  const position = player.root.position;
  if (moving) {
    direction.clampLength(0, 1);
    nextPosition.copy(position).addScaledVector(direction, delta * 4);
    nextPosition.x = THREE.MathUtils.clamp(nextPosition.x, -36.5, 36.5);
    nextPosition.z = THREE.MathUtils.clamp(nextPosition.z, -36.5, 36.5);
    const ground = walkingHeight(nextPosition.x, nextPosition.z, position.y);
    if (ground !== null && !crossesClosedDoor(position, nextPosition)) {
      position.x = nextPosition.x;
      position.z = nextPosition.z;
    }
    player.root.rotation.y = Math.atan2(direction.x, direction.z);
  }
  const ground = walkingHeight(position.x, position.z, position.y);
  if (ground !== null && !rest.value)
    position.y =
      ground >= position.y ? ground : Math.max(ground, position.y - delta * 5);
  const pose = rest.value?.pose ?? "idle";
  player.updatePose(
    pose !== "idle" ? pose : moving ? "walk" : "idle",
    time / 1000,
    time / 1000,
  );
  partner.root.visible = lastPartner > 0 && time - lastPartner < 4000;
  const blend = 1 - Math.exp(-delta * 14);
  partner.root.position.lerp(partnerTarget, blend);
  const angle = Math.atan2(
    Math.sin(partnerRotation - partner.root.rotation.y),
    Math.cos(partnerRotation - partner.root.rotation.y),
  );
  partner.root.rotation.y += angle * blend;
  partner.updatePose(
    partnerRestPose !== "idle"
      ? partnerRestPose
      : partnerMoving && partner.root.visible
        ? "walk"
        : "idle",
    time / 1000,
    time / 1000,
  );
  const cell = target();
  updatePreview();
  preview.position.set(cell.x, cell.y, cell.z);
  const orbitPitch = Math.max(0.06, pitch);
  const orbitRadius = 10.5;
  const cameraDistance = orbitRadius * Math.cos(orbitPitch);
  const cameraFocusY = position.y + 0.8;
  camera.position.set(
    position.x + Math.sin(yaw) * cameraDistance,
    cameraFocusY + Math.sin(orbitPitch) * orbitRadius,
    position.z + Math.cos(yaw) * cameraDistance,
  );
  camera.lookAt(
    position.x,
    camera.position.y - Math.tan(pitch) * cameraDistance,
    position.z,
  );
  const presenceInterval = moving || wasMoving ? 100 : 1500;
  if (
    (pose !== lastRestPose || time - lastPresence > presenceInterval) &&
    !sendingPresence &&
    isLoveHubConnected()
  ) {
    lastPresence = time;
    wasMoving = moving;
    lastRestPose = pose;
    sendingPresence = true;
    void sendHomePresence({
      x: player.root.position.x,
      z: player.root.position.z,
      y: player.root.position.y,
      rotation: player.root.rotation.y,
      moving,
      pose,
    }).finally(() => {
      sendingPresence = false;
    });
  }
  if (blockActions.value && container.value) {
    const item = itemAt(cell);
    hasBlock.value = !!item;
    signSelected.value = item?.kind === "garden-sign";
    furnitureAction.value = furniturePose(item);
    switchAction.value = furnitureSwitch(item)?.label ?? "";
    openingKind.value =
      item && /^(door|window)(-open)?$/.test(item.kind) ? item.kind : "";
    const anchorHeight =
      openingKind.value.startsWith("door") ||
      (!item && selectedKind.value === "door")
        ? 2.65
        : 1.3;
    preview.children[0].visible = !hasBlock.value;
    camera.updateMatrixWorld();
    actionAnchor.set(cell.x, cell.y + anchorHeight, cell.z).project(camera);
    const { clientWidth, clientHeight } = container.value;
    const x = ((1 + actionAnchor.x) * clientWidth) / 2;
    const y = ((1 - actionAnchor.y) * clientHeight) / 2;
    blockActions.value.hidden =
      actionAnchor.z < -1 ||
      actionAnchor.z > 1 ||
      x < 0 ||
      x > clientWidth ||
      y < 0 ||
      y > clientHeight;
    blockActions.value.style.left =
      Math.max(106, Math.min(clientWidth - 106, x)) + "px";
    blockActions.value.style.top =
      Math.max(48, Math.min(clientHeight - 65, y)) + "px";
  }
  renderer.render(scene, camera);
  frame = requestAnimationFrame(animate);
}
let partnerMoving = false;
watch([wardrobe.first, wardrobe.second], () => {
  if (player && partner) {
    void player.applyConfig(wardrobe.first.value);
    void partner.applyConfig(wardrobe.second.value);
  }
});
onMounted(async () => {
  if (!container.value) return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color("#d7eff4");
  scene.fog = new THREE.Fog("#d7eff4", 36, 75);
  camera = new THREE.PerspectiveCamera(48, 1, 0.1, 120);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.value.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight("#fff4ed", "#80a579", 2.2));
  const sun = new THREE.DirectionalLight("#fff0d6", 2);
  sun.position.set(-32, 58, 28);
  Object.assign(sun.shadow.camera, {
    left: -57,
    right: 57,
    top: 57,
    bottom: -57,
    far: 160,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.035;
  sun.castShadow = true;
  scene.add(sun);
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(79, 1.4, 79),
    material("#c19371"),
  );
  ground.position.y = -0.7;
  scene.add(ground);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(210, 210),
    new THREE.MeshStandardMaterial({
      color: "#79c9c5",
      roughness: 0.45,
      metalness: 0.1,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -1.05;
  scene.add(water);
  const grass = document.createElement("canvas");
  grass.width = grass.height = 256;
  const ctx = grass.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#a6bf72";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 83) % 251,
        y = (i * 137) % 253;
      ctx.fillStyle = i % 3 ? "#9ab369" : "#bed18a";
      ctx.fillRect(x, y, 1, 2);
    }
    const texture = new THREE.CanvasTexture(grass);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(20, 20);
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(79, 79),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }),
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = 0.006;
    lawn.receiveShadow = true;
    scene.add(lawn);
  }
  plantGarden(scene);
  objects = new THREE.Group();
  scene.add(objects);
  preview = new THREE.Group();
  scene.add(preview);
  player = new Chibi3DCharacter("resident");
  partner = new Chibi3DCharacter("resident");
  player.root.position.set(0, 0, 35);
  partner.root.position.set(2, 0, 5);
  scene.add(player.root, partner.root);
  partner.root.visible = false;
  void player.applyConfig(wardrobe.first.value);
  void partner.applyConfig(wardrobe.second.value);
  resizeObserver = new ResizeObserver(() => {
    if (!container.value) return;
    const { clientWidth, clientHeight } = container.value;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  });
  resizeObserver.observe(container.value);
  unsubscribe = subscribeHomeGame(
    (change) => {
      if (change) receiveCell(change);
      else void loadWorld();
    },
    (value) => {
      if (!lastPartner || performance.now() - lastPartner > 4000)
        partner.root.position.set(value.x, value.y ?? 0, value.z);
      partnerTarget.set(value.x, value.y ?? 0, value.z);
      partnerRotation = value.rotation;
      partnerMoving = value.moving;
      partnerRestPose = value.pose ?? "idle";
      lastPartner = performance.now();
    },
  );
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", resetControls);
  timer = window.setInterval(() => {
    connected.value = isLoveHubConnected();
  }, 1000);
  frame = requestAnimationFrame(animate);
  await loadWorld();
});
onBeforeUnmount(() => {
  destroyed = true;
  cancelAnimationFrame(frame);
  clearInterval(timer);
  unsubscribe();
  resizeObserver?.disconnect();
  window.removeEventListener("keydown", onKeyDown);
  window.removeEventListener("keyup", onKeyUp);
  window.removeEventListener("blur", resetControls);
  if (scene) {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        mats.forEach((mat) => mat.dispose());
      }
    });
  }
  player?.dispose();
  partner?.dispose();
  renderer?.dispose();
});
</script>

<template>
  <section class="page home-game">
    <div class="game-heading">
      <div>
        <RouterLink to="/games">← Trò chơi</RouterLink>
        <h1>🏡 Ngôi Nhà Của Chúng Mình</h1>
        <!-- <p>Cùng nhau xây một góc nhỏ của hai bạn</p> -->
      </div>
      <span class="connection">{{
        connected ? "🟢 Đã kết nối" : "🟠 Đang kết nối"
      }}</span>
    </div>
    <div
      class="world"
      ref="container"
      @pointerdown="startLook"
      @pointermove="moveLook"
      @pointerup="endLook"
      @pointercancel="cancelLook"
    >
      <!-- <div class="hint">
        Chạm chọn ô · Vuốt để nhìn quanh · Dùng ± để đổi tầng xây
      </div> -->
      <div
        ref="blockActions"
        class="block-actions"
        hidden
        @pointerdown.stop
        @pointerup.stop
        @pointermove.stop
        @pointercancel.stop
      >
        <button
          type="button"
          aria-label="Xoay khối 90 độ"
          :disabled="busy"
          @click="rotateBlock"
        >
          ↻
        </button>
        <button
          v-if="openingKind"
          type="button"
          :disabled="busy"
          @click="toggleOpening"
        >
          {{ openingKind.endsWith("-open") ? "Đóng" : "Mở" }}
        </button>
        <button
          v-if="furnitureAction !== 'idle' && !rest"
          type="button"
          :disabled="busy"
          @click="useFurniture"
        >
          {{ furnitureAction === "sleep" ? "Nằm ngủ" : "Ngồi" }}
        </button>
        <button
          v-if="switchAction && !rest"
          type="button"
          :disabled="busy"
          @click="toggleFurniture"
        >
          {{ switchAction }}
        </button>
        <button
          v-if="signSelected"
          type="button"
          :disabled="busy"
          @click="editSign"
        >
          Sửa bảng
        </button>
        <button
          v-if="hasBlock"
          type="button"
          aria-label="Xóa khối"
          :disabled="busy"
          @click="build(true)"
        >
          🗑
        </button>
      </div>
      <button
        type="button"
        v-if="rest"
        class="place-overlay"
        @pointerdown.stop
        @pointerup.stop
        @pointermove.stop
        @pointercancel.stop
        @click="leaveFurniture"
      >
        Đứng dậy
      </button>
      <button
        v-else
        type="button"
        class="place-overlay"
        :disabled="busy"
        @pointerdown.stop
        @pointerup.stop
        @pointermove.stop
        @pointercancel.stop
        @click="build()"
      >
        ＋ Đặt vào ô
      </button>
      <div
        class="move-pad"
        aria-label="Cần di chuyển"
        @pointerdown.stop.prevent="startStick"
        @pointermove.stop="moveStick"
        @pointerup.stop="stopStick"
        @pointercancel.stop="stopStick"
        @lostpointercapture="stopStick"
      >
        <span
          :style="{
            transform: `translate(${stick.x * 37}px, ${stick.y * 37}px)`,
          }"
        ></span>
      </div>
    </div>
    <div class="build-panel">
      <div class="panel-top">
        <strong>🛠️ {{ selectedLabel }}</strong
        ><span>{{ status }}</span>
      </div>
      <div class="categories">
        <button
          :class="{ active: category === 'build' }"
          @click="chooseCategory('build')"
        >
          🧱 Xây dựng</button
        ><button
          :class="{ active: category === 'decor' }"
          @click="chooseCategory('decor')"
        >
          🪴 Nội / Ngoại thất</button
        ><button
          v-for="room in [
            { id: 'living', name: 'Phòng khách' },
            { id: 'bath', name: 'Phòng tắm' },
            { id: 'bedroom', name: 'Phòng ngủ' },
          ]"
          :key="room.id"
          :class="{ active: category === room.id }"
          @click="chooseCategory(room.id)"
        >
          {{ room.name }}
        </button>
      </div>
      <div class="materials">
        <button
          v-for="item in visibleItems"
          :key="item.kind"
          :class="{ active: selected === item.kind }"
          @click="selected = item.kind"
        >
          <span>{{ item.icon }}</span
          >{{ item.label }}
        </button>
      </div>
      <div v-if="selectedItem?.colorable" class="wall-options">
        <span>Màu</span
        ><button
          v-for="swatch in palette"
          :key="swatch"
          :class="{ active: color === swatch }"
          :aria-label="`Chọn màu ${swatch}`"
          @click="color = swatch"
        >
          <span :style="{ background: swatch }" /></button
        ><label class="color-picker"
          >Màu khác
          <input v-model="color" type="color" aria-label="Chọn màu tùy ý"
        /></label>
      </div>
      <fieldset
        v-if="selected === 'garden-sign' || editingSign"
        ref="signEditor"
        class="sign-editor"
      >
        <legend>
          {{ editingSign ? "Sửa bảng đã đặt" : "Nội dung bảng cắm cổng" }}
        </legend>
        <label
          >Nội dung
          <textarea v-model="signDraft.text" rows="2" maxlength="120" />
        </label>
        <div class="sign-options">
          <button
            v-for="emoji in ['🏡', '💛', '🌿', '✨', '🌷']"
            :key="emoji"
            type="button"
            :aria-label="'Thêm ' + emoji"
            :disabled="signDraft.text.length + emoji.length > 120"
            @click="signDraft.text += emoji"
          >
            {{ emoji }}
          </button>
          <label
            >Màu chữ <input v-model="signDraft.color" type="color"
          /></label>
          <label
            >Phông chữ
            <select v-model="signDraft.font">
              <option value="rounded">Bo tròn</option>
              <option value="serif">Có chân</option>
              <option value="mono">Máy chữ</option>
            </select></label
          >
        </div>
        <div v-if="editingSign" class="actions">
          <button
            type="button"
            :disabled="busy || !signDraft.text.trim()"
            @click="saveSign"
          >
            Lưu bảng
          </button>
          <button type="button" :disabled="busy" @click="editingSign = null">
            Hủy
          </button>
        </div>
      </fieldset>
      <div class="actions">
        <span>Độ cao {{ level + 1 }}/5</span
        ><button @click="level = Math.max(0, level - 1)" aria-label="Hạ khối">
          −</button
        ><button @click="level = Math.min(4, level + 1)" aria-label="Nâng khối">
          +</button
        ><button @click="fixedCell = null">📍 Theo nhân vật</button>
      </div>
    </div>
    <!-- <p class="help">
      Chừa khoảng trống phía trên và hai bên khi đặt cửa lớn. Chạm cửa hoặc cửa
      sổ để đóng mở. Hai bạn cùng mở trò chơi để gặp nhau.
      <RouterLink to="/games/wardrobe">Phòng thay đồ</RouterLink>
    </p> -->
  </section>
</template>

<style scoped>
.home-game {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
.game-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.game-heading h1 {
  margin: 6px 0;
  font-size: clamp(21px, 4vw, 30px);
}
.game-heading p,
.help {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
.game-heading a {
  color: var(--rose-dark);
  font-weight: 700;
}
.connection {
  font-size: 12px;
  background: white;
  border-radius: 20px;
  padding: 8px 12px;
}
.world {
  height: min(60vh, 600px);
  min-height: 350px;
  position: relative;
  overflow: hidden;
  border-radius: 24px;
  touch-action: none;
  background: #d7eff4;
  box-shadow: var(--shadow);
}
.world :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}
.hint {
  position: absolute;
  top: 12px;
  left: 12px;
  background: #ffffffd9;
  border-radius: 14px;
  padding: 8px 11px;
  font-size: 12px;
  pointer-events: none;
}
.block-actions {
  position: absolute;
  z-index: 1;
  display: flex;
  gap: 6px;
  transform: translate(-50%, -100%);
}
.block-actions[hidden] {
  display: none;
}
.block-actions button,
.place-overlay {
  min-height: 44px;
  border: 0;
  border-radius: 14px;
  box-shadow: 0 3px 12px #0003;
  font: inherit;
  font-weight: 700;
}
.block-actions button {
  min-width: 44px;
  color: #853652;
  background: #fff9f3;
  font-size: 21px;
}
.place-overlay {
  position: absolute;
  z-index: 2;
  right: 18px;
  bottom: 18px;
  padding: 0 14px;
  background: #a9325d;
  color: white;
}
.place-overlay:disabled,
.block-actions button:disabled {
  opacity: 0.55;
}
.move-pad {
  z-index: 2;
  position: absolute;
  bottom: 18px;
  left: 18px;
  display: grid;
  place-items: center;
  width: 112px;
  height: 112px;
  border: 2px solid #fff9;
  border-radius: 50%;
  background: #25392260;
  box-shadow: inset 0 0 0 12px #ffffff24;
  touch-action: none;
  user-select: none;
}
.move-pad span {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: #fff7e5;
  box-shadow: 0 3px 10px #0005;
  pointer-events: none;
}
.sign-editor {
  margin: 12px 0;
  border: 1px solid #eed8df;
  border-radius: 14px;
  padding: 12px;
}
.sign-editor textarea {
  display: block;
  width: 100%;
  margin: 6px 0 10px;
  font: inherit;
}
.sign-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.sign-options button {
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  background: #fff0f4;
}
.categories {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.categories button {
  border: 0;
  border-radius: 12px;
  background: #f8f1f3;
  color: #765462;
  padding: 9px 12px;
  font-weight: 700;
}
.categories button.active {
  background: #ffe3ec;
  color: #a23c5f;
}
.wall-options {
  align-items: center;
}
.wall-options > span {
  font-size: 13px;
  color: var(--muted);
}
.color-picker {
  display: flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  font-size: 12px;
}
.color-picker input {
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  background: transparent;
}
.build-panel {
  min-width: 0;
  background: white;
  border: 1px solid var(--line);
  border-radius: 22px;
  padding: 14px;
  box-shadow: var(--shadow);
}
.panel-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.panel-top span {
  color: var(--muted);
  font-size: 12px;
}
.materials {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 12px 0;
}
.materials button {
  flex: 0 0 70px;
  border: 1px solid #f3dfe5;
  border-radius: 14px;
  padding: 6px;
  background: #fff8fa;
  color: #765462;
  font-size: 12px;
}
.materials button span {
  display: block;
  font-size: 25px;
}
.materials button.active {
  border: 2px solid #ef7295;
  background: #ffe8f0;
}
.wall-options {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 0 0 12px;
}
.wall-options button {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: none;
  border: 1px solid #eedde2;
  background: white;
  border-radius: 12px;
  padding: 7px;
  font-size: 12px;
}
.wall-options button.active {
  border-color: #e85e83;
  background: #fff0f4;
}
.wall-options button span {
  width: 18px;
  height: 18px;
  border: 1px solid #beaeb1;
  border-radius: 5px;
}
.actions select {
  border: 1px solid #efd7df;
  border-radius: 10px;
  padding: 8px;
  background: white;
}
.actions {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.actions button {
  border: 0;
  border-radius: 12px;
  padding: 9px 12px;
  background: #fff0f4;
  color: #a23c5f;
  font-weight: 700;
}
.actions .place {
  background: #e85e83;
  color: white;
  margin-left: auto;
}
.actions button:disabled {
  opacity: 0.5;
}
.actions span {
  font-size: 13px;
}
@media (max-width: 600px) {
  .world {
    height: 52vh;
    min-height: 310px;
  }
  .hint {
    max-width: 75%;
  }
  .build-panel {
    padding: 10px;
  }
  .materials button {
    flex-basis: 60px;
  }
}
</style>
