<!-- components/AdminApplicationsDashboard.vue
     Summary tiles + "applications over time" bar chart + status breakdown.
     Pure SVG/HTML, no chart library. Data comes from the parent (job_applications rows). -->
<template>
  <div class="dash" style="margin-bottom: 36px">
    <!-- Stat tiles -->
    <div class="tiles">
      <div v-for="t in tiles" :key="t.label" class="tile">
        <div class="tile-value">{{ t.value }}</div>
        <div class="tile-label">{{ t.label }}</div>
        <div v-if="t.sub" class="tile-sub">{{ t.sub }}</div>
      </div>
    </div>

    <div class="panels">
      <!-- Applications over time -->
      <section class="panel">
        <div class="panel-head">
          <h3>Applications sent</h3>
          <div class="seg" role="tablist" aria-label="Group by">
            <button
              v-for="g in grains"
              :key="g.value"
              type="button"
              role="tab"
              :aria-selected="grain === g.value"
              :class="{ on: grain === g.value }"
              @click="grain = g.value"
            >
              {{ g.label }}
            </button>
          </div>
        </div>

        <p v-if="!buckets.length" class="empty">No dated applications yet.</p>
        <div v-else ref="box" class="chart" @mouseleave="hover = null">
          <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="chartLabel">
            <!-- gridlines + y ticks -->
            <g v-for="t in yTicks" :key="'g' + t">
              <line :x1="PAD_L" :x2="W - PAD_R" :y1="y(t)" :y2="y(t)" class="grid" />
              <text :x="PAD_L - 8" :y="y(t) + 4" class="axis" text-anchor="end">{{ t }}</text>
            </g>
            <!-- bars (rounded top, square base anchored to the baseline) -->
            <g>
              <path
                v-for="(b, i) in buckets"
                :key="b.key"
                :d="barPath(i, b.count)"
                class="bar"
                :class="{ dim: hover !== null && hover !== i }"
              />
              <!-- bigger invisible hit targets -->
              <rect
                v-for="(b, i) in buckets"
                :key="'hit' + b.key"
                :x="PAD_L + i * step"
                :y="PAD_T"
                :width="step"
                :height="plotH"
                fill="transparent"
                @mouseenter="hover = i"
                @focus="hover = i"
                tabindex="0"
              />
            </g>
            <!-- x labels: first, last and evenly spaced in between -->
            <text
              v-for="i in xLabelIdx"
              :key="'x' + i"
              :x="PAD_L + i * step + step / 2"
              :y="H - 6"
              class="axis"
              text-anchor="middle"
            >
              {{ buckets[i]!.short }}
            </text>
            <line :x1="PAD_L" :x2="W - PAD_R" :y1="y(0)" :y2="y(0)" class="baseline" />
          </svg>
          <div
            v-if="hover !== null"
            class="tip"
            :style="tipStyle"
          >
            <strong>{{ buckets[hover]!.count }}</strong>
            {{ buckets[hover]!.count === 1 ? "application" : "applications" }}
            <span>{{ buckets[hover]!.long }}</span>
          </div>
        </div>
        <p class="foot">
          By date applied.
          <template v-if="undated">{{ undated }} without a known apply date {{ undated === 1 ? "is" : "are" }} left out.</template>
          Busiest {{ grainNoun }}: <strong>{{ peak.long }}</strong> ({{ peak.count }}).
        </p>
      </section>

      <!-- Status breakdown -->
      <section class="panel">
        <div class="panel-head"><h3>Where they stand</h3></div>
        <div class="rows">
          <div v-for="s in statusRows" :key="s.key" class="row" :title="`${s.label}: ${s.count}`">
            <span class="row-label">{{ s.label }}</span>
            <span class="track"><span class="fill" :style="{ width: `${(s.count / maxStatus) * 100}%` }" /></span>
            <span class="row-num">{{ s.count }}</span>
          </div>
        </div>
        <div class="rows" style="margin-top: 22px">
          <div v-for="s in inboxRows" :key="s.key" class="row" :title="`${s.label}: ${s.count}`">
            <span class="row-label mono">{{ s.label }}</span>
            <span class="track"><span class="fill light" :style="{ width: `${(s.count / maxInbox) * 100}%` }" /></span>
            <span class="row-num">{{ s.count }}</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from "vue";

interface Row {
  status: string;
  applied_at: string | null;
  inbox_email: string;
}
const props = defineProps<{ rows: Row[] }>();

type Grain = "day" | "week" | "month";
const grains: { value: Grain; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];
const grain = ref<Grain>("week");
const hover = ref<number | null>(null);

