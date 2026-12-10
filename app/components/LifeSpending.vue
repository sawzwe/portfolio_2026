<!-- components/LifeSpending.vue — spending log (private, /admin/life).
     Quick add at the top, month total with needs vs wants, totals per category,
     then every entry grouped by day. Amounts are baht unless saved otherwise. -->
<template>
  <div class="layout">
    <div class="col-a">
      <!-- Quick add -->
      <form class="panel add" @submit.prevent="save">
        <div class="amount">
          <span class="cur">฿</span>
          <input v-model="form.amount" class="amt" inputmode="decimal" placeholder="0" aria-label="Amount in baht" required />
        </div>
        <input v-model="form.note" class="in" maxlength="200" placeholder="What was it? e.g. chicken" aria-label="Note" />
        <div class="chips" role="listbox" aria-label="Category">
          <button v-for="c in CATEGORIES" :key="c" type="button" role="option" :aria-selected="form.category === c"
            class="chip" :class="{ on: form.category === c }" @click="pick(c)">
            <UiIcon :name="CATEGORY_ICONS[c] ?? 'circle-ellipsis'" :size="15" />{{ c }}
          </button>
        </div>
        <div class="row">
          <div class="seg" role="tablist" aria-label="Need or want">
            <button type="button" :class="{ on: form.need }" @click="form.need = true">Need</button>
            <button type="button" :class="{ on: !form.need }" @click="form.need = false">Want</button>
          </div>
          <input v-model="form.date" type="date" class="in date" :max="today" aria-label="Date" />
          <button class="btn" type="submit" :disabled="!validAmount">Add</button>
        </div>
      </form>

      <!-- Month -->
      <div class="monthbar">
        <button type="button" class="nav" aria-label="Previous month" @click="shift(-1)"><UiIcon name="chevron-left" :size="18" /></button>
        <h3>{{ monthLabel }}</h3>
        <button type="button" class="nav" aria-label="Next month" :disabled="month >= today.slice(0, 7)" @click="shift(1)"><UiIcon name="chevron-right" :size="18" /></button>
      </div>

      <div class="tiles">
        <div class="tile"><div class="v">{{ baht(t.total) }}</div><div class="l">Spent</div></div>
        <div class="tile"><div class="v">{{ baht(todayTotal) }}</div><div class="l">{{ isThisMonth ? "Today" : "Per day" }}</div></div>
      </div>

      <section v-if="t.total" class="panel">
        <div class="split-head"><span>Needs <strong>{{ baht(t.needs) }}</strong></span><span>Wants <strong>{{ baht(t.wants) }}</strong></span></div>
        <div class="split" aria-hidden="true">
          <span class="needs" :style="{ flexGrow: t.needs }" /><span class="wants" :style="{ flexGrow: t.wants }" />
        </div>

        <h3 style="margin-top: 18px">By category</h3>
        <div class="rows">
          <div v-for="c in byCat" :key="c.name" class="crow">
            <span class="clabel"><UiIcon :name="CATEGORY_ICONS[c.name] ?? 'circle-ellipsis'" :size="15" />{{ c.name }}</span>
            <span class="track"><span class="fill" :style="{ width: (100 * c.amount) / maxCat + '%' }" /></span>
            <span class="cnum">{{ baht(c.amount) }}</span>
          </div>
        </div>
      </section>
    </div>

    <div class="col-b">
      <h3 class="list-title">Entries</h3>
      <p v-if="loading" class="muted">Loading…</p>
      <p v-else-if="!rows.length" class="muted" style="line-height: 1.6">
        Nothing logged {{ isThisMonth ? "this month yet" : "this month" }}. Add one, or tell Claude: <em>"Spent 142 on chicken."</em>
      </p>

      <section v-for="g in groups" :key="g.day" class="day">
        <div class="dayhead"><span>{{ dayLabel(g.day) }}</span><span>{{ baht(g.total) }}</span></div>
        <ul>
          <li v-for="e in g.items" :key="e.id">
            <span class="cat-ic"><UiIcon :name="CATEGORY_ICONS[e.category] ?? 'circle-ellipsis'" :size="17" /></span>
            <div class="what">
              <div class="note">{{ e.note || e.category }}</div>
              <div class="sub">{{ e.category }} · {{ e.need ? "Need" : "Want" }}</div>
            </div>
            <div class="amt-r">{{ e.currency === "THB" ? baht(e.amount) : `${e.amount} ${e.currency}` }}</div>
            <button type="button" class="x" :aria-label="`Delete ${e.note || e.category}`" @click="remove(e)"><UiIcon name="x" :size="16" /></button>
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
  "Subscriptions", "Learning", "Gifts", "Travel", "Other"] as const;
