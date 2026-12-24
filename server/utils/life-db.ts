// server/utils/life-db.ts
// Private "life" data: daily habits with streaks, and money in and out.
// Tables habits, habit_logs, expenses, balance_checks... are server-only (RLS on, no policies).
// Every "day" is a calendar day in Bangkok time. Money rules (categories, what counts as
// spending, what moves the balance) live in shared/spending.ts, so the page and the server agree.
import { createError } from "h3";
import {
  ALL_CATEGORIES, EXPENSE_CATEGORIES, INCOME_CATEGORIES, OUTSIDE_BUDGET,
  balanceEffect, bangkokDay, countedAt, daysInMonth as monthLength, guessIncome, newestFirst, round2, shiftDay,
  type BalanceCheck, type Entry, type MoneyKind, type Recurring, type SpendingMonth, type SpendingSettings,
} from "#shared/spending";
import { portfolioDb } from "./portfolio-db";

export const today = () => bangkokDay();
/** Add n days to a YYYY-MM-DD date (calendar maths, no time zone involved). */
export const addDays = shiftDay;
/** A real calendar day written YYYY-MM-DD (not 2026-02-31). */
export function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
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

export { ALL_CATEGORIES, EXPENSE_CATEGORIES };
export type { SpendingSettings };

/** A stored entry: what the page sees, plus where it came from (bank import, repeat expense). */
export interface Expense extends Entry {
  source_ref: string | null;
}

const toExpense = (r: Record<string, unknown>) => ({ ...r, kind: r.kind === "in" ? "in" : "out", amount: Number(r.amount) }) as Expense;
/** What the page gets. source_ref can hold part of an account number, so it stays on the server. */
export const toEntry = ({ source_ref: _, ...e }: Expense): Entry => e;

type DbResult = { data: unknown[] | null; error: { message: string } | null };
const PAGE = 1000;
/** Every row of a query. The database hands out at most 1000 at a time, without saying it stopped. */
async function readAll<T = Record<string, unknown>>(what: string, page: (from: number, to: number) => PromiseLike<DbResult>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) fail(what, error);
    rows.push(...((data ?? []) as T[]));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

