<!-- components/LifeSpendChart.vue — spending per day, one bar a day, with the budget per day as a dashed line. Days over it are dark.
     The line on top names a day and its total: today, unless another day is hovered or picked.
     Mouse: hover shows, click picks. Touch: tap picks, tap again clears, slide sideways to look along the days.
     Keyboard: arrows move, Enter picks, Escape clears.
     The scale is a true one. A day far bigger than the rest is cut short, marked with a break and its amount,
     so one big bill doesn't flatten the month. -->
<template>
  <div>
    <div class="head" aria-live="polite">
      <span class="day">{{ head.label }}</span>
      <button v-if="selected" type="button" class="clear" aria-label="Clear the picked day" @click="emit('pick', '')"><UiIcon name="x" :size="16" /></button>
      <span v-if="head.count" class="count">{{ head.count }} {{ head.count === 1 ? "entry" : "entries" }}</span>
      <strong>{{ head.amount }}</strong>
    </div>

    <div ref="plot" class="plot" tabindex="0" role="slider" aria-label="Spending per day" aria-valuemin="1" :aria-valuemax="last + 1"
      :aria-valuenow="shown + 1" :aria-valuetext="`${head.label}, ${head.amount}`"
      @click="click" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="leave" @pointerleave="leave" @keydown="key" @blur="cursor = -1">
      <svg :width="W" :height="H" aria-hidden="true">
        <line x1="0" :x2="W" :y1="BASE" :y2="BASE" class="base" />
        <rect v-if="lit >= 0" :x="step * lit" y="0" :width="step" :height="BASE" class="col" />
        <template v-for="(d, i) in daily" :key="d.day">
          <path v-if="d.amount > 0" :d="bar(i)" class="bar" :class="{ over: perDay && d.amount > perDay }" />
          <path v-if="d.amount > top" :d="`M${cx(i) - bw / 2 - 2},${BREAK + 3}l${bw + 4},-5`" class="break" />
        </template>
        <template v-if="perDay">
          <line x1="0" :x2="W" :y1="y(perDay)" :y2="y(perDay)" class="budget" />
          <text :x="labelEnd" :y="y(perDay) - 6" text-anchor="end" class="lbl halo">Budget {{ baht(perDay) }}</text>
        </template>
        <text v-for="i in capped" :key="'c' + i" :x="Math.max(20, Math.min(W - 20, cx(i)))" y="10" text-anchor="middle" class="lbl halo">{{ baht(daily[i]!.amount) }}</text>
        <text v-for="n in TICKS.filter((n) => n <= daily.length)" :key="n" :x="Math.max(3, cx(n - 1))" :y="H - 3" text-anchor="middle" class="lbl">{{ n }}</text>
      </svg>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { baht, dayLabel, filterEntries, NO_FILTER, type Entry } from "#shared/spending";

const props = defineProps<{ daily: { day: string; amount: number }[]; entries: Entry[]; month: string; today: string; budget: number | null; selected: string }>();
const emit = defineEmits<{ (e: "pick", day: string): void }>();

// ---------- size ----------
const H = 164, TOP = 16, BASE = H - 20, BREAK = TOP + 11, TICKS = [1, 10, 20, 30];
const plot = ref<HTMLElement | null>(null);
const W = ref(322);
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (W.value = Math.max(200, Math.floor(e!.contentRect.width))));
  if (plot.value) ro.observe(plot.value);
});
onBeforeUnmount(() => ro?.disconnect());
const step = computed(() => W.value / props.daily.length);
const bw = computed(() => Math.max(4, Math.min(16, step.value * 0.64)));
const cx = (i: number) => step.value * (i + 0.5);

// ---------- scale ----------
const perDay = computed(() => (props.budget ? props.budget / props.daily.length : 0));
/** The top of the scale. Normally the biggest day; if that is far above a usual big day, the scale stops at 2.5 usual big days. */
const top = computed(() => {
  const spent = props.daily.map((d) => d.amount).filter((n) => n > 0).sort((a, b) => a - b);
  const max = Math.max(1, spent.at(-1) ?? 0, perDay.value * 1.25);
  const usual = spent[Math.floor((spent.length - 1) * 0.8)] ?? 0;
  const limit = Math.max(usual * 2.5, perDay.value * 2);
  return spent.length >= 5 && max > limit * 1.3 ? limit : max;
});
const capped = computed(() => {
  const all = props.daily.map((_, i) => i).filter((i) => props.daily[i]!.amount > top.value).sort((a, b) => props.daily[b]!.amount - props.daily[a]!.amount);
  // Leave out a label that would sit on a bigger day's label.
  return all.reduce<number[]>((kept, i) => (kept.some((k) => Math.abs(cx(k) - cx(i)) < 44) ? kept : [...kept, i]), []);
});
/** Where the budget label ends: as far right as it can sit without covering a bar. */
const labelEnd = computed(() => {
  const need = Math.ceil(76 / step.value), days = props.daily;
  for (let end = days.length; end >= need; end--) if (days.slice(end - need, end).every((d) => d.amount <= perDay.value)) return step.value * end;
  return W.value;
});
const y = (v: number) => BASE - (Math.min(v, top.value) / top.value) * (BASE - TOP);
function bar(i: number) {
  const h = Math.max(3, BASE - y(props.daily[i]!.amount)), w = bw.value, x = cx(i) - w / 2, r = Math.min(3, h, w / 2);
  return `M${x},${BASE}v${r - h}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`;
}

