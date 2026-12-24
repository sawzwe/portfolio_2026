<!-- components/LifeSpending.vue — money (private, /admin/life?tab=spending). Joins the pieces:
     the summary card, the daily chart, where it went, money in and business, and the entries.
     Phone: an overview, with the full list on its own screen (?view=entries, so the back button works)
     and a round + above the bottom bar. Desktop: overview left, full list right.
     The numbers come from shared/spending.ts, the data and saving from composables/useSpending.ts. -->
<template>
  <div class="page">
    <!-- Month, and on the phone's entries screen the way back -->
    <div class="top">
      <template v-if="listOnly">
        <button type="button" class="round" aria-label="Back to the overview" @click="back"><UiIcon name="chevron-left" /></button>
        <h2>{{ monthLabel }}</h2>
      </template>
      <template v-else>
        <button type="button" class="round" aria-label="Previous month" @click="shiftMonth(-1)"><UiIcon name="chevron-left" /></button>
        <h2 class="month" aria-live="polite">{{ monthLabel }}</h2>
        <button type="button" class="round" aria-label="Next month" :disabled="isCurrent" @click="shiftMonth(1)"><UiIcon name="chevron-right" /></button>
      </template>
      <span class="gap" />
      <button type="button" class="round" aria-label="Spending settings" @click="openSettings('')"><UiIcon name="settings-2" /></button>
      <button type="button" class="add" @click="openAdd"><UiIcon name="plus" :size="18" />Add</button>
    </div>

    <!-- First load, nothing saved yet -->
    <div v-if="!data && error" class="card failed" role="alert">
      <p>{{ error.message || "Couldn't load this month." }}</p>
      <button type="button" class="pill" :disabled="isFetching" @click="retry">Try again</button>
    </div>
    <div v-else-if="!data || !summary" class="cols" aria-busy="true" aria-label="Loading">
      <div class="col"><div v-for="h in listOnly ? [420] : [148, 229, 299, 104]" :key="h" class="sk" :style="{ height: h + 'px' }" /></div>
      <div class="col side"><div class="sk" style="height: 640px" /></div>
    </div>

    <template v-else>
      <p v-if="showUnsent" class="stale unsent" role="status">
        {{ unsent === 1 ? "1 entry" : `${unsent} entries` }} not saved yet
        <button type="button" :disabled="trying" @click="tryNow">{{ trying ? "Trying" : "Try now" }}</button>
      </p>
      <p v-else-if="error" class="stale">Couldn't refresh. This is the last saved copy.</p>
      <div class="cols">
        <div v-if="!listOnly" class="col">
          <SpendSummary :summary="summary" :balance="data.balance" :is-current="isCurrent" :month-name="monthName"
            @set-balance="openSettings('balance')" @set-budget="openSettings('budget')" />

          <section class="card">
            <LifeSpendChart :daily="summary.daily" :entries="data.expenses" :month="month" :today="today" :budget="summary.budget" :selected="day" @pick="day = $event" />
            <ul v-if="day" class="picked" aria-label="Entries on this day">
              <li v-if="!dayEntries.length" class="none">Nothing on this day</li>
              <li v-for="e in dayEntries" :key="e.id">
                <button type="button" @click="openEdit(e)">
                  <i :style="{ background: categoryColor(e.category) }" />
                  <span class="name">{{ entryTitle(e).title }}<small v-if="entryTitle(e).sub">{{ entryTitle(e).sub }}</small></span>
                  <strong :class="{ green: e.kind === 'in' }">{{ e.kind === "in" ? "+" : "" }}{{ e.currency === "THB" ? baht(e.amount) : `${e.amount} ${e.currency}` }}</strong>
                </button>
              </li>
            </ul>
          </section>

          <SpendRing :slices="slices" :total="summary.total" @pick="showEntries({ categories: $event })" />
          <SpendOther :money-in="summary.moneyIn" :business="summary.business" @pick="showEntries({ group: $event })" />

          <section v-if="!wide && data.expenses.length" class="latest">
            <div class="latest-head">
              <h3>Latest</h3>
              <button type="button" @click="showEntries({})">See all {{ data.expenses.length }}</button>
            </div>
            <SpendEntries :entries="data.expenses" :month="month" :today="today" :limit="5" @open="openEdit" />
          </section>
        </div>

        <div v-if="wide || listOnly" class="col">
          <SpendEntries v-model:filter="filter" :entries="data.expenses" :month="month" :today="today" @open="openEdit" />
        </div>
      </div>
    </template>

    <button type="button" class="fab" aria-label="Add an entry" @click="openAdd"><UiIcon name="plus" :size="26" /></button>

    <SpendSheet :open="sheet === 'entry'" :entry="editing" :today="today" :default-date="today" :check="data?.balance.lastCheck ?? null" :saving="false" :error="sheetError"
      @close="sheet = ''" @add="addItems" @save="saveEntry" @remove="removeEntry" />
    <SpendSettings :open="sheet === 'settings'" :focus="focus" :settings="data?.settings ?? null" :balance="data?.balance ?? null"
      :recurring="data?.recurring ?? []" :saving="savingSetting" :error="sheetError" :result="result" @close="sheet = ''"
      @budget="saveBudget" @balance="saveBalance"
      @repeat-save="(r) => saveSetting(() => actions.saveRepeat(r))" @repeat-stop="(id) => saveSetting(() => actions.stopRepeat(id))" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useBangkokToday, useLifeCache } from "~/composables/useLifeQuery";
