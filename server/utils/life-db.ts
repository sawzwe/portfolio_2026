// server/utils/life-db.ts
// Private "life" data: daily habits with streaks, and a spending log.
// Tables habits, habit_logs, expenses are server-only (RLS on, no policies).
// Every "day" is a calendar day in Bangkok time.
import { createError } from "h3";
import { portfolioDb } from "./portfolio-db";

export const TIME_ZONE = "Asia/Bangkok";

/** YYYY-MM-DD for a moment, in Bangkok time. */
export function dayOf(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
export const today = () => dayOf();

/** Add n days to a YYYY-MM-DD date (calendar maths, no time zone involved). */
export function addDays(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}
const exact = (s: string) => s.replace(/[\\%_]/g, (c) => "\\" + c);

// ============================== HABITS ==============================

/** Icon names a habit can use (Lucide; drawn by app/utils/icons.ts — keep in sync with HABIT_ICONS there). */
export const HABIT_ICONS = ["smile","droplet","droplets","sun","sparkles","hand","scan-face","bath","shower-head","brush","dumbbell","activity","footprints","bike","flame","bed","moon","book-open","pen-line","brain","music","guitar","apple","salad","glass-water","pill","heart-pulse","coffee","leaf","timer","badge-check","check"] as const;

export interface Habit {
  id: string;
  name: string;
  icon: string;
  target_per_day: number;
  active: boolean;
  sort: number;
  created_at: string;
}
export interface HabitLog {
  habit_id: string;
  day: string;
  count: number;
}
export interface HabitSummary extends Habit {
  today: number;
  doneToday: boolean;
  /** Days in a row done, ending today (or yesterday, if today isn't done yet). */
  streak: number;
  best: number;
  /** count per day for the window asked for, oldest first. */
  days: { day: string; count: number }[];
}

export async function listHabits(opts: { includeInactive?: boolean } = {}) {
  let q = portfolioDb().from("habits").select("*").order("sort").order("created_at");
  if (!opts.includeInactive) q = q.eq("active", true);
  const { data, error } = await q;
  if (error) fail("Could not list habits", error);
  return (data ?? []) as Habit[];
}

/** Find a habit by id or by name (case-insensitive). */
export async function findHabit(ref: string): Promise<Habit | null> {
  const db = portfolioDb();
  const isId = /^[0-9a-f-]{36}$/i.test(ref);
  const { data, error } = isId
    ? await db.from("habits").select("*").eq("id", ref).maybeSingle()
    : await db.from("habits").select("*").ilike("name", exact(ref.trim())).maybeSingle();
  if (error) fail("Could not read habit", error);
  return (data as Habit) ?? null;
}

export async function saveHabit(input: {
  id?: string;
  name?: string;
  icon?: string;
  target_per_day?: number;
  active?: boolean;
  sort?: number;
}) {
  const db = portfolioDb();
  const existing = input.id ? await findHabit(input.id) : input.name ? await findHabit(input.name) : null;
  if (input.id && !existing) throw createError({ statusCode: 404, message: `No habit with id ${input.id}.` });
  const patch: Record<string, unknown> = {};
  for (const k of ["name", "icon", "target_per_day", "active", "sort"] as const) {
    if (input[k] !== undefined) patch[k] = typeof input[k] === "string" ? (input[k] as string).trim() : input[k];
  }
  if (existing) {
    // Matched by name: keep the name as first written (don't let "sunscreen" rename "Sunscreen").
    if (!input.id) delete patch.name;
    const { data, error } = await db.from("habits").update(patch).eq("id", existing.id).select("*").single();
    if (error) fail("Could not update habit", error);
    // Raising the times per day applies from today: past days that were done stay done.
    const before = existing.target_per_day, after = input.target_per_day;
    if (after !== undefined && after > before) {
      const { error: e2 } = await db.from("habit_logs").update({ count: after, updated_at: new Date().toISOString() })
        .eq("habit_id", existing.id).lt("day", today()).gte("count", before);
      if (e2) fail("Could not keep past days done", e2);
    }
    return { action: "updated" as const, habit: data as Habit };
  }
  if (!input.name?.trim()) throw createError({ statusCode: 400, message: "A new habit needs a name." });
  if (patch.sort === undefined) patch.sort = (await listHabits({ includeInactive: true })).length;
  const { data, error } = await db.from("habits").insert(patch).select("*").single();
  if (error) fail("Could not create habit", error);
  return { action: "created" as const, habit: data as Habit };
}

export async function getLogs(from: string, to: string, habitId?: string) {
  let q = portfolioDb().from("habit_logs").select("habit_id,day,count").gte("day", from).lte("day", to);
  if (habitId) q = q.eq("habit_id", habitId);
  const { data, error } = await q;
  if (error) fail("Could not read habit log", error);
  return (data ?? []) as HabitLog[];
}

/** Set a habit's count for one day (0 removes the day). */
export async function setHabitCount(habitId: string, day: string, count: number, target = 10) {
  const db = portfolioDb();
  count = Math.min(count, target);
  if (count <= 0) {
    const { error } = await db.from("habit_logs").delete().eq("habit_id", habitId).eq("day", day);
    if (error) fail("Could not clear habit day", error);
    return 0;
  }
  const { error } = await db
    .from("habit_logs")
    .upsert({ habit_id: habitId, day, count: Math.min(10, count), updated_at: new Date().toISOString() }, { onConflict: "habit_id,day" });
  if (error) fail("Could not save habit day", error);
  return count;
}

/** Days in a row with count >= target. `doneDays` is a set of YYYY-MM-DD. */
export function streaks(doneDays: Set<string>, todayDay: string) {
  let start = doneDays.has(todayDay) ? todayDay : addDays(todayDay, -1);
  let streak = 0;
  while (doneDays.has(start)) {
    streak++;
    start = addDays(start, -1);
  }
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of [...doneDays].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { streak, best };
}

/** Every habit with today's count, streaks, and `windowDays` of history. */
export async function habitSummaries(windowDays = 56, opts: { includeInactive?: boolean } = {}) {
  const t = today();
  const habits = await listHabits(opts);
  // Streaks can be longer than the window shown, so read a year back for them.
  const logs = await getLogs(addDays(t, -366), t);
  const from = addDays(t, -(windowDays - 1));
  return habits.map<HabitSummary>((h) => {
    const mine = logs.filter((l) => l.habit_id === h.id);
    const byDay = new Map(mine.map((l) => [l.day, l.count]));
    const done = new Set(mine.filter((l) => l.count >= h.target_per_day).map((l) => l.day));
    const days: { day: string; count: number }[] = [];
    for (let d = from; d <= t; d = addDays(d, 1)) days.push({ day: d, count: byDay.get(d) ?? 0 });
    const todayCount = byDay.get(t) ?? 0;
    return { ...h, today: todayCount, doneToday: todayCount >= h.target_per_day, ...streaks(done, t), days };
  });
}

// ============================== SPENDING ==============================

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
export const INCOME_CATEGORIES = ["Salary", "Freelance", "Business income", "Paid back", "Refund", "Gift", "Other income"] as const;
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export const ALL_CATEGORIES = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES] as const;
export type MoneyKind = "in" | "out";

