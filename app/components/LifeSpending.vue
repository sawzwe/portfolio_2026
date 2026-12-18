<!-- components/LifeSpending.vue — money (private, /admin/life?tab=spending).
     Money left (a running balance checked against the bank), money in and out this month,
     budget and what's left, one-line logging ("rice 60, BTS 32"), a chart of the month,
     "check these" (big entries with vague notes, big days), totals per category,
     repeat expenses, and every entry by day. Tap an entry to fix its category or note.
     Phone: one column. Desktop: summary and tools left, chart and entries right. -->
<template>
  <div class="layout">
    <div class="col-a">
      <!-- Money left: a running balance from the last time Saw checked his banks and wallets -->
      <section class="panel left-card o1">
        <div class="h-top">
          <span class="h-label">Money left</span>
          <button type="button" class="link-btn" @click="checking = !checking">{{ bal?.lastCheck ? "Check with bank" : "Start counting" }}</button>
        </div>
        <form v-if="checking" class="bform" @submit.prevent="saveBalance">
          <label class="muted small" for="bal-in">What do all your banks and wallets add up to right now?</label>
          <div class="row">
            <div class="unit-in grow"><input id="bal-in" v-model="balInput" class="in" inputmode="decimal" placeholder="e.g. 3000" /><em>฿</em></div>
            <button class="btn" type="submit" :disabled="!validBalance">Save</button>
          </div>
          <input v-model="balNote" class="in" maxlength="200" placeholder="Optional: Krungsri 2,100 + KBank 900" aria-label="Note" />
          <p class="muted small" style="margin: 0">Log today's spends first, so the app's count is up to date.</p>
        </form>
        <template v-if="bal?.expected != null">
          <div class="h-main">
            <span class="h-big" :class="{ neg: bal.expected < 0 }">{{ baht0(bal.expected) }}</span>
          </div>
          <p class="h-sub">
            Bank said {{ baht0(bal.lastCheck!.amount) }} {{ checkWhen }}<template v-if="bal.sinceCheck && (bal.sinceCheck.moneyIn || bal.sinceCheck.moneyOut)">, then
            <span v-if="bal.sinceCheck.moneyIn" class="in-c">+{{ baht0(bal.sinceCheck.moneyIn) }} in</span><template v-if="bal.sinceCheck.moneyIn && bal.sinceCheck.moneyOut"> and </template><span v-if="bal.sinceCheck.moneyOut">−{{ baht0(bal.sinceCheck.moneyOut) }} out</span></template>.
          </p>
        </template>
        <p v-else-if="!checking" class="h-sub muted">Tell the app what your banks and wallets add up to once, and it keeps count from there. Check again any time to see if anything's missing.</p>
        <p v-if="lastResult" class="match" :class="lastResult.ok ? 'good' : 'bad'">
          <UiIcon :name="lastResult.ok ? 'circle-check' : 'circle-alert'" :size="16" />
          <span>{{ lastResult.text }}</span>
        </p>
        <div class="flow">
          <div><span>In</span><strong class="in-c">+{{ baht0(ov?.moneyIn.total ?? 0) }}</strong></div>
          <div><span>Out</span><strong>−{{ baht0(ov?.moneyOut ?? 0) }}</strong></div>
          <div><span>{{ isThisMonth ? "This month" : monthName }}</span><strong :class="(ov?.net ?? 0) >= 0 ? 'in-c' : 'out-c'">{{ (ov?.net ?? 0) >= 0 ? "+" : "−" }}{{ baht0(Math.abs(ov?.net ?? 0)) }}</strong></div>
        </div>
      </section>

      <!-- This month: how much went on spending, and how much didn't -->
      <section class="panel hero o1">
        <div class="h-top">
          <span class="h-label">Spent {{ isThisMonth ? "this month" : "in " + monthName }}</span>
          <button type="button" class="link-btn" @click="editBudget = !editBudget">{{ ov?.budget ? "Change budget" : "Set budget" }}</button>
        </div>
        <form v-if="editBudget" class="row bform" @submit.prevent="saveBudget">
          <div class="unit-in grow"><input v-model="budgetInput" class="in" inputmode="decimal" placeholder="e.g. 15000" aria-label="Monthly budget in baht" /><em>฿ / month</em></div>
          <button class="btn" type="submit">Save</button>
        </form>
        <div class="h-main">
          <span class="h-big">{{ baht0(sp.total) }}</span>
          <span class="h-per">{{ baht0(sp.perDay) }} a day</span>
        </div>

        <template v-if="ov?.budget">
          <div class="b-bar" aria-hidden="true">
            <span :class="{ over: ov.budget.left < 0 }" :style="{ width: Math.min(100, (100 * sp.total) / ov.budget.monthly) + '%' }" />
          </div>
          <p class="h-left" :class="{ over: ov.budget.left < 0 }">
            <strong>{{ baht0(Math.abs(ov.budget.left)) }}</strong>
            {{ ov.budget.left < 0 ? "over your" : "not spent of your" }} {{ baht0(ov.budget.monthly) }} budget
          </p>
          <p v-if="isThisMonth && ov.budget.perDayLeft !== null && ov.budget.left >= 0" class="h-sub">
            Keep to <strong>{{ baht0(ov.budget.perDayLeft) }} a day</strong> for the {{ ov.pace.daysLeft }} day{{ ov.pace.daysLeft === 1 ? "" : "s" }} left.
          </p>
        </template>
        <p v-else class="h-sub muted">Set a budget to see how much you haven't spent.</p>

        <dl class="stats">
          <div>
            <dt>Last 7 days</dt>
            <dd>{{ baht0(ov?.pace.last7PerDay ?? 0) }}<small> a day</small></dd>
            <p v-if="paceChange" class="delta" :class="paceChange.down ? 'good' : 'bad'">
              {{ paceChange.down ? "↓" : "↑" }} {{ paceChange.pct }}% vs {{ baht0(ov!.pace.earlierPerDay!) }} before
            </p>
          </div>
          <div v-if="isThisMonth">
            <dt>Month at this pace</dt>
            <dd>{{ baht0(ov?.pace.projected ?? 0) }}</dd>
            <p v-if="ov?.budget" class="delta" :class="ov.budget.projectedLeft >= 0 ? 'good' : 'bad'">
              {{ ov.budget.projectedLeft >= 0 ? baht0(ov.budget.projectedLeft) + " under budget" : baht0(-ov.budget.projectedLeft) + " over budget" }}
            </p>
          </div>
          <div v-else>
            <dt>Wants</dt>
            <dd>{{ baht0(sp.wants) }}</dd>
          </div>
          <div v-if="ov?.budget">
            <dt>Days under {{ baht0(ov.budget.dailyTarget) }}</dt>
            <dd>{{ ov.budget.daysUnder }}<small> of {{ ov.daysCounted }}</small></dd>
          </div>
          <div>
            <dt>No-spend days</dt>
            <dd>{{ sp.noSpendDays }}</dd>
          </div>
        </dl>
        <p class="b-note">Spending is everything that left except business costs, which are under "Business". Loans and family count.</p>
      </section>

      <!-- One-line logging -->
      <section class="panel o2">
        <div class="b-head">
          <h3><UiIcon name="zap" :size="16" />Quick add</h3>
          <div class="seg" role="group" aria-label="Money out or in">
            <button type="button" :class="{ on: kind === 'out' }" :aria-pressed="kind === 'out'" @click="setKind('out')">Spent</button>
            <button type="button" :class="{ on: kind === 'in' }" :aria-pressed="kind === 'in'" @click="setKind('in')">Got</button>
          </div>
        </div>
        <form class="quick" @submit.prevent="quickSave">
          <input v-model="quick" class="in" maxlength="1000" :placeholder="kind === 'in' ? 'salary 30000, Ko paid back 500' : 'rice 60, BTS 32, grab 120 yesterday'"
            :aria-label="kind === 'in' ? 'Money you got' : 'What you spent'" />
          <button class="btn" type="submit" :disabled="!preview.items.length">Add</button>
        </form>
        <div v-if="preview.items.length || preview.skipped.length" class="preview">
          <span v-for="(p, i) in preview.items" :key="i" class="chip ro">
            <UiIcon :name="CATEGORY_ICONS[p.category] ?? 'circle-ellipsis'" :size="14" />{{ p.note || p.category }} {{ baht(p.amount) }}
            <em>{{ p.category }}</em>
          </span>
          <span v-if="preview.day !== today" class="muted small">for {{ dayLabel(preview.day) }}</span>
          <span v-for="s in preview.skipped" :key="s" class="muted small">No amount in "{{ s }}"</span>
        </div>
        <details class="more">
          <summary>More options</summary>
          <form class="add" @submit.prevent="save">
            <div class="amount">
              <span class="cur">฿</span>
              <input v-model="form.amount" class="amt" inputmode="decimal" placeholder="0" aria-label="Amount in baht" />
            </div>
            <input v-model="form.note" class="in" maxlength="200" :placeholder="kind === 'in' ? 'Where from?' : 'What was it?'" aria-label="Note" />
            <div class="chips" role="listbox" aria-label="Category">
              <button v-for="c in kind === 'in' ? INCOME : CATEGORIES" :key="c" type="button" role="option" :aria-selected="form.category === c"
                class="chip" :class="{ on: form.category === c }" @click="pick(c)">
                <UiIcon :name="CATEGORY_ICONS[c] ?? 'circle-ellipsis'" :size="15" />{{ c }}
              </button>
            </div>
            <div class="row">
              <div v-if="kind === 'out'" class="seg" role="tablist" aria-label="Need or want">
                <button type="button" :class="{ on: form.need }" @click="form.need = true">Need</button>
                <button type="button" :class="{ on: !form.need }" @click="form.need = false">Want</button>
              </div>
              <input v-model="form.date" type="date" class="in date" :max="today" aria-label="Date" />
              <button class="btn" type="submit" :disabled="!validAmount">Add</button>
            </div>
          </form>
        </details>
      </section>

      <!-- Where the spending went (everyday only) -->
      <section v-if="sp.total" class="panel o5">
        <h3>Where it went</h3>
        <div class="split-head"><span>Needs <strong>{{ baht0(sp.needs) }}</strong></span><span>Wants <strong>{{ baht0(sp.wants) }}</strong></span></div>
        <div class="split" aria-hidden="true">
          <span class="needs" :style="{ flexGrow: sp.needs }" /><span class="wants" :style="{ flexGrow: sp.wants }" />
        </div>
        <div class="rows" style="margin-top: 14px">
          <div v-for="c in sp.byCategory" :key="c.category" class="crow">
            <span class="clabel"><UiIcon :name="CATEGORY_ICONS[c.category] ?? 'circle-ellipsis'" :size="15" />{{ c.category }}</span>
            <span class="track"><span class="fill" :style="{ width: (100 * c.amount) / maxCat + '%' }" /></span>
            <span class="cnum">{{ baht0(c.amount) }}</span>
          </div>
        </div>
      </section>

      <!-- Money that went out but isn't spending -->
      <section v-if="ov && ov.otherMoneyOut.total" class="panel other o5">
        <div class="b-head"><h3><UiIcon name="briefcase" :size="16" />Business</h3><strong>{{ baht0(ov.otherMoneyOut.total) }}</strong></div>
        <p class="muted small">Business costs left your account too (they're in "Out" and money left) but aren't your personal spending.</p>
        <div class="rows">
          <div v-for="c in ov.otherMoneyOut.byCategory" :key="c.category" class="orow">
            <span class="clabel"><UiIcon :name="CATEGORY_ICONS[c.category] ?? 'circle-ellipsis'" :size="15" />{{ c.category }}</span>
            <span class="cnum">{{ baht0(c.amount) }}</span>
          </div>
        </div>
      </section>

      <!-- Repeat expenses -->
      <section class="panel o6">
        <h3><UiIcon name="repeat" :size="16" />Repeat expenses</h3>
        <ul v-if="recurring.length" class="rec">
          <li v-for="r in recurring" :key="r.id">
            <UiIcon :name="CATEGORY_ICONS[r.category] ?? 'circle-ellipsis'" :size="15" />
            <span class="rn">{{ r.note || r.category }}</span>
            <span class="muted small">day {{ r.day_of_month }}</span>
            <strong>{{ baht(r.amount) }}</strong>
            <button type="button" class="x" :aria-label="`Stop ${r.note || r.category}`" @click="stopRecurring(r)"><UiIcon name="x" :size="15" /></button>
          </li>
        </ul>
        <form class="rec-add" @submit.prevent="addRecurring">
          <input v-model="rec.note" class="in grow" maxlength="200" placeholder="e.g. Phone plan" aria-label="Name" />
          <input v-model="rec.amount" class="in w-amt" inputmode="decimal" placeholder="฿" aria-label="Amount" />
          <select v-model.number="rec.day" class="in" aria-label="Day of month">
            <option v-for="d in 28" :key="d" :value="d">day {{ d }}</option>
          </select>
          <select v-model="rec.category" class="in" aria-label="Category">
            <option v-for="c in CATEGORIES" :key="c" :value="c">{{ c }}</option>
          </select>
          <button class="btn" type="submit" :disabled="!(Number(rec.amount) > 0)">Add</button>
        </form>
        <p class="muted small">Added to spending once a month on that day.</p>
      </section>
    </div>

    <div class="col-b">
      <!-- Month -->
      <div class="monthbar o0">
        <button type="button" class="nav" aria-label="Previous month" @click="shift(-1)"><UiIcon name="chevron-left" :size="18" /></button>
        <h3>{{ monthLabel }}</h3>
        <button type="button" class="nav" aria-label="Next month" :disabled="month >= today.slice(0, 7)" @click="shift(1)"><UiIcon name="chevron-right" :size="18" /></button>
      </div>
      <section v-if="data" class="panel o3">
        <LifeSpendChart :daily="data.daily" :expenses="rows" :outside-budget="outsideBudget" :budget="budget?.monthly ?? null"
          :big-day="data.settings.bigDay" :month="month" :today="today" />
      </section>

      <!-- Check these -->
      <section v-if="toCheck.items.length || toCheck.days.length" class="panel check o4">
        <h3><UiIcon name="circle-alert" :size="16" />Check these</h3>
        <p class="muted small">Big entries with a vague note, and days of {{ baht(data!.settings.bigDay) }} or more. Tap one to say what it was.</p>
        <ul class="ck">
          <li v-for="e in toCheck.items" :key="e.id">
            <button type="button" class="ck-row" @click="openEdit(e)">
              <span>{{ dayLabel(e.spent_on) }}</span><span class="ck-note">{{ e.note || e.category }}</span><strong>{{ baht(e.amount) }}</strong>
            </button>
          </li>
          <li v-for="d in toCheck.days" :key="d.day">
            <button type="button" class="ck-row" @click="jumpTo(d.day)">
              <span>{{ dayLabel(d.day) }}</span><span class="ck-note">Big day</span><strong>{{ baht(d.amount) }}</strong>
            </button>
          </li>
        </ul>
      </section>

      <!-- Entries -->
      <h3 class="list-title o7">Entries</h3>
      <p v-if="loading" class="muted o7">Loading…</p>
      <p v-else-if="!rows.length" class="muted o7" style="line-height: 1.6">
        Nothing logged {{ isThisMonth ? "this month yet" : "this month" }}. Use Quick add, or tell Claude: <em>"Spent 142 on chicken."</em>
      </p>
      <section v-for="g in groups" :id="`day-${g.day}`" :key="g.day" class="day o7">
        <div class="dayhead">
          <span>{{ dayLabel(g.day) }}</span>
          <span class="dh-r">
            <span v-if="g.got" class="dh-in">+{{ baht0(g.got) }} in</span>
            <span v-if="g.other" class="dh-other">{{ baht0(g.other) }} business</span>
            <span :class="{ 'dh-over': ov?.budget && g.spending > ov.budget.dailyTarget }">{{ baht(g.spending) }}</span>
          </span>
        </div>
        <ul>
          <li v-for="e in g.items" :key="e.id" :class="{ editing: editing?.id === e.id }">
            <button type="button" class="entry" @click="openEdit(e)">
              <span class="cat-ic"><UiIcon :name="CATEGORY_ICONS[e.category] ?? 'circle-ellipsis'" :size="17" /></span>
              <span class="what">
                <span class="note">{{ e.note || e.category }}</span>
                <span class="sub">{{ e.category }} · {{ e.kind === "in" ? "Money in" : e.need ? "Need" : "Want" }}<template v-if="e.source === 'bank'"> · bank</template><template v-if="e.source === 'recurring'"> · repeat</template></span>
              </span>
              <span class="amt-r" :class="{ 'in-c': e.kind === 'in' }">{{ e.kind === "in" ? "+" : "" }}{{ e.currency === "THB" ? baht(e.amount) : `${e.amount} ${e.currency}` }}</span>
            </button>
            <!-- inline editor -->
            <form v-if="editing?.id === e.id" class="editor" @submit.prevent="saveEdit">
              <input v-model="editing.note" class="in" maxlength="200" placeholder="What was it?" aria-label="Note" />
              <div class="seg" role="group" aria-label="Money out or in">
                <button type="button" :class="{ on: editing.kind === 'out' }" @click="switchEditKind('out')">Money out</button>
                <button type="button" :class="{ on: editing.kind === 'in' }" @click="switchEditKind('in')">Money in</button>
              </div>
              <div class="chips wrap-chips" role="listbox" aria-label="Category">
                <button v-for="c in editing.kind === 'in' ? INCOME : CATEGORIES" :key="c" type="button" role="option" :aria-selected="editing.category === c"
                  class="chip" :class="{ on: editing.category === c }" @click="editing.category = c; editing.need = NEEDS.has(c)">
                  <UiIcon :name="CATEGORY_ICONS[c] ?? 'circle-ellipsis'" :size="14" />{{ c }}
                </button>
              </div>
              <div class="row">
                <div v-if="editing.kind === 'out'" class="seg" role="tablist" aria-label="Need or want">
                  <button type="button" :class="{ on: editing.need }" @click="editing.need = true">Need</button>
                  <button type="button" :class="{ on: !editing.need }" @click="editing.need = false">Want</button>
                </div>
                <button type="button" class="link danger" @click="remove(e)"><UiIcon name="trash-2" :size="15" />Delete</button>
                <span class="grow" />
                <button type="button" class="link" @click="editing = null">Cancel</button>
                <button class="btn" type="submit">Save</button>
              </div>
            </form>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { CATEGORY_ICONS } from "~/utils/icons";

const CATEGORIES = ["Food", "Groceries", "Transport", "Bills", "Rent", "Health", "Personal care", "Shopping", "Fun",
  "Subscriptions", "Learning", "Gifts", "Travel", "Visa & fees", "Betting", "Loans", "Family", "Business", "Transfers abroad", "Other"] as const;
const INCOME = ["Salary", "Freelance", "Business income", "Paid back", "Refund", "Gift", "Other income"] as const;
// Categories that are usually needs; picking one sets the toggle (you can still flip it).
const NEEDS = new Set(["Food", "Groceries", "Transport", "Bills", "Rent", "Health", "Learning", "Visa & fees", "Loans"]);

interface Expense { id: string; kind: "in" | "out"; spent_on: string; amount: number; currency: string; category: string; need: boolean; note: string; source: string }
interface Totals { total: number; needs: number; wants: number; everyday: number; byCategory: Record<string, number> }
interface SpendingData {
  totals: Record<string, Totals>; expenses: Expense[];
  daily: { day: string; everyday: number; all: number }[];
  budget: { monthly: number; spent: number; left: number; daysLeft: number; perDayLeft: number | null } | null;
  settings: { monthlyBudget: number | null; bigItem: number; bigDay: number };
  toCheck: { items: Expense[]; days: { day: string; amount: number }[] };
  outsideBudget: string[];
  overview: Overview;
  balance: Balance;
}
interface Overview {
  month: string; daysCounted: number; daysInMonth: number;
  spending: { total: number; perDay: number; needs: number; wants: number; byCategory: { category: string; amount: number }[]; noSpendDays: number };
  pace: { last7Total: number; last7PerDay: number; earlierPerDay: number | null; projected: number; daysLeft: number };
  budget: { monthly: number; left: number; dailyTarget: number; daysUnder: number; daysOver: number; underPaceBy: number; perDayLeft: number | null; projectedLeft: number } | null;
  otherMoneyOut: { total: number; byCategory: { category: string; amount: number }[] };
  moneyIn: { total: number; byCategory: { category: string; amount: number }[] };
  moneyOut: number;
  net: number;
}
interface BalanceCheck { id: string; day: string; amount: number; expected: number | null; note: string; created_at: string; gap?: number | null }
interface Balance {
  expected: number | null;
  lastCheck: BalanceCheck | null;
  sinceCheck: { moneyIn: number; moneyOut: number; entries: number } | null;
  tolerance: number;
}
interface Recurring { id: string; amount: number; category: string; need: boolean; note: string; day_of_month: number }

const emit = defineEmits<{ (e: "error", text: string): void; (e: "message", text: string): void }>();
const bangkokToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const today = ref(bangkokToday());
const month = ref(today.value.slice(0, 7));
const data = ref<SpendingData | null>(null);
const loading = ref(true);
const recurring = ref<Recurring[]>([]);
const form = reactive({ amount: "", note: "", category: "Food" as string, need: true, date: today.value });
const quick = ref("");
const preview = ref<{ day: string; items: { amount: number; note: string; category: string }[]; skipped: string[] }>({ day: "", items: [], skipped: [] });
const editBudget = ref(false);
const budgetInput = ref("");
const rec = reactive({ note: "", amount: "", day: 1, category: "Bills" as string });
const editing = ref<{ id: string; kind: "in" | "out"; note: string; category: string; need: boolean } | null>(null);
const kind = ref<"in" | "out">("out");
const checking = ref(false);
const balInput = ref("");
const balNote = ref("");
const lastResult = ref<{ ok: boolean; text: string } | null>(null);

const rows = computed(() => data.value?.expenses ?? []);
const outsideBudget = computed(() => data.value?.outsideBudget ?? ["Business", "Transfers abroad", "Loans", "Family"]);
const budget = computed(() => data.value?.budget ?? null);
const toCheck = computed(() => data.value?.toCheck ?? { items: [], days: [] });
const validAmount = computed(() => Number(form.amount.replace(/,/g, "")) > 0);
const t = computed<Totals>(() => data.value?.totals.THB ?? { total: 0, needs: 0, wants: 0, everyday: 0, byCategory: {} });
const isThisMonth = computed(() => month.value === today.value.slice(0, 7));
const ov = computed(() => data.value?.overview ?? null);
const bal = computed(() => data.value?.balance ?? null);
const validBalance = computed(() => balInput.value.trim() !== "" && Number.isFinite(Number(balInput.value.replace(/,/g, ""))));
const checkWhen = computed(() => {
  const c = bal.value?.lastCheck;
  if (!c) return "";
  const d = dayLabel(c.day);
  return d === "Today" || d === "Yesterday" ? d.toLowerCase() : `on ${d}`;
});
const sp = computed(() => ov.value?.spending ?? { total: 0, perDay: 0, needs: 0, wants: 0, byCategory: [], noSpendDays: 0 });
const maxCat = computed(() => Math.max(1, ...sp.value.byCategory.map((c) => c.amount)));
/** Last 7 days against the days before, when there are enough of both to compare. */
const paceChange = computed(() => {
  const p = ov.value?.pace;
  if (!p || !p.earlierPerDay || (ov.value?.daysCounted ?? 0) < 10) return null;
  const pct = Math.round((100 * Math.abs(p.last7PerDay - p.earlierPerDay)) / p.earlierPerDay);
  return pct ? { down: p.last7PerDay < p.earlierPerDay, pct } : null;
});
const groups = computed(() => {
  const m = new Map<string, Expense[]>();
  for (const e of rows.value) m.set(e.spent_on, [...(m.get(e.spent_on) ?? []), e]);
  const thb = (xs: Expense[]) => xs.filter((i) => i.currency === "THB");
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, items]) => ({
    day, items,
    spending: thb(items).filter((i) => i.kind !== "in" && !outsideBudget.value.includes(i.category)).reduce((s, i) => s + i.amount, 0),
    other: thb(items).filter((i) => i.kind !== "in" && outsideBudget.value.includes(i.category)).reduce((s, i) => s + i.amount, 0),
    got: thb(items).filter((i) => i.kind === "in").reduce((s, i) => s + i.amount, 0),
  }));
});

