// shared/spending.ts — money rules used by both the page and the server: categories,
// the one-line parser ("rice 60, BTS 32"), and every number the Spending page shows.
// The page works its totals out from the entries, so an entry added on screen
// changes the budget bar, the chart and the money left straight away.

export type MoneyKind = "in" | "out";

export const EXPENSE_CATEGORIES = [
  "Food",
  "Groceries",
  "Transport",
  "Bills",
  "Rent",
  "Health",
  "Personal care",
  "Shopping",
  "Fun",
  "Subscriptions",
  "Learning",
  "Gifts",
  "Travel",
  "Visa & fees",
  "Betting",
  "Loans",
  "Family",
  "Business",
  "Transfers abroad",
  "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** Money that comes in. */
export const INCOME_CATEGORIES = ["Salary", "Freelance", "From family", "Paid back", "Business income", "Refund", "Gift", "Other income"] as const;
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export const ALL_CATEGORIES = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES] as const;

/** Money out that isn't personal spending. Shown on its own line and kept out of the budget. */
export const OUTSIDE_BUDGET: readonly string[] = ["Business"];

export interface Entry {
  id: string;
  kind: MoneyKind;
  spent_on: string; // YYYY-MM-DD, Bangkok
  amount: number;
  currency: string;
  category: string;
  need: boolean;
  note: string;
  source: string;
  created_at: string;
  /** Page only: still on this device, not confirmed by the server. `problem` says why it was refused. */
  unsent?: boolean;
  problem?: string;
}
/** What the page sends for a new entry. The page makes the id, so sending it twice saves it once. */
export interface NewEntry {
  id: string; kind: MoneyKind; amount: number; category: string; note: string; date: string;
  /** It was already in the number he gave at the last balance check (same day), so it must not move the money left. */
  counted?: boolean;
}
export type EntryPatch = Partial<Pick<NewEntry, "kind" | "amount" | "category" | "note" | "date">>;
/** An entry that was already counted is dated just before the check, which is what balanceEffect looks at. */
export const countedAt = (check: Pick<BalanceCheck, "created_at">) => new Date(Date.parse(check.created_at) - 1000).toISOString();

export interface Recurring { id: string; amount: number; category: string; need: boolean; note: string; day_of_month: number }
export interface BalanceCheck { id: string; day: string; amount: number; expected: number | null; note: string; created_at: string }
export interface Balance {
  /** Money left now: the last check plus money in minus money out since. Null until he gives a first number. */
  expected: number | null;
  lastCheck: BalanceCheck | null;
  tolerance: number;
}
export interface SpendingSettings { monthlyBudget: number | null; bigItem: number; bigDay: number; balanceTolerance: number }
/** GET /api/admin/life/spending?month=YYYY-MM */
export interface SpendingMonth { month: string; expenses: Entry[]; settings: SpendingSettings; balance: Balance; recurring: Recurring[] }
export interface BalanceResult { gap: number | null; matches: boolean | null; tolerance: number }

// ---------- days ----------

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const bangkokDay = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export function shiftDay(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
}
export const baht = (n: number) => (n < 0 ? "−" : "") + "฿" + Math.abs(Math.round(n)).toLocaleString("en-US");
/** Today, Yesterday, or "Mon 21 Dec". */
export function dayLabel(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === shiftDay(today, -1)) return "Yesterday";
  return new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
}

// ---------- the month in numbers ----------

export type Group = "spending" | "in" | "business";
export const groupOf = (e: Pick<Entry, "kind" | "category">): Group =>
  e.kind === "in" ? "in" : OUTSIDE_BUDGET.includes(e.category) ? "business" : "spending";

export interface CategoryTotal { category: string; amount: number }
export interface MonthSummary {
  /** Personal spending: everything out except business. Loans and family count. */
  total: number;
  today: number;
  /** Average over the days that count: before today, plus today once something is logged. */
  perDay: number;
  budget: number | null;
  /** Budget minus spent; negative means over. Null without a budget. */
  budgetLeft: number | null;
  daily: { day: string; amount: number }[];
  byCategory: CategoryTotal[];
  moneyIn: { total: number; byCategory: CategoryTotal[] };
  business: { total: number; byCategory: CategoryTotal[] };
}

