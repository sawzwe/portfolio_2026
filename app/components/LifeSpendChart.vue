<!-- components/LifeSpendChart.vue — spending over a month.
     "Daily": one bar per day; days at or over the "big day" amount are orange.
     "Running total": what you've spent so far against an even budget pace.
     Business costs are left out unless "Include business" is on (money in is never charted).
     Hover (or tap) a day for its total and biggest categories. -->
<template>
  <div ref="wrap" class="wrap">
    <div class="bar">
      <div class="seg" role="tablist" aria-label="View">
        <button type="button" :class="{ on: mode === 'daily' }" @click="mode = 'daily'">Daily</button>
        <button type="button" :class="{ on: mode === 'total' }" @click="mode = 'total'">Running total</button>
      </div>
      <label class="incl"><input v-model="includeAll" type="checkbox" /> Include business</label>
    </div>

    <div class="plot" @pointermove="move" @pointerdown="move" @pointerleave="(e) => e.pointerType === 'mouse' && (hover = null)">
      <svg :width="W" :height="H" role="img" :aria-label="mode === 'daily' ? 'Spending per day' : 'Running total of spending'">
        <g v-for="t in ticks" :key="t">
          <line :x1="PAD_L" :x2="W - PAD_R" :y1="y(t)" :y2="y(t)" class="gridline" />
          <text :x="PAD_L - 6" :y="y(t) + 3" text-anchor="end" class="lbl">{{ short(t) }}</text>
        </g>
        <text v-for="(d, i) in days" v-show="labelAt(i)" :key="d.day" :x="cx(i)" :y="H - 4" text-anchor="middle" class="lbl">{{ Number(d.day.slice(8)) }}</text>

        <template v-if="mode === 'daily'">
          <path v-for="(d, i) in days" :key="d.day" :d="barPath(cx(i) - bw / 2, y(val(d)), bw, y(0) - y(val(d)))"
            :class="['b', { big: val(d) >= bigDay, on: hover === i, future: d.day > today }]" />
          <line v-if="perDay" :x1="PAD_L" :x2="W - PAD_R" :y1="y(perDay)" :y2="y(perDay)" class="pace" />
          <text v-if="perDay" :x="W - PAD_R" :y="y(perDay) - 5" text-anchor="end" class="pace-lbl">budget/day {{ baht(perDay) }}</text>
        </template>
        <template v-else>
          <path v-if="budget" :d="`M${cx(0)},${y(0)}L${cx(daysInMonth - 1)},${y(budget)}`" class="pace" />
          <text v-if="budget" :x="cx(daysInMonth - 1)" :y="y(budget) - 6" text-anchor="end" class="pace-lbl">budget {{ baht(budget) }}</text>
          <path :d="runPath" class="run" />
          <circle v-if="hover !== null && running[hover] !== undefined" :cx="cx(hover)" :cy="y(running[hover]!)" r="5" class="dot" />
        </template>
        <line v-if="hover !== null" :x1="cx(hover)" :x2="cx(hover)" :y1="PAD_T" :y2="H - PAD_B" class="cross" />
      </svg>

      <div v-if="hover !== null && days[hover]" class="tip" :style="tipStyle">
        <strong>{{ long(days[hover]!.day) }}</strong>
        <span>{{ baht(val(days[hover]!)) }} that day<template v-if="mode === 'total'"> · {{ baht(running[hover] ?? 0) }} so far</template></span>
        <span v-for="c in topCats(days[hover]!.day)" :key="c.name" class="dim">{{ c.name }} {{ baht(c.amount) }}</span>
      </div>
    </div>

    <div class="foot">
      <span>Average <strong>{{ baht(avg) }}</strong> a day</span>
      <span v-if="bigCount" class="bigtxt"><i class="sw" /> {{ bigCount }} day{{ bigCount === 1 ? "" : "s" }} at {{ baht(bigDay) }} or more</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

const props = defineProps<{
  daily: { day: string; everyday: number; all: number }[];
  expenses: { spent_on: string; amount: number; category: string; currency: string; kind?: "in" | "out" }[];
  outsideBudget: readonly string[];
  budget: number | null;
  bigDay: number;
  month: string; // YYYY-MM
  today: string;
}>();

const mode = ref<"daily" | "total">("daily");
const includeAll = ref(false);
const PAD_L = 46, PAD_R = 10, PAD_T = 14, PAD_B = 20, H = 220;
const wrap = ref<HTMLElement | null>(null);
const width = ref(0);
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = e!.contentRect.width));
  if (wrap.value) ro.observe(wrap.value);
});
onBeforeUnmount(() => ro?.disconnect());
const W = computed(() => Math.max(280, width.value));

const daysInMonth = computed(() => {
  const [y0, m0] = props.month.split("-").map(Number);
  return new Date(Date.UTC(y0!, m0!, 0)).getUTCDate();
});
// Every day of the month (future days are empty), so the chart keeps its width.
const days = computed(() => {
  const byDay = new Map(props.daily.map((d) => [d.day, d]));
  return Array.from({ length: daysInMonth.value }, (_, i) => {
    const day = `${props.month}-${String(i + 1).padStart(2, "0")}`;
    return byDay.get(day) ?? { day, everyday: 0, all: 0 };
  });
});
const val = (d: { everyday: number; all: number }) => (includeAll.value ? d.all : d.everyday);
const running = computed(() => {
  let s = 0;
  return days.value.map((d) => (d.day > props.today ? undefined : (s += val(d))));
});
const budget = computed(() => props.budget);
const perDay = computed(() => (props.budget ? Math.round(props.budget / daysInMonth.value) : null));