const monthLabel = computed(() =>
  new Date(month.value + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }),
);
const monthName = computed(() => new Date(month.value + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }));
const baht0 = (n: number) => "฿" + Math.round(n).toLocaleString("en-US");
const baht = (n: number) => "฿" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
function dayLabel(d: string) {
  if (d === today.value) return "Today";
  const y = new Date(today.value + "T00:00:00Z");
  y.setUTCDate(y.getUTCDate() - 1);
  if (d === y.toISOString().slice(0, 10)) return "Yesterday";
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}
function pick(c: string) {
  form.category = c;
  form.need = kind.value === "in" || NEEDS.has(c);
}
function setKind(k: "in" | "out") {
  kind.value = k;
  form.category = k === "in" ? "Salary" : "Food";
  form.need = true;
  quick.value = "";
}
function switchEditKind(k: "in" | "out") {
  if (!editing.value || editing.value.kind === k) return;
  editing.value.kind = k;
  editing.value.category = k === "in" ? "Other income" : "Other";
  editing.value.need = true;
}

async function saveBalance() {
  const amount = Number(balInput.value.replace(/,/g, ""));
  try {
    const r = await $fetch<{ expected: number | null; gap: number | null; matches: boolean | null; tolerance: number }>(
      "/api/admin/life/spending/balance", { method: "POST", body: { amount, note: balNote.value.trim() || undefined } });
    if (r.gap == null) lastResult.value = { ok: true, text: `Counting from ${baht0(amount)}. Check again in a few days to see if anything's missing.` };
    else if (r.matches) lastResult.value = { ok: true, text: r.gap === 0 ? "Exactly what the app expected." : `Matches. The app was off by ${baht0(Math.abs(r.gap))}, within your ${baht0(r.tolerance)}.` };
    else if (r.gap < 0) lastResult.value = { ok: false, text: `Your bank has ${baht0(-r.gap)} less than the app expected (${baht0(r.expected!)}). Something went out that isn't logged.` };
    else lastResult.value = { ok: false, text: `Your bank has ${baht0(r.gap)} more than the app expected (${baht0(r.expected!)}). Money came in that isn't logged, or a spend was logged twice.` };
    checking.value = false;
    balInput.value = "";
    balNote.value = "";
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}
function shift(n: number) {
  const [y, m] = month.value.split("-").map(Number);
  month.value = new Date(Date.UTC(y!, m! - 1 + n, 1)).toISOString().slice(0, 7);
}

async function load() {
  loading.value = true;
  const [y, m] = month.value.split("-").map(Number);
  const last = new Date(Date.UTC(y!, m!, 0)).toISOString().slice(0, 10);
  try {
    const [r, rc] = await Promise.all([
      $fetch<SpendingData>("/api/admin/life/spending", { query: { from: month.value + "-01", to: last } }),
      $fetch<{ recurring: Recurring[] }>("/api/admin/life/spending/recurring"),
    ]);
    data.value = r;
    recurring.value = rc.recurring;
    if (!budgetInput.value && r.settings.monthlyBudget) budgetInput.value = String(r.settings.monthlyBudget);
  } catch (e) {
    emit("error", errText(e));
  } finally {
    loading.value = false;
  }
}

// Quick add: preview as you type, save on Enter.
let timer: ReturnType<typeof setTimeout> | undefined;
watch(quick, (v) => {
  clearTimeout(timer);
  if (!v.trim()) { preview.value = { day: "", items: [], skipped: [] }; return; }
  timer = setTimeout(async () => {
    try {
      preview.value = await $fetch("/api/admin/life/spending/quick", { method: "POST", body: { text: v, date: today.value, preview: true, kind: kind.value } });
    } catch { /* show nothing while typing */ }
  }, 250);
});
async function quickSave() {
  if (!quick.value.trim()) return;
  try {
    const r = await $fetch<{ saved: Expense[]; skipped: string[] }>("/api/admin/life/spending/quick", { method: "POST", body: { text: quick.value, date: today.value, kind: kind.value } });
    emit("message", `Added ${r.saved.length} entr${r.saved.length === 1 ? "y" : "ies"} · ${baht(r.saved.reduce((s, e) => s + e.amount, 0))}`);
    quick.value = "";
    preview.value = { day: "", items: [], skipped: [] };
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}

async function save() {
  const amount = Number(form.amount.replace(/,/g, ""));
  if (!(amount > 0)) return;
  try {
    await $fetch("/api/admin/life/spending", {
      method: "POST",
      body: { kind: kind.value, amount, note: form.note.trim(), category: form.category, need: form.need, date: form.date || today.value },
    });
    emit("message", `Saved ${baht(amount)}${form.note.trim() ? " · " + form.note.trim() : ""}.`);
    form.amount = "";
    form.note = "";
    month.value = (form.date || today.value).slice(0, 7);
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}

async function saveBudget() {
  const v = Number(budgetInput.value.replace(/,/g, ""));
  try {
    await $fetch("/api/admin/life/spending/settings", { method: "POST", body: { monthlyBudget: v > 0 ? v : null } });
    editBudget.value = false;
    emit("message", v > 0 ? `Budget set to ${baht(v)} a month.` : "Budget removed.");
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}

async function addRecurring() {
  try {
    await $fetch("/api/admin/life/spending/recurring", {
      method: "POST",
      body: { amount: Number(rec.amount), note: rec.note.trim(), dayOfMonth: rec.day, category: rec.category, need: NEEDS.has(rec.category) },
    });
    Object.assign(rec, { note: "", amount: "", day: 1, category: "Bills" });
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}
async function stopRecurring(r: Recurring) {
  if (!confirm(`Stop "${r.note || r.category}"? Entries it already added stay.`)) return;
  try {
    await $fetch(`/api/admin/life/spending/recurring/${r.id}`, { method: "DELETE" });
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}

function openEdit(e: Expense) {
  editing.value = editing.value?.id === e.id ? null : { id: e.id, kind: e.kind ?? "out", note: e.note, category: e.category, need: e.need };
  if (editing.value) setTimeout(() => document.getElementById(`day-${e.spent_on}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
}
function jumpTo(day: string) {
  document.getElementById(`day-${day}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
async function saveEdit() {
  if (!editing.value) return;
  const { id, ...patch } = editing.value;
  try {
    await $fetch(`/api/admin/life/spending/${id}`, { method: "PATCH", body: { ...patch, note: patch.note.trim() } });
    editing.value = null;
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}
async function remove(e: Expense) {
  if (!confirm(`Delete ${baht(e.amount)} ${e.note || e.category}?`)) return;
  try {
    await $fetch(`/api/admin/life/spending/${e.id}`, { method: "DELETE" });
    editing.value = null;
    await load();
  } catch (err) {
    emit("error", errText(err));
  }
}

function errText(e: unknown) {
  const d = (e as { data?: { message?: string } })?.data;
  return d?.message || (e instanceof Error ? e.message : String(e));
}

watch(month, load);
onMounted(load);
</script>

<style scoped>
.left-card { padding: 18px; }
.h-big.neg { color: #b00020; }
.in-c { color: #1a7f37; }
.out-c { color: #b00020; }
.match { display: flex; gap: 8px; align-items: flex-start; margin: 10px 0 0; padding: 10px 12px; border-radius: 10px; font-size: 13px; line-height: 1.45; }
.match.good { background: #eef7f0; color: #145c2a; }
.match.bad { background: #fdf0f0; color: #8a1020; }
.match :deep(svg) { flex: none; margin-top: 1px; }
.flow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid #ececE8; }
.flow div { display: grid; gap: 2px; min-width: 0; }
.flow span { font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #8a8a8a; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.flow strong { font-size: 16px; font-variant-numeric: tabular-nums; }
.bform { display: grid; gap: 8px; margin-top: 10px; }
.dh-in { font-size: 12px; color: #1a7f37; font-weight: 600; }
.hero { padding: 18px; }
.h-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.h-label { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #6f6f6f; font-weight: 700; }
.bform { margin-top: 10px; }
.h-main { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; margin-top: 6px; }
.h-big { font-size: 40px; font-weight: 700; letter-spacing: -0.03em; color: #111; line-height: 1.05; font-variant-numeric: tabular-nums; }
.h-per { font-size: 15px; color: #3c3c3a; font-weight: 600; }
.h-left { margin: 0; font-size: 15px; color: #1a7f37; }
.h-left strong { font-size: 17px; }
.h-left.over { color: #b00020; }
.h-sub { margin: 4px 0 0; font-size: 13px; color: #3c3c3a; }
.stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; margin: 16px 0 0; padding-top: 14px; border-top: 1px solid #ececE8; }
.stats > div { min-width: 0; }
.stats dt { font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #8a8a8a; font-weight: 700; }
.stats dd { margin: 3px 0 0; font-size: 20px; font-weight: 700; color: #111; font-variant-numeric: tabular-nums; }
.stats dd small { font-size: 12px; font-weight: 500; color: #6f6f6f; }
.delta { margin: 2px 0 0; font-size: 12px; font-weight: 600; }
.delta.good { color: #1a7f37; }
.delta.bad { color: #b00020; }
.other .b-head strong { font-size: 16px; }
.orow { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-top: 1px solid #ececE8; font-size: 14px; }
.orow:first-child { border-top: 0; }
.dh-r { display: inline-flex; align-items: baseline; gap: 8px; }
.dh-other { font-size: 12px; color: #9a9a96; font-weight: 500; }
.dh-over { color: #b00020; }
.muted { color: #8a8a8a; font-size: 13px; }
.small { font-size: 12px; }
.layout { display: grid; gap: 14px; }
/* Phone: one column, panels in a useful order */
.col-a, .col-b { display: contents; }
.o0 { order: 0; } .o1 { order: 1; } .o2 { order: 2; } .o3 { order: 3; } .o4 { order: 4; } .o5 { order: 5; } .o6 { order: 6; } .o7 { order: 7; }
@media (min-width: 1000px) {
  .layout { grid-template-columns: 380px minmax(0, 1fr); gap: 24px; align-items: start; }
  .col-a, .col-b { display: grid; gap: 14px; align-content: start; min-width: 0; }
}
.panel { background: #fff; border: 1px solid #e4e4e0; border-radius: 14px; padding: 16px; min-width: 0; }
.panel h3 { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; font-size: 14px; font-weight: 700; }

.b-head { display: flex; justify-content: space-between; align-items: center; }
.b-head h3 { margin: 0; }
.b-main { display: flex; align-items: baseline; gap: 8px; margin-top: 10px; }
.b-left { font-size: 30px; font-weight: 700; letter-spacing: -0.02em; color: #111; }
.b-left.over { color: #b00020; }
.b-of { font-size: 13px; color: #6f6f6f; }
.b-bar { height: 8px; border-radius: 4px; background: #f0f0ec; overflow: hidden; margin: 10px 0 8px; }
.b-bar span { display: block; height: 100%; background: #111; border-radius: 4px; }
.b-bar span.over { background: #b00020; }
.b-sub { margin: 0; font-size: 13px; color: #3c3c3a; }
.b-note { margin: 6px 0 0; font-size: 11px; color: #9a9a96; }
.link-btn { border: 0; background: none; font-size: 13px; color: #3c3c3a; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; padding: 0; }
.budget form { margin-top: 12px; }

.quick { display: flex; gap: 8px; }
.quick .in { flex: 1; }
.preview { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; align-items: center; }
.chip.ro { cursor: default; background: #f7f7f4; }
.chip.ro em { font-style: normal; color: #9a9a96; font-size: 11px; }
.more { margin-top: 12px; }
.more summary { cursor: pointer; font-size: 13px; color: #6f6f6f; }
.add { display: grid; gap: 12px; margin-top: 12px; }
.amount { display: flex; align-items: baseline; gap: 6px; border-bottom: 1px solid #e4e4e0; padding-bottom: 6px; }
.cur { font-size: 24px; font-weight: 700; color: #8a8a8a; }
.amt { border: 0; outline: none; font-size: 32px; font-weight: 700; letter-spacing: -0.02em; width: 100%; min-width: 0; background: transparent; color: #111; }
.in { font-size: 16px; padding: 10px 12px; border: 1px solid #d9d9d5; border-radius: 10px; background: #fff; min-width: 0; box-sizing: border-box; }
.chips { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
.chips::-webkit-scrollbar { display: none; }
.wrap-chips { flex-wrap: wrap; overflow: visible; }
.chip { flex: none; display: inline-flex; align-items: center; gap: 6px; border: 1px solid #d9d9d5; background: #fff; color: #3c3c3a;
  border-radius: 99px; padding: 6px 11px; font-size: 13px; cursor: pointer; }
.chip.on { background: #111; border-color: #111; color: #fff; }
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.grow { flex: 1; }
.date { flex: 1 1 130px; }
.seg { display: inline-flex; border: 1px solid #d9d9d5; border-radius: 99px; padding: 2px; background: #fff; }
.seg button { border: 0; background: transparent; padding: 7px 14px; border-radius: 99px; font-size: 13px; color: #6f6f6f; cursor: pointer; }
.seg button.on { background: #111; color: #fff; }
.btn { border: 0; background: #111; color: #fff; font-weight: 700; font-size: 14px; padding: 10px 20px; border-radius: 99px; cursor: pointer; }
.btn:disabled { opacity: 0.35; cursor: default; }
.unit-in { position: relative; display: flex; align-items: center; }
.unit-in .in { width: 100%; padding-right: 92px; }
.unit-in em { position: absolute; right: 12px; font-style: normal; font-size: 13px; color: #8a8a8a; pointer-events: none; }

.split-head { display: flex; justify-content: space-between; font-size: 13px; color: #3c3c3a; margin-bottom: 8px; }
.split { display: flex; gap: 2px; height: 10px; }
.split span { flex-basis: 0; min-width: 0; }
.needs { background: #111; border-radius: 5px 0 0 5px; }
.wants { background: #b3b3af; border-radius: 0 5px 5px 0; }
.rows { display: grid; gap: 10px; }
.crow { display: grid; grid-template-columns: 130px minmax(0, 1fr) 84px; align-items: center; gap: 10px; font-size: 13px; }
.clabel { display: flex; align-items: center; gap: 6px; color: #3c3c3a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.clabel :deep(svg) { color: #8a8a8a; }
.cnum { font-weight: 700; color: #111; text-align: right; }
.track { height: 8px; background: #f0f0ec; border-radius: 4px; overflow: hidden; }
.fill { display: block; height: 100%; background: #111; border-radius: 4px; }

.rec { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 8px; }
.rec li { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.rec .rn { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rec-add { display: flex; flex-wrap: wrap; gap: 8px; }
.rec-add .grow { flex: 1 1 140px; }
.w-amt { width: 90px; }

.monthbar { display: flex; align-items: center; justify-content: space-between; }
.monthbar h3 { margin: 0; font-size: 16px; font-weight: 700; }
.nav { display: inline-flex; align-items: center; justify-content: center; border: 1px solid #d9d9d5; background: #fff; width: 36px; height: 36px;
  border-radius: 50%; cursor: pointer; color: #111; }
.nav:disabled { opacity: 0.3; cursor: default; }

.check { border-color: #f3c7a8; background: #fffaf6; }
.ck { list-style: none; margin: 10px 0 0; padding: 0; display: grid; }
.ck-row { width: 100%; display: grid; grid-template-columns: 90px minmax(0, 1fr) auto; gap: 10px; align-items: center; border: 0; background: none;
  padding: 9px 0; border-top: 1px solid #f3e3d6; font-size: 13px; text-align: left; cursor: pointer; color: #111; }
.ck li:first-child .ck-row { border-top: 0; }
.ck-note { color: #6f6f6f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.list-title { font-size: 16px; font-weight: 700; margin: 8px 0 0; }
.day { scroll-margin-top: 16px; }
.dayhead { display: flex; justify-content: space-between; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #6f6f6f; padding: 0 4px 6px; }
.day ul { list-style: none; margin: 0; padding: 0; background: #fff; border: 1px solid #e4e4e0; border-radius: 14px; overflow: hidden; }
.day li + li { border-top: 1px solid #efefeb; }
.day li.editing { background: #fafaf8; }
.entry { width: 100%; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 10px 14px 10px 12px;
  border: 0; background: none; text-align: left; cursor: pointer; }
.entry:hover { background: #fafaf8; }
.cat-ic { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 10px; background: #f0f0ec; color: #3c3c3a; }
.what { display: grid; min-width: 0; }
.note { font-size: 15px; font-weight: 600; color: #111; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sub { font-size: 12px; color: #8a8a8a; margin-top: 2px; }
.amt-r { font-size: 15px; font-weight: 700; color: #111; }
.editor { display: grid; gap: 10px; padding: 0 14px 14px; }
.link { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; cursor: pointer; font-size: 13px; color: #3c3c3a; padding: 0; }
.danger { color: #b00020; }
.x { border: 0; background: none; color: #b3b3af; cursor: pointer; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; }
</style>
