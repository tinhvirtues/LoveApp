<script setup lang="ts">
import * as THREE from "three";
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import {
  isLoveHubConnected,
  sendPenaltyEvent,
  subscribePenaltyEvents,
  type PenaltyWireEvent,
} from "../../services/signalr";
import { useLoveStore } from "../../stores/love";
import { resolveMediaUrl } from "../../utils/media";
import { useWardrobe } from "../../services/wardrobe";
import CustomizerModal from "./components/CustomizerModal.vue";
import type { Chibi3DPose } from "./three/Chibi3DCharacter";
import {
  BALL_START,
  KEEPER_START,
  PenaltyScene3D,
  SHOOTER_START,
  ZONE_POSITIONS,
} from "./three/PenaltyScene3D";
import type {
  BallConfig,
  GameMode,

  ShotOutcome,
  ShotTargetIndex,
  TurnPhase,
} from "./types";
import {
  playGoalCheer,
  playKick,
  playPop,
  playSaveSound,
  playWhistle,
} from "./utils/sound";

const STORAGE_KEY = "love_penalty_custom_v2";

const love = useLoveStore();

const p1DefaultAvatar = computed(() =>
  resolveMediaUrl(love.couple?.currentUser?.avatar),
);
const p2DefaultAvatar = computed(() =>
  resolveMediaUrl(love.couple?.partner?.avatar),
);

const wardrobe = useWardrobe();
const guestView = computed(() => gameMode.value === "online" && onlineStatus.value === "playing" && myOnlineRole.value === "p2");
const p1 = computed(() => guestView.value ? wardrobe.second.value : wardrobe.first.value);
const p2 = computed(() => guestView.value ? wardrobe.first.value : wardrobe.second.value);

const ball = ref<BallConfig>({
  style: "classic",
  imageUrl: null,
  crop: { zoom: 1.45, offsetX: 0, offsetY: 0 },
});

const gameMode = ref<GameMode>("2p");
const soundEnabled = ref(true);
const customizerOpen = ref(false);

const rewards = [
  "Khao trà sữa full topping 🧋",
  "Hôn má 5 cái thật kêu 😘",
  "Massage vai 10 phút 💆",
  "Rửa bát / dọn phòng 1 hôm 🧹",
  "Nấu 1 bữa tối lãng mạn 🍝",
  "Thực hiện 1 điều ước của người thắng ✨",
];
const selectedReward = ref(rewards[0]);
const editingReward = ref(false);

const TOTAL_ROUNDS = 5;
const firstShooter = ref<"p1" | "p2">("p1");
const phase = ref<TurnPhase>("p1-aim");
const currentRound = ref(1);
const currentShooter = ref<"p1" | "p2">("p1");
const pendingShotTarget = ref<ShotTargetIndex | null>(null);
const pendingKeeperDive = ref<ShotTargetIndex | null>(null);
const outcomes = ref<ShotOutcome[]>([]);
const lastBanner = ref<{
  title: string;
  subtitle: string;
  type: "goal" | "save" | "info";
} | null>(null);

// Trạng thái Online 2 người qua SignalR
const onlineStatus = ref<"idle" | "inviting" | "invited" | "playing">("idle");
const onlineMatchId = ref<string>("");
const myOnlineRole = ref<"p1" | "p2">("p1");
const incomingInvite = ref<{
  matchId: string;
  hostName: string;
  reward: string;
  firstShooter?: "p1" | "p2";
} | null>(null);
const hubConnected = ref(isLoveHubConnected());
const floatingEmojis = ref<{ id: number; emoji: string; sender: string; left: number }[]>([]);
let emojiSeq = 0;

const hoveredZone = ref<ShotTargetIndex | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const canvasWrapRef = ref<HTMLDivElement | null>(null);

const zoneButtons: { index: ShotTargetIndex; label: string }[] = [
  { index: 0, label: "↖ Trái cao" },
  { index: 1, label: "↙ Trái thấp" },
  { index: 2, label: "⬆ Giữa" },
  { index: 3, label: "↘ Phải thấp" },
  { index: 4, label: "↗ Phải cao" },
];

const quickReactions = ["😘", "👏", "😂", "🔥", "😭", "😍", "🥰", "💖", "🎉", "⚽", "🧤", "😱"];
const customReaction = ref("");

// Trạng thái animation 3D
const anim = reactive({
  active: false,
  startTime: 0,
  duration: 1200,
  shooterPose: "idle" as Chibi3DPose,
  shooterProg: 0,
  keeperPose: "idle" as Chibi3DPose,
  keeperProg: 0,
  shooterBubble: "",
  keeperBubble: "",
  shooterBubblePos: { left: 45, top: 68 },
  keeperBubblePos: { left: 50, top: 24 },
});

let scene3D: PenaltyScene3D | null = null;
let resizeObserver: ResizeObserver | null = null;

const shooterConfig = computed(() =>
  currentShooter.value === "p1" ? p1.value : p2.value,
);
const keeperConfig = computed(() =>
  currentShooter.value === "p1" ? p2.value : p1.value,
);