/**
 * Money out that isn't personal spending: business costs. Shown on its own, kept out of the
 * budget. Loans (paying back or lending) and family money count as spending: they leave
 * his account like anything else, and he recategorizes an entry if it's really business.
 */
export const OUTSIDE_BUDGET: readonly string[] = ["Business"];

export interface Expense {
  id: string;
  kind: MoneyKind;
  spent_on: string;
  amount: number;
  currency: string;
  category: string;
  need: boolean;
  note: string;
  source: string;
  source_ref: string | null;
  created_at: string;
}

const toExpense = (r: Record<string, unknown>) => ({ ...r, kind: r.kind === "in" ? "in" : "out", amount: Number(r.amount) }) as Expense;
const round2 = (n: number) => Math.round(n * 100) / 100;
const isCategory = (c?: string) => (EXPENSE_CATEGORIES as readonly string[]).includes(c ?? "");
const isIncomeCategory = (c?: string) => (INCOME_CATEGORIES as readonly string[]).includes(c ?? "");

type NewExpense = {
  kind?: MoneyKind;
  spent_on?: string; amount: number; currency?: string; category?: string; need?: boolean; note?: string;
  source?: "manual" | "bank" | "recurring"; source_ref?: string;
};
function toRow(i: NewExpense) {
  const kind: MoneyKind = i.kind === "in" ? "in" : "out";
  return {
    kind,
    spent_on: i.spent_on || today(),
    amount: round2(i.amount),
    currency: (i.currency || "THB").toUpperCase(),
    category: kind === "in" ? (isIncomeCategory(i.category) ? i.category : guessIncome(i.note ?? "")) : isCategory(i.category) ? i.category : "Other",
    need: kind === "in" ? true : (i.need ?? true),
    note: (i.note ?? "").trim(),
    source: i.source ?? "manual",
    source_ref: i.source_ref ?? null,
  };
}