const sum = (xs: { amount: number }[]) => round2(xs.reduce((n, x) => n + x.amount, 0));
function byCategory(xs: Entry[]): CategoryTotal[] {
  const m = new Map<string, number>();
  for (const e of xs) m.set(e.category, round2((m.get(e.category) ?? 0) + e.amount));
  return [...m].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

/** Baht only: an entry in another currency shows in the list but isn't added up. */
export function summarize(month: string, entries: Entry[], opts: { budget: number | null; today: string }): MonthSummary {
  const rows = entries.filter((e) => e.currency === "THB" && e.spent_on.startsWith(month));
  const of = (g: Group) => rows.filter((e) => groupOf(e) === g);
  const spending = of("spending"), moneyIn = of("in"), business = of("business");
  const perDayMap = new Map<string, number>();
  for (const e of spending) perDayMap.set(e.spent_on, round2((perDayMap.get(e.spent_on) ?? 0) + e.amount));
  const daily = Array.from({ length: daysInMonth(month) }, (_, i) => {
    const day = `${month}-${String(i + 1).padStart(2, "0")}`;
    return { day, amount: perDayMap.get(day) ?? 0 };
  });
  const total = sum(spending);
  const counted = daily.filter((d) => d.day < opts.today || (d.day === opts.today && d.amount > 0)).length;
  return {
    total,
    today: perDayMap.get(opts.today) ?? 0,
    perDay: counted ? round2(total / counted) : 0,
    budget: opts.budget,
    budgetLeft: opts.budget == null ? null : round2(opts.budget - total),
    daily,
    byCategory: byCategory(spending),
    moneyIn: { total: sum(moneyIn), byCategory: byCategory(moneyIn) },
    business: { total: sum(business), byCategory: byCategory(business) },
  };
}

export interface Slice { label: string; categories: string[]; amount: number; percent: number; color: string }
/** The biggest `n` categories and one "Everything else". Whole percentages that add up to 100. */
export function ringSlices(list: CategoryTotal[], n = 5): Slice[] {
  const rows = list.filter((c) => c.amount > 0);
  const total = sum(rows);
  if (!total) return [];
  // One leftover category keeps its own name.
  const cut = rows.length === n + 1 ? n + 1 : n;
  const slices: Slice[] = rows.slice(0, cut).map((c) => ({ label: c.category, categories: [c.category], amount: c.amount, percent: 0, color: categoryColor(c.category) }));
  const rest = rows.slice(cut);
  if (rest.length) slices.push({ label: "Everything else", categories: rest.map((c) => c.category), amount: sum(rest), percent: 0, color: "#b9b9b4" });
  const exact = slices.map((s) => (100 * s.amount) / total);
  slices.forEach((s, i) => (s.percent = Math.floor(exact[i]!)));
  const short = 100 - slices.reduce((k, s) => k + s.percent, 0);
  exact.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f).slice(0, short).forEach(({ i }) => slices[i]!.percent++);
  return slices;
}

/** One colour per category, the same everywhere. Money in is always green. */
const COLORS: Record<string, string> = {
  Food: "#257de0", Loans: "#f47230", Bills: "#00a383", Shopping: "#d99400", Family: "#e0649a", Transport: "#008a17", Fun: "#6a4ce2", Betting: "#ec4647",
  Groceries: "#0e7490", Subscriptions: "#8a5a2b", Rent: "#475569", "Visa & fees": "#a16207", Health: "#be185d", "Personal care": "#0891b2",
  Travel: "#4f7cac", Learning: "#4338ca", Gifts: "#b0579f", "Transfers abroad": "#64748b", Business: "#3c3c3a", Other: "#8a8a86",
};
export const categoryColor = (category: string) =>
  COLORS[category] ?? ((INCOME_CATEGORIES as readonly string[]).includes(category) ? "#1a7f37" : "#8a8a86");