const p1Outcomes = computed(() => outcomes.value.filter((o) => o.shooter === "p1"));
const p2Outcomes = computed(() => outcomes.value.filter((o) => o.shooter === "p2"));

const p1Score = computed(() => p1Outcomes.value.filter((o) => o.scored).length);
const p2Score = computed(() => p2Outcomes.value.filter((o) => o.scored).length);

const winner = computed<"p1" | "p2" | "draw" | null>(() => {
  if (phase.value !== "match-over") return null;
  if (p1Score.value > p2Score.value) return "p1";
  if (p2Score.value > p1Score.value) return "p2";
  return "draw";
});

const isMyTurnToShoot = computed(() => {
  if (gameMode.value !== "online") return phase.value === "p1-aim";
  return (
    onlineStatus.value === "playing" &&
    phase.value === "p1-aim" &&
    myOnlineRole.value === currentShooter.value
  );
});

const isMyTurnToKeep = computed(() => {
  if (gameMode.value !== "online") return phase.value === "keeper-dive";
  return (
    onlineStatus.value === "playing" &&
    phase.value === "keeper-dive" &&
    myOnlineRole.value !== currentShooter.value
  );
});

const canSwapFirstShooter = computed(() =>
  gameMode.value !== "online" ||
  onlineStatus.value === "idle" ||
  onlineStatus.value === "playing",
);

function loadSavedConfig() {
  try {
    const raw = localStorage.getItem("love_penalty_ball") || localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.ball) ball.value = { ...ball.value, ...parsed.ball };
    }
  } catch {
    // Bỏ qua nếu localStorage lỗi
  }

}

function sync3DAssets() {
  if (!scene3D) return;
  scene3D.setBannerText(`💕 ${love.couple?.siteName || "OUR LOVE"} PENALTY CUP 💕`);
  scene3D.setPlayers(shooterConfig.value, keeperConfig.value);
  scene3D.setBallConfig(ball.value);
}

watch(
  () => [p1.value, p2.value, ball.value],
  () => {
    try {
      localStorage.setItem(
        "love_penalty_ball",
        JSON.stringify({ ball: ball.value }),
      );
    } catch {
      // Bỏ qua nếu ảnh quá lớn vượt quota
    }
    sync3DAssets();
  },
  { deep: true },
);

watch(
  () => [currentShooter.value, love.couple],
  () => {
  
    sync3DAssets();
  },
);

watch(
  () => [isMyTurnToShoot.value, isMyTurnToKeep.value, hoveredZone.value],
  () => {
    if (!scene3D) return;
    const mode = isMyTurnToShoot.value
      ? "shoot"
      : isMyTurnToKeep.value
        ? "keep"
        : "none";
    scene3D.setInteraction(mode, hoveredZone.value);
  },
);

function resetMatchState() {
  outcomes.value = [];
  currentRound.value = 1;
  currentShooter.value = firstShooter.value;
  pendingShotTarget.value = null;
  pendingKeeperDive.value = null;
  lastBanner.value = null;
  hoveredZone.value = null;
  resetPositions();
}

function getInitialTurnPhase(): TurnPhase {
  if (gameMode.value === "online") {
    return myOnlineRole.value === currentShooter.value ? "p1-aim" : "waiting-keeper";
  }
  if (gameMode.value === "1p" && currentShooter.value === "p2") {
    pendingShotTarget.value = Math.floor(Math.random() * 5) as ShotTargetIndex;
    return "keeper-dive";
  }
  return "p1-aim";
}

function resetMatch() {
  playWhistle(soundEnabled.value);
  resetMatchState();
  if (gameMode.value === "online" && onlineStatus.value === "playing") {
    phase.value = getInitialTurnPhase();
    sendPenaltyEvent({
      type: "rematch",
      matchId: onlineMatchId.value,
      reward: selectedReward.value,
      firstShooter: firstShooter.value,
    });
    return;
  }
  phase.value = gameMode.value === "online" ? "setup" : getInitialTurnPhase();
}

function swapFirstShooter() {
  if (!canSwapFirstShooter.value) return;
  playPop(soundEnabled.value);
  firstShooter.value = firstShooter.value === "p1" ? "p2" : "p1";
  resetMatch();
}

function switchMode(mode: GameMode) {
  gameMode.value = mode;
  resetMatchState();
  if (mode === "online") {
    onlineStatus.value = incomingInvite.value ? "invited" : "idle";
    phase.value = "setup";
  } else {
    onlineStatus.value = "idle";
    phase.value = getInitialTurnPhase();
  }
}

function resetPositions() {
  anim.active = false;
  anim.shooterPose = "idle";
  anim.shooterProg = 0;
  anim.keeperPose = "idle";
  anim.keeperProg = 0;
  anim.shooterBubble = "";
  anim.keeperBubble = "";
  scene3D?.resetTransforms();
}

function pickRandomReward() {
  playPop(soundEnabled.value);
  const idx = Math.floor(Math.random() * rewards.length);
  selectedReward.value = rewards[idx];
}

