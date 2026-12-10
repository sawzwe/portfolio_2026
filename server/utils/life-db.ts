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
  "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
  id: string;
  spent_on: string;
  amount: number;
  currency: string;
  category: string;
  need: boolean;
  note: string;
  created_at: string;
}

const toExpense = (r: Record<string, unknown>) => ({ ...r, amount: Number(r.amount) }) as Expense;

export async function addExpenses(
  items: { spent_on?: string; amount: number; currency?: string; category?: string; need?: boolean; note?: string }[],
) {
  const rows = items.map((i) => ({
    spent_on: i.spent_on || today(),
    amount: Math.round(i.amount * 100) / 100,
    currency: (i.currency || "THB").toUpperCase(),
    category: (EXPENSE_CATEGORIES as readonly string[]).includes(i.category ?? "") ? i.category : "Other",
    need: i.need ?? true,
    note: (i.note ?? "").trim(),
  }));
  const { data, error } = await portfolioDb().from("expenses").insert(rows).select("*");
  if (error) fail("Could not save spending", error);
  return (data ?? []).map(toExpense);
}

export async function updateExpense(id: string, patch: Partial<Omit<Expense, "id" | "created_at">>) {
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

export async function listExpenses(range: { from?: string; to?: string; category?: string } = {}) {
  const t = today();
  const from = range.from || t.slice(0, 8) + "01";
  const to = range.to || t;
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
  const round = (n: number) => Math.round(n * 100) / 100;
  const totals: Record<string, { total: number; needs: number; wants: number; byCategory: Record<string, number> }> = {};
  for (const r of rows) {
    const t2 = (totals[r.currency] ||= { total: 0, needs: 0, wants: 0, byCategory: {} });
    t2.total = round(t2.total + r.amount);
    if (r.need) t2.needs = round(t2.needs + r.amount);
    else t2.wants = round(t2.wants + r.amount);
    t2.byCategory[r.category] = round((t2.byCategory[r.category] ?? 0) + r.amount);
  }
  return { from, to, count: rows.length, totals, expenses: rows };
}
