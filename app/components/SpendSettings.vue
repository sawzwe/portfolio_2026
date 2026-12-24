<!-- components/SpendSettings.vue — the settings sheet for spending: the monthly budget,
     checking the money left against his banks and wallets, and repeat expenses. -->
<template>
  <UiSheet :open="open" title="Settings" @close="emit('close')">
    <div class="st">
      <!-- Budget -->
      <section ref="budgetBox">
        <h3>Budget</h3>
        <form class="line" novalidate @submit.prevent="saveBudget">
          <span class="field">
            <span class="cur" aria-hidden="true">฿</span>
            <input v-model="budgetText" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="No budget" aria-label="Budget for a month, in baht"
              :data-autofocus="focus === 'budget' ? '' : undefined" />
            <span class="unit">a month</span>
          </span>
          <button type="submit" class="btn" :disabled="!budgetOk || busy">{{ budgetSaved && !budgetOk ? "Saved" : "Save" }}</button>
        </form>
        <button v-if="settings?.monthlyBudget != null" type="button" class="text" :disabled="busy" @click="clearBudget">Remove budget</button>
        <p v-if="error && last === 'budget'" class="err" role="alert">{{ error }}</p>
      </section>

      <!-- Money left -->
      <section ref="balanceBox">
        <h3>Money left</h3>
        <form novalidate @submit.prevent="saveBalance">
          <label :for="uid + '-bal'">What do your banks and wallets add up to now?</label>
          <div class="line">
            <span class="field">
              <span class="cur" aria-hidden="true">฿</span>
              <input :id="uid + '-bal'" ref="balanceIn" v-model="balanceText" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="2100 + 900"
                :data-autofocus="focus === 'balance' ? '' : undefined" />
              <!-- The phone's number pad has no plus key. -->
              <button type="button" class="plus" aria-label="Add another amount" @pointerdown.prevent @mousedown.prevent @click="addPlus"><UiIcon name="plus" :size="18" /></button>
            </span>
            <button type="submit" class="btn" :disabled="sum === null || busy">Save</button>
          </div>
        </form>
        <p v-if="isSum && sum !== null" class="note" aria-live="polite">Total <strong>{{ money(sum) }}</strong></p>
        <p v-else-if="balanceText.trim() && sum === null" class="err">That doesn't look like an amount</p>
        <p v-if="error && last === 'balance'" class="err" role="alert">{{ error }}</p>
        <p v-if="outcome && !(error && last === 'balance')" class="outcome" :class="{ ok: result?.matches }" role="status">{{ outcome }}</p>
        <p v-if="balance?.lastCheck" class="note">Last check {{ money(balance.lastCheck.amount) }}, {{ checkedOn }}</p>
      </section>

      <!-- Repeat expenses -->
      <section>
        <h3>Repeat expenses</h3>
        <ul v-if="recurring.length" class="reps">
          <li v-for="r in recurring" :key="r.id">
            <span class="ic"><UiIcon :name="CATEGORY_ICONS[r.category] ?? 'circle-ellipsis'" :size="17" /></span>
            <span class="what">
              <span class="name">{{ r.note || r.category }}</span>
              <span class="sub">Day {{ r.day_of_month }}</span>
            </span>
            <span class="amt">{{ money(r.amount) }}</span>
            <button type="button" class="stop" :class="{ sure: stopping === r.id }" :disabled="busy" :aria-label="`${stopping === r.id ? 'Tap again to stop' : 'Stop'} ${r.note || r.category}`"
              @click="stop(r.id, $event)">{{ stopping === r.id ? "Sure?" : "Stop" }}</button>
          </li>
        </ul>
        <button v-if="!adding" type="button" class="text add" @click="startAdding"><UiIcon name="plus" :size="16" />Add a repeat expense</button>
        <form v-else class="new" novalidate @submit.prevent="saveRepeat">
          <input ref="nameIn" v-model="rep.note" class="in wide" type="text" maxlength="200" autocomplete="off" placeholder="Phone plan" aria-label="Name" />
          <span class="field">
            <span class="cur" aria-hidden="true">฿</span>
            <input v-model="rep.amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount in baht" />
          </span>
          <select v-model.number="rep.day" class="in" aria-label="Day of the month">
            <option v-for="d in 28" :key="d" :value="d">Day {{ d }}</option>
          </select>
          <select v-model="rep.category" class="in wide" aria-label="Category">
            <option v-for="c in EXPENSE_CATEGORIES" :key="c" :value="c">{{ c }}</option>
          </select>
          <button type="button" class="btn quiet" @click="adding = false">Cancel</button>
          <button type="submit" class="btn" :disabled="!repeatOk || busy">Add</button>
        </form>
        <p v-if="error && last === 'repeat'" class="err" role="alert">{{ error }}</p>
      </section>
      <p v-if="error && !last" class="err" role="alert">{{ error }}</p>
    </div>
  </UiSheet>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, useId, watch } from "vue";