// --- Logic Online qua SignalR ---
async function sendOnlineInvite() {
  playPop(soundEnabled.value);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  onlineMatchId.value = id;
  myOnlineRole.value = "p1";
  onlineStatus.value = "inviting";

  const myName = love.couple?.currentUser?.displayName || p1.value.name;
  const ok = await sendPenaltyEvent({
    type: "invite",
    matchId: id,
    hostName: myName,
    reward: selectedReward.value,
    firstShooter: firstShooter.value,
    hostJersey: p1.value.jerseyColor,
    hostAccessory: p1.value.accessory,
  });

  if (!ok) {
    onlineStatus.value = "idle";
    love.pushToast("Chưa kết nối được SignalR. Hãy thử lại sau vài giây!");
  } else {
    love.pushToast("📨 Đã gửi lời mời đá Penalty cho người ấy!");
  }
}

async function acceptOnlineInvite() {
  if (!incomingInvite.value) return;
  playWhistle(soundEnabled.value);

  const invite = incomingInvite.value;
  onlineMatchId.value = invite.matchId;
  myOnlineRole.value = "p2";
  selectedReward.value = invite.reward;
  firstShooter.value = invite.firstShooter ?? "p1";
  onlineStatus.value = "playing";
  incomingInvite.value = null;

  const myName = love.couple?.currentUser?.displayName || "Bạn";
  resetMatchState();
  phase.value = getInitialTurnPhase();

  await sendPenaltyEvent({
    type: "accept",
    matchId: invite.matchId,
    guestName: myName,
    guestJersey: p2.value.jerseyColor,
    guestAccessory: p2.value.accessory,
  });
}

function spawnFloatingEmoji(emoji: string, sender: string) {
  const id = ++emojiSeq;
  const left = 16 + Math.random() * 68;
  floatingEmojis.value.push({ id, emoji, sender, left });
  window.setTimeout(() => {
    floatingEmojis.value = floatingEmojis.value.filter((x) => x.id !== id);
  }, 2200);
}

async function sendReaction(emoji: string) {
  emoji = emoji.trim();
  if (!emoji) return;
  playPop(soundEnabled.value);
  const myName = love.couple?.currentUser?.displayName || "Bạn";
  spawnFloatingEmoji(emoji, myName);
  if (gameMode.value === "online") {
    await sendPenaltyEvent({
      type: "reaction",
      emoji,
      senderName: myName,
    });
  }
}

function handlePenaltyWireEvent(event: PenaltyWireEvent) {
  const data = event.payload;
  const type = String(data.type || "");

  if (type === "reaction") {
    spawnFloatingEmoji(String(data.emoji || "💖"), String(data.senderName || "Người ấy"));
    return;
  }

  if (type === "invite") {
    incomingInvite.value = {
      matchId: String(data.matchId || ""),
      hostName: String(data.hostName || "Người ấy"),
      reward: String(data.reward || rewards[0]),
      firstShooter: data.firstShooter === "p2" ? "p2" : "p1",
    };
    if (gameMode.value === "online" && onlineStatus.value !== "playing") {
      onlineStatus.value = "invited";
    }
    love.pushToast(`⚽ ${incomingInvite.value.hostName} mời bạn đá Penalty Online!`);
    return;
  }

  if (type === "accept" && String(data.matchId) === onlineMatchId.value) {
    playWhistle(soundEnabled.value);
    onlineStatus.value = "playing";
    resetMatchState();
    phase.value = getInitialTurnPhase();
    return;
  }

  if (gameMode.value !== "online" || String(data.matchId) !== onlineMatchId.value) {
    return;
  }

  if (type === "shot-locked") {
    if (myOnlineRole.value !== currentShooter.value) {
      phase.value = "keeper-dive";
      playPop(soundEnabled.value);
    }
  } else if (type === "dive-locked") {
    if (myOnlineRole.value === currentShooter.value && pendingShotTarget.value !== null) {
      const dive = Number(data.dive) as ShotTargetIndex;
      const target = pendingShotTarget.value;
      sendPenaltyEvent({
        type: "reveal-kick",
        matchId: onlineMatchId.value,
        target,
        dive,
      });
      launchKickAnimation(target, dive);
    }
  } else if (type === "reveal-kick") {
    const target = Number(data.target) as ShotTargetIndex;
    const dive = Number(data.dive) as ShotTargetIndex;
    launchKickAnimation(target, dive);
  } else if (type === "next-turn") {
    applyNextTurn();
  } else if (type === "rematch") {
    playWhistle(soundEnabled.value);
    if (data.reward) selectedReward.value = String(data.reward);
    if (data.firstShooter === "p1" || data.firstShooter === "p2") {
      firstShooter.value = data.firstShooter;
    }
    resetMatchState();
    phase.value = getInitialTurnPhase();
  }
}