/** A category given for the wrong side (Food for money in, Salary for money out) is a mistake, not a guess. */
function checkSides(items: NewExpense[]) {
  for (const i of items) {
    if (!i.category) continue;
    const ok = i.kind === "in" ? isIncomeCategory(i.category) : isCategory(i.category);
    if (!ok) throw createError({ statusCode: 400, message: `"${i.category}" isn't a ${i.kind === "in" ? "money-in" : "money-out"} category.` });
  }
}

export async function addExpenses(items: NewExpense[]) {
  checkSides(items);
  const { data, error } = await portfolioDb().from("expenses").insert(items.map(toRow)).select("*");
  if (error) fail("Could not save spending", error);
  return (data ?? []).map(toExpense);
}

/** Add entries that carry a source_ref (bank import, repeat expense); ones already saved are skipped. */
export async function importExpenses(items: (NewExpense & { source_ref: string })[]) {
  if (!items.length) return { added: 0, skipped: 0, expenses: [] as Expense[] };
  checkSides(items);
  const { data, error } = await portfolioDb()
    .from("expenses")
    .upsert(items.map(toRow), { onConflict: "source_ref", ignoreDuplicates: true })
    .select("*");
  if (error) fail("Could not import spending", error);
  const added = (data ?? []).map(toExpense);
  return { added: added.length, skipped: items.length - added.length, expenses: added };
}

export async function updateExpense(id: string, patch: Partial<Pick<Expense, "kind" | "spent_on" | "amount" | "category" | "need" | "note">>) {
  if (patch.category !== undefined) {
    let kind = patch.kind;
    if (!kind) {
      const { data } = await portfolioDb().from("expenses").select("kind").eq("id", id).maybeSingle();
      kind = data?.kind === "in" ? "in" : "out";
    }
    const ok = kind === "in" ? isIncomeCategory(patch.category) : isCategory(patch.category);
    if (!ok) throw createError({ statusCode: 400, message: `"${patch.category}" isn't a ${kind === "in" ? "money-in" : "money-out"} category.` });
  } else if (patch.kind) {
    // Switching in/out without a category: pick a sensible one for the new side.
    patch = { ...patch, category: patch.kind === "in" ? "Other income" : "Other" };
  }
  const { data, error } = await portfolioDb().from("expenses").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) fail("Could not update spending", error);
  if (!data) throw createError({ statusCode: 404, message: `No spending entry with id ${id}.` });
  return toExpense(data);
}

export async function deleteExpense(id: string) {
  const { data, error } = await portfolioDb().from("expenses").delete().eq("id", id).select("id");
  if (error) fail("Could not delete spending", error);
  if (!data?.length) throw createError({ statusCode: 404, message: `No spending entry with id ${id}.` });
  return { deleted: id };
}

