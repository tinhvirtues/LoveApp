<script setup lang="ts">
import { computed } from "vue";
import { FIREWORK_TEMPLATES, makeFireworkSparks, randomFireworkTemplate } from "../utils/fireworkTemplates";
import { FLOWER_TEMPLATES, makeFlowerPieces, randomFlowerTemplate } from "../utils/flowerTemplates";

const props = defineProps({
  kind: { type: String, default: "flower" },
  theme: { type: String, default: "rose" },
  // Optional explicit variant for preview pages. A send/open/popup without
  // this prop chooses a random template for each component mount.
  variant: { type: String, default: "" },
});

const randomFlowerVariant = randomFlowerTemplate();
const chosenFlowerVariant = computed(() =>
  FLOWER_TEMPLATES.some((item) => item.id === props.variant)
    ? props.variant
    : randomFlowerVariant,
);
const flowerPieces = computed(() => makeFlowerPieces(chosenFlowerVariant.value, props.theme));

const randomVariant = randomFireworkTemplate();
const chosenVariant = computed(() =>
  FIREWORK_TEMPLATES.some((item) => item.id === props.variant)
    ? props.variant
    : randomVariant,
);
const sparks = computed(() => makeFireworkSparks(chosenVariant.value, props.theme));
</script>

<template>
  <div
    class="gift-effect"
    :class="[
      `gift-effect--${kind}`,
      kind === 'firework' ? `gift-effect--${chosenVariant}` : '',
      kind === 'flower' ? `gift-effect--${chosenFlowerVariant}` : '',
    ]"
    aria-hidden="true"
  >
    <template v-if="kind === 'flower'">
      <span
        v-for="piece in flowerPieces"
        :key="piece.id"
        class="gift-flower-piece"
        :class="`gift-flower-piece--${piece.kind}`"
        :style="piece.style"
      >
        {{ piece.text }}
      </span>
    </template>

    <template v-else-if="kind === 'firework'">
      <span
        v-for="spark in sparks"
        :key="spark.id"
        class="gift-spark"
        :class="`gift-spark--${spark.kind}`"
        :style="spark.style"
      >{{ spark.text }}</span>
    </template>
  </div>
</template>

<style scoped>
.gift-effect {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 5;
}

.gift-flower-piece {
  position: absolute;
  display: block;
  font-size: var(--flower-size);
  line-height: 1;
  opacity: 0;
  transform: translate3d(0, 0, 0) rotate(var(--rotate)) scale(.4);
  filter: drop-shadow(0 8px 14px rgba(189, 85, 124, .18));
  will-change: transform, opacity;
}

.gift-flower-piece--rain {
  animation: flowerRain var(--duration) linear var(--delay) both;
}

.gift-flower-piece--burst,
.gift-flower-piece--heart {
  animation: flowerBurst var(--duration) cubic-bezier(.14,.71,.31,1) var(--delay) both;
}

.gift-flower-piece--grow {
  transform-origin: center bottom;
  animation: flowerGrow var(--duration) cubic-bezier(.18,.81,.28,1) var(--delay) both;
}

/* New templates have distinct movement paths, not just different emojis. */
.gift-flower-piece--spiral {
  animation: flowerSpiral var(--duration) cubic-bezier(.2,.5,.36,1) var(--delay) both;
}
.gift-flower-piece--rainbow {
  animation: flowerRainbow var(--duration) cubic-bezier(.2,.72,.35,1) var(--delay) both;
}
.gift-flower-piece--butterfly {
  animation: flowerButterfly var(--duration) ease-in-out var(--delay) both;
}
.gift-flower-piece--bouquet {
  animation: flowerBouquet var(--duration) cubic-bezier(.13,.68,.2,1) var(--delay) both;
}

@keyframes flowerRain {
  0% { opacity: 0; transform: translate3d(0, -20px, 0) rotate(var(--rotate)) scale(.45); }
  10% { opacity: var(--opacity); }
  78% { opacity: var(--opacity); }
  100% { opacity: 0; transform: translate3d(var(--dx), var(--dy), 0) rotate(calc(var(--rotate) + 220deg)) scale(1.08); }
}

@keyframes flowerBurst {
  0% { opacity: 0; transform: translate3d(0, 0, 0) scale(.2) rotate(var(--rotate)); }
  18% { opacity: 1; }
  76% { opacity: .98; }
  100% { opacity: 0; transform: translate3d(var(--dx), var(--dy), 0) scale(var(--scale)) rotate(calc(var(--rotate) + 35deg)); }
}

@keyframes flowerGrow {
  0% { opacity: 0; transform: translate3d(0, 18px, 0) scale(.1) rotate(var(--rotate)); }
  24% { opacity: .95; }
  68% { opacity: 1; }
  100% { opacity: 0; transform: translate3d(var(--dx), var(--dy), 0) scale(1.08) rotate(calc(var(--rotate) + 8deg)); }
}

@keyframes flowerBouquet {
  0% { opacity: 0; transform: translate3d(0, 30px, 0) scale(.2) rotate(var(--rotate)); }
  26% { opacity: 1; }
  80% { opacity: 1; }
  100% { opacity: 0; transform: translate3d(var(--dx), var(--dy), 0) scale(1.06) rotate(calc(var(--rotate) + 5deg)); }
}

