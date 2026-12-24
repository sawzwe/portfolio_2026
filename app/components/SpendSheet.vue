<!-- components/SpendSheet.vue — add or change money spent or got. Adding: one entry, or
     several from one line ("rice 60, BTS 32"). Editing: the same form filled in, plus Delete.
     Each draft entry gets its id once and keeps it until the form is reset, so a retry or a
     double tap can't save it twice. Opened again with an error, it still has what he typed. -->
<template>
  <UiSheet :open="open" :title="editing ? 'Edit entry' : 'Add entry'" @close="emit('close')">
    <form :id="formId" class="ss" novalidate autocomplete="off" @submit.prevent="submit">
      <p v-if="editing?.problem" class="problem" role="alert">Not saved: {{ editing.problem }}</p>
      <div class="top">
        <div class="seg" role="group" aria-label="Spent or got">
          <button type="button" :class="{ on: kind === 'out' }" :aria-pressed="kind === 'out'" @click="kind = 'out'">Spent</button>
          <button type="button" :class="{ on: kind === 'in' }" :aria-pressed="kind === 'in'" @click="kind = 'in'">Got</button>
        </div>
        <button v-if="!editing" type="button" class="switch" role="switch" :aria-checked="several" @click="toggleSeveral">
          Add several<span class="track" aria-hidden="true"><span class="knob" /></span>
        </button>
      </div>

      <template v-if="!several">
        <label class="amount" :style="{ fontSize: amountSize }">
          <span class="cur" :class="{ code: currency !== 'THB' }">{{ currency === "THB" ? "฿" : currency }}</span>
          <input :value="amountText" class="amt" type="text" inputmode="decimal" enterkeyhint="done" placeholder="0" :aria-label="`Amount in ${currency === 'THB' ? 'baht' : currency}`"
            :aria-invalid="badAmount" :data-autofocus="editing ? undefined : ''" @input="typeAmount" @focus="amountText = amountText.replace(/,/g, '')" @blur="tidyAmount" />
        </label>
        <p v-if="badAmount" class="hint bad">That amount doesn't look right</p>

        <div class="cats" role="group" aria-label="Category">
          <button v-for="c in visible" :key="c" type="button" class="cat" :class="{ on: c === category }" :aria-pressed="c === category" @click="pick(c)">
            <UiIcon :name="icon(c)" :size="16" />{{ c }}
          </button>
          <button ref="moreBtn" type="button" class="cat" :aria-expanded="expanded" @click="expanded = !expanded">
            {{ expanded ? "Less" : "More" }}
          </button>
        </div>

        <input v-model="note" class="in" type="text" maxlength="200" enterkeyhint="done" :placeholder="kind === 'in' ? 'Who or what from?' : 'What was it?'" aria-label="Note" />
      </template>

      <template v-else>
        <input ref="lineBox" v-model="line" class="in line" type="text" maxlength="1000" enterkeyhint="done" autocapitalize="off"
          :placeholder="kind === 'in' ? 'salary 30000, Ko paid back 500' : 'rice 60, BTS 32, grab 120 yesterday'"
          :aria-label="kind === 'in' ? 'What you got, with amounts' : 'What you spent, with amounts'" />
        <div aria-live="polite">
          <ul v-if="parsed.items.length" class="chips">
            <li v-for="(p, i) in parsed.items" :key="i" class="chip">
              <span class="chip-ic" :style="{ color: categoryColor(p.category) }"><UiIcon :name="icon(p.category)" :size="16" /></span>
              <span class="chip-t">{{ p.note || p.category }}</span>
              <span v-if="p.note && p.note.toLowerCase() !== p.category.toLowerCase()" class="chip-c">{{ p.category }}</span>
              <strong>฿{{ show(p.amount) }}</strong>
            </li>
          </ul>
          <p v-if="parsed.skipped.length" class="hint bad skipped">Couldn't read: {{ parsed.skipped.join(", ") }}</p>
          <p v-if="parsed.problem" class="hint bad">{{ parsed.problem }}</p>
        </div>
      </template>

      <div class="when">
        <span :id="formId + '-d'" class="when-l">Date</span>
        <strong v-if="several && parsed.dated">{{ dayLabel(parsed.day, today) }}</strong>
        <div v-else class="days" role="group" :aria-labelledby="formId + '-d'">
          <button type="button" class="d" :class="{ on: date === today }" :aria-pressed="date === today" @click="date = today">Today</button>
          <button type="button" class="d" :class="{ on: date === yesterday }" :aria-pressed="date === yesterday" @click="date = yesterday">Yesterday</button>
          <!-- The real date field lies over the pill, so a tap opens the phone's own picker. -->
          <span class="d pick" :class="{ on: otherDay }">
            <UiIcon v-if="!otherDay" name="calendar" :size="16" /><template v-else>{{ dayLabel(date, today) }}</template>
            <input type="date" :value="date" :max="today" aria-label="Pick a day" @change="pickDate" @click="openPicker" />
          </span>
        </div>
      </div>

      <!-- Logged after checking the balance on that day: that number may already include it. -->
      <button v-if="canCount" type="button" class="switch wide" role="switch" :aria-checked="counted" @click="counted = !counted">
        Already counted in Left<span class="track" aria-hidden="true"><span class="knob" /></span>
      </button>

      <button v-if="editing" type="button" class="del" :disabled="busy" @click="askDelete">
        <UiIcon name="trash-2" :size="16" />{{ confirming ? "Tap again to delete" : "Delete" }}
      </button>
    </form>

    <template #footer>
      <p v-if="error" class="ss-err" role="alert">{{ error }}</p>
      <button type="submit" :form="formId" class="ss-save" :disabled="!valid || busy">{{ saveLabel }}</button>
    </template>
  </UiSheet>
