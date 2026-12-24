<!-- components/SpendEntries.vue — the month's entries by day, newest first, 30 at a time,
     with a search box and category pills. With `limit` it's a short preview: just the
     first few entries. Tapping a row opens it. -->
<template>
  <div class="se">
    <template v-if="!limit">
      <div class="find">
        <UiIcon name="search" :size="18" class="find-ic" />
        <input ref="box" :value="filter.text" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false"
          :placeholder="`Search ${monthName}`" :aria-label="`Search ${monthName}`"
          @input="set({ text: ($event.target as HTMLInputElement).value })" @keydown.enter="box?.blur()" />
        <button v-if="filter.text" type="button" class="find-x" aria-label="Clear search" @click="clearText"><UiIcon name="x" :size="18" /></button>
      </div>

      <div v-if="entries.length || active" ref="row" class="pills" role="group" aria-label="Filter">
        <button ref="all" type="button" class="pill" :class="{ on: !picked }" :aria-pressed="!picked" @click="set({ categories: [], group: '', day: '' })">All</button>
        <button v-for="x in extra" :key="x.label" type="button" class="pill on" :aria-label="`Remove ${x.label}`" @click="drop(x.clear)">
          {{ x.label }}<UiIcon name="x" :size="15" :stroke="2.2" />
        </button>
        <button v-for="c in categories" :key="c" type="button" class="pill" :class="{ on: isOn(c) }" :aria-pressed="isOn(c)"
          @click="set({ categories: isOn(c) ? [] : [c], group: '' })">{{ c }}</button>
        <button v-for="g in groups" :key="g.key" type="button" class="pill" :class="{ on: filter.group === g.key }" :aria-pressed="filter.group === g.key"
          @click="set({ group: filter.group === g.key ? '' : g.key, categories: [] })">{{ g.label }}</button>
      </div>

      <p v-if="active && found.length" class="tally" role="status">{{ tally }}</p>
    </template>

    <p v-if="!entries.length && !active" class="none">Nothing logged yet</p>
    <div v-else-if="!found.length" class="none">
      <p role="status">Nothing matches</p>
      <button type="button" class="more" @click="clearAll">Clear</button>
    </div>

    <section v-for="d in days" :key="d.day" class="day">
      <h3 class="day-h">
        <span>{{ dayLabel(d.day, today) }}</span>
        <span v-if="d.spent > 0" class="day-t">{{ baht(d.spent) }}</span>
      </h3>
      <ul class="list">
        <li v-for="e in d.rows" :key="e.id">
          <button type="button" class="entry" :data-id="e.id" @click="emit('open', e.source)">
            <span class="ic"><UiIcon :name="e.icon" :size="18" /></span>
            <span class="what">
              <span class="title">{{ e.title }}</span>
              <span v-if="e.problem" class="sub bad">Not saved: {{ e.problem }}</span>
              <!-- Without a line of its own to share, it goes below the title, which stays where it is. -->
              <span v-else-if="e.unsent" class="sub" :class="{ under: !e.sub }">{{ e.sub ? `${e.sub}, ` : "" }}Not saved yet</span>
              <span v-else-if="e.sub" class="sub">{{ e.sub }}</span>
            </span>
            <span class="amt" :class="e.group">{{ e.amount }}</span>
          </button>
        </li>
      </ul>
    </section>

    <button v-if="!limit && left > 0" type="button" class="more" @click="showMore">Show {{ Math.min(PAGE, left) }} more</button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { CATEGORY_ICONS } from "~/utils/icons";
import {
  NO_FILTER, baht, categoryColor, dayLabel, entryTitle, filterEntries, groupByDay, groupOf, ringSlices, summarize,
  type Entry, type EntryFilter, type Group,
} from "#shared/spending";

const PAGE = 30;
const props = defineProps<{ entries: Entry[]; month: string; today: string; limit?: number }>();
const emit = defineEmits<{ open: [entry: Entry] }>();
const filter = defineModel<EntryFilter>("filter", { default: () => ({ text: "", categories: [], day: "", group: "" }) });

const box = ref<HTMLInputElement | null>(null);
const row = ref<HTMLElement | null>(null);
const all = ref<HTMLButtonElement | null>(null);
const monthName = computed(() => new Date(props.month + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }));