import { CATEGORY_ICONS } from "~/utils/icons";
import {
  EXPENSE_CATEGORIES, baht, bangkokDay, dayLabel, round2,
  type Balance, type BalanceResult, type Recurring, type SpendingSettings,
} from "#shared/spending";
import { parseAmount, showAmount } from "./SpendSheet.vue";

const props = defineProps<{
  open: boolean; focus: "budget" | "balance" | ""; settings: SpendingSettings | null; balance: Balance | null; recurring: Recurring[];
  saving: boolean; error: string; result: BalanceResult | null;
}>();
const emit = defineEmits<{
  close: []; budget: [v: number | null]; balance: [amount: number, id: string];
  repeatSave: [r: { note: string; amount: number; category: string; dayOfMonth: number; id: string }]; repeatStop: [id: string];
}>();

const uid = useId();
const money = (n: number) => (n < 0 ? "−" : "") + "฿" + showAmount(Math.abs(n));

// ---------- one thing at a time ----------
// Whether a save worked is read from the data coming back (the answer, the new budget, the new
// row), never from `saving` or a missing `error`, which can change in any order. Until then
// everything he typed stays.
type Section = "budget" | "balance" | "repeat";
const last = ref<Section | "">(""); // where an error belongs
const sent = ref(false);
const busy = computed(() => props.saving || sent.value);
let timer: ReturnType<typeof setTimeout> | undefined;
function release() {
  sent.value = false;
  clearTimeout(timer);
}
function send(section: Section, go: () => void) {
  if (!props.open || busy.value) return;
  last.value = section;
  sent.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => { if (!props.saving) sent.value = false; }, 1500);
  go();
}
watch(() => props.saving, (now) => { if (!now) release(); });
watch(() => props.error, (e) => { if (e) release(); });

/** One id for one attempt: the same when the same input is sent again, a new one for anything else. */
function attempt() {
  let input = "", id = "";
  return {
    idFor(now: string) {
      if (!id || now !== input) id = crypto.randomUUID();
      input = now;
      return id;
    },
    isFor: (now: string) => id !== "" && now === input,
    id: () => id,
    clear: () => { input = id = ""; },
  };
}

// ---------- budget ----------
const budgetText = ref("");
const current = computed(() => props.settings?.monthlyBudget ?? null);
const budget = computed(() => (budgetText.value.trim() ? parseAmount(budgetText.value) : null));
const budgetOk = computed(() => (budgetText.value.trim() ? (budget.value ?? 0) > 0 : true) && budget.value !== current.value);
const showBudget = () => (budgetText.value = current.value == null ? "" : showAmount(current.value));
const budgetSent = ref<number | null>();
const budgetSaved = ref(false);
watch(current, (now, was) => {
  budgetSaved.value = budgetSent.value === now;
  // Not over something else he is typing.
  if (budgetSaved.value || budget.value === was) showBudget();
  budgetSent.value = undefined;
});
function sendBudget(v: number | null) {
  send("budget", () => {
    budgetSaved.value = false;
    budgetSent.value = v;
    emit("budget", v);
  });
}
function saveBudget() {
  if (budgetOk.value) sendBudget(budget.value);
}
const clearBudget = () => sendBudget(null);