</template>

<script lang="ts">
/** "1,250.50" → 1250.5. Commas only count as thousands. Null when it isn't a usable amount. */
export function parseAmount(text: string, max = 10_000_000): number | null {
  const t = text.replace("฿", "").trim();
  if (!/\d/.test(t) || !/^(\d+|\d{1,3}(,\d{3})+)?(\.\d{0,2})?$/.test(t)) return null;
  const n = Number(t.replace(/,/g, ""));
  return n <= max ? n : null;
}
/** 1250.5 → "1,250.50", 60 → "60". */
export const showAmount = (n: number) =>
  n.toLocaleString("en-US", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, useId, watch } from "vue";
import { CATEGORY_ICONS } from "~/utils/icons";
import {
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, categoryColor, dayLabel, guessCategory, guessIncome, parseQuickLine, shiftDay,
  type BalanceCheck, type Entry, type EntryPatch, type MoneyKind, type NewEntry,
} from "#shared/spending";

const props = defineProps<{ open: boolean; entry: Entry | null; today: string; defaultDate: string; saving: boolean; error: string; check: BalanceCheck | null }>();
const emit = defineEmits<{ close: []; add: [items: NewEntry[]]; save: [id: string, patch: EntryPatch]; remove: [id: string] }>();

const QUICK: Record<MoneyKind, readonly string[]> = {
  out: ["Food", "Transport", "Groceries", "Shopping", "Bills", "Fun"],
  in: ["Salary", "From family", "Paid back", "Freelance"],
};
const ALL: Record<MoneyKind, readonly string[]> = { out: EXPENSE_CATEGORIES, in: INCOME_CATEGORIES };
const MAX_ITEMS = 30;

const show = showAmount;
const icon = (c: string) => CATEGORY_ICONS[c] ?? "circle-ellipsis";
const formId = useId();

// ---------- the draft ----------
const editing = ref<Entry | null>(null); // the entry as it was when the sheet opened
const kind = ref<MoneyKind>("out");
const amountText = ref("");
const note = ref("");
const date = ref("");
const several = ref(false);
const line = ref("");
const expanded = ref(false);
/** The category he chose himself, for each side. Empty means the note decides. */
const chosen = reactive<Record<MoneyKind, string>>({ out: "", in: "" });
/** "Already counted in Left", for a new entry on the day of the last balance check. */
const counted = ref(false);
/** Ids by what they stand for, so changing the line never hands one to a different item. */
const ids = new Map<string, string>();
function idFor(key: string) {
  if (!ids.has(key)) ids.set(key, crypto.randomUUID());
  return ids.get(key)!;
}