// ---------- filters ----------
const set = (patch: Partial<EntryFilter>) => (filter.value = { ...filter.value, ...patch });
const picked = computed(() => Boolean(filter.value.categories.length || filter.value.group || filter.value.day));
const active = computed(() => !props.limit && (picked.value || filter.value.text.trim() !== ""));
const isOn = (c: string) => filter.value.categories.length === 1 && filter.value.categories[0] === c;

const totals = (entries: Entry[]) => summarize(props.month, entries, { budget: null, today: props.today });
const whole = computed(() => totals(props.entries));
/** The month's categories, biggest first, then any that only have entries in another currency. */
const categories = computed(() => [
  ...new Set([...whole.value.byCategory.map((c) => c.category), ...props.entries.filter((e) => groupOf(e) === "spending").map((e) => e.category)]),
]);
const groups = computed(() =>
  ([{ key: "in", label: "Money in" }, { key: "business", label: "Business" }] as { key: Group; label: string }[])
    .filter((g) => props.entries.some((e) => groupOf(e) === g.key)));

/** Filters set from outside that have no pill of their own: a day, or a slice of several categories. */
const extra = computed(() => {
  const out: { label: string; clear: Partial<EntryFilter> }[] = [];
  const f = filter.value;
  if (f.day) out.push({ label: dayLabel(f.day, props.today), clear: { day: "" } });
  if (f.categories.length > 1) {
    const key = [...f.categories].sort().join("|");
    const slice = ringSlices(whole.value.byCategory).find((s) => [...s.categories].sort().join("|") === key);
    out.push({ label: slice?.label ?? `${f.categories.length} categories`, clear: { categories: [] } });
  } else if (f.categories[0] && !categories.value.includes(f.categories[0])) out.push({ label: f.categories[0], clear: { categories: [] } });
  if (f.group && !groups.value.some((g) => g.key === f.group))
    out.push({ label: { in: "Money in", business: "Business", spending: "Spending" }[f.group], clear: { group: "" } });
  return out;
});
function drop(clear: Partial<EntryFilter>) {
  set(clear);
  all.value?.focus({ preventScroll: true });
}
function clearText() {
  set({ text: "" });
  box.value?.focus();
}
function clearAll() {
  filter.value = { ...NO_FILTER, categories: [] };
  void nextTick(() => all.value?.focus({ preventScroll: true }));
}

// ---------- the list ----------
const found = computed(() => (props.limit ? props.entries : filterEntries(props.entries, filter.value)));
const tally = computed(() => {
  const s = totals(found.value);
  const n = found.value.length;
  const sums = [
    { v: s.total, t: `${baht(s.total)} spent` },
    { v: s.moneyIn.total, t: `${baht(s.moneyIn.total)} in` },
    { v: s.business.total, t: `${baht(s.business.total)} business` },
  ].filter((x) => x.v > 0).map((x) => x.t);
  return [`${n} ${n === 1 ? "entry" : "entries"}`, ...sums].join(", ");
});

const shown = ref(PAGE);
watch(() => JSON.stringify([props.month, filter.value]), () => (shown.value = PAGE));
const left = computed(() => found.value.length - shown.value);

/** Whole baht, or the exact satang when there are some. */
function money(e: Entry): string {
  const cents = !Number.isInteger(e.amount);
  const n = e.amount.toLocaleString("en-US", cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});
  return (e.kind === "in" ? "+" : "") + (e.currency === "THB" ? `฿${n}` : `${n} ${e.currency}`);
}
function view(e: Entry) {
  const group = groupOf(e);
  const { title, sub } = entryTitle(e);
  return {
    id: e.id, source: e, unsent: e.unsent, problem: e.problem, group, title, amount: money(e), color: categoryColor(e.category), icon: CATEGORY_ICONS[e.category] ?? "circle-ellipsis",
    sub: group === "business" && title !== "Business" ? "Business" : sub,
  };
}
/** Days up to the limit. A day that gets cut short keeps its full total. */
const days = computed(() => {
  let room = props.limit || shown.value;
  const out: { day: string; spent: number; rows: ReturnType<typeof view>[] }[] = [];
  for (const d of groupByDay(found.value)) {
    if (room <= 0) break;
    out.push({ day: d.day, spent: d.spent, rows: d.entries.slice(0, room).map(view) });
    room -= d.entries.length;
  }
  return out;
});
async function showMore(ev: MouseEvent) {
  const root = (ev.currentTarget as HTMLElement).parentElement;
  const at = shown.value;
  shown.value += PAGE;
  await nextTick();
  root?.querySelectorAll<HTMLElement>(".entry")[at]?.focus({ preventScroll: true });
}