@keyframes flowerSpiral {
  0% { opacity: 0; transform: translate3d(0, 0, 0) rotate(0deg) scale(.18); }
  18% { opacity: 1; }
  78% { opacity: 1; }
  100% { opacity: 0; transform: translate3d(var(--dx),var(--dy),0) rotate(calc(var(--rotate) + 250deg)) scale(1.05); }
}
@keyframes flowerRainbow {
  0% { opacity: 0; transform: translate3d(0, 22px, 0) scale(.14) rotate(var(--rotate)); }
  28% { opacity: 1; }
  77% { opacity: 1; }
  100% { opacity: 0; transform: translate3d(var(--dx),var(--dy),0) scale(1.12) rotate(calc(var(--rotate) + 12deg)); }
}
@keyframes flowerButterfly {
  0% { opacity: 0; transform: translate3d(0, 0, 0) scale(.3) rotate(-25deg); }
  15% { opacity: 1; }
  50% { opacity: 1; transform: translate3d(var(--dx-mid), calc(var(--dy) + 5vh), 0) scale(1.1) rotate(19deg); }
  85% { opacity: 1; }
  100% { opacity: 0; transform: translate3d(var(--dx), var(--dy), 0) scale(.65) rotate(15deg); }
}
.gift-spark {
  position: absolute;
  display: block;
  width: var(--spark-size);
  height: var(--spark-size);
  border-radius: 50%;
  background: var(--spark-color);
  color: var(--spark-color);
  opacity: 0;
  box-shadow: 0 0 7px 2px var(--spark-color), 0 0 20px var(--spark-color);
  animation: fireworkExplode var(--duration) cubic-bezier(.12,.63,.29,1) var(--delay) both;
  will-change: transform, opacity;
}
/* Extra templates: falling willow, spiral, five-point stars and grand finale. */
.gift-spark--willow {
  width: var(--spark-size);
  height: clamp(11px, 2.8vw, 22px);
  border-radius: 999px;
  background: linear-gradient(to bottom, var(--spark-color), transparent);
  box-shadow: 0 0 8px var(--spark-color);
  animation-name: fireworkWillow;
  animation-timing-function: cubic-bezier(.2,.35,.5,1);
}
.gift-spark--spiral {
  border-radius: 35%;
  box-shadow: 0 0 9px 3px var(--spark-color), 0 0 21px var(--spark-color);
  animation-name: fireworkSpiral;
}
.gift-spark--finale {
  border-radius: 40%;
  box-shadow: 0 0 12px 3px var(--spark-color), 0 0 32px var(--spark-color);
}
.gift-spark--star {
  width: auto;
  height: auto;
  background: transparent;
  box-shadow: none;
  font-size: clamp(12px, 2vw, 22px);
  line-height: 1;
  text-shadow: 0 0 8px var(--spark-color), 0 0 19px var(--spark-color);
}
.gift-spark--ring { box-shadow: 0 0 10px 3px var(--spark-color), 0 0 28px var(--spark-color); }
.gift-spark--heart {
  width: auto;
  height: auto;
  background: none;
  box-shadow: none;
  font-size: clamp(13px, 2vw, 23px);
  line-height: 1;
  text-shadow: 0 0 9px var(--spark-color), 0 0 19px var(--spark-color);
}
.gift-spark--comet {
  width: var(--spark-size);
  height: 17px;
  border-radius: 999px;
  background: linear-gradient(to bottom, transparent, var(--spark-color));
  box-shadow: 0 0 13px var(--spark-color);
  animation-name: fireworkComet;
  animation-timing-function: ease-out;
}
@keyframes fireworkExplode {
  0% { opacity: 0; transform: translate3d(0,0,0) scale(.15); }
  12% { opacity: 1; }
  76% { opacity: 1; }
  100% { opacity: 0; transform: translate3d(var(--dx),var(--dy),0) scale(.45); }
}
@keyframes fireworkWillow {
  0% { opacity: 0; transform: translate3d(0, 0, 0) scaleY(.25); }
  13% { opacity: 1; }
  45% { opacity: .95; transform: translate3d(var(--dx), var(--dy), 0) scaleY(1); }
  100% { opacity: 0; transform: translate3d(var(--dx), calc(var(--dy) + var(--drop)), 0) scaleY(.35); }
}
@keyframes fireworkSpiral {
  0% { opacity: 0; transform: translate3d(0, 0, 0) rotate(0deg) scale(.2); }
  15% { opacity: 1; }
  85% { opacity: .95; }
  100% { opacity: 0; transform: translate3d(var(--dx), var(--dy), 0) rotate(var(--turn)) scale(.4); }
}
@keyframes fireworkComet {
  0% { opacity: 0; transform: translate3d(0,0,0) scaleY(.2) rotate(10deg); }
  17% { opacity: 1; }
  70% { opacity: .95; }
  100% { opacity: 0; transform: translate3d(var(--dx),var(--dy),0) scaleY(.45) rotate(24deg); }
}
@media (prefers-reduced-motion: reduce) {
  .gift-flower-piece, .gift-spark { animation: none; }
  .gift-flower-piece { opacity: .9; transform: translate3d(var(--dx), var(--dy), 0) scale(1); }
  .gift-spark { opacity: .9; transform: translate3d(var(--dx),var(--dy),0); }
}
</style>