let target = "";
function reset() {
  const e = props.entry;
  editing.value = e ? { ...e } : null;
  kind.value = e?.kind ?? "out";
  amountText.value = e ? show(e.amount) : "";
  note.value = e?.note ?? "";
  date.value = e?.spent_on ?? (props.defaultDate && props.defaultDate <= props.today ? props.defaultDate : props.today);
  chosen.out = chosen.in = "";
  if (e) chosen[e.kind] = e.category;
  several.value = expanded.value = counted.value = false;
  line.value = "";
  ids.clear();
  confirming.value = false;
  release();
}
// A fresh form each time it opens, or when the entry changes. Fresh data for the same entry
// leaves it alone, and so does opening again after an error: what he typed is still there.
watch(() => [props.open, props.entry?.id ?? "new"] as const, ([open, id], old) => {
  if (!open) return;
  if (old?.[0] ? id !== target : id !== target || !props.error) reset();
  target = id;
}, { immediate: true });

// ---------- amount ----------
const amount = computed(() => parseAmount(amountText.value));
const badAmount = computed(() => amountText.value.trim() !== "" && amount.value === null);
const currency = computed(() => editing.value?.currency ?? "THB");
/** Smaller for long numbers, so ฿9,999,999.99 fits on a narrow phone. */
const amountSize = computed(() => {
  const n = amountText.value.length + (currency.value === "THB" ? 0 : 2);
  return n <= 8 ? "44px" : n <= 10 ? "36px" : "30px";
});
function typeAmount(ev: Event) {
  const el = ev.target as HTMLInputElement;
  const clean = el.value.replace(/[^\d.,]/g, "").slice(0, 14);
  if (clean !== el.value) el.value = clean;
  amountText.value = clean;
}
function tidyAmount() {
  if (amount.value !== null) amountText.value = show(amount.value);
}

// ---------- category ----------
const category = computed(() => {
  if (chosen[kind.value]) return chosen[kind.value];
  const text = note.value.trim();
  if (kind.value === "in") return text || editing.value ? guessIncome(text) : "Salary";
  return text ? guessCategory(text).category : "Food";
});
const isQuick = computed(() => QUICK[kind.value].includes(category.value));
const visible = computed(() => {
  const quick = QUICK[kind.value];
  if (expanded.value) return [...new Set([...quick, ...ALL[kind.value], category.value])];
  return isQuick.value ? quick : [...quick.slice(0, -1), category.value]; // the chosen one always shows
});
const moreBtn = ref<HTMLButtonElement | null>(null);
function pick(c: string) {
  chosen[kind.value] = c;
  if (expanded.value && !QUICK[kind.value].includes(c)) void nextTick(() => moreBtn.value?.focus({ preventScroll: true }));
  expanded.value = false;
}
watch(kind, () => (expanded.value = false));

// ---------- date ----------
const yesterday = computed(() => shiftDay(props.today, -1));
const otherDay = computed(() => date.value !== props.today && date.value !== yesterday.value);
function pickDate(ev: Event) {
  const el = ev.target as HTMLInputElement;
  if (el.value && el.value <= props.today) date.value = el.value;
  else el.value = date.value;
}
function openPicker(ev: Event) {
  try { (ev.target as HTMLInputElement).showPicker?.(); } catch { /* already open, or not allowed */ }
}