// ---------- tiles ----------
const count = (s: string) => props.rows.filter((r) => r.status === s).length;
const tiles = computed(() => {
  const total = props.rows.length;
  const inProgress = count("screening") + count("interview") + count("offer");
  const replied = inProgress + count("rejected");
  const last30 = props.rows.filter((r) => r.applied_at && daysAgo(r.applied_at) <= 30).length;
  return [
    { label: "Applications", value: total, sub: `${last30} in the last 30 days` },
    { label: "Waiting", value: count("applied") },
    { label: "In progress", value: inProgress, sub: "Screening, interview or offer" },
    { label: "Rejected", value: count("rejected") },
    { label: "No response", value: count("no_response") },
    { label: "Reply rate", value: total ? `${Math.round((replied / total) * 100)}%` : "–", sub: "Any reply, good or bad" },
  ];
});

// ---------- time buckets ----------
const MS_DAY = 86_400_000;
const parse = (iso: string) => new Date(iso + "T00:00:00");
const daysAgo = (iso: string) => Math.floor((Date.now() - parse(iso).getTime()) / MS_DAY);
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const startOf = (d: Date, g: Grain) => {
  const x = new Date(d);
  if (g === "week") x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  if (g === "month") x.setDate(1);
  return x;
};
const next = (d: Date, g: Grain) => {
  const x = new Date(d);
  if (g === "day") x.setDate(x.getDate() + 1);
  if (g === "week") x.setDate(x.getDate() + 7);
  if (g === "month") x.setMonth(x.getMonth() + 1);
  return x;
};
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", o);

const dated = computed(() => props.rows.filter((r) => r.applied_at).map((r) => parse(r.applied_at!)));
const undated = computed(() => props.rows.length - dated.value.length);