// ---------- which day ----------
const cursor = ref(-1); // hovered, or moved to with the arrow keys
/** The last day that can be picked: today, or the end of a past month. */
const last = computed(() => {
  const i = props.daily.findIndex((d) => d.day >= props.today);
  return i < 0 ? props.daily.length - 1 : i;
});
const picked = computed(() => props.daily.findIndex((d) => d.day === props.selected));
const biggest = computed(() => props.daily.reduce((b, d, i) => (d.amount > props.daily[b]!.amount ? i : b), 0));
const isPast = computed(() => !props.today.startsWith(props.month));
const lit = computed(() => (cursor.value >= 0 ? cursor.value : picked.value));
const shown = computed(() => (lit.value >= 0 ? lit.value : isPast.value ? biggest.value : last.value));
const head = computed(() => {
  const d = props.daily[shown.value]!;
  const byDefault = lit.value < 0 && isPast.value;
  if (byDefault && !d.amount) return { label: "Each day", count: 0, amount: baht(0) };
  return {
    label: (byDefault ? "Biggest day: " : "") + dayLabel(d.day, props.today),
    count: byDefault ? 0 : filterEntries(props.entries, { ...NO_FILTER, day: d.day, group: "spending" }).length,
    amount: baht(d.amount),
  };
});

// ---------- mouse and touch ----------
/** The day under the pointer, or -1. Bars are thin on a phone, so a finger that lands on an empty day takes the bar right next to it. */
function dayAt(e: PointerEvent | MouseEvent, finger = false) {
  const i = Math.floor((e.clientX - plot.value!.getBoundingClientRect().left) / step.value);
  if (i < 0 || i > last.value) return finger && i === last.value + 1 ? last.value : -1;
  if (finger && !props.daily[i]!.amount) return [i - 1, i + 1].find((n) => n <= last.value && props.daily[n]?.amount) ?? i;
  return i;
}
const pickAt = (i: number) => emit("pick", i === picked.value ? "" : props.daily[i]!.day);

let startX = 0, sliding = false, slid = false;
function down(e: PointerEvent) {
  startX = e.clientX;
  sliding = slid = false;
}
function move(e: PointerEvent) {
  if (e.pointerType === "mouse") { cursor.value = dayAt(e); return; }
  // Up and down still scrolls the page (touch-action: pan-y); only a sideways slide reaches this.
  if (!sliding && Math.abs(e.clientX - startX) > 8) sliding = true;
  if (sliding) cursor.value = dayAt(e);
}
function up(e: PointerEvent) {
  if (!sliding || e.pointerType === "mouse") return;
  if (cursor.value >= 0) emit("pick", props.daily[cursor.value]!.day);
  cursor.value = -1;
  sliding = false;
  slid = true;
}
function leave() {
  cursor.value = -1;
  sliding = false;
}
function click(e: MouseEvent) {
  if (slid) { slid = false; return; }
  const finger = (e as PointerEvent).pointerType !== "mouse";
  const i = dayAt(e, finger);
  if (i >= 0) pickAt(i);
}

// ---------- keyboard ----------
function key(e: KeyboardEvent) {
  const by: Record<string, number> = { ArrowLeft: shown.value - 1, ArrowDown: shown.value - 1, ArrowRight: shown.value + 1, ArrowUp: shown.value + 1, Home: 0, End: last.value };
  if (e.key in by) cursor.value = Math.max(0, Math.min(last.value, by[e.key]!));
  else if (e.key === "Enter" || e.key === " ") pickAt(shown.value);
  else if (e.key === "Escape" && props.selected) emit("pick", "");
  else return;
  e.preventDefault();
}
</script>

<style scoped>
.head { display: flex; align-items: center; gap: 6px; height: 24px; margin-bottom: 8px; font-size: 15px; color: var(--lf-ink); white-space: nowrap; }
.day { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
.count { font-size: 13px; color: var(--lf-sec); }
.head strong { margin-left: auto; font-weight: 700; color: var(--lf-ink); font-variant-numeric: tabular-nums; }
.clear { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; margin: 0 -8px 0 -12px; border: 0; background: none; color: var(--lf-sec); cursor: pointer; }
.plot { touch-action: pan-y; cursor: pointer; outline: none; border-radius: 6px; -webkit-tap-highlight-color: transparent; }
.plot:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 4px; }
svg { display: block; overflow: visible; }
.base { stroke: var(--lf-line); }
.col { fill: var(--lf-bg); }
.bar { fill: var(--lf-mid); }
.bar.over { fill: var(--lf-tint); }
.break { stroke: #fff; stroke-width: 3; }
.budget { stroke: var(--lf-sec); stroke-dasharray: 5 4; }
.lbl { font-size: 11px; fill: var(--lf-sec); }
.halo { paint-order: stroke; stroke: #fff; stroke-width: 4px; stroke-linejoin: round; }
</style>
