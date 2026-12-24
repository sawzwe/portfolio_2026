<!-- components/SpendRing.vue — "Where it went": a ring of the biggest categories with its key beside it.
     Tap a slice or a row to see those entries. -->
<template>
  <section class="panel">
    <h3>Where it went</h3>
    <p v-if="!slices.length" class="empty">Nothing spent yet</p>
    <div v-else class="split">
      <!-- The rows beside it do the same job for keyboards and screen readers. -->
      <svg viewBox="0 0 100 100" class="donut" role="img" :aria-label="`${baht(total)} by category`" @pointerleave="on = -1">
        <path v-for="(a, i) in arcs" :key="slices[i]!.label" :d="a" :stroke="slices[i]!.color" :class="{ dim: on >= 0 && on !== i }"
          @pointerenter="hover(i, $event)" @click="emit('pick', slices[i]!.categories)" />
      </svg>
      <ul>
        <li v-for="(s, i) in slices" :key="s.label">
          <button type="button" @click="emit('pick', s.categories)" @pointerenter="hover(i, $event)" @pointerleave="on = -1">
            <i :style="{ background: s.color }" />
            <span class="name">{{ s.label }}<small>{{ baht(s.amount) }}</small></span>
            <strong>{{ s.percent }}%</strong>
          </button>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { baht, type Slice } from "#shared/spending";

const props = defineProps<{ slices: Slice[]; total: number }>();
const emit = defineEmits<{ (e: "pick", categories: string[]): void }>();

const on = ref(-1);
const hover = (i: number, e: PointerEvent) => { if (e.pointerType === "mouse") on.value = i; };

const R = 41, GAP = 1.8 / R; // the middle of the band, and the space between slices (radians)
const at = (a: number) => `${(50 + R * Math.sin(a)).toFixed(3)},${(50 - R * Math.cos(a)).toFixed(3)}`;
const arcs = computed(() => {
  const sum = props.slices.reduce((n, s) => n + s.amount, 0);
  // One slice is a full circle, which has to be drawn as two halves.
  if (props.slices.length === 1) return [`M${at(0)}A${R},${R} 0 0 1 ${at(Math.PI)}A${R},${R} 0 0 1 ${at(0)}`];
  let from = 0;
  return props.slices.map((s) => {
    const size = (2 * Math.PI * s.amount) / sum;
    const mid = from + size / 2, half = Math.max(0.01, (size - GAP) / 2);
    from += size;
    return `M${at(mid - half)}A${R},${R} 0 ${half * 2 > Math.PI ? 1 : 0} 1 ${at(mid + half)}`;
  });
});
</script>

<style scoped>
.panel { background: #fff; border-radius: var(--lf-r, 24px); padding: 20px 20px 14px; container-type: inline-size; }
h3 { margin: 0; font-size: 17px; line-height: 22px; font-weight: 600; }
.empty { margin: 8px 0 6px; font-size: 14px; color: var(--lf-sec); }
.split { display: flex; align-items: center; gap: clamp(12px, 6cqw, 28px); margin-top: 4px; }
.donut { flex: none; display: block; width: clamp(80px, 37cqw, 150px); aspect-ratio: 1; }
.donut path { fill: none; stroke-width: 16; cursor: pointer; transition: opacity 0.12s; }
.dim { opacity: 0.35; }
ul { flex: 1; min-width: 0; list-style: none; margin: 0; padding: 0; }
button { width: 100%; min-height: 40px; display: flex; align-items: center; gap: 8px; padding: 2px 0; border: 0; background: none;
  font: inherit; font-size: 14px; line-height: 1.25; color: var(--lf-ink); text-align: left; cursor: pointer; }
button:hover .name { text-decoration: underline; text-underline-offset: 3px; }
button:hover small { text-decoration: none; }
button:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; border-radius: 6px; }
i { flex: none; width: 11px; height: 11px; border-radius: 3px; }
.name { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
small { display: block; font-size: 12px; color: var(--lf-sec); font-variant-numeric: tabular-nums; }
strong { font-weight: 700; font-variant-numeric: tabular-nums; }
@container (max-width: 280px) { .split { gap: 10px; } .donut { width: 80px; } button { font-size: 13px; gap: 6px; } }
</style>