/** Entries between two days, newest first. */
async function readExpenses(from: string, to: string, category?: string): Promise<Expense[]> {
  const rows = await readAll("Could not list spending", (a, b) => {
    let q = portfolioDb().from("expenses").select("*").gte("spent_on", from).lte("spent_on", to);
    if (category) q = q.eq("category", category);
    return q.order("spent_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b);
  });
  return rows.map(toExpense);
}

const isCategory = (c?: string) => (EXPENSE_CATEGORIES as readonly string[]).includes(c ?? "");
const isIncomeCategory = (c?: string) => (INCOME_CATEGORIES as readonly string[]).includes(c ?? "");

type NewExpense = {
  id?: string;
  kind?: MoneyKind;
  spent_on?: string; amount: number; currency?: string; category?: string; need?: boolean; note?: string;
  source?: "manual" | "bank" | "recurring"; source_ref?: string;
  /** It was already in the number he gave at the last balance check, so it must not move the money left. */
  counted?: boolean;
};
function toRow(i: NewExpense) {
  const kind: MoneyKind = i.kind === "in" ? "in" : "out";
  return {
    ...(i.id ? { id: i.id } : {}),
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

/** Rows to store. One he says was already counted, on the day of the last check, is dated just before that check. */
async function toRows(items: NewExpense[]) {
  const check = items.some((i) => i.counted) ? (await listBalanceChecks(1))[0] : undefined;
  return items.map((i) => {
    const row = toRow(i);
    return i.counted && check?.day === row.spent_on ? { ...row, created_at: countedAt(check) } : row;
  });
}
// Rows in one batch can differ in whether they carry created_at: a missing one means "now", not null.
const MISSING_IS_DEFAULT = { defaultToNull: false };

export async function addExpenses(items: NewExpense[]) {
  checkSides(items);
  const { data, error } = await portfolioDb().from("expenses").insert(await toRows(items), MISSING_IS_DEFAULT).select("*");
  if (error) fail("Could not save spending", error);
  return (data ?? []).map(toExpense);
}

/**
 * Save entries whose id was made by the page. Sending one again changes nothing and
 * returns the saved row, so a retry after a dropped connection can't log it twice.
 */
export async function saveEntries(items: (NewExpense & { id: string })[]): Promise<Expense[]> {
  checkSides(items);
  const { data, error } = await portfolioDb()
    .from("expenses")
    .upsert(await toRows(items), { onConflict: "id", ignoreDuplicates: true, ...MISSING_IS_DEFAULT })
    .select("*");
  if (error) fail("Could not save spending", error);
  const saved = new Map((data ?? []).map((r) => [String(r.id), toExpense(r)]));
  const ids = [...new Set(items.map((i) => i.id))];
  const before = ids.filter((id) => !saved.has(id));
  if (before.length) for (const e of await readBy("id", before)) saved.set(e.id, e);
  return ids.flatMap((id) => saved.get(id) ?? []);
}

async function readBy(column: "id" | "source_ref", values: string[]): Promise<Expense[]> {
  const { data, error } = await portfolioDb().from("expenses").select("*").in(column, values);
  if (error) fail("Could not read spending", error);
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
  if (patch.category !== undefined || patch.kind !== undefined) {
    let kind = patch.kind;
    if (!kind || patch.category === undefined) {
      const { data } = await portfolioDb().from("expenses").select("kind").eq("id", id).maybeSingle();
      const current: MoneyKind = data?.kind === "in" ? "in" : "out";
      // Switching in/out without a category: pick a sensible one for the new side.
      if (kind && kind !== current) patch = { ...patch, category: kind === "in" ? "Other income" : "Other" };
      kind ??= current;
    }
    if (patch.category !== undefined) checkSides([{ kind, category: patch.category, amount: 0 }]);
  }
  const { data, error } = await portfolioDb().from("expenses").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) fail("Could not update spending", error);
  if (!data) throw createError({ statusCode: 404, message: `No spending entry with id ${id}.` });
  return toExpense(data);
}

export async function deleteExpense(id: string) {
  const gone = () => createError({ statusCode: 404, message: `No spending entry with id ${id}.` });
  const [entry] = await readBy("id", [id]);
  if (!entry) throw gone();
  // Remember first, then delete: the other way round, a failure in between would bring the entry back.
  const [, repeat, month] = entry.source_ref?.match(/^rec:(.+):(\d{4}-\d{2})$/) ?? [];
  if (repeat && month) await skipRepeat(repeat, month);
  const { data, error } = await portfolioDb().from("expenses").delete().eq("id", id).select("id");
  if (error) fail("Could not delete spending", error);
  if (!data?.length) throw gone();
  return { deleted: id };
}

// ---------- settings: budget + "check this" thresholds ----------

export async function getSpendingSettings(): Promise<SpendingSettings> {
  const { data, error } = await portfolioDb().from("spending_settings").select("*").eq("id", 1).maybeSingle();
  if (error) fail("Could not read spending settings", error);
  return {
    monthlyBudget: data?.monthly_budget != null ? Number(data.monthly_budget) : null,
    bigItem: data?.big_item != null ? Number(data.big_item) : 500,
    bigDay: data?.big_day != null ? Number(data.big_day) : 1000,
    balanceTolerance: data?.balance_tolerance != null ? Number(data.balance_tolerance) : 200,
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

export interface RecurringExpense extends Recurring {
  currency: string;
  active: boolean;
  /** Months (YYYY-MM) whose entry he deleted. Missing until migration 0014 has run. */
  skipped?: string[];
}

export async function listRecurring(): Promise<RecurringExpense[]> {
  const { data, error } = await portfolioDb().from("recurring_expenses").select("*").eq("active", true).order("day_of_month");
  if (error) fail("Could not list repeat expenses", error);
  return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as RecurringExpense[];
}

/** Add a repeat expense, or change the one with `id`. Adding with the same `newId` twice adds it once. */
export async function saveRecurring(input: { id?: string; newId?: string; amount?: number; category?: string; need?: boolean; note?: string; dayOfMonth?: number; active?: boolean }) {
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
    : input.newId
      ? db.from("recurring_expenses").upsert({ id: input.newId, ...row }, { onConflict: "id", ignoreDuplicates: true }).select("*").maybeSingle()
      : db.from("recurring_expenses").insert(row).select("*").single();
  let { data, error } = await q;
  // Nothing back from an add with newId: an earlier try already saved it.
  if (!error && !data && !input.id) ({ data, error } = await db.from("recurring_expenses").select("*").eq("id", input.newId!).maybeSingle());
  if (error) fail("Could not save repeat expense", error);
  if (!data) throw createError({ statusCode: 404, message: "Repeat expense not found." });
  await applyRecurring();
  return { ...data, amount: Number(data.amount) } as RecurringExpense;
}

/** Remember that he doesn't want this repeat's entry this month. */
async function skipRepeat(id: string, month: string) {
  const db = portfolioDb();
  const { data, error } = await db.from("recurring_expenses").select("*").eq("id", id).maybeSingle();
  if (error) fail("Could not read repeat expense", error);
  const skipped = (data as RecurringExpense | null)?.skipped;
  // No repeat, no such column yet, or already noted.
  if (!skipped || skipped.includes(month)) return;
  const { error: e2 } = await db.from("recurring_expenses").update({ skipped: [...skipped, month] }).eq("id", id);
  // PGRST204: the column is so new that the API doesn't know it yet.
  if (e2 && e2.code !== "PGRST204") fail("Could not skip the repeat expense", e2);
}

const repeatRef = (id: string, month: string) => `rec:${id}:${month}`;

/**
 * The repeat expenses whose day has come this month and that aren't in `known` yet: adds them
 * and returns them. Writes nothing when there are none, which is nearly always. A month whose
 * entry he deleted is skipped.
 */
async function addDueRepeats(recurring: RecurringExpense[], known: { source_ref: string | null }[]): Promise<Expense[]> {
  const t = today(), month = t.slice(0, 7), dayNum = Number(t.slice(8, 10));
  const have = new Set(known.map((k) => k.source_ref));
  const isDue = (r: RecurringExpense) => r.day_of_month <= dayNum && !have.has(repeatRef(r.id, month)) && !r.skipped?.includes(month);
  if (!recurring.some(isDue)) return [];
  // Look again before writing: he may have deleted the entry between the two reads that brought us here.
  const due = (await listRecurring()).filter(isDue);
  if (!due.length) return [];
  const { expenses } = await importExpenses(
    due.map((r) => ({
      spent_on: `${month}-${String(r.day_of_month).padStart(2, "0")}`, amount: r.amount, currency: r.currency,
      category: r.category, need: r.need, note: r.note, source: "recurring" as const, source_ref: repeatRef(r.id, month),
    })),
  );
  if (expenses.length === due.length) return expenses;
  // Another request added some in the meantime: read those back.
  return readBy("source_ref", due.map((r) => repeatRef(r.id, month)));
}

/** Add this month's due repeat expenses. Safe to call any time. */
export async function applyRecurring() {
  const [recurring, moves] = await Promise.all([listRecurring(), readMoves()]);
  return addDueRepeats(recurring, moves);
}

// ---------- the Spending page: one month ----------

/** Rows read earlier plus ones added since, newest first, none twice. */
function withAdded<T extends Move>(rows: T[], added: T[]): T[] {
  if (!added.length) return rows;
  const have = new Set(rows.map((r) => r.id));
  return [...rows, ...added.filter((e) => !have.has(e.id))].sort((a, b) => newestFirst(a as unknown as Entry, b as unknown as Entry));
}

/**
 * Everything the page shows for a month. The database is a trip away, so all reads go out
 * together and normally that is the only trip. The balance is as of now, whatever the month.
 */
export async function spendingMonth(month: string): Promise<SpendingMonth> {
  const [stored, settings, checks, moves, recurring] = await Promise.all([
    readExpenses(`${month}-01`, `${month}-${monthLength(month)}`), getSpendingSettings(), listBalanceChecks(1), readMoves(), listRecurring(),
  ]);
  const added = month === today().slice(0, 7) ? await addDueRepeats(recurring, moves) : [];
  const { expected, lastCheck, tolerance } = await balanceFrom(checks, withAdded(moves, added), settings.balanceTolerance);
  return {
    month,
    expenses: withAdded(stored, added.filter((e) => e.spent_on.startsWith(month))).map(toEntry),
    settings,
    balance: { expected, lastCheck: lastCheck && checks[0]!, tolerance },
    recurring: recurring.map(({ id, amount, category, need, note, day_of_month }) => ({ id, amount, category, need, note, day_of_month })),
  };
}

// ---------- listing + summary (MCP tools) ----------

/**
 * Entries between two days (one category if asked) with their totals. `overview` and `budget`
 * always cover the whole month the range ends in, every category, so they match the page.
 */
export async function listExpenses(range: { from?: string; to?: string; category?: string } = {}) {
  const t = today();
  const from = range.from || t.slice(0, 8) + "01";
  const to = range.to || t;
  const end = to < t ? to : t;
  const month = end.slice(0, 7), first = `${month}-01`, last = `${month}-${monthLength(month)}`;
  const [stored, inMonth, settings, checks, moves, recurring] = await Promise.all([
    readExpenses(from, to, range.category), readExpenses(first, last), getSpendingSettings(), listBalanceChecks(6), readMoves(),
    to >= t.slice(0, 8) + "01" ? listRecurring() : [],
  ]);
  const added = await addDueRepeats(recurring, moves);
  const rows = withAdded(stored, added.filter((e) => e.spent_on >= from && e.spent_on <= to && (!range.category || e.category === range.category)));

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

  const daily = dailyTotals(rows, from, end);
  const monthRows = withAdded(inMonth, added.filter((e) => e.spent_on.startsWith(month)));
  const overview = spendingOverview({ month, rows: monthRows, daily: dailyTotals(monthRows, first, last < t ? last : t), monthlyBudget: settings.monthlyBudget });
  let budget = null as null | { monthly: number; spent: number; left: number; daysLeft: number; perDayLeft: number | null };
  if (overview.budget) {
    const { monthly, left, perDayLeft } = overview.budget;
    budget = { monthly, spent: overview.spending.total, left, daysLeft: overview.pace.daysLeft, perDayLeft };
  }

  // Things worth a second look: big entries without a clear note, and big days.
  const vague = /^(shop qr|qr payment|(e-?wallet|truemoney|wallet) top-up|online(\/app)? payment.*|promptpay.*)$|unknown|\bidk\b/i;
  const toCheck = {
    items: outRows.filter((r) => r.amount >= settings.bigItem && !OUTSIDE_BUDGET.includes(r.category) && (vague.test(r.note) || !r.note)),
    days: daily.filter((d) => d.everyday >= settings.bigDay).map((d) => ({ day: d.day, amount: d.everyday })),
  };

  const balance = await balanceFrom(checks, withAdded(moves, added), settings.balanceTolerance);
  return { from, to, count: rows.length, overview, balance, totals, daily, budget, settings, toCheck, outsideBudget: OUTSIDE_BUDGET, expenses: rows };
}

/** Baht per day, every day from `from` to `to` (empty days are 0), with and without business. */
function dailyTotals(rows: Expense[], from: string, to: string) {
  const daily: { day: string; everyday: number; all: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) daily.push({ day: d, everyday: 0, all: 0 });
  const byDay = new Map(daily.map((d) => [d.day, d]));
  for (const r of rows) {
    const d = byDay.get(r.spent_on);
    if (!d || r.kind === "in" || r.currency !== "THB") continue;
    d.all = round2(d.all + r.amount);
    if (!OUTSIDE_BUDGET.includes(r.category)) d.everyday = round2(d.everyday + r.amount);
  }
  return daily;
}

/**
 * The plain answer to "how much am I spending, and how much am I not": everyday spending
 * (needs/wants and categories, loans and family included, business not), its pace,
 * where the month ends at that pace, what's left of the budget, and the other money that
 * went out but isn't spending, kept apart so it never inflates the spending numbers. THB only.
 */
export function spendingOverview(input: {
  month: string;
  rows: Expense[];
  daily: { day: string; everyday: number; all: number }[];
  monthlyBudget: number | null;
}) {
  const t = today();
  const { month } = input;
  const daysInMonth = monthLength(month);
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

const toCheckRow = (r: Record<string, unknown>) =>
  ({ ...r, amount: Number(r.amount), expected: r.expected == null ? null : Number(r.expected) }) as BalanceCheck;

export async function listBalanceChecks(limit = 10): Promise<BalanceCheck[]> {
  const { data, error } = await portfolioDb().from("balance_checks").select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) fail("Could not read balance checks", error);
  return (data ?? []).map(toCheckRow).sort((x, y) => (x.created_at < y.created_at ? 1 : -1));
}

/** The parts of an entry that the balance and the repeat expenses need. */
type Move = Pick<Expense, "id" | "kind" | "spent_on" | "amount" | "currency" | "source_ref" | "created_at">;

/** First day of last month. */
const movesStart = () => addDays(today().slice(0, 8) + "01", -1).slice(0, 8) + "01";

/**
 * Entries since a day, small columns only. By default since the start of last month: that can be
 * read before knowing when the last bank check was, and nearly always reaches back past it.
 */
async function readMoves(from = movesStart()): Promise<Move[]> {
  const rows = await readAll("Could not read money since the last check", (a, b) =>
    portfolioDb().from("expenses").select("id,kind,spent_on,amount,currency,source_ref,created_at")
      .gte("spent_on", from).order("spent_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b));
  return rows.map(toExpense);
}

/** The running balance: the last check plus money in minus money out since (balanceEffect says which entries count). */
async function balanceFrom([last, ...older]: BalanceCheck[], recent: Move[], tolerance: number) {
  if (!last) return { expected: null, lastCheck: null, sinceCheck: null, tolerance, history: [] as BalanceCheck[] };
  const moves = last.day >= movesStart() ? recent : await readMoves(last.day);
  const effects = moves.map((m) => balanceEffect(m as unknown as Entry, last)).filter((n) => n !== 0);
  const moneyIn = round2(effects.reduce((n, x) => n + Math.max(0, x), 0));
  const moneyOut = round2(effects.reduce((n, x) => n + Math.max(0, -x), 0));
  return {
    expected: round2(last.amount + moneyIn - moneyOut),
    lastCheck: { ...last, gap: last.expected == null ? null : round2(last.amount - last.expected) },
    sinceCheck: { moneyIn, moneyOut, entries: effects.length },
    tolerance,
    history: [last, ...older],
  };
}

/** The app's running balance right now, with today's repeat expenses in it. */
export async function balanceNow() {
  const [settings, checks, moves, recurring] = await Promise.all([getSpendingSettings(), listBalanceChecks(6), readMoves(), listRecurring()]);
  const added = await addDueRepeats(recurring, moves);
  return balanceFrom(checks, withAdded(moves, added), settings.balanceTolerance);
}

/**
 * Saw types what his banks and wallets add up to. Compares it with the running balance
 * (gap = bank minus app: negative means money left that the app doesn't know about) and
 * starts counting again from the bank's number. Repeat expenses due by now are added first:
 * added after the check, they would be taken off a number they are already in.
 * The same `id` twice is one check, answered the same way both times.
 */
export async function checkBalance(input: { id?: string; amount: number; day?: string; note?: string }) {
  if (!Number.isFinite(input.amount)) throw createError({ statusCode: 400, message: "Give the balance as a number." });
  const day = input.day || today();
  if (day > today()) throw createError({ statusCode: 400, message: "Can't check a day in the future." });
  const db = portfolioDb();
  const readCheck = async (id: string) => {
    const { data, error } = await db.from("balance_checks").select("*").eq("id", id).maybeSingle();
    if (error) fail("Could not read the balance check", error);
    return data ? toCheckRow(data) : null;
  };
  const result = (check: BalanceCheck, tolerance: number) => {
    const gap = check.expected == null ? null : round2(check.amount - check.expected);
    return { check, expected: check.expected, gap, matches: gap == null ? null : Math.abs(gap) <= tolerance, tolerance };
  };
  const earlier = input.id ? await readCheck(input.id) : null;
  if (earlier) return result(earlier, (await getSpendingSettings()).balanceTolerance);

  const before = await balanceNow();
  const row = { day, amount: round2(input.amount), expected: before.expected, note: (input.note ?? "").trim().slice(0, 200) };
  const { data, error } = input.id
    ? await db.from("balance_checks").upsert({ id: input.id, ...row }, { onConflict: "id", ignoreDuplicates: true }).select("*").maybeSingle()
    : await db.from("balance_checks").insert(row).select("*").single();
  if (error) fail("Could not save the balance", error);
  // Nothing back: the same check was saved a moment ago by another try.
  const check = data ? toCheckRow(data) : await readCheck(input.id!);
  if (!check) fail("Could not save the balance", { message: "try again" });
  return result(check, before.tolerance);
}