// ---------- settings: budget + "check this" thresholds ----------

export interface SpendingSettings { monthlyBudget: number | null; bigItem: number; bigDay: number; balanceTolerance: number }

export async function getSpendingSettings(): Promise<SpendingSettings> {
  const { data, error } = await portfolioDb().from("spending_settings").select("*").eq("id", 1).maybeSingle();
  if (error) fail("Could not read spending settings", error);
  return {
    monthlyBudget: data?.monthly_budget != null ? Number(data.monthly_budget) : null,
    bigItem: data?.big_item != null ? Number(data.big_item) : 500,
    bigDay: data?.big_day != null ? Number(data.big_day) : 1000,
    balanceTolerance: data?.balance_tolerance != null ? Number(data.balance_tolerance) : 500,
  };
}

export async function setSpendingSettings(patch: Partial<SpendingSettings>) {
  const cur = await getSpendingSettings();
  const next = { ...cur, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
  const { error } = await portfolioDb().from("spending_settings").upsert(
    { id: 1, monthly_budget: next.monthlyBudget, big_item: next.bigItem, big_day: next.bigDay, balance_tolerance: next.balanceTolerance, updated_at: new Date().toISOString() },
    { onConflict: "id" },
  );
  if (error) fail("Could not save spending settings", error);
  return next as SpendingSettings;
}

// ---------- repeat expenses ----------

export interface RecurringExpense {
  id: string; amount: number; currency: string; category: string; need: boolean; note: string; day_of_month: number; active: boolean;
}

export async function listRecurring(): Promise<RecurringExpense[]> {
  const { data, error } = await portfolioDb().from("recurring_expenses").select("*").eq("active", true).order("day_of_month");
  if (error) fail("Could not list repeat expenses", error);
  return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as RecurringExpense[];
}

export async function saveRecurring(input: { id?: string; amount?: number; category?: string; need?: boolean; note?: string; dayOfMonth?: number; active?: boolean }) {
  const row: Record<string, unknown> = {};
  if (input.amount !== undefined) row.amount = round2(input.amount);
  if (input.category !== undefined) row.category = isCategory(input.category) ? input.category : "Other";
  if (input.need !== undefined) row.need = input.need;
  if (input.note !== undefined) row.note = input.note.trim();
  if (input.dayOfMonth !== undefined) row.day_of_month = Math.min(28, Math.max(1, Math.round(input.dayOfMonth)));
  if (input.active !== undefined) row.active = input.active;
  const db = portfolioDb();
  const q = input.id
    ? db.from("recurring_expenses").update(row).eq("id", input.id).select("*").maybeSingle()
    : db.from("recurring_expenses").insert(row).select("*").single();
  const { data, error } = await q;
  if (error) fail("Could not save repeat expense", error);
  if (!data) throw createError({ statusCode: 404, message: "Repeat expense not found." });
  await applyRecurring();
  return { ...data, amount: Number(data.amount) } as RecurringExpense;
}

/** Add each active repeat expense once for this month, once its day has come. Safe to call any time. */
export async function applyRecurring() {
  const t = today();
  const month = t.slice(0, 7), dayNum = Number(t.slice(8, 10));
  const due = (await listRecurring()).filter((r) => r.day_of_month <= dayNum);
  return importExpenses(
    due.map((r) => ({
      spent_on: `${month}-${String(r.day_of_month).padStart(2, "0")}`, amount: r.amount, currency: r.currency,
      category: r.category, need: r.need, note: r.note, source: "recurring" as const, source_ref: `rec:${r.id}:${month}`,
    })),
  );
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
export function parseQuickLine(text: string, fallbackDay = today(), kind: MoneyKind = "out") {
  let day = fallbackDay;
  let line = text.replace(/\b(\d{4}-\d{2}-\d{2})\b/, (_, d) => ((day = d), ""));
  line = line.replace(/\byesterday\b/i, () => ((day = addDays(fallbackDay, -1)), "")).replace(/\btoday\b/i, "");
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

// ---------- listing + summary ----------

export async function listExpenses(range: { from?: string; to?: string; category?: string } = {}) {
  const t = today();
  const from = range.from || t.slice(0, 8) + "01";
  const to = range.to || t;
  if (to >= t.slice(0, 8) + "01") await applyRecurring();
  let q = portfolioDb()
    .from("expenses")
    .select("*")
    .gte("spent_on", from)
    .lte("spent_on", to)
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (range.category) q = q.eq("category", range.category);
  const { data, error } = await q;
  if (error) fail("Could not list spending", error);
  const rows = (data ?? []).map(toExpense);

  // Totals per currency (almost always just THB).
  const totals: Record<string, { total: number; needs: number; wants: number; everyday: number; byCategory: Record<string, number> }> = {};
  const outRows = rows.filter((r) => r.kind !== "in");
  for (const r of outRows) {
    const t2 = (totals[r.currency] ||= { total: 0, needs: 0, wants: 0, everyday: 0, byCategory: {} });
    t2.total = round2(t2.total + r.amount);
    if (r.need) t2.needs = round2(t2.needs + r.amount);
    else t2.wants = round2(t2.wants + r.amount);
    if (!OUTSIDE_BUDGET.includes(r.category)) t2.everyday = round2(t2.everyday + r.amount);
    t2.byCategory[r.category] = round2((t2.byCategory[r.category] ?? 0) + r.amount);
  }

  // Baht per day, every day in the range (empty days are 0), with and without transfers/loans.
  const daily: { day: string; everyday: number; all: number }[] = [];
  const end = to < t ? to : t;
  for (let d = from; d <= end; d = addDays(d, 1)) daily.push({ day: d, everyday: 0, all: 0 });
  const idx = new Map(daily.map((d, i) => [d.day, i]));
  for (const r of outRows) {
    if (r.currency !== "THB") continue;
    const i = idx.get(r.spent_on);
    if (i === undefined) continue;
    daily[i]!.all = round2(daily[i]!.all + r.amount);
    if (!OUTSIDE_BUDGET.includes(r.category)) daily[i]!.everyday = round2(daily[i]!.everyday + r.amount);
  }

  // Budget for the month the range sits in.
  const settings = await getSpendingSettings();
  let budget = null as null | { monthly: number; spent: number; left: number; daysLeft: number; perDayLeft: number | null };
  if (settings.monthlyBudget) {
    const spent = totals.THB?.everyday ?? 0;
    const month = from.slice(0, 7);
    const [y, mo] = month.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y!, mo!, 0)).getUTCDate();
    const daysLeft = month === t.slice(0, 7) ? lastDay - Number(t.slice(8, 10)) + 1 : 0;
    const left = round2(settings.monthlyBudget - spent);
    budget = { monthly: settings.monthlyBudget, spent, left, daysLeft, perDayLeft: daysLeft ? Math.max(0, Math.floor(left / daysLeft)) : null };
  }

  // Things worth a second look: big entries without a clear note, and big days.
  const vague = /^(shop qr|qr payment|(e-?wallet|truemoney|wallet) top-up|online(\/app)? payment.*|promptpay.*)$|unknown|\bidk\b/i;
  const toCheck = {
    items: outRows.filter((r) => r.amount >= settings.bigItem && !OUTSIDE_BUDGET.includes(r.category) && (vague.test(r.note) || !r.note)),
    days: daily.filter((d) => d.everyday >= settings.bigDay).map((d) => ({ day: d.day, amount: d.everyday })),
  };

  const overview = spendingOverview({ from, rows, daily, monthlyBudget: settings.monthlyBudget });
  const balance = await balanceNow(settings.balanceTolerance);
  return { from, to, count: rows.length, overview, balance, totals, daily, budget, settings, toCheck, outsideBudget: OUTSIDE_BUDGET, expenses: rows };
}

/**
 * The plain answer to "how much am I spending, and how much am I not": everyday spending
 * (needs/wants and categories without business, money abroad, loans and family), its pace,
 * where the month ends at that pace, what's left of the budget, and the other money that
 * went out but isn't spending, kept apart so it never inflates the spending numbers. THB only.
 */
export function spendingOverview(input: {
  from: string;
  rows: Expense[];
  daily: { day: string; everyday: number; all: number }[];
  monthlyBudget: number | null;
}) {
  const t = today();
  const month = input.from.slice(0, 7);
  const [y, mo] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y!, mo!, 0)).getUTCDate();
  const isCurrent = month === t.slice(0, 7);
  const thbAll = input.rows.filter((r) => r.currency === "THB");
  const inRows = thbAll.filter((r) => r.kind === "in");
  const thb = thbAll.filter((r) => r.kind !== "in");
  const everydayRows = thb.filter((r) => !OUTSIDE_BUDGET.includes(r.category));
  const outsideRows = thb.filter((r) => OUTSIDE_BUDGET.includes(r.category));
  const sum = (xs: { amount: number }[]) => round2(xs.reduce((n, r) => n + r.amount, 0));
  const byCat = (xs: Expense[]) => {
    const m: Record<string, number> = {};
    for (const r of xs) m[r.category] = round2((m[r.category] ?? 0) + r.amount);
    return Object.entries(m).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  };

  // Days that count: every day before today, plus today once something is logged (so an
  // unfinished today doesn't show as a no-spend day or pull the average down).
  const days = input.daily.filter((d) => d.day.startsWith(month) && (d.day < t || d.everyday > 0));
  const spent = sum(everydayRows);
  const daysCounted = days.length;
  const perDay = daysCounted ? round2(spent / daysCounted) : 0;
  const last7 = days.slice(-7);
  const earlier = days.slice(0, -7);
  const last7Total = round2(last7.reduce((n, d) => n + d.everyday, 0));
  const last7PerDay = last7.length ? round2(last7Total / last7.length) : 0;
  const earlierPerDay = earlier.length ? round2(earlier.reduce((n, d) => n + d.everyday, 0) / earlier.length) : null;
  // Days still to come in this month, today included.
  const daysLeft = isCurrent ? daysInMonth - Number(t.slice(8, 10)) + 1 : 0;
  // Ends the month at the last 7 days' pace (past months: what was spent).
  const projected = round2(spent + last7PerDay * (isCurrent ? daysInMonth - daysCounted : 0));

  let budget = null as null | {
    monthly: number; left: number; dailyTarget: number; daysUnder: number; daysOver: number;
    /** Positive: spent less than the budget's pace so far. Negative: ahead of it. */
    underPaceBy: number; perDayLeft: number | null; projectedLeft: number;
  };
  if (input.monthlyBudget) {
    const dailyTarget = round2(input.monthlyBudget / daysInMonth);
    const left = round2(input.monthlyBudget - spent);
    budget = {
      monthly: input.monthlyBudget,
      left,
      dailyTarget,
      daysUnder: days.filter((d) => d.everyday <= dailyTarget).length,
      daysOver: days.filter((d) => d.everyday > dailyTarget).length,
      underPaceBy: round2(dailyTarget * daysCounted - spent),
      perDayLeft: daysLeft ? Math.max(0, Math.floor(left / daysLeft)) : null,
      projectedLeft: round2(input.monthlyBudget - projected),
    };
  }

  return {
    month,
    daysCounted,
    daysInMonth,
    spending: {
      total: spent,
      perDay,
      needs: sum(everydayRows.filter((r) => r.need)),
      wants: sum(everydayRows.filter((r) => !r.need)),
      byCategory: byCat(everydayRows),
      noSpendDays: days.filter((d) => d.everyday === 0).length,
      biggest: [...everydayRows].sort((a, b) => b.amount - a.amount).slice(0, 3)
        .map((r) => ({ day: r.spent_on, amount: r.amount, category: r.category, note: r.note })),
    },
    pace: { last7Total, last7PerDay, earlierPerDay, projected, daysLeft },
    budget,
    otherMoneyOut: { total: sum(outsideRows), byCategory: byCat(outsideRows) },
    moneyIn: { total: sum(inRows), byCategory: byCat(inRows) },
    /** Everything that left: spending plus business. */
    moneyOut: sum(thb),
    /** Money in minus everything that left, this month. */
    net: round2(sum(inRows) - sum(thb)),
  };
}

