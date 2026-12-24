<!-- components/LifeWeightLine.vue — weight over time as a small line, with its first and last day. -->
<template>
  <div v-if="points.length > 1">
    <svg viewBox="0 0 326 92" role="img" :aria-label="`Weight from ${shortDay(points[0]!.day)} to ${shortDay(last.day)}, now ${last.v} kg`">
      <polyline :points="points.map((p) => `${p.x},${p.y}`).join(' ')" />
      <circle v-for="(p, i) in points" :key="p.day" :cx="p.x" :cy="p.y" :r="i === points.length - 1 ? 5 : points.length > 20 ? 0 : 3.5" />
    </svg>
    <div class="ends"><span>{{ shortDay(points[0]!.day) }}</span><span>{{ shortDay(last.day) }}</span></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { shortDay } from "~/composables/useBody";

const props = defineProps<{ points: { day: string; v: number; x: number; y: number }[] }>();
const last = computed(() => props.points.at(-1)!);
</script>

<style scoped>
svg { display: block; width: 100%; height: auto; overflow: visible; }
polyline { fill: none; stroke: var(--lf-tint); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
circle { fill: var(--lf-tint); stroke: #fff; stroke-width: 2; }
.ends { display: flex; justify-content: space-between; margin-top: 4px; font-size: 13px; line-height: 18px; color: var(--lf-sec); }
</style>