const step = computed(() => (W.value - PAD_L - PAD_R) / daysInMonth.value);
const bw = computed(() => Math.max(3, Math.min(18, step.value * 0.62)));
const cx = (i: number) => PAD_L + step.value * (i + 0.5);
const maxV = computed(() => {
  const vals = mode.value === "daily" ? days.value.map(val) : running.value.map((v) => v ?? 0);
  const extra = mode.value === "daily" ? (perDay.value ?? 0) : (budget.value ?? 0);
  return Math.max(100, ...vals, extra) * 1.08;
});
const y = (v: number) => PAD_T + (1 - v / maxV.value) * (H - PAD_T - PAD_B);
const ticks = computed(() => {
  const raw = maxV.value / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const s = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw;
  const out = [];
  for (let t = 0; t <= maxV.value; t += s) out.push(Math.round(t));
  return out;
});
const labelEvery = computed(() => (step.value < 14 ? 5 : step.value < 22 ? 2 : 1));
const labelAt = (i: number) => i === 0 || (i + 1) % labelEvery.value === 0;

const runPath = computed(() =>
  running.value.map((v, i) => (v === undefined ? "" : `${i ? "L" : "M"}${cx(i).toFixed(1)},${y(v).toFixed(1)}`)).join(""),
);
function barPath(x0: number, y0: number, w: number, h: number) {
  if (h <= 0.5) return "";
  const r = Math.min(4, h, w / 2);
  return `M${x0},${y0 + h}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + w - r}Q${x0 + w},${y0} ${x0 + w},${y0 + r}V${y0 + h}Z`;
}

// Days that count toward the average: before today, plus today once something is logged
// (same rule as the overview, so both show the same a-day number).
const past = computed(() => days.value.filter((d) => d.day < props.today || (d.day === props.today && val(d) > 0)));
const avg = computed(() => (past.value.length ? Math.round(past.value.reduce((s, d) => s + val(d), 0) / past.value.length) : 0));
const bigCount = computed(() => past.value.filter((d) => val(d) >= props.bigDay).length);
function topCats(day: string) {
  const m = new Map<string, number>();
  for (const e of props.expenses)
    if (e.spent_on === day && e.kind !== "in" && e.currency === "THB" && (includeAll.value || !props.outsideBudget.includes(e.category)))
      m.set(e.category, (m.get(e.category) ?? 0) + e.amount);
  return [...m.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount).slice(0, 3);
}

const baht = (n: number) => "฿" + Math.round(n).toLocaleString("en-US");
const short = (n: number) => (n >= 1000 ? (n / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "k" : String(n));
const long = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

const hover = ref<number | null>(null);
function move(e: PointerEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const i = Math.floor((e.clientX - box.left - PAD_L) / step.value);
  hover.value = i >= 0 && i < days.value.length && days.value[i]!.day <= props.today ? i : null;
}
const tipStyle = computed(() => {
  if (hover.value === null) return {};
  const d = days.value[hover.value]!;
  const top = mode.value === "daily" ? y(val(d)) : y(running.value[hover.value] ?? 0);
  const half = 90;
  return { left: `${Math.max(half, Math.min(W.value - half, cx(hover.value)))}px`, top: `${Math.max(56, top) - 10}px` };
});
</script>

<style scoped>
.wrap { width: 100%; }
.bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.seg { display: inline-flex; border: 1px solid #d9d9d5; border-radius: 99px; padding: 2px; background: #fff; }
.seg button { border: 0; background: transparent; padding: 6px 12px; border-radius: 99px; font-size: 12px; color: #6f6f6f; cursor: pointer; }
.seg button.on { background: #111; color: #fff; }
.incl { font-size: 12px; color: #6f6f6f; display: flex; align-items: center; gap: 6px; }
.plot { position: relative; touch-action: pan-y; }
svg { display: block; overflow: visible; }
.gridline { stroke: #ececE8; }
.lbl { font-size: 10px; fill: #8a8a8a; }
.b { fill: #111; }
.b.big { fill: #ff7a2f; }
.b.on { opacity: 0.75; }
.pace { stroke: #8a8a8a; stroke-width: 1.5; stroke-dasharray: 5 4; fill: none; }
.pace-lbl { font-size: 10px; fill: #6f6f6f; }
.run { fill: none; stroke: #111; stroke-width: 2; stroke-linejoin: round; }
.dot { fill: #111; stroke: #fff; stroke-width: 2; }
.cross { stroke: #b3b3af; stroke-dasharray: 3 3; }
.tip { position: absolute; transform: translate(-50%, -100%); pointer-events: none; z-index: 5; width: max-content;
  display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; background: #111; color: #fff; font-size: 12px; line-height: 1.4; }
.dim { color: #c9c9c5; }
.foot { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 8px; font-size: 12px; color: #6f6f6f; }
.bigtxt { display: inline-flex; align-items: center; gap: 6px; }
.sw { width: 10px; height: 10px; border-radius: 2px; background: #ff7a2f; display: inline-block; }
</style>
