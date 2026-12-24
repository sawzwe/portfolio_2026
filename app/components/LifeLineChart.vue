<!-- components/LifeLineChart.vue — one measurement over time (weight, waist, ...).
     Line + dots, x spaced by real dates. Hover (or tap) for the value on a day.
     Pick a range: 1M, 3M, 6M, 1Y, All. -->
<template>
  <div ref="wrap" class="wrap">
    <div class="ranges" role="tablist" aria-label="Range">
      <button v-for="r in RANGES" :key="r.key" type="button" role="tab" :aria-selected="range === r.key"
        :class="{ on: range === r.key }" @click="range = r.key">{{ r.key }}</button>
    </div>

    <p v-if="!pts.length" class="empty">No {{ label.toLowerCase() }} logged {{ range === "All" ? "yet" : "in this range" }}.</p>

    <div v-else class="plot" @pointermove="move" @pointerdown="move" @pointerleave="(e) => e.pointerType === 'mouse' && (hover = null)">
      <svg :width="W" :height="H" role="img" :aria-label="`${label} over time`">
        <g v-for="t in ticks" :key="t">
          <line :x1="PAD_L" :x2="W - PAD_R" :y1="y(t)" :y2="y(t)" class="gridline" />
          <text :x="PAD_L - 8" :y="y(t) + 3" text-anchor="end" class="lbl">{{ fmt(t) }}</text>
        </g>
        <text v-for="d in xLabels" :key="d" :x="x(d)" :y="H - 4" text-anchor="middle" class="lbl">{{ short(d) }}</text>
        <path :d="linePath" class="line" />
        <line v-if="hover" :x1="x(hover.day)" :x2="x(hover.day)" :y1="PAD_T" :y2="H - PAD_B" class="cross" />
        <circle v-for="p in pts" :key="p.day" :cx="x(p.day)" :cy="y(p.value)" :r="hover?.day === p.day ? 6 : 4"
          :class="['dot', { on: hover?.day === p.day }]" />
      </svg>
      <div v-if="hover" class="tip" :style="tipStyle">
        <strong>{{ fmt(hover.value) }} {{ unit }}</strong>
        <span>{{ long(hover.day) }}</span>
        <span v-if="hover.diff !== null" class="dim">{{ hover.diff > 0 ? "+" : "" }}{{ fmt(hover.diff) }} {{ unit }} vs previous</span>
      </div>
    </div>

    <div v-if="pts.length > 1" class="foot">
      <span>{{ fmt(pts[0]!.value) }} → <strong>{{ fmt(pts[pts.length - 1]!.value) }} {{ unit }}</strong></span>
      <span :class="change > 0 ? 'up' : change < 0 ? 'down' : ''">
        {{ change > 0 ? "+" : "" }}{{ fmt(change) }} {{ unit }} {{ range === "All" ? "since you started" : "in this range" }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

const props = defineProps<{ points: { day: string; value: number }[]; label: string; unit: string; today: string }>();

const RANGES = [{ key: "1M", days: 31 }, { key: "3M", days: 92 }, { key: "6M", days: 183 }, { key: "1Y", days: 366 }, { key: "All", days: 0 }] as const;
const range = ref<(typeof RANGES)[number]["key"]>("3M");

const PAD_L = 44, PAD_R = 12, PAD_T = 12, PAD_B = 22, H = 220;
const wrap = ref<HTMLElement | null>(null);
const width = ref(0);
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = e!.contentRect.width));
  if (wrap.value) ro.observe(wrap.value);
});
onBeforeUnmount(() => ro?.disconnect());
const W = computed(() => Math.max(260, width.value));

const toT = (d: string) => Date.parse(d + "T00:00:00Z");
const addDays = (d: string, n: number) => new Date(toT(d) + n * 864e5).toISOString().slice(0, 10);

const pts = computed(() => {
  const r = RANGES.find((x) => x.key === range.value)!;
  const from = r.days ? addDays(props.today, -r.days) : "";
  return props.points.filter((p) => p.day >= from).sort((a, b) => (a.day < b.day ? -1 : 1));
});