const buckets = computed(() => {
  if (!dated.value.length) return [];
  const g = grain.value;
  const counts = new Map<string, number>();
  for (const d of dated.value) {
    const k = ymd(startOf(d, g));
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const first = startOf(new Date(Math.min(...dated.value.map((d) => d.getTime()))), g);
  const last = startOf(new Date(Math.max(Date.now(), ...dated.value.map((d) => d.getTime()))), g);
  const out: { key: string; count: number; short: string; long: string }[] = [];
  for (let d = first; d <= last; d = next(d, g)) {
    const k = ymd(d);
    const end = new Date(next(d, g).getTime() - MS_DAY);
    out.push({
      key: k,
      count: counts.get(k) ?? 0,
      short: g === "month" ? fmt(d, { month: "short", year: "2-digit" }) : fmt(d, { day: "numeric", month: "short" }),
      long:
        g === "day"
          ? fmt(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
          : g === "week"
            ? `Week of ${fmt(d, { day: "numeric", month: "short" })} – ${fmt(end, { day: "numeric", month: "short", year: "numeric" })}`
            : fmt(d, { month: "long", year: "numeric" }),
    });
  }
  return out;
});

const grainNoun = computed(() => grain.value);
const peak = computed(() => buckets.value.reduce((a, b) => (b.count > a.count ? b : a), { count: 0, long: "–" } as { count: number; long: string }));
const tipStyle = computed(() => {
  if (hover.value === null) return {};
  const cx = PAD_L + hover.value * step.value + step.value / 2;
  const frac = cx / W.value;
  const shift = frac < 0.2 ? "0%" : frac > 0.8 ? "-100%" : "-50%";
  return { left: `${cx}px`, transform: `translateX(${shift})` };
});
const chartLabel = computed(
  () => `Bar chart of applications per ${grain.value}. Busiest ${grain.value}: ${peak.value.long}, ${peak.value.count}.`,
);

// ---------- chart geometry ----------
// Width follows the container so text never stretches (mobile included).
const box = ref<HTMLElement | null>(null);
const width = ref(320);
let ro: ResizeObserver | null = null;
function observe() {
  ro?.disconnect();
  if (!box.value) return;
  ro = new ResizeObserver(([e]) => (width.value = Math.max(260, Math.round(e!.contentRect.width))));
  ro.observe(box.value);
}
onMounted(observe);
watch(() => buckets.value.length > 0, () => nextTick(observe));
onBeforeUnmount(() => ro?.disconnect());
const H = 240, PAD_L = 30, PAD_R = 4, PAD_T = 44, PAD_B = 26;
const W = computed(() => width.value);
const plotH = H - PAD_T - PAD_B;
const step = computed(() => (W.value - PAD_L - PAD_R) / Math.max(1, buckets.value.length));
const yMax = computed(() => {
  const m = Math.max(1, ...buckets.value.map((b) => b.count));
  const nice = m <= 5 ? m : Math.ceil(m / 5) * 5;
  return nice;
});
const yTicks = computed(() => {
  const m = yMax.value;
  const n = m <= 5 ? m : 5;
  return Array.from({ length: n + 1 }, (_, i) => Math.round((m / n) * i));
});
const y = (v: number) => PAD_T + plotH - (v / yMax.value) * plotH;
function barPath(i: number, v: number) {
  if (!v) return "";
  const gap = Math.min(2, step.value * 0.2);
  const bw = Math.max(1, Math.min(28, step.value - gap * 2));
  const x = PAD_L + i * step.value + (step.value - bw) / 2;
  const top = y(v), base = y(0);
  const r = Math.min(4, bw / 2, base - top);
  return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${base} Z`;
}
const xLabelIdx = computed(() => {
  const n = buckets.value.length;
  if (n <= 1) return n ? [0] : [];
  const want = Math.min(n, Math.max(2, Math.floor(W.value / 90)));
  const idx = new Set<number>();
  for (let k = 0; k < want; k++) idx.add(Math.round((k * (n - 1)) / (want - 1)));
  return [...idx];
});

// ---------- breakdowns ----------
const STATUS = [
  ["applied", "Waiting"],
  ["screening", "Screening / test"],
  ["interview", "Interview"],
  ["offer", "Offer"],
  ["rejected", "Rejected"],
  ["no_response", "No response"],
  ["withdrawn", "Withdrawn"],
] as const;
const statusRows = computed(() =>
  STATUS.map(([key, label]) => ({ key, label, count: count(key) })).filter((s) => s.count > 0),
);
const maxStatus = computed(() => Math.max(1, ...statusRows.value.map((s) => s.count)));
const inboxRows = computed(() => {
  const m = new Map<string, number>();
  for (const r of props.rows) m.set(r.inbox_email || "(unknown)", (m.get(r.inbox_email || "(unknown)") ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ key: label, label, count }));
});
const maxInbox = computed(() => Math.max(1, ...inboxRows.value.map((s) => s.count)));
</script>

<style scoped>
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
  margin-bottom: 20px;
}
.tile {
  border: 1px solid #e4e4e0;
  border-radius: 10px;
  padding: 16px 16px 14px;
  background: #fff;
}
.tile-value { font-size: 30px; font-weight: 700; letter-spacing: -0.02em; line-height: 1; color: #111; }
.tile-label { margin-top: 8px; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #6f6f6f; }
.tile-sub { margin-top: 4px; font-size: 12px; color: #a8a8a8; }

.panels { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 12px; }
@media (max-width: 900px) { .panels { grid-template-columns: 1fr; } }
.panel { min-width: 0; border: 1px solid #e4e4e0; border-radius: 10px; padding: 18px 18px 14px; background: #fff; }
.panel-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.panel h3 { margin: 0; font-size: 14px; font-weight: 700; color: #111; }

.seg { display: inline-flex; border: 1px solid #d9d9d5; border-radius: 99px; padding: 2px; }
.seg button { border: 0; background: transparent; padding: 5px 12px; border-radius: 99px; font-size: 12px; color: #6f6f6f; cursor: pointer; }
.seg button.on { background: #111; color: #fff; }

.chart { position: relative; width: 100%; min-width: 0; }
.chart svg { display: block; width: 100%; height: 240px; overflow: visible; }
.grid { stroke: #efefeb; stroke-width: 1; }
.baseline { stroke: #c4c4c0; stroke-width: 1; }
.axis { font-size: 11px; fill: #8a8a8a; }
.bar { fill: #111; transition: opacity 0.12s; }
.bar.dim { opacity: 0.35; }
.tip {
  position: absolute; top: 0;
  background: #111; color: #fff; font-size: 12px; padding: 7px 10px; border-radius: 6px;
  white-space: nowrap; pointer-events: none;
}
.tip span { display: block; color: #b3b3af; margin-top: 2px; }
.foot { margin: 10px 0 0; font-size: 12px; color: #8a8a8a; }
.empty { font-size: 13px; color: #8a8a8a; }

.rows { display: grid; gap: 10px; }
.row { display: grid; grid-template-columns: 112px 1fr 28px; align-items: center; gap: 10px; font-size: 13px; }
.row-label { color: #3c3c3a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-label.mono { font-size: 12px; }
.row-num { text-align: right; font-weight: 700; color: #111; }
.track { height: 8px; background: #f0f0ec; border-radius: 4px; overflow: hidden; }
.fill { display: block; height: 100%; background: #111; border-radius: 4px; }
.fill.light { background: #6f6f6f; }
</style>