// ---------- the entries list ----------

const VAGUE = /^(shop qr|qr payment|(e-?wallet|truemoney|wallet) top-?up|online(\/app)? payment.*|promptpay.*)$/i;
/** What to call an entry. A note that says nothing ("Shop QR", blank, or just "food") gives way to the category. */
export function entryTitle(e: Pick<Entry, "note" | "category">): { title: string; sub: string } {
  const note = e.note.trim();
  if (!note || note.toLowerCase() === e.category.toLowerCase()) return { title: e.category, sub: "" };
  if (VAGUE.test(note)) return { title: e.category, sub: note };
  return { title: note[0]!.toUpperCase() + note.slice(1), sub: e.category };
}

export interface EntryFilter { text: string; categories: string[]; day: string; group: Group | "" }
export const NO_FILTER: EntryFilter = { text: "", categories: [], day: "", group: "" };
export function filterEntries(entries: Entry[], f: EntryFilter): Entry[] {
  const q = f.text.trim().toLowerCase();
  return entries.filter((e) =>
    (!f.group || groupOf(e) === f.group) &&
    (!f.categories.length || (e.kind === "out" && f.categories.includes(e.category))) &&
    (!f.day || e.spent_on === f.day) &&
    (!q || e.note.toLowerCase().includes(q) || e.category.toLowerCase().includes(q) || String(e.amount).startsWith(q.replace(/[฿,]/g, "") || "\0")));
}

export interface EntryDay { day: string; spent: number; entries: Entry[] }
/** Newest day first, newest entry first. `spent` is that day's personal spending among the rows given. */
export function groupByDay(entries: Entry[]): EntryDay[] {
  const m = new Map<string, Entry[]>();
  for (const e of [...entries].sort(newestFirst)) (m.get(e.spent_on) ?? m.set(e.spent_on, []).get(e.spent_on)!).push(e);
  return [...m].map(([day, es]) => ({ day, entries: es, spent: sum(es.filter((e) => groupOf(e) === "spending" && e.currency === "THB")) }));
}
export const newestFirst = (a: Entry, b: Entry) =>
  a.spent_on === b.spent_on ? (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0) : a.spent_on < b.spent_on ? 1 : -1;

// ---------- money left ----------

/**
 * How much an entry moves the money left. Nothing if it was already in the number he gave:
 * an earlier day, or the same day but logged before the check.
 */
export function balanceEffect(e: Entry, check: Pick<BalanceCheck, "day" | "created_at"> | null): number {
  if (!check || e.currency !== "THB") return 0;
  const after = e.spent_on > check.day || (e.spent_on === check.day && e.created_at > check.created_at);
  return after ? (e.kind === "in" ? e.amount : -e.amount) : 0;
}

// ---------- one-line logging ----------