import { useSpendingActions, useSpendingMonth } from "~/composables/useSpending";
import {
  baht, categoryColor, entryTitle, filterEntries, newestFirst, NO_FILTER, ringSlices, summarize,
  type BalanceResult, type Entry, type EntryFilter, type EntryPatch, type NewEntry,
} from "#shared/spending";

const emit = defineEmits<{ (e: "error", text: string): void; (e: "message", text: string): void }>();
const route = useRoute();
const router = useRouter();

// ---------- the month ----------
const today = useBangkokToday(); // moves on by itself at midnight
const month = ref(today.value.slice(0, 7));
const { data, isFetching, error } = useSpendingMonth(month);
const { client } = useLifeCache();
const retry = () => client.refetchQueries({ queryKey: ["spending", month.value] });

const nameOf = (m: string, o: Intl.DateTimeFormatOptions) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", timeZone: "UTC", ...o });
const monthLabel = computed(() => nameOf(month.value, { year: "numeric" }));
const monthName = computed(() => nameOf(month.value, {}));
const isCurrent = computed(() => month.value >= today.value.slice(0, 7));
function shiftMonth(n: number) {
  const [y, m] = month.value.split("-").map(Number);
  month.value = new Date(Date.UTC(y!, m! - 1 + n, 1)).toISOString().slice(0, 7);
}

const summary = computed(() => data.value && summarize(month.value, data.value.expenses, { budget: data.value.settings.monthlyBudget, today: today.value }));
const slices = computed(() => ringSlices(summary.value?.byCategory ?? []));

/** The day picked on the chart, or "". */
const day = ref("");
const dayEntries = computed(() => (day.value ? filterEntries(data.value?.expenses ?? [], { ...NO_FILTER, day: day.value }).sort(newestFirst) : []));
const filter = ref<EntryFilter>({ ...NO_FILTER });
watch(month, () => {
  day.value = "";
  filter.value = { ...NO_FILTER };
});

// Left open into a new month: move on with it, unless an older month is being looked at.
watch(today, (now, was) => { if (month.value === was.slice(0, 7)) month.value = now.slice(0, 7); });

// ---------- phone or desktop, overview or entries ----------
// The server can't know the width, so it only switches after hydration; on a later visit it's right from the start.
const WIDE = "(min-width: 1000px)";
const wide = ref(import.meta.client && !useNuxtApp().isHydrating && matchMedia(WIDE).matches);
const listOnly = computed(() => !wide.value && route.query.view === "entries");
const OVERVIEW = { path: route.path, query: { tab: "spending" } };
let overviewScroll = 0;
let cameFromOverview = false;
function showEntries(f: Partial<EntryFilter>) {
  filter.value = { ...NO_FILTER, ...f };
  if (wide.value) return;
  overviewScroll = window.scrollY;
  cameFromOverview = true;
  router.push({ path: route.path, query: { ...route.query, view: "entries" } });
}
function back() {
  if (cameFromOverview) router.back();
  else router.replace(OVERVIEW);
}
watch(listOnly, async (list) => {
  if (!list) cameFromOverview = false;
  await nextTick();
  if (!wide.value) window.scrollTo(0, list ? 0 : overviewScroll);
}, { flush: "post" });

