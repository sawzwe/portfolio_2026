<!-- components/LifeBuddy.vue — Buddy, the Life app's face. Asleep while the day has hardly started, awake once it's
     going, and happy when it's done: then he jumps. A tap makes him jump too. The app icon is the happy one. -->
<template>
  <button type="button" class="buddy" :class="mood" :style="{ width: size + 'px', height: size + 'px' }" :aria-label="`Buddy is ${mood}`" @click="jump">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g :class="{ jump: jumping }" @animationend="onEnd">
        <g class="body">
          <path d="M50 14C74 14 90 32 90 56C90 78 76 88 50 88C24 88 10 78 10 56C10 32 26 14 50 14Z" class="skin" />
          <Transition name="face" mode="out-in">
            <path v-if="mood === 'asleep'" d="M27 56q7 6 14 0M59 56q7 6 14 0" class="line" />
            <g v-else-if="mood === 'awake'">
              <g class="eyes"><ellipse cx="35" cy="52" rx="6" ry="8.5" /><ellipse cx="65" cy="52" rx="6" ry="8.5" /></g>
              <path d="M43 68q7 6 14 0" class="line" />
            </g>
            <path v-else d="M27 53q7-9 14 0M59 53q7-9 14 0M41 66q9 9 18 0" class="line" />
          </Transition>
        </g>
      </g>
    </svg>
  </button>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";

/** share: how far the day is, 0 to 1. */
const props = defineProps<{ share: number; size: number }>();
const mood = computed(() => (props.share >= 1 ? "happy" : props.share >= 0.25 ? "awake" : "asleep"));

const jumping = ref(false);
function jump() { jumping.value = true; }
function onEnd(e: AnimationEvent) { if (e.animationName.startsWith("jump")) jumping.value = false; }
watch(mood, (now) => { if (now === "happy") jump(); });
onMounted(() => { if (mood.value === "happy") jump(); });
</script>

<style scoped>
.buddy { flex: none; padding: 0; border: 0; background: none; cursor: pointer; }
.buddy:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; border-radius: var(--lf-r, 24px); }
svg { display: block; width: 100%; height: 100%; overflow: visible; }
.skin { fill: var(--lf-tint); }
.line { fill: none; stroke: #fff; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
.eyes { fill: #fff; transform-origin: 50px 52px; animation: blink 4.5s infinite; }
.body { transform-origin: 50px 88px; animation: breathe 3.2s ease-in-out infinite; }
.asleep .body { animation-duration: 5s; }
.jump { transform-origin: 50px 88px; animation: jump 0.85s ease-in-out 2; }
.face-enter-active, .face-leave-active { transition: opacity 0.12s; }
.face-enter-from, .face-leave-to { opacity: 0; }
@keyframes blink { 0%, 92%, 100% { transform: scaleY(1); } 96% { transform: scaleY(0.08); } }
@keyframes breathe { 50% { transform: scale(1.03, 0.96); } }
@keyframes jump { 0%, 100% { transform: none; } 18% { transform: scale(1.08, 0.88); } 45% { transform: translateY(-13px) scale(0.95, 1.06); } 72% { transform: scale(1.07, 0.9); } }
@media (prefers-reduced-motion: reduce) { .eyes, .body, .jump { animation: none; } }
</style>