/** Words that point to a category. First match wins, so more specific words come first. */
const KEYWORDS: [ExpenseCategory, boolean, RegExp][] = [
  ["Betting", false, /\b(1xbet|bet|betting|casino|lottery|lotto)\b/i],
  ["Subscriptions", false, /\b(netflix|spotify|youtube|chatgpt|claude|icloud|google one|disney|prime|subscription)\b/i],
  ["Transport", true, /\b(bts|mrt|arl|grab|bolt|taxi|bus|motorbike|motorcycle|win|songthaew|fuel|petrol|parking|train)\b/i],
  ["Bills", true, /\b(ais|true|dtac|internet|wifi|electric|electricity|water bill|phone|data)\b/i],
  ["Rent", true, /\b(rent|condo|dorm)\b/i],
  ["Health", true, /\b(pharmacy|clinic|hospital|medicine|doctor|dentist|vitamin)\b/i],
  ["Personal care", true, /\b(haircut|barber|skincare|sunscreen|cleanser|moisturi[sz]er|shampoo|soap|toothpaste|laundry)\b/i],
  ["Groceries", true, /\b(lotus|lotuss|big c|makro|tops|villa|market|groceries|grocery|eggs?|milk|oats|bananas?|rice bag)\b/i],
  ["Learning", true, /\b(book|course|udemy|class|tuition)\b/i],
  ["Gifts", false, /\b(gift|present|donation)\b/i],
  ["Travel", false, /\b(hotel|flight|airbnb|trip|ticket)\b/i],
  ["Fun", false, /\b(movie|cinema|game|games|steam|cs2|bar|karaoke|concert)\b/i],
  ["Shopping", false, /\b(shopee|lazada|uniqlo|clothes|shirt|tee|jacket|shoes|pants|ikea|shopping)\b/i],
  ["Food", true, /\b(food|rice|chicken|pork|noodles?|khao|kaprao|coffee|tea|7-?11|seven|breakfast|lunch|dinner|snack|water|juice|meal|grabfood|lineman|foodpanda|bubble)\b/i],
];
const INCOME_WORDS: [IncomeCategory, RegExp][] = [
  ["Salary", /\b(salary|payroll|pay ?day|wage)\b/i],
  ["Freelance", /\b(freelance|client|invoice|gig|project)\b/i],
  ["Business income", /\b(business|sales?|customer|order)\b/i],
  ["Paid back", /\b(paid (me )?back|pay ?back|returned|repaid)\b/i],
  ["Refund", /\b(refund|cashback|cash back)\b/i],
  ["From family", /\b(dad|father|mom|mum|mother|brother|sister|parents?|family)\b/i],
  ["Gift", /\b(gift|present|ang ?pao|bonus from)\b/i],
];
export function guessIncome(text: string): IncomeCategory {
  for (const [c, re] of INCOME_WORDS) if (re.test(text)) return c;
  return "Other income";
}

export function guessCategory(text: string): { category: ExpenseCategory; need: boolean } {
  for (const [category, need, re] of KEYWORDS) if (re.test(text)) return { category, need };
  return { category: "Other", need: true };
}

/**
 * "rice 60, BTS 32, grab 120 yesterday" → three entries.
 * Each part is a note and an amount in either order; "yesterday", "today" or a YYYY-MM-DD date
 * anywhere in the line sets the day for all of them.
 */
export function parseQuickLine(text: string, fallbackDay: string, kind: MoneyKind = "out") {
  let day = fallbackDay;
  let line = text.replace(/\b(\d{4}-\d{2}-\d{2})\b/, (_, d) => ((day = d), ""));
  line = line.replace(/\byesterday\b/i, () => ((day = shiftDay(fallbackDay, -1)), "")).replace(/\btoday\b/i, "");
  // "1,250" is one amount, not two entries.
  line = line.replace(/(^|[^\d,.])(\d{1,3}(?:,\d{3})+)(?![\d,]*\d)/g, (_, before, num) => before + num.replace(/,/g, ""));
  const items: { kind: MoneyKind; amount: number; note: string; category: string; need: boolean; spent_on: string }[] = [];
  const skipped: string[] = [];
  for (const raw of line.split(/[,;\n+]+/)) {
    const part = raw.trim();
    if (!part) continue;
    // The amount is the last word that is only a number ("7-11 45" → 45, "฿60 rice" → 60, "60baht" → 60).
    const words = part.split(/\s+/);
    const at = words.map((w) => /^(?:฿|thb)?\d+(?:[.,]\d{1,2})?(?:baht|thb|฿|b)?$/i.test(w)).lastIndexOf(true);
    if (at < 0) { skipped.push(part); continue; }
    const amount = Number(words[at]!.replace(/[^\d.,]/g, "").replace(",", "."));
    const note = words.filter((_, i) => i !== at).join(" ").replace(/^(on|for)\s+/i, "").trim();
    if (!(amount > 0)) { skipped.push(part); continue; }
    items.push(kind === "in"
      ? { kind, amount, note, spent_on: day, category: guessIncome(note), need: true }
      : { kind, amount, note, spent_on: day, ...guessCategory(note) });
  }
  return { day, items, skipped };
}