let media: MediaQueryList | undefined;
const setWide = () => (wide.value = media!.matches);
onMounted(() => {
  media = matchMedia(WIDE);
  setWide();
  media.addEventListener("change", setWide);
  // "Log spending" on Today opens it with the sheet up.
  if (route.query.add) {
    void router.replace(OVERVIEW);
    openAdd();
  }
});
onBeforeUnmount(() => media?.removeEventListener("change", setWide));

// ---------- entries the server doesn't have yet ----------
const actions = useSpendingActions();
const { unsent, refused } = actions;
/** Normally a save takes a second or two; only say something when it's stuck. */
const stuck = ref(false);
let stuckTimer: ReturnType<typeof setTimeout> | undefined;
watch(() => unsent.value > 0, (some) => {
  clearTimeout(stuckTimer);
  stuck.value = false;
  if (some) stuckTimer = setTimeout(() => (stuck.value = true), 5000);
}, { immediate: true });
onBeforeUnmount(() => clearTimeout(stuckTimer));
const showUnsent = computed(() => unsent.value > 0 && (stuck.value || refused.value > 0));
const trying = ref(false);
async function tryNow() {
  trying.value = true;
  await actions.sendNow();
  trying.value = false;
}

// ---------- sheets and saving ----------
const sheet = ref<"" | "entry" | "settings">("");
const editing = ref<Entry | null>(null);
const focus = ref<"budget" | "balance" | "">("");
const sheetError = ref("");
const result = ref<BalanceResult | null>(null);

let opens = 0;
function open(which: "entry" | "settings") {
  opens++;
  sheetError.value = "";
  sheet.value = which;
}
function openAdd() {
  editing.value = null;
  open("entry");
}
function openEdit(e: Entry) {
  editing.value = e;
  open("entry");
}
function openSettings(f: "budget" | "balance" | "") {
  focus.value = f;
  result.value = null;
  open("settings");
}

const why = (e: unknown) => (e as Error).message || "That didn't save. Try again.";

/**
 * A change to an entry is on screen at once, so the sheet closes straight away. If saving fails the
 * change is taken back and the sheet opens again with the message; SpendSheet keeps what was typed
 * when it reopens with an error. If anything was opened since, the message goes to the page.
 */
async function saveBehind(save: () => Promise<void>, what: string) {
  const mine = opens;
  sheetError.value = "";
  sheet.value = "";
  try {
    await save();
    return true;
  } catch (e) {
    if (opens !== mine) emit("error", `${what} wasn't saved. ${why(e)}`);
    else {
      sheetError.value = why(e);
      sheet.value = "entry";
    }
    return false;
  }
}
/** Say so when an entry went to a month that isn't on screen. */
function sayIfElsewhere(date: string | undefined) {
  if (date && !date.startsWith(month.value)) emit("message", `Saved in ${nameOf(date.slice(0, 7), {})}`);
}
/** New entries are kept on this device until the server has them, so there's nothing to wait for or reopen. */
async function addItems(items: NewEntry[]) {
  sheet.value = "";
  await actions.add(items);
  sayIfElsewhere(items.find((i) => !i.date.startsWith(month.value))?.date);
}
async function saveEntry(id: string, patch: EntryPatch) {
  if (await saveBehind(() => actions.edit(id, patch), "The change")) sayIfElsewhere(patch.date);
}
const removeEntry = (id: string) => saveBehind(() => actions.remove(id), "The delete");

/** Settings: the sheet stays while saving, since it has the answer to show (does the balance match?). */
const savingSetting = ref(false);
async function saveSetting(save: () => Promise<unknown>) {
  sheetError.value = "";
  savingSetting.value = true;
  try {
    await save();
    return true;
  } catch (e) {
    if (sheet.value === "settings") sheetError.value = why(e);
    else emit("error", why(e));
    return false;
  } finally {
    savingSetting.value = false; // after the error or the result is set: the sheet reads both when this ends
  }
}
async function saveBudget(v: number | null) {
  if (await saveSetting(() => actions.setBudget(v)) && focus.value === "budget") sheet.value = "";
}
async function saveBalance(amount: number, id: string) {
  result.value = null;
  const saved = await saveSetting(async () => (result.value = await actions.checkBalance(amount, id)));
  // The first number has nothing to be compared with: it just appears as "Left".
  const answer = result.value as BalanceResult | null;
  if (saved && focus.value === "balance" && answer?.gap == null) sheet.value = "";
}
</script>