async function selectTargetZone(zone: ShotTargetIndex) {
  if (gameMode.value === "online") {
    if (isMyTurnToShoot.value) {
      playPop(soundEnabled.value);
      pendingShotTarget.value = zone;
      phase.value = "waiting-keeper";
      await sendPenaltyEvent({
        type: "shot-locked",
        matchId: onlineMatchId.value,
        round: currentRound.value,
        shooter: currentShooter.value,
      });
      return;
    }

    if (isMyTurnToKeep.value) {
      playPop(soundEnabled.value);
      pendingKeeperDive.value = zone;
      phase.value = "waiting-reveal";
      await sendPenaltyEvent({
        type: "dive-locked",
        matchId: onlineMatchId.value,
        round: currentRound.value,
        shooter: currentShooter.value,
        dive: zone,
      });
      return;
    }
    return;
  }

  if (phase.value === "p1-aim") {
    playPop(soundEnabled.value);
    pendingShotTarget.value = zone;

    if (gameMode.value === "1p") {
      const botDive = Math.floor(Math.random() * 5) as ShotTargetIndex;
      launchKickAnimation(zone, botDive);
    } else {
      phase.value = "handoff-to-keeper";
    }
    return;
  }

  if (phase.value === "keeper-dive") {
    playPop(soundEnabled.value);
    pendingKeeperDive.value = zone;
    const shot = pendingShotTarget.value ?? (Math.floor(Math.random() * 5) as ShotTargetIndex);
    launchKickAnimation(shot, zone);
  }
}

function readyKeeper() {
  playPop(soundEnabled.value);
  phase.value = "keeper-dive";
}

function launchKickAnimation(target: ShotTargetIndex, dive: ShotTargetIndex) {
  phase.value = "animating";
  hoveredZone.value = null;

  const isSaved = target === dive;
  const scored = !isSaved;
  anim.active = true;
  anim.startTime = performance.now();
  anim.shooterBubble = "";
  anim.keeperBubble = "";

  const targetVec = ZONE_POSITIONS[target].clone();
  const diveVec = ZONE_POSITIONS[dive].clone();
  const endBall = isSaved ? diveVec.clone() : targetVec.clone();
  let kicked = false;
  let impacted = false;

  const runEndPos = new THREE.Vector3(-0.22, 0, 4.72);
  const startTime = anim.startTime;

  function step(now: number) {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / anim.duration);

    // Giai đoạn 0 -> 0.25: Chạy đà 3D
    if (t < 0.25) {
      const rt = t / 0.25;
      anim.shooterPose = "runup";
      anim.shooterProg = rt;
      if (scene3D) {
        scene3D.shooter.root.position.lerpVectors(SHOOTER_START, runEndPos, rt);
      }
    } else if (t < 0.45) {
      // Giai đoạn 0.25 -> 0.45: Vung chân sút!
      const kt = (t - 0.25) / 0.2;
      anim.shooterPose = "kick";
      anim.shooterProg = kt;
      if (!kicked) {
        kicked = true;
        playKick(soundEnabled.value);
      }
    } else if (!impacted) {
      anim.shooterPose = "idle";
      anim.shooterProg = 0;
    }

    // Giai đoạn 0.30 -> 0.88: Bóng bay 3D & Thủ môn bay người 3D
    const flightT = Math.max(0, Math.min(1, (t - 0.3) / 0.58));
    const flightEase = 1 - Math.pow(1 - flightT, 2.2);

    if (flightT > 0 && scene3D) {
      const ballPos = new THREE.Vector3().lerpVectors(BALL_START, endBall, flightEase);
      ballPos.y += Math.sin(flightT * Math.PI) * 1.15;
      scene3D.setBallTransform(ballPos, -0.28, 0.08, flightT < 0.95);

      const keeperTargetX = diveVec.x * 0.82;
      const keeperTargetZ = KEEPER_START.z;
      scene3D.keeper.root.position.x = THREE.MathUtils.lerp(
        KEEPER_START.x,
        keeperTargetX,
        flightEase,
      );
      scene3D.keeper.root.position.z = keeperTargetZ;
      const highDive = dive === 0 || dive === 4;
      scene3D.keeper.root.position.y = highDive ? flightEase * 0.85 : 0;

      if (dive === 0 || dive === 1) anim.keeperPose = "dive-left";
      else if (dive === 3 || dive === 4) anim.keeperPose = "dive-right";
      else anim.keeperPose = "jump";
      anim.keeperProg = flightEase;
    }

    // Chạm đích
    if (t >= 0.88 && !impacted && scene3D) {
      impacted = true;
      if (scored) {
        scene3D.spawnGoalBurst(endBall);
        playGoalCheer(soundEnabled.value);
        anim.shooterPose = "jump";
        anim.keeperPose = "sad";
        anim.shooterBubble = "Vào nè! 💖";
        anim.keeperBubble = "Huhu 😭";
      } else {
        scene3D.triggerSaveShake();
        playSaveSound(soundEnabled.value);
        anim.keeperPose = "jump";
        anim.shooterPose = "sad";
        anim.keeperBubble = "Bắt dính! 🧤";
        anim.shooterBubble = "Suýt nữa! ✨";
      }

      const sp = scene3D.projectToPercent(
        scene3D.shooter.root.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
      );
      const kp = scene3D.projectToPercent(
        scene3D.keeper.root.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
      );
      anim.shooterBubblePos = sp;
      anim.keeperBubblePos = kp;
    }

    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      finishShot(target, dive, scored);
    }
  }

  requestAnimationFrame(step);
}