// Categories that are usually needs; picking one sets the toggle (you can still flip it).
const NEEDS = new Set(["Food", "Groceries", "Transport", "Bills", "Rent", "Health", "Learning"]);

interface Expense { id: string; spent_on: string; amount: number; currency: string; category: string; need: boolean; note: string }
interface Totals { total: number; needs: number; wants: number; byCategory: Record<string, number> }

const emit = defineEmits<{ (e: "error", text: string): void; (e: "message", text: string): void }>();
const bangkokToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const today = ref(bangkokToday());
const month = ref(today.value.slice(0, 7));
const rows = ref<Expense[]>([]);
const totals = ref<Record<string, Totals>>({});
const loading = ref(true);
const form = reactive({ amount: "", note: "", category: "Food" as string, need: true, date: today.value });

const validAmount = computed(() => Number(form.amount.replace(/,/g, "")) > 0);
const t = computed<Totals>(() => totals.value.THB ?? { total: 0, needs: 0, wants: 0, byCategory: {} });
const isThisMonth = computed(() => month.value === today.value.slice(0, 7));
const daysInView = computed(() => {
  if (isThisMonth.value) return Number(today.value.slice(8, 10));
  const [y, m] = month.value.split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
});
const todayTotal = computed(() =>
  isThisMonth.value
    ? rows.value.filter((e) => e.spent_on === today.value && e.currency === "THB").reduce((s, e) => s + e.amount, 0)
    : Math.round(t.value.total / daysInView.value),
);
const byCat = computed(() =>
  Object.entries(t.value.byCategory).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
);
const maxCat = computed(() => Math.max(1, ...byCat.value.map((c) => c.amount)));
const groups = computed(() => {
  const m = new Map<string, Expense[]>();
  for (const e of rows.value) m.set(e.spent_on, [...(m.get(e.spent_on) ?? []), e]);
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, items]) => ({
    day, items, total: items.filter((i) => i.currency === "THB").reduce((s, i) => s + i.amount, 0),
  }));
});

const monthLabel = computed(() =>
  new Date(month.value + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }),
);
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
  form.need = NEEDS.has(c);
}
function shift(n: number) {
  const [y, m] = month.value.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + n, 1));
  month.value = d.toISOString().slice(0, 7);
}

async function load() {
  loading.value = true;
  const [y, m] = month.value.split("-").map(Number);
  const last = new Date(Date.UTC(y!, m!, 0)).toISOString().slice(0, 10);
  try {
    const r = await $fetch<{ totals: Record<string, Totals>; expenses: Expense[] }>("/api/admin/life/spending", {
      query: { from: month.value + "-01", to: last },
    });
    rows.value = r.expenses;
    totals.value = r.totals;
  } catch (e) {
    emit("error", errText(e));
  } finally {
    loading.value = false;
  }
}