// ---------- money left ----------
const balanceText = ref("");
const balanceIn = ref<HTMLInputElement | null>(null);
const terms = computed(() => balanceText.value.replace(/−/g, "-").replace(/[+\s]+$/, "").match(/[+-]?[^+-]+/g) ?? []);
const isSum = computed(() => terms.value.length > 1);
/** "2100 + 900 + 45" → 3045. A plus at the end is ignored while he's still typing. */
const sum = computed(() => {
  let total = 0;
  for (const t of terms.value) {
    const n = parseAmount(t.replace(/^[+-]/, ""), 100_000_000);
    if (n === null) return null;
    total += t.startsWith("-") ? -n : n;
  }
  return terms.value.length && Math.abs(total) <= 10_000_000 ? round2(total) : null;
});
function addPlus() {
  if (/\d\s*$/.test(balanceText.value)) balanceText.value = balanceText.value.trimEnd() + " + ";
  balanceIn.value?.focus({ preventScroll: true });
}
function saveBalance() {
  const v = sum.value;
  if (v !== null) send("balance", () => emit("balance", v, checking.idFor(String(v))));
}
const checking = attempt();
// Every check that worked brings a new answer, also the first one.
watch(() => props.result, (r) => {
  if (!r) return;
  if (checking.isFor(String(sum.value))) balanceText.value = "";
  checking.clear();
});
const checkedOn = computed(() => {
  const d = dayLabel(props.balance!.lastCheck!.day, bangkokDay());
  return d === "Today" || d === "Yesterday" ? d.toLowerCase() : d;
});
const outcome = computed(() => {
  const r = props.result;
  if (!r || r.gap === null) return "";
  if (r.matches) return "Matches";
  return `${baht(Math.abs(r.gap))} ${r.gap < 0 ? "less" : "more"} than the app expected`;
});

// ---------- repeat expenses ----------
const adding = ref(false);
const nameIn = ref<HTMLInputElement | null>(null);
const rep = reactive({ note: "", amount: "", day: 1, category: "Bills" as string });
const repeatOk = computed(() => (parseAmount(rep.amount) ?? 0) > 0);
function clearRepeat() {
  adding.value = false;
  Object.assign(rep, { note: "", amount: "", day: 1, category: "Bills" });
}
function startAdding() {
  adding.value = true;
  void nextTick(() => nameIn.value?.focus());
}
function saveRepeat() {
  if (!repeatOk.value) return;
  send("repeat", () => emit("repeatSave", { ...repeatInput(), id: repeating.idFor(JSON.stringify(repeatInput())) }));
}
const repeatInput = () => ({ note: rep.note.trim(), amount: parseAmount(rep.amount) ?? 0, category: rep.category, dayOfMonth: rep.day });
const repeating = attempt();
// It worked once the new row is in the list.
watch(() => props.recurring.map((r) => r.id).join(), () => {
  if (!props.recurring.some((r) => r.id === repeating.id())) return;
  if (repeating.isFor(JSON.stringify(repeatInput()))) clearRepeat();
  repeating.clear();
});
const stopping = ref("");
let stopTimer: ReturnType<typeof setTimeout> | undefined;
function stop(id: string, ev: MouseEvent) {
  if (ev.detail === 2) return; // a double-click is still one tap
  clearTimeout(stopTimer);
  if (stopping.value === id) {
    stopping.value = "";
    send("repeat", () => emit("repeatStop", id));
  } else {
    stopping.value = id;
    stopTimer = setTimeout(() => (stopping.value = ""), 4000);
  }
}

// ---------- opening ----------
const budgetBox = ref<HTMLElement | null>(null);
const balanceBox = ref<HTMLElement | null>(null);
watch(() => props.open, async (open) => {
  if (!open) return;
  showBudget();
  balanceText.value = "";
  clearRepeat();
  stopping.value = last.value = "";
  budgetSaved.value = false;
  budgetSent.value = undefined;
  checking.clear();
  repeating.clear();
  release();
  await nextTick();
  if (props.focus) (props.focus === "budget" ? budgetBox : balanceBox).value?.scrollIntoView({ block: "start", behavior: "instant" });
}, { immediate: true });
onBeforeUnmount(() => { clearTimeout(timer); clearTimeout(stopTimer); });
</script>