function finishShot(target: ShotTargetIndex, dive: ShotTargetIndex, scored: boolean) {
  anim.active = false;
  const shooter = currentShooter.value;
  const keeper = shooter === "p1" ? "p2" : "p1";

  outcomes.value.push({
    round: currentRound.value,
    shooter,
    keeper,
    target,
    dive,
    scored,
    saved: !scored,
    missed: false,
    reason: scored ? "Vào lưới ngọt xớt! 💖" : "Thủ môn bắt gọn! 🧤",
  });

  lastBanner.value = scored
    ? {
        title: `VÀOOO! ⚽💖`,
        subtitle: `${shooterConfig.value.name} sút tung lưới ${keeperConfig.value.name}!`,
        type: "goal",
      }
    : {
        title: `CẢN PHÁ XUẤT SẮC! 🧤✨`,
        subtitle: `${keeperConfig.value.name} đã đọc vị thành công cú sút của ${shooterConfig.value.name}!`,
        type: "save",
      };

  phase.value = "round-result";

  const p1Count = p1Outcomes.value.length;
  const p2Count = p2Outcomes.value.length;

  const isBalanced = p1Count === p2Count;
  const minPlayed = p1Count >= TOTAL_ROUNDS && p2Count >= TOTAL_ROUNDS;

  const p1Rem = Math.max(0, TOTAL_ROUNDS - p1Count);
  const p2Rem = Math.max(0, TOTAL_ROUNDS - p2Count);
  const insurmountable =
    p1Score.value > p2Score.value + p2Rem || p2Score.value > p1Score.value + p1Rem;

  if ((minPlayed && isBalanced && p1Score.value !== p2Score.value) || insurmountable) {
    window.setTimeout(() => {
      phase.value = "match-over";
      playGoalCheer(soundEnabled.value);
    }, 1100);
  }
}

function applyNextTurn() {
  lastBanner.value = null;
  pendingShotTarget.value = null;
  pendingKeeperDive.value = null;
  resetPositions();

  const nextShooter = currentShooter.value === "p1" ? "p2" : "p1";
  currentShooter.value = nextShooter;
  if (nextShooter === firstShooter.value) {
    currentRound.value += 1;
  }

  phase.value = getInitialTurnPhase();
}

async function nextTurn() {
  playPop(soundEnabled.value);
  if (gameMode.value === "online") {
    await sendPenaltyEvent({
      type: "next-turn",
      matchId: onlineMatchId.value,
    });
  }
  applyNextTurn();
}

function getNdcFromPointer(event: MouseEvent): { x: number; y: number } | null {
  const canvas = canvasRef.value;
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
    y: -((event.clientY - rect.top) / rect.height) * 2 + 1,
  };
}

function handleCanvasMove(event: MouseEvent) {
  if (!scene3D || (!isMyTurnToShoot.value && !isMyTurnToKeep.value)) {
    hoveredZone.value = null;
    return;
  }
  const ndc = getNdcFromPointer(event);
  if (!ndc) return;
  hoveredZone.value = scene3D.pickZoneAtNdc(ndc.x, ndc.y);
}

function handleCanvasClick(event: MouseEvent) {
  if (!scene3D || (!isMyTurnToShoot.value && !isMyTurnToKeep.value)) return;
  const ndc = getNdcFromPointer(event);
  if (!ndc) return;
  const zone = scene3D.pickZoneAtNdc(ndc.x, ndc.y);
  if (zone !== null) {
    selectTargetZone(zone);
  }
}

let rafId = 0;
let unsubPenalty: (() => void) | null = null;
let hubPollTimer: number | null = null;

function renderLoop(now: number) {
  if (scene3D) {
    scene3D.render(
      now / 1000,
      anim.shooterPose,
      anim.shooterProg,
      anim.keeperPose,
      anim.keeperProg,
    );
  }
  rafId = requestAnimationFrame(renderLoop);
}

onMounted(() => {
  loadSavedConfig();

  if (canvasRef.value) {
    scene3D = new PenaltyScene3D(canvasRef.value);
    sync3DAssets();

    if (canvasWrapRef.value) {
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || !scene3D) return;
        const w = Math.max(320, Math.round(entry.contentRect.width));
        const h = Math.round((w * 470) / 760);
        scene3D.resize(w, h);
      });
      resizeObserver.observe(canvasWrapRef.value);
    }
  }

  resetPositions();
  unsubPenalty = subscribePenaltyEvents(handlePenaltyWireEvent);
  hubPollTimer = window.setInterval(() => {
    hubConnected.value = isLoveHubConnected();
  }, 2000);
  rafId = requestAnimationFrame(renderLoop);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId);
  resizeObserver?.disconnect();
  scene3D?.dispose();
  if (unsubPenalty) unsubPenalty();
  if (hubPollTimer) window.clearInterval(hubPollTimer);
});
</script>