async function save() {
  const amount = Number(form.amount.replace(/,/g, ""));
  if (!(amount > 0)) return;
  try {
    await $fetch("/api/admin/life/spending", {
      method: "POST",
      body: { amount, note: form.note.trim(), category: form.category, need: form.need, date: form.date || today.value },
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

async function remove(e: Expense) {
  if (!confirm(`Delete ${baht(e.amount)} ${e.note || e.category}?`)) return;
  try {
    await $fetch(`/api/admin/life/spending/${e.id}`, { method: "DELETE" });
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
.layout { display: grid; gap: 0; }
@media (min-width: 1000px) {
  .layout { grid-template-columns: 400px minmax(0, 1fr); gap: 28px; align-items: start; }
  .col-a { position: sticky; top: 24px; }
  .col-b .list-title { margin-top: 0; }
  .chips { flex-wrap: wrap; overflow: visible; }
}
.list-title { font-size: 16px; font-weight: 700; margin: 22px 0 10px; }
.chip { display: inline-flex; align-items: center; gap: 6px; }
.clabel { display: flex; align-items: center; gap: 6px; }
.clabel :deep(svg) { color: #8a8a8a; }
.nav { display: inline-flex; align-items: center; justify-content: center; }
.cat-ic { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 10px;
  background: #f0f0ec; color: #3c3c3a; }
.x { display: inline-flex; align-items: center; justify-content: center; }
.muted { color: #8a8a8a; font-size: 13px; }
.panel { background: #fff; border: 1px solid #e4e4e0; border-radius: 14px; padding: 16px; margin-bottom: 14px; }
.panel h3 { margin: 0 0 12px; font-size: 14px; font-weight: 700; }

.add { display: grid; gap: 12px; }
.amount { display: flex; align-items: baseline; gap: 6px; border-bottom: 1px solid #e4e4e0; padding-bottom: 6px; }
.cur { font-size: 28px; font-weight: 700; color: #8a8a8a; }
.amt { border: 0; outline: none; font-size: 40px; font-weight: 700; letter-spacing: -0.02em; width: 100%; min-width: 0; background: transparent; color: #111; }
.in { font-size: 16px; padding: 10px 12px; border: 1px solid #d9d9d5; border-radius: 10px; background: #fff; min-width: 0; }
.chips { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
.chips::-webkit-scrollbar { display: none; }
.chip { flex: none; border: 1px solid #d9d9d5; background: #fff; color: #3c3c3a; border-radius: 99px; padding: 7px 12px; font-size: 13px; cursor: pointer; }
.chip.on { background: #111; border-color: #111; color: #fff; }
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.date { flex: 1 1 130px; }
.seg { display: inline-flex; border: 1px solid #d9d9d5; border-radius: 99px; padding: 2px; background: #fff; }
.seg button { border: 0; background: transparent; padding: 7px 14px; border-radius: 99px; font-size: 13px; color: #6f6f6f; cursor: pointer; }
.seg button.on { background: #111; color: #fff; }
.btn { border: 0; background: #111; color: #fff; font-weight: 700; font-size: 14px; padding: 11px 22px; border-radius: 99px; cursor: pointer; }
.btn:disabled { opacity: 0.35; cursor: default; }

.monthbar { display: flex; align-items: center; justify-content: space-between; margin: 18px 0 10px; }
.monthbar h3 { margin: 0; font-size: 16px; font-weight: 700; }
.nav { border: 1px solid #d9d9d5; background: #fff; width: 36px; height: 36px; border-radius: 50%; font-size: 20px; line-height: 1; cursor: pointer; color: #111; }
.nav:disabled { opacity: 0.3; cursor: default; }
.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
.tile { background: #fff; border: 1px solid #e4e4e0; border-radius: 14px; padding: 14px 16px; }
.tile .v { font-size: 26px; font-weight: 700; letter-spacing: -0.02em; color: #111; }
.tile .l { margin-top: 4px; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #6f6f6f; }

.split-head { display: flex; justify-content: space-between; font-size: 13px; color: #3c3c3a; margin-bottom: 8px; }
.split { display: flex; gap: 2px; height: 10px; }
.split span { flex-basis: 0; min-width: 0; }
.needs { background: #111; border-radius: 5px 0 0 5px; }
.wants { background: #b3b3af; border-radius: 0 5px 5px 0; }
.rows { display: grid; gap: 10px; }
.crow { display: grid; grid-template-columns: 130px 1fr auto; align-items: center; gap: 10px; font-size: 13px; }
.clabel { color: #3c3c3a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cnum { font-weight: 700; color: #111; text-align: right; }
.track { height: 8px; background: #f0f0ec; border-radius: 4px; overflow: hidden; }
.fill { display: block; height: 100%; background: #111; border-radius: 4px; }

.day { margin-bottom: 14px; }
.dayhead { display: flex; justify-content: space-between; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #6f6f6f; padding: 0 4px 6px; }
.day ul { list-style: none; margin: 0; padding: 0; background: #fff; border: 1px solid #e4e4e0; border-radius: 14px; }
.day li { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto 32px; align-items: center; gap: 12px; padding: 10px 6px 10px 12px; }
.day li + li { border-top: 1px solid #efefeb; }
.note { font-size: 15px; font-weight: 600; color: #111; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sub { font-size: 12px; color: #8a8a8a; margin-top: 2px; }
.amt-r { font-size: 15px; font-weight: 700; color: #111; }
.x { border: 0; background: none; color: #b3b3af; font-size: 20px; cursor: pointer; width: 32px; height: 32px; }
</style>