<style scoped>
.st { display: grid; grid-template-columns: minmax(0, 1fr); }
section { padding: 20px 0; }
section + section { border-top: 1px solid var(--lf-line); }
section:first-child { padding-top: 6px; }
h3 { margin: 0 0 12px; font-size: 15px; font-weight: 700; }
label { display: block; margin: 0 0 10px; font-size: 15px; line-height: 1.4; color: var(--lf-ink); }
.line { display: flex; gap: 8px; }
.field { position: relative; flex: 1; min-width: 0; display: flex; align-items: center; height: 48px; box-sizing: border-box; padding: 0 12px; border: 1px solid var(--lf-edge); border-radius: 12px; background: #fff; }
.field:focus-within { outline: 2px solid var(--lf-tint); outline-offset: -1px; }
.field input { flex: 1; width: 100%; min-width: 0; height: 100%; padding: 0 0 0 4px; border: 0; outline: none; background: none; color: var(--lf-ink); font-size: 16px; font-variant-numeric: tabular-nums; }
.field input::placeholder, .in::placeholder { color: var(--lf-sec); }
.cur { flex: none; font-size: 16px; color: var(--lf-sec); }
.unit { flex: none; padding-left: 6px; font-size: 14px; color: var(--lf-sec); }
.plus { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; margin-right: -8px; border: 0; border-radius: 10px; background: var(--lf-bg); color: var(--lf-ink); cursor: pointer; }
.btn { flex: none; height: 48px; padding: 0 20px; border: 0; border-radius: 99px; background: var(--lf-tint); color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; }
.btn:disabled { background: var(--lf-track); color: var(--lf-sec); cursor: default; }
.btn.quiet { background: none; border: 1px solid var(--lf-edge); color: var(--lf-ink); }
.text { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; margin-bottom: -10px; padding: 0; border: 0; background: none; color: var(--lf-ink); font-size: 14px;
  text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.text.add { color: var(--lf-ink); font-size: 15px; font-weight: 600; text-decoration: none; }
.note { margin: 10px 0 0; font-size: 14px; color: var(--lf-sec); }
.note strong { color: var(--lf-ink); font-variant-numeric: tabular-nums; }
.outcome { margin: 12px 0 0; font-size: 15px; font-weight: 600; color: var(--lf-red); }
.outcome.ok { color: var(--lf-tint); }
.err { margin: 10px 0 0; font-size: 14px; line-height: 1.4; color: var(--lf-red); overflow-wrap: anywhere; }

.reps { list-style: none; margin: 0 0 4px; padding: 0; }
.reps li { display: flex; align-items: center; gap: 10px; min-height: 56px; }
.reps li + li { border-top: 1px solid var(--lf-line); }
.ic { flex: none; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; background: var(--lf-soft); color: var(--lf-tint); }
.what { flex: 1; min-width: 0; display: grid; }
.name, .sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.name { font-size: 15px; font-weight: 600; }
.sub { font-size: 13px; color: var(--lf-sec); }
.amt { flex: none; font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
.stop { flex: none; min-width: 58px; min-height: 40px; padding: 0 10px; border: 1px solid var(--lf-edge); border-radius: 99px; background: #fff; color: var(--lf-ink); font-size: 13px; font-weight: 600; cursor: pointer; }
.stop.sure { border-color: var(--lf-red); color: var(--lf-red); }
.new { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; margin-top: 4px; }
.in { width: 100%; min-width: 0; box-sizing: border-box; height: 48px; padding: 0 12px; border: 1px solid var(--lf-edge); border-radius: 12px; background-color: #fff; color: var(--lf-ink); font-size: 16px; }
.in:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: -1px; }
.wide { grid-column: 1 / -1; }
</style>
