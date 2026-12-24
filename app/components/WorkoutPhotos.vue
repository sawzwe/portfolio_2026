<!-- components/WorkoutPhotos.vue — an exercise's start and end photos.
     animate: the two photos swap every second, so it reads like a short GIF.
     Without animate (thumbnails) only the start photo shows.
     Exercises with no photos (his own, a few library ones) get a plain tile. -->
<template>
  <div class="ph" :class="[size, { anim: animate && second }]" :style="{ aspectRatio: ratio }">
    <template v-if="first && !broken">
      <img :src="first" :alt="alt" loading="lazy" decoding="async" draggable="false" @error="broken = true" />
      <img v-if="animate && second" :src="second" alt="" aria-hidden="true" class="b" loading="lazy" decoding="async" draggable="false" />
    </template>
    <div v-else class="none" :aria-label="alt">
      <UiIcon name="dumbbell" :size="size === 'thumb' ? 18 : 34" />
      <span v-if="size !== 'thumb'">No photos for this one</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { photoUrl, type Exercise } from "#shared/workouts";

const props = withDefaults(defineProps<{ exercise: Exercise; size?: "thumb" | "card" | "big"; animate?: boolean }>(), {
  size: "card",
  animate: false,
});
const broken = ref(false);
watch(() => props.exercise.id, () => (broken.value = false));
const first = computed(() => photoUrl(props.exercise, 0));
const second = computed(() => photoUrl(props.exercise, 1));
const alt = computed(() => `${props.exercise.name}${props.animate && second.value ? ", start and end position" : ""}`);
// The library photos are 850×567 (3:2). Thumbnails are square-cropped.
const ratio = computed(() => (props.size === "thumb" ? "1 / 1" : "3 / 2"));
</script>

<style scoped>
.ph { position: relative; overflow: hidden; background: var(--lf-bg); border-radius: 12px; width: 100%; }
.ph.thumb { width: 52px; border-radius: 10px; flex: none; }
.ph img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; user-select: none; }
.ph:not(.thumb) img { object-fit: contain; background: #fff; }
/* Second photo blinks on and off: 1 s start position, 1 s end position. */
.ph.anim .b { animation: swap 2s steps(1, end) infinite; }
@keyframes swap { 0% { opacity: 0; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .ph.anim .b { animation-duration: 6s; } }
.none { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 8px; color: var(--lf-sec); font-size: 13px; }
</style>