<style scoped>
.page { padding-bottom: 60px; } /* room for the + button under the last row */
.top { display: flex; align-items: center; gap: 4px; margin-bottom: 16px; }
h2 { margin: 0; line-height: 1; font-size: 17px; font-weight: 700; white-space: nowrap; }
.month { min-width: 134px; text-align: center; }
.gap { flex: 1; }
.round { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: 0; border-radius: 50%;
  background: none; color: var(--lf-ink); cursor: pointer; }
.round:first-child { margin-left: -10px; }
.gap + .round { margin-right: -10px; }
@media (hover: hover) { .round:hover { background: var(--lf-bg); } }
.round:disabled { opacity: 0.25; background: none; cursor: default; }
.round:focus-visible, .fab:focus-visible, .add:focus-visible, .pill:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; }
.stale { margin: 0 0 10px; font-size: 13px; color: var(--lf-sec); }
.unsent { display: flex; align-items: center; gap: 4px; margin: -6px 0 4px; }
.unsent button { min-height: 40px; padding: 0 8px; border: 0; background: none; font: inherit; font-weight: 600; color: var(--lf-ink);
  text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.unsent button:disabled { opacity: 0.5; }

.cols, .col { display: grid; gap: 16px; min-width: 0; align-content: start; }
.col.side { display: none; }
.card { background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; min-width: 0; }
.sk { border-radius: var(--lf-r, 24px); background: var(--lf-track); animation: breathe 1.6s ease-in-out infinite; }
@keyframes breathe { 50% { opacity: 0.55; } }
@media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
.failed p { margin: 0 0 12px; font-size: 15px; }
.pill { min-height: 40px; padding: 8px 18px; border: 0; border-radius: 99px; background: var(--lf-tint); color: #fff; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.pill:disabled { opacity: 0.4; }

.picked { list-style: none; margin: 12px 0 -8px; padding: 4px 0 0; border-top: 1px solid var(--lf-line); }
.picked button { width: 100%; min-height: 40px; display: flex; align-items: center; gap: 10px; padding: 4px 0; border: 0; background: none;
  font: inherit; font-size: 14px; color: var(--lf-ink); text-align: left; cursor: pointer; }
.picked .none { padding: 10px 0; font-size: 14px; color: var(--lf-sec); }
.picked i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.picked .name { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.picked small { margin-left: 6px; font-size: 13px; color: var(--lf-sec); }
.picked strong { font-weight: 600; font-variant-numeric: tabular-nums; }
.green { color: var(--lf-tint); }

.latest { margin-top: 16px; }
.latest-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.latest-head h3 { margin: 0; font-size: 22px; line-height: 28px; font-weight: 700; }
.latest-head button { min-height: 40px; padding: 0; border: 0; background: none; font: inherit; font-size: 14px; color: var(--lf-ink);
  text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

/* The tab bar floats 21px from the bottom and is 64px tall below 900px, and gone above it. */
.fab { position: fixed; right: 16px; bottom: 99px; z-index: 15; display: inline-flex; align-items: center; justify-content: center;
  width: 56px; height: 56px; border: 0; border-radius: 50%; background: var(--lf-tint); color: #fff; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18); cursor: pointer; }
.add { display: none; }
@media (min-width: 900px) { .fab { right: 28px; bottom: 28px; } }
@media (min-width: 1000px) {
  .page { padding-bottom: 0; }
  .cols { grid-template-columns: minmax(300px, 420px) minmax(340px, 1fr); gap: 20px; }
  .col, .col.side { display: grid; gap: 20px; }
  .fab { display: none; }
  .add { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; margin-left: 16px; padding: 0 18px 0 14px; border: 0; border-radius: 99px;
    background: var(--lf-tint); color: #fff; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
}
</style>