// Keep the selected pill in view, e.g. after a tap on the ring. Only the row moves, not the page.
function reveal() {
  const r = row.value, on = r?.querySelector<HTMLElement>(".pill.on");
  if (!r || !on) return;
  const a = on.getBoundingClientRect(), b = r.getBoundingClientRect();
  if (a.left < b.left + 16 || a.right > b.right - 16) r.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
}
onMounted(reveal);
watch(() => [filter.value.categories, filter.value.group, filter.value.day], () => void nextTick(reveal));
</script>

<style scoped>
.se { min-width: 0; }
.find { position: relative; }
.find input { width: 100%; box-sizing: border-box; height: 48px; padding: 0 46px 0 42px; border: 1px solid var(--lf-edge); border-radius: 12px; background: #fff; color: var(--lf-ink); font-size: 16px; }
.find input::placeholder { color: var(--lf-sec); }
.find input:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: -1px; }
.find-ic { position: absolute; left: 14px; top: 15px; color: var(--lf-sec); pointer-events: none; }
.find-x { position: absolute; right: 2px; top: 2px; width: 44px; height: 44px; display: inline-flex; align-items: center; justify-content: center;
  border: 0; border-radius: 50%; background: none; color: var(--lf-sec); cursor: pointer; }

.pills { display: flex; gap: 8px; margin: 12px -16px 0; padding: 2px 16px; scroll-padding: 0 16px; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; }
.pills::-webkit-scrollbar { display: none; }
.pill { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 15px; border: 1px solid var(--lf-edge); border-radius: 99px;
  background: #fff; color: var(--lf-ink); font-size: 14px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.pill.on { background: var(--lf-tint); border-color: var(--lf-tint); color: #fff; }
.pill:focus-visible { outline-offset: -4px; }
.pill.on:focus-visible { outline-color: #fff; }
/* A mouse can't scroll the row sideways, so it wraps on a wide screen. */
@media (min-width: 900px) { .pills { flex-wrap: wrap; margin: 12px 0 0; padding: 0; overflow: visible; } }
.tally { margin: 14px 2px 0; font-size: 14px; color: var(--lf-sec); font-variant-numeric: tabular-nums; }

.day { margin-top: 24px; }
.se > .day:first-child { margin-top: 0; }
.day-h { display: flex; justify-content: space-between; gap: 12px; margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--lf-sec); }
.day-t { font-variant-numeric: tabular-nums; }
.list { list-style: none; margin: 0; padding: 0; background: #fff; border-radius: var(--lf-r, 24px); overflow: hidden; }
.list li + li { border-top: 1px solid var(--lf-line); }
.entry { width: 100%; min-height: 56px; box-sizing: border-box; display: flex; align-items: center; gap: 12px; padding: 9px 20px; border: 0; background: none;
  color: var(--lf-ink); text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.entry:active { background: var(--lf-bg); }
@media (hover: hover) { .entry:hover { background: var(--lf-bg); } .pill:not(.on):hover { border-color: var(--lf-tint); } }
.entry:focus-visible { outline-offset: -3px; border-radius: 14px; }
.ic { flex: none; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; background: var(--lf-soft); color: var(--lf-tint); }
.what { position: relative; flex: 1; min-width: 0; display: grid; gap: 1px; }
.title, .sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.title { font-size: 15px; font-weight: 600; line-height: 1.3; }
.sub { font-size: 13px; color: var(--lf-sec); line-height: 1.3; }
.sub.under { position: absolute; left: 0; right: 0; top: 100%; margin-top: -1px; font-size: 12px; line-height: 14px; }
.sub.bad { color: var(--lf-red); }
.amt { flex: none; font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.amt.in { color: var(--lf-tint); }
.amt.business { color: var(--lf-sec); }

.none { margin: 28px 0; text-align: center; font-size: 15px; color: var(--lf-sec); }
.none p { margin: 0; }
.more { display: block; margin: 12px auto 0; min-height: 44px; padding: 0 18px; border: 0; background: none; color: var(--lf-ink); font-size: 15px; font-weight: 600;
  text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
</style>
