<!-- components/LifeTrend.vue — share of habits done each week, as bars.
     A week's bar = habit-days done ÷ habit-days so far that week.
     Fits as many weeks as the width allows; hover or tap a bar for the numbers. -->
<template>
  <div ref="wrap" class="wrap" @pointerleave="(e) => e.pointerType === 'mouse' && (hover = null)">
    <svg v-if="bars.length" :width="W" :height="H" class="chart" role="img" :aria-label="`Share of habits done per week, last ${bars.length} weeks`">
      <!-- grid + y labels -->
      <g v-for="g in [0, 50, 100]" :key="g">
        <line :x1="PAD_L" :x2="W" :y1="y(g)" :y2="y(g)" class="gridline" />
        <text :x="PAD_L - 6" :y="y(g) + 3" text-anchor="end" class="lbl">{{ g }}%</text>
      </g>
      <g v-for="(b, i) in bars" :key="b.start">
        <!-- bigger invisible hit area -->
        <rect :x="x(i) - GAP / 2" :y="PAD_T" :width="BW + GAP" :height="plotH" fill="transparent" class="hit"
          @pointerenter="(e) => e.pointerType === 'mouse' && (hover = i)" @click="hover = i" />
        <path :d="barPath(x(i), y(b.pct), BW, y(0) - y(b.pct))" :class="['bar', { partial: b.partial, on: hover === i }]" />
        <text v-if="labelAt(i)" :x="x(i) + BW / 2" :y="H - 4" text-anchor="middle" class="lbl">{{ short(b.start) }}</text>
      </g>
    </svg>
    <div v-if="hover !== null && bars[hover]" class="tip" :style="tipStyle">
      <strong>Week of {{ short(bars[hover]!.start) }}</strong>
      <span>{{ bars[hover]!.pct }}% done · {{ bars[hover]!.done }} of {{ bars[hover]!.possible }}</span>
      <span v-if="bars[hover]!.partial" class="dim">This week so far</span>
    </div>
    <div class="foot">
      <span>Average <strong>{{ avg }}%</strong> over {{ bars.length }} weeks</span>
      <span v-if="change !== null" :class="change >= 0 ? 'up' : 'down'">
        {{ change >= 0 ? "+" : "" }}{{ change }} pts vs the 4 weeks before
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

interface HabitDays { target_per_day: number; days: { day: string; count: number }[] }
const props = defineProps<{ habits: HabitDays[]; today: string }>();

const PAD_L = 34, PAD_T = 10, PAD_B = 20, H = 150, BW = 16, GAP = 8;
const plotH = H - PAD_T - PAD_B;
const wrap = ref<HTMLElement | null>(null);
const width = ref(0);
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = e!.contentRect.width));
  if (wrap.value) ro.observe(wrap.value);
});
onBeforeUnmount(() => ro?.disconnect());

const weeks = computed(() => (width.value ? Math.max(4, Math.min(26, Math.floor((width.value - PAD_L) / (BW + GAP)))) : 0));
const W = computed(() => width.value || 300);
const step = computed(() => (W.value - PAD_L) / Math.max(1, weeks.value));
const x = (i: number) => PAD_L + i * step.value + (step.value - BW) / 2;
const y = (pct: number) => PAD_T + plotH * (1 - pct / 100);

const addDays = (d: string, n: number) => {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

const bars = computed(() => {
  if (!weeks.value || !props.today || !props.habits.length) return [];
  const dow = (new Date(props.today + "T00:00:00Z").getUTCDay() + 6) % 7;
  const thisMonday = addDays(props.today, -dow);
  const maps = props.habits.map((h) => ({ t: h.target_per_day, m: new Map(h.days.map((d) => [d.day, d.count])) }));
  const out = [];
  for (let w = weeks.value - 1; w >= 0; w--) {
    const start = addDays(thisMonday, -7 * w);
    let done = 0, possible = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      if (d > props.today) break;
      for (const h of maps) {
        possible++;
        if ((h.m.get(d) ?? 0) >= h.t) done++;
      }
    }
    out.push({ start, done, possible, pct: possible ? Math.round((100 * done) / possible) : 0, partial: w === 0 });
  }
  return out;
});

const avg = computed(() => (bars.value.length ? Math.round(bars.value.reduce((s, b) => s + b.pct, 0) / bars.value.length) : 0));
const change = computed(() => {
  const b = bars.value;
  if (b.length < 8) return null;
  const mean = (a: typeof b) => a.reduce((s, x) => s + x.pct, 0) / a.length;
  return Math.round(mean(b.slice(-4)) - mean(b.slice(-8, -4)));
});

const labelEvery = computed(() => Math.max(1, Math.ceil(bars.value.length / 6)));
const labelAt = (i: number) => (bars.value.length - 1 - i) % labelEvery.value === 0;
const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

// Bar with rounded top corners only, sitting on the baseline.
function barPath(x0: number, y0: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  return `M${x0},${y0 + h}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + w - r}Q${x0 + w},${y0} ${x0 + w},${y0 + r}V${y0 + h}Z`;
}

const hover = ref<number | null>(null);
const tipStyle = computed(() => {
  if (hover.value === null || !bars.value[hover.value]) return {};
  const half = 95;
  const cx = Math.max(half, Math.min(W.value - half, x(hover.value) + BW / 2));
  return { left: `${cx}px`, top: `${y(bars.value[hover.value]!.pct) - 8}px` };
});
</script>

<style scoped>
.wrap { position: relative; width: 100%; }
.chart { display: block; overflow: visible; }
.gridline { stroke: #ececE8; stroke-width: 1; }
.lbl { font-size: 10px; fill: #8a8a8a; }
.bar { fill: #111; }
.bar.partial { fill: #9a9a96; }
.bar.on { fill: #3c3c3a; }
.hit { cursor: pointer; }
.tip { position: absolute; transform: translate(-50%, -100%); pointer-events: none; z-index: 5; width: max-content;
  display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; background: #111; color: #fff; font-size: 12px; line-height: 1.4; }
.dim { color: #c9c9c5; }
.foot { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 10px; font-size: 12px; color: #6f6f6f; }
.up { color: #1a7f37; font-weight: 600; }
.down { color: #b00020; font-weight: 600; }
</style>