// ---------- balance: what's left in the bank ----------

export interface BalanceCheck { id: string; day: string; amount: number; expected: number | null; note: string; created_at: string }
const toCheckRow = (r: Record<string, unknown>) =>
  ({ ...r, amount: Number(r.amount), expected: r.expected == null ? null : Number(r.expected) }) as BalanceCheck;

export async function listBalanceChecks(limit = 10): Promise<BalanceCheck[]> {
  const { data, error } = await portfolioDb().from("balance_checks").select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) fail("Could not read balance checks", error);
  return (data ?? []).map(toCheckRow).sort((x, y) => (x.created_at < y.created_at ? 1 : -1));
}

/**
 * Entries that happened after a check: on a later day, or on the same day but logged
 * after the check (whatever was logged before it is assumed to be in the bank's number).
 */
async function movementSince(check: BalanceCheck) {
  const { data, error } = await portfolioDb().from("expenses").select("*").gte("spent_on", check.day).eq("currency", "THB");
  if (error) fail("Could not read money since the last check", error);
  const rows = (data ?? []).map(toExpense).filter((r) => r.spent_on > check.day || r.created_at > check.created_at);
  const moneyIn = round2(rows.filter((r) => r.kind === "in").reduce((n, r) => n + r.amount, 0));
  const moneyOut = round2(rows.filter((r) => r.kind !== "in").reduce((n, r) => n + r.amount, 0));
  return { moneyIn, moneyOut, entries: rows.length };
}

