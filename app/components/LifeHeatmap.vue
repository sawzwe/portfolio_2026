<!-- components/LifeHeatmap.vue — GitHub-style grid of days: darker = more habits done.
     Fits as many weeks as the width allows (about 19 on a phone, up to a year on desktop).
     Hover a day (or tap it on a phone) to see the date and which habits were done.
     Clicking a day also selects it (emits "select"), so you can tick habits for that day. -->
<template>
  <div ref="wrap" class="wrap" @pointerleave="(e) => e.pointerType === 'mouse' && (hover = null)">
    <svg v-if="weeks" :width="svgW" :height="svgH" class="grid" role="img"
      :aria-label="`Habits done per day, last ${weeks} weeks`">
      <!-- month labels -->
      <text v-for="m in months" :key="m.x" :x="m.x" y="10" class="lbl">{{ m.label }}</text>
      <!-- weekday labels -->
      <text v-for="d in [0, 2, 4]" :key="d" x="0" :y="TOP + d * STEP + CELL - 2" class="lbl">{{ ["Mon", "", "Wed", "", "Fri"][d] }}</text>
      <g v-for="(col, w) in cols" :key="w">
        <rect v-for="(c, i) in col" :key="c.day" :x="LEFT + w * STEP" :y="TOP + i * STEP" :width="CELL" :height="CELL" rx="3"
          :fill="c.future ? 'transparent' : shade(c.share)" :class="{ cell: !c.future, hov: hover?.day === c.day, sel: selected === c.day }"
          @pointerenter="(e) => !c.future && e.pointerType === 'mouse' && show(c, w, i)"
          @click="!c.future && (show(c, w, i), emit('select', c.day))" />
      </g>
    </svg>

    <div v-if="hover" class="tip" :style="tipStyle" role="status">
      <strong>{{ longDate(hover.day) }}</strong>
      <span>{{ hover.done }} of {{ total }} habits done</span>
      <span v-if="hover.names.length" class="names">{{ hover.names.join(", ") }}</span>
    </div>

    <div class="foot">
      <span>{{ perfectDays }} day{{ perfectDays === 1 ? "" : "s" }} with everything done in the last {{ weeks }} weeks · click a day to edit it</span>
      <span class="legend">Less<i v-for="s in [0, 0.25, 0.5, 0.75, 1]" :key="s" :style="{ background: shade(s) }" />More</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

interface HabitDays { name: string; target_per_day: number; days: { day: string; count: number }[] }
const props = defineProps<{ habits: HabitDays[]; today: string; selected?: string }>();
const emit = defineEmits<{ (e: "select", day: string): void }>();

const CELL = 13, GAP = 3, STEP = CELL + GAP, LEFT = 30, TOP = 18;
const wrap = ref<HTMLElement | null>(null);
const width = ref(0);
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = e!.contentRect.width));
  if (wrap.value) ro.observe(wrap.value);
});
onBeforeUnmount(() => ro?.disconnect());

const weeks = computed(() => (width.value ? Math.max(8, Math.min(53, Math.floor((width.value - LEFT) / STEP))) : 0));
const svgW = computed(() => LEFT + weeks.value * STEP);
const svgH = TOP + 7 * STEP;
const total = computed(() => props.habits.length);

const addDays = (d: string, n: number) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
// Per day: which habits reached their target.
const doneByDay = computed(() => {
  const m = new Map<string, string[]>();
  for (const h of props.habits)
    for (const d of h.days) if (d.count >= h.target_per_day) m.set(d.day, [...(m.get(d.day) ?? []), h.name]);
  return m;
});

const cols = computed(() => {
  if (!weeks.value || !props.today) return [];
  const dow = (new Date(props.today + "T00:00:00Z").getUTCDay() + 6) % 7; // 0 = Monday
  const start = addDays(props.today, -dow - 7 * (weeks.value - 1));
  const out = [];
  for (let w = 0; w < weeks.value; w++) {
    const col = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(start, w * 7 + i);
      const names = doneByDay.value.get(day) ?? [];
      col.push({ day, future: day > props.today, done: names.length, names, share: total.value ? names.length / total.value : 0 });
    }
    out.push(col);
  }
  return out;
});

const months = computed(() => {
  const out: { x: number; label: string }[] = [];
  let lastW = -4;
  cols.value.forEach((col, w) => {
    const first = col.find((c) => c.day.endsWith("-01")) || (w === 0 ? col[0] : null);
    if (first && w - lastW >= 3) {
      out.push({ x: LEFT + w * STEP, label: new Date(first.day + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) });
      lastW = w;
    }
  });
  return out;
});

const perfectDays = computed(() =>
  cols.value.flat().filter((c) => !c.future && total.value && c.done === total.value).length,
);

// One hue, light to dark.
const shade = (s: number) => (s <= 0 ? "#ececE8" : `rgba(17,17,17,${(0.2 + 0.8 * s).toFixed(2)})`);

const hover = ref<{ day: string; done: number; names: string[]; x: number; y: number } | null>(null);
function show(c: { day: string; done: number; names: string[] }, w: number, i: number) {
  hover.value = { ...c, x: LEFT + w * STEP + CELL / 2, y: TOP + i * STEP };
}
const tipStyle = computed(() => {
  if (!hover.value) return {};
  const half = 110;
  const x = Math.max(half, Math.min((width.value || 0) - half, hover.value.x));
  return { left: `${x}px`, top: `${hover.value.y - 8}px` };
});
const longDate = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
</script>

<style scoped>
.wrap { position: relative; width: 100%; }
.grid { display: block; overflow: visible; }
.lbl { font-size: 10px; fill: #8a8a8a; }
.cell { cursor: pointer; }
.cell:hover, .hov { stroke: #111; stroke-width: 1.5; }
.sel { stroke: #ff7a2f; stroke-width: 2; }
.tip { position: absolute; transform: translate(-50%, -100%); z-index: 5; pointer-events: none; width: max-content; max-width: 220px;
  display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; background: #111; color: #fff; font-size: 12px; line-height: 1.4; }
.tip strong { font-weight: 700; }
.names { color: #c9c9c5; }
.foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 10px;
  font-size: 12px; color: #6f6f6f; }
.legend { display: inline-flex; align-items: center; gap: 3px; color: #8a8a8a; font-size: 11px; }
.legend i { width: 11px; height: 11px; border-radius: 3px; display: inline-block; }
.legend i:first-child { margin-left: 4px; }
.legend i:last-child { margin-right: 4px; }
</style>