// ---------- several from one line ----------
const lineBox = ref<HTMLInputElement | null>(null);
function toggleSeveral() {
  several.value = !several.value;
  if (several.value) void nextTick(() => lineBox.value?.focus({ preventScroll: true }));
}
const isDay = (d: string) => {
  const t = new Date(d + "T00:00:00Z");
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
const parsed = computed(() => {
  const text = line.value;
  const word = /\b(yesterday|today)\b/i.test(text); // always counted from today, whatever day is picked below
  const { day, items, skipped } = parseQuickLine(text, word ? props.today : date.value, kind.value);
  const ok = items.filter((i) => i.amount <= 10_000_000);
  const problem = !isDay(day) ? "That date doesn't exist" : day > props.today ? "That day hasn't come yet"
    : ok.length > MAX_ITEMS ? `Only ${MAX_ITEMS} at a time` : "";
  return {
    day: isDay(day) ? day : date.value, dated: (word || /\b\d{4}-\d{2}-\d{2}\b/.test(text)) && !problem, items: ok, problem,
    skipped: [...skipped, ...items.filter((i) => i.amount > 10_000_000).map((i) => `${i.note} ${show(i.amount)}`.trim())],
  };
});

const canCount = computed(() => !editing.value && !!props.check && (several.value ? parsed.value.day : date.value) === props.check.day);

// ---------- saving ----------
const valid = computed(() => several.value ? parsed.value.items.length > 0 && !parsed.value.problem : (amount.value ?? 0) > 0);
const saveLabel = computed(() => (props.saving ? "Saving" : several.value && parsed.value.items.length > 1 ? `Save ${parsed.value.items.length}` : "Save"));

// Held from the moment something is sent until the parent says it's done, so a second tap does nothing.
const sent = ref(false);
const busy = computed(() => props.saving || sent.value);
let timer: ReturnType<typeof setTimeout> | undefined;
function hold() {
  sent.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => { if (!props.saving) sent.value = false; }, 1500);
}
function release() {
  clearTimeout(timer);
  sent.value = false;
}
watch(() => props.saving, (now) => { if (!now) release(); });
watch(() => props.error, (e) => { if (e) release(); });

function submit() {
  if (!props.open || busy.value || !valid.value) return;
  const e = editing.value;
  if (e) {
    const patch: EntryPatch = {};
    if (kind.value !== e.kind) patch.kind = kind.value;
    if (amount.value !== e.amount) patch.amount = amount.value!;
    if (category.value !== e.category) patch.category = category.value;
    if (note.value.trim() !== e.note.trim()) patch.note = note.value.trim();
    if (date.value !== e.spent_on) patch.date = date.value;
    if (!Object.keys(patch).length) return emit("close");
    hold();
    return emit("save", e.id, patch);
  }
  const extra = canCount.value && counted.value ? { counted: true } : {};
  const seen = new Map<string, number>();
  const items: NewEntry[] = several.value
    ? parsed.value.items.map((p) => {
      const what = JSON.stringify([p.note, p.amount]);
      const nth = (seen.get(what) ?? 0) + 1; // "coffee 45, coffee 45" is two coffees
      seen.set(what, nth);
      return { id: idFor(`${what} ${nth}`), kind: p.kind, amount: p.amount, category: p.category, note: p.note.slice(0, 200), date: parsed.value.day, ...extra };
    })
    : [{ id: idFor("single"), kind: kind.value, amount: amount.value!, category: category.value, note: note.value.trim(), date: date.value, ...extra }];
  hold();
  emit("add", items);
}

// ---------- delete ----------
const confirming = ref(false);
let confirmTimer: ReturnType<typeof setTimeout> | undefined;
function askDelete(ev: MouseEvent) {
  if (!props.open || !editing.value || busy.value || ev.detail === 2) return; // a double-click is still one tap
  clearTimeout(confirmTimer);
  if (confirming.value) {
    confirming.value = false;
    hold();
    emit("remove", editing.value.id);
  } else {
    confirming.value = true;
    confirmTimer = setTimeout(() => (confirming.value = false), 4000);
  }
}
onBeforeUnmount(() => { clearTimeout(timer); clearTimeout(confirmTimer); });
</script>