/** The app's running balance: the last check plus money in minus money out since. */
export async function balanceNow(tolerance?: number) {
  const tol = tolerance ?? (await getSpendingSettings()).balanceTolerance;
  const [last, ...older] = await listBalanceChecks(6);
  if (!last) return { expected: null, lastCheck: null, sinceCheck: null, tolerance: tol, history: [] as BalanceCheck[] };
  const since = await movementSince(last);
  return {
    expected: round2(last.amount + since.moneyIn - since.moneyOut),
    lastCheck: { ...last, gap: last.expected == null ? null : round2(last.amount - last.expected) },
    sinceCheck: since,
    tolerance: tol,
    history: [last, ...older],
  };
}

/**
 * Saw types what his banks and wallets add up to. Compares it with the running balance
 * (gap = bank minus app: negative means money left that the app doesn't know about) and
 * starts counting again from the bank's number.
 */
export async function checkBalance(input: { amount: number; day?: string; note?: string }) {
  if (!Number.isFinite(input.amount)) throw createError({ statusCode: 400, message: "Give the balance as a number." });
  const day = input.day || today();
  if (day > today()) throw createError({ statusCode: 400, message: "Can't check a day in the future." });
  const before = await balanceNow();
  const { data, error } = await portfolioDb().from("balance_checks")
    .insert({ day, amount: round2(input.amount), expected: before.expected, note: (input.note ?? "").trim().slice(0, 200) })
    .select("*").single();
  if (error) fail("Could not save the balance", error);
  const check = toCheckRow(data);
  const gap = before.expected == null ? null : round2(check.amount - before.expected);
  return {
    check,
    expected: before.expected,
    gap,
    matches: gap == null ? null : Math.abs(gap) <= before.tolerance,
    tolerance: before.tolerance,
  };
}