<template>
  <section class="page penalty-page">
    <div class="penalty-header">
      <div class="page-title" style="margin-bottom: 0">
        <RouterLink to="/games" class="back-games-link">← Trò chơi</RouterLink>
        <p class="eyebrow">Love Mini Game 3D</p>
        <h1>⚽ Đá Penalty Tình Yêu 3D</h1>
        <p>Tạo nhân vật 3D & trái bóng từ ảnh của hai bạn, đá chung máy hoặc đá Online từ xa!</p>
      </div>

      <div class="penalty-toolbar"><RouterLink to="/games/wardrobe">Phòng thay đồ</RouterLink>
        <div class="mode-switch">
          <button
            type="button"
            class="mode-btn"
            :class="{ active: gameMode === '2p' }"
            @click="switchMode('2p')"
          >
            👫 2P Chung máy
          </button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: gameMode === 'online' }"
            @click="switchMode('online')"
          >
            🌐 2P Online
          </button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: gameMode === '1p' }"
            @click="switchMode('1p')"
          >
            🤖 Đấu Bot
          </button>
        </div>

        <button
          type="button"
          class="ghost-btn"
          :disabled="!canSwapFirstShooter"
          :title="canSwapFirstShooter ? 'Đổi người đá trước và người bắt trước' : 'Đang chờ phản hồi lời mời'"
          @click="swapFirstShooter"
        >
          ⇄ {{ firstShooter === "p1" ? p1.name : p2.name }} đá trước
          · {{ firstShooter === "p1" ? p2.name : p1.name }} bắt trước
        </button>

        <button
          type="button"
          class="primary-rose-btn"
          @click="customizerOpen = true"
        >
          ⚽ Tùy chỉnh bóng
        </button>

        <button
          type="button"
          class="icon-btn"
          :title="soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'"
          @click="soundEnabled = !soundEnabled"
        >
          {{ soundEnabled ? "🔊" : "🔇" }}
        </button>

        <button type="button" class="ghost-btn" @click="resetMatch">
          🔄 Chơi lại
        </button>
      </div>
    </div>

    <!-- Banner mời đá Online nếu nhận được từ người ấy -->
    <div v-if="incomingInvite && gameMode !== 'online'" class="online-invite-toast">
      <span>💌 <strong>{{ incomingInvite.hostName }}</strong> đang mời bạn đá Penalty Online!</span>
      <button
        type="button"
        class="primary-rose-btn"
        @click="switchMode('online'); acceptOnlineInvite()"
      >
        ⚽ Vào sân ngay!
      </button>
    </div>

    <!-- Thanh trạng thái Phòng Online -->
    <div v-if="gameMode === 'online'" class="online-lobby-bar">
      <div class="online-status-left">
        <span class="hub-dot" :class="{ on: hubConnected }" />
        <span v-if="onlineStatus === 'idle'">
          Sẵn sàng kết nối với <strong>{{ love.couple?.partner?.displayName || "Người ấy" }}</strong> qua SignalR
        </span>
        <span v-else-if="onlineStatus === 'inviting'">
          ⏳ Đang chờ <strong>{{ love.couple?.partner?.displayName || "Người ấy" }}</strong> nhận lời mời...
        </span>
        <span v-else-if="onlineStatus === 'invited'">
          💌 <strong>{{ incomingInvite?.hostName }}</strong> mời bạn đá Penalty!
        </span>
        <span v-else>
          🟢 Đang đấu Online · Bạn là <strong>{{ myOnlineRole === "p1" ? p1.name : p2.name }}</strong>
        </span>
      </div>

      <div class="online-status-actions">
        <button
          v-if="onlineStatus === 'invited'"
          type="button"
          class="primary-rose-btn"
          @click="acceptOnlineInvite"
        >
          ⚽ Nhận lời thách đấu!
        </button>
        <button
          v-else-if="onlineStatus !== 'playing'"
          type="button"
          class="primary-rose-btn"
          :disabled="!hubConnected"
          @click="sendOnlineInvite"
        >
          📨 {{ onlineStatus === "inviting" ? "Gửi lại lời mời" : "Mời người ấy đá Online" }}
        </button>
      </div>
    </div>

    <!-- Bảng tỉ số dễ thương -->
    <div class="scoreboard-card">
      <div class="team-box" :class="{ shooting: currentShooter === 'p1' }">
        <div class="team-badge" :style="{ borderColor: p1.jerseyColor }">
          <img v-if="p1.imageUrl" :src="p1.imageUrl" :alt="p1.name" />
          <span v-else>🧑</span>
        </div>
        <div class="team-info">
          <div class="team-name-row">
            <strong>{{ p1.name }}</strong>
            <span class="role-pill">
              {{ currentShooter === "p1" ? "⚽ Đang sút" : "🧤 Bắt gôn" }}
            </span>
          </div>
          <div class="round-dots">
            <span
              v-for="r in Math.max(TOTAL_ROUNDS, currentRound)"
              :key="`p1-${r}`"
              class="round-dot"
              :class="{
                goal: p1Outcomes[r - 1]?.scored,
                miss: p1Outcomes[r - 1] && !p1Outcomes[r - 1].scored,
              }"
            >
              {{ p1Outcomes[r - 1] ? (p1Outcomes[r - 1].scored ? "⚽" : "✕") : "" }}
            </span>
          </div>
        </div>
        <div class="team-score">{{ p1Score }}</div>
      </div>

      <div class="score-center">
        <span class="round-label">Lượt {{ currentRound }}/{{ TOTAL_ROUNDS }}</span>
        <span class="vs-pill">VS</span>
        <div v-if="!editingReward" class="reward-actions">
          <button
            type="button"
            class="reward-pill"
            title="Bấm để đổi phần thưởng ngẫu nhiên"
            @click="pickRandomReward"
          >
            🎁 {{ selectedReward }}
          </button>
          <button
            type="button"
            class="edit-reward-btn"
            title="Tự nhập phần thưởng"
            @click="editingReward = true"
          >
            ✏️
          </button>
        </div>
        <div v-else class="reward-edit-row">
          <input
            v-model="selectedReward"
            type="text"
            class="reward-input"
            maxlength="48"
            @keyup.enter="editingReward = false"
          />
          <button type="button" class="edit-reward-btn" @click="editingReward = false">✓</button>
        </div>
      </div>

      <div class="team-box right" :class="{ shooting: currentShooter === 'p2' }">
        <div class="team-score">{{ p2Score }}</div>
        <div class="team-info">
          <div class="team-name-row">
            <span class="role-pill">
              {{ currentShooter === "p2" ? "⚽ Đang sút" : "🧤 Bắt gôn" }}
            </span>
            <strong>{{ p2.name }}</strong>
          </div>
          <div class="round-dots">
            <span
              v-for="r in Math.max(TOTAL_ROUNDS, currentRound)"
              :key="`p2-${r}`"
              class="round-dot"
              :class="{
                goal: p2Outcomes[r - 1]?.scored,
                miss: p2Outcomes[r - 1] && !p2Outcomes[r - 1].scored,
              }"
            >
              {{ p2Outcomes[r - 1] ? (p2Outcomes[r - 1].scored ? "⚽" : "✕") : "" }}
            </span>
          </div>
        </div>
        <div class="team-badge" :style="{ borderColor: p2.jerseyColor }">
          <img v-if="p2.imageUrl" :src="p2.imageUrl" :alt="p2.name" />
          <span v-else>🧤</span>
        </div>
      </div>
    </div>

    <!-- Sân bóng 3D WebGL -->
    <div class="pitch-card">
      <div ref="canvasWrapRef" class="canvas-wrap">
        <canvas
          ref="canvasRef"
          class="penalty-canvas"
          @mousemove="handleCanvasMove"
          @mouseleave="hoveredZone = null"
          @click="handleCanvasClick"
        />

        <!-- Bong bóng thoại sắc nét chiếu từ tọa độ 3D -->
        <div
          v-if="anim.shooterBubble"
          class="speech-bubble-3d"
          :style="{
            left: `${anim.shooterBubblePos.left}%`,
            top: `${anim.shooterBubblePos.top}%`,
          }"
        >
          {{ anim.shooterBubble }}
        </div>
        <div
          v-if="anim.keeperBubble"
          class="speech-bubble-3d"
          :style="{
            left: `${anim.keeperBubblePos.left}%`,
            top: `${anim.keeperBubblePos.top}%`,
          }"
        >
          {{ anim.keeperBubble }}
        </div>

        <!-- Emoji cảm xúc bay lên sân -->
        <div class="floating-emojis-layer">
          <div
            v-for="item in floatingEmojis"
            :key="item.id"
            class="floating-emoji"
            :style="{ left: `${item.left}%` }"
          >
            <span class="emoji-big">{{ item.emoji }}</span>
            <span class="emoji-sender">{{ item.sender }}</span>
          </div>
        </div>

        <!-- Lớp che chưa vào trận Online -->
        <div v-if="gameMode === 'online' && onlineStatus !== 'playing'" class="pitch-overlay soft">
          <div class="overlay-box">
            <div class="overlay-emoji">🌐⚽</div>
            <h3>Phòng Đấu Online 2 Người</h3>
            <p v-if="onlineStatus === 'invited'">
              <strong>{{ incomingInvite?.hostName }}</strong> đã sẵn sàng trên chấm phạt đền!
            </p>
            <p v-else>
              Bấm <strong>Mời người ấy đá Online</strong> ở trên để hai bạn cùng vào sân từ 2 thiết bị khác nhau nhé!
            </p>
            <button
              v-if="onlineStatus === 'invited'"
              type="button"
              class="primary-rose-btn"
              @click="acceptOnlineInvite"
            >
              ⚽ Nhận lời thách đấu!
            </button>
            <button
              v-else
              type="button"
              class="primary-rose-btn"
              :disabled="!hubConnected"
              @click="sendOnlineInvite"
            >
              📨 Mời người ấy đá Online
            </button>
          </div>
        </div>

        <!-- Lớp che đổi máy cho 2 người chung máy -->
        <div v-else-if="phase === 'handoff-to-keeper'" class="pitch-overlay">
          <div class="overlay-box">
            <div class="overlay-emoji">🔒</div>
            <h3>{{ shooterConfig.name }} đã khóa góc sút!</h3>
            <p>Đưa máy cho <strong>{{ keeperConfig.name }}</strong> để chọn hướng đổ người bắt bóng nhé.</p>
            <button type="button" class="primary-rose-btn" @click="readyKeeper">
              🧤 {{ keeperConfig.name }} sẵn sàng!
            </button>
          </div>
        </div>

        <!-- Thông báo kết quả lượt sút -->
        <div v-if="phase === 'round-result' && lastBanner" class="pitch-overlay soft">
          <div class="overlay-box" :class="lastBanner.type">
            <h3>{{ lastBanner.title }}</h3>
            <p>{{ lastBanner.subtitle }}</p>
            <button type="button" class="primary-rose-btn" @click="nextTurn">
              Lượt tiếp theo ➜
            </button>
          </div>
        </div>

        <!-- Kết thúc trận đấu -->
        <div v-if="phase === 'match-over'" class="pitch-overlay">
          <div class="overlay-box victory">
            <div class="overlay-emoji">🏆</div>
            <h3>
              {{
                winner === "p1"
                  ? `${p1.name} chiến thắng! 🎉`
                  : winner === "p2"
                    ? `${p2.name} chiến thắng! 🎉`
                    : "Hòa nhau đầy kịch tính!"
              }}
            </h3>
            <p class="final-score-line">
              Tỉ số chung cuộc: <strong>{{ p1Score }} - {{ p2Score }}</strong>
            </p>
            <div class="reward-callout">
              🎁 Phần thưởng: <strong>{{ selectedReward }}</strong>
            </div>
            <button type="button" class="primary-rose-btn" @click="resetMatch">
              🔄 Đá trận mới
            </button>
          </div>
        </div>
      </div>

      <!-- Thanh chọn góc sút / bắt bóng + Reaction -->
      <div class="controls-bar">
        <div class="controls-top-row">
          <p class="turn-prompt">
            <template v-if="isMyTurnToShoot">
              ⚽ Lượt của <strong>{{ shooterConfig.name }}</strong>: Bấm vào vòng mục tiêu 3D hoặc chọn góc sút!
            </template>
            <template v-else-if="isMyTurnToKeep">
              🧤 Lượt bắt của <strong>{{ keeperConfig.name }}</strong>: Chọn hướng bay người cản phá!
            </template>
            <template v-else-if="phase === 'waiting-keeper'">
              ⏳ Đang chờ <strong>{{ keeperConfig.name }}</strong> chọn hướng bắt bóng...
            </template>
            <template v-else-if="phase === 'waiting-reveal'">
              ⏳ Đã khóa hướng bắt! Đang chờ công bố cú sút...
            </template>
            <template v-else-if="phase === 'animating'">
              💨 Bóng đang bay... nín thở chờ kết quả!
            </template>
            <template v-else-if="phase === 'handoff-to-keeper'">
              🔒 Đang chờ {{ keeperConfig.name }} nhận máy...
            </template>
            <template v-else>
              ✨ Trận đấu luân lưu tình yêu 3D
            </template>
          </p>

          <div class="reaction-strip">
            <button
              v-for="em in quickReactions"
              :key="em"
              type="button"
              class="reaction-btn"
              title="Thả cảm xúc"
              @click="sendReaction(em)"
            >
              {{ em }}
            </button>
            <form class="custom-reaction" @submit.prevent="sendReaction(customReaction)">
              <input v-model="customReaction" aria-label="Emoji tự chọn" placeholder="Emoji" maxlength="16" />
              <button type="submit" class="reaction-btn" :disabled="!customReaction.trim()" title="Gửi emoji">➤</button>
            </form>
          </div>
        </div>

        <div v-if="isMyTurnToShoot || isMyTurnToKeep" class="zone-btn-grid">
          <button
            v-for="z in zoneButtons"
            :key="z.index"
            type="button"
            class="zone-btn"
            :class="{ keeper: isMyTurnToKeep }"
            @mouseenter="hoveredZone = z.index"
            @mouseleave="hoveredZone = null"
            @click="selectTargetZone(z.index)"
          >
            {{ z.label }}
          </button>
        </div>
      </div>
    </div>

    <CustomizerModal mode="ball"
      :open="customizerOpen"
      :p1="p1"
      :p2="p2"
      :ball="ball"
      :p1-default-avatar="p1DefaultAvatar"
      :p2-default-avatar="p2DefaultAvatar"
      @close="customizerOpen = false"


      @update:ball="ball = $event"
    />
  </section>
</template>

<style scoped src="./styles.css"></style>