<style scoped>
.ss { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.seg { display: inline-flex; padding: 3px; border: 1px solid var(--lf-edge); border-radius: 99px; background: #fff; }
.seg button { min-height: 40px; padding: 0 17px; border: 0; border-radius: 99px; background: none; color: var(--lf-ink); font-size: 15px; font-weight: 600; cursor: pointer; }
.seg button.on { background: var(--lf-tint); color: #fff; }
.switch { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0; border: 0; background: none; color: var(--lf-ink); font-size: 14px; cursor: pointer; }
.track { position: relative; flex: none; width: 40px; height: 24px; border-radius: 99px; background: var(--lf-track); transition: background 0.15s; }
.knob { position: absolute; left: 2px; top: 2px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: transform 0.15s; }
.switch.wide { justify-content: space-between; width: 100%; font-size: 15px; margin-top: -8px; }
.switch[aria-checked="true"] .track { background: var(--lf-tint); }
.switch[aria-checked="true"] .knob { transform: translateX(16px); }

.amount { display: flex; align-items: center; height: 60px; font-weight: 700; letter-spacing: -0.03em; cursor: text; }
.cur { flex: none; margin-right: 2px; }
.cur.code { margin-right: 10px; font-size: 22px; letter-spacing: 0; color: var(--lf-sec); }
.amt { flex: 1; width: 100%; min-width: 0; height: 100%; padding: 0; border: 0; outline: none; background: none; color: var(--lf-ink); font: inherit; letter-spacing: inherit; font-variant-numeric: tabular-nums; }
.amt::placeholder { color: var(--lf-sec); }
.amount:focus-within { box-shadow: inset 0 -2px 0 #111; }
.problem { margin: 0; font-size: 14px; line-height: 1.4; color: var(--lf-red); overflow-wrap: anywhere; }
.hint { margin: -8px 0 0; font-size: 14px; color: var(--lf-sec); }
.bad { color: var(--lf-red); }

/* Two rows on a phone when closed. */
.cats { display: flex; flex-wrap: wrap; gap: 8px 6px; }
.cat { display: inline-flex; align-items: center; gap: 6px; min-height: 42px; padding: 0 12px; border: 1px solid var(--lf-edge); border-radius: 99px; background: #fff; color: var(--lf-ink);
  font-size: 14px; font-weight: 600; white-space: nowrap; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.cat.on { background: var(--lf-tint); border-color: var(--lf-tint); color: #fff; }
.in { width: 100%; box-sizing: border-box; height: 50px; padding: 0 14px; border: 1px solid var(--lf-edge); border-radius: 12px; background: #fff; color: var(--lf-ink); font-size: 16px; }
.in::placeholder { color: var(--lf-sec); }
.in:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: -1px; }

.chips { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
.chip { display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: 15px; min-width: 0; }
.chip + .chip { border-top: 1px solid var(--lf-line); }
.chip-ic { flex: none; }
.chip-t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chip-t::first-letter { }
.chip-c { flex: none; font-size: 13px; color: var(--lf-sec); }
.chip strong { margin-left: auto; padding-left: 6px; font-weight: 600; font-variant-numeric: tabular-nums; }
.skipped, .chips + .hint { margin-top: 8px; overflow-wrap: anywhere; }

.when { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 42px; font-size: 15px; }
.when-l { color: var(--lf-sec); }
.when strong { font-weight: 600; }
.days { display: flex; gap: 6px; min-width: 0; }
.d { position: relative; display: inline-flex; align-items: center; justify-content: center; min-height: 40px; min-width: 44px; box-sizing: border-box; padding: 0 12px;
  border: 1px solid var(--lf-edge); border-radius: 99px; background: #fff; color: var(--lf-ink); font-size: 14px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.d.on { background: var(--lf-tint); border-color: var(--lf-tint); color: #fff; }
.pick { overflow: hidden; }
.pick:focus-within { outline: 2px solid var(--lf-tint); outline-offset: 2px; }
.pick input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; opacity: 0; font-size: 16px; cursor: pointer; }
.pick input::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; cursor: pointer; }

.del { justify-self: start; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0; border: 0; background: none; color: var(--lf-red);
  font-size: 15px; font-weight: 600; cursor: pointer; }
.del:disabled { opacity: 0.4; cursor: default; }
.ss-err { margin: 0 0 10px; font-size: 14px; line-height: 1.4; color: var(--lf-red); overflow-wrap: anywhere; }
.ss-save { display: block; width: 100%; height: 50px; border: 0; border-radius: 99px; background: var(--lf-tint); color: #fff; font-size: 16px; font-weight: 700; cursor: pointer; }
.ss-save:disabled { background: var(--lf-track); color: var(--lf-sec); cursor: default; }
@media (max-width: 350px) {
  .d { padding: 0 9px; min-width: 40px; }
  .seg button { padding: 0 14px; }
}
@media (prefers-reduced-motion: reduce) { .track, .knob { transition: none; } }
</style>
