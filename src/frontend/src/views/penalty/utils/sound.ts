let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = "sine",
  volume = 0.14,
  delay = 0,
  endFreq?: number,
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playWhistle(enabled: boolean) {
  if (!enabled) return;
  playTone(2300, 0.12, "sine", 0.09, 0, 2550);
  playTone(2450, 0.18, "sine", 0.09, 0.14, 2150);
}

export function playKick(enabled: boolean) {
  if (!enabled) return;
  playTone(170, 0.14, "triangle", 0.25, 0, 48);
  playTone(320, 0.07, "sine", 0.1, 0, 110);
}

export function playGoalCheer(enabled: boolean) {
  if (!enabled) return;
  // Chuỗi hợp âm vui tươi
  playTone(523.25, 0.14, "triangle", 0.15, 0);
  playTone(659.25, 0.14, "triangle", 0.15, 0.09);
  playTone(783.99, 0.16, "triangle", 0.16, 0.18);
  playTone(1046.5, 0.34, "triangle", 0.18, 0.28);
}

export function playSaveSound(enabled: boolean) {
  if (!enabled) return;
  playTone(390, 0.12, "sine", 0.15, 0, 280);
  playTone(260, 0.2, "triangle", 0.13, 0.11, 180);
}

export function playPop(enabled: boolean) {
  if (!enabled) return;
  playTone(540, 0.06, "sine", 0.09, 0, 720);
}