// x domain: the range (or first point → today for "All"); a single point sits in the middle.
const domain = computed(() => {
  const r = RANGES.find((x) => x.key === range.value)!;
  const start = r.days ? addDays(props.today, -r.days) : pts.value[0]?.day ?? props.today;
  let a = toT(start), b = toT(props.today);
  if (a === b) { a -= 3 * 864e5; b += 3 * 864e5; }
  return [a, b] as const;
});
const x = (d: string) => PAD_L + ((toT(d) - domain.value[0]) / (domain.value[1] - domain.value[0])) * (W.value - PAD_L - PAD_R);

// y: padded nice range
const yr = computed(() => {
  const v = pts.value.map((p) => p.value);
  let lo = Math.min(...v), hi = Math.max(...v);
  const pad = Math.max((hi - lo) * 0.15, Math.abs(hi) * 0.01, 0.5);
  lo -= pad; hi += pad;
  return [lo, hi] as const;
});
const y = (v: number) => PAD_T + (1 - (v - yr.value[0]) / (yr.value[1] - yr.value[0])) * (H - PAD_T - PAD_B);
const ticks = computed(() => {
  const [lo, hi] = yr.value;
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(Math.round(t * 100) / 100);
  return out;
});
const xLabels = computed(() => {
  const n = Math.max(2, Math.min(6, Math.floor(W.value / 110)));
  const [a, b] = domain.value;
  return Array.from({ length: n }, (_, i) => new Date(a + ((b - a) * i) / (n - 1)).toISOString().slice(0, 10)).slice(0, n);
});

const linePath = computed(() => pts.value.map((p, i) => `${i ? "L" : "M"}${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join(""));
const change = computed(() => (pts.value.length > 1 ? Math.round((pts.value[pts.value.length - 1]!.value - pts.value[0]!.value) * 100) / 100 : 0));

const fmt = (v: number) => (Math.round(v * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const long = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const hover = ref<{ day: string; value: number; diff: number | null } | null>(null);
function move(e: PointerEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const px = e.clientX - box.left;
  let best = -1, bestD = Infinity;
  pts.value.forEach((p, i) => { const d = Math.abs(x(p.day) - px); if (d < bestD) { bestD = d; best = i; } });
  if (best < 0) return;
  const p = pts.value[best]!, prev = pts.value[best - 1];
  hover.value = { ...p, diff: prev ? Math.round((p.value - prev.value) * 100) / 100 : null };
}
const tipStyle = computed(() => {
  if (!hover.value) return {};
  const half = 90;
  return { left: `${Math.max(half, Math.min(W.value - half, x(hover.value.day)))}px`, top: `${y(hover.value.value) - 12}px` };
});
</script>

<style scoped>
.wrap { width: 100%; }
.ranges { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--lf-edge); border-radius: 99px; margin-bottom: 12px; background: #fff; }
.ranges button { border: 0; background: transparent; padding: 5px 11px; border-radius: 99px; font-size: 12px; color: var(--lf-sec); cursor: pointer; }
.ranges button.on { background: var(--lf-tint); color: #fff; }
.plot { position: relative; touch-action: pan-y; }
svg { display: block; overflow: visible; }
.gridline { stroke: var(--lf-line); }
.lbl { font-size: 10px; fill: var(--lf-sec); }
.line { fill: none; stroke: var(--lf-tint); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.dot { fill: var(--lf-tint); stroke: #fff; stroke-width: 2; }
.dot.on { fill: var(--lf-ink); }
.cross { stroke: var(--lf-sec); stroke-dasharray: 3 3; }
.tip { position: absolute; transform: translate(-50%, -100%); pointer-events: none; z-index: 5; width: max-content;
  display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; background: var(--lf-ink); color: #fff; font-size: 12px; line-height: 1.4; }
.dim { color: rgba(255, 255, 255, 0.75); }
.empty { font-size: 13px; color: var(--lf-sec); padding: 30px 0; text-align: center; }
.foot { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 8px; font-size: 12px; color: var(--lf-sec); }
.up { color: var(--lf-ink); font-weight: 600; }
.down { color: var(--lf-ink); font-weight: 600; }
</style>
