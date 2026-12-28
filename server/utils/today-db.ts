// server/utils/today-db.ts — everything the Today and Goals tabs show, one-off tasks, and wants.
// The rules (points, streak, when a want can be bought) are in shared/today.ts.
import { createError } from "h3";
import { baht, guessCategory, shiftDay, summarize } from "#shared/spending";
import {
  SEED, START, closeDay, dayPoints, isWorkout, pointsToday, spentPoints, wantState, weekdayOf, withToday, workoutShare,
  type DayLog, type PastDay, type Task, type TodayData, type Want,
} from "#shared/today";
import { stepDaysDone } from "./goals-db";
import { deleteExpense, getLogs, listHabits, readAll, saveEntries, spendingMonth, today } from "./life-db";
import { portfolioDb } from "./portfolio-db";
import { listPlans } from "./workout-db";

function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}
/** How many past days the page gets, for the calendar. */
const SHOWN = 42;

const toWant = (r: Record<string, unknown>): Want => ({
  id: String(r.id), name: String(r.name), price: Number(r.price), costs_money: r.costs_money !== false,
  bought_on: (r.bought_on as string) ?? null, points_spent: r.points_spent == null ? null : Number(r.points_spent),
});
const toTask = (r: Record<string, unknown>): Task => ({ id: String(r.id), title: String(r.title), day: String(r.day), done_on: (r.done_on as string) ?? null });

async function listTasks(): Promise<Task[]> {
  const rows = await readAll("Could not read tasks", (a, b) =>
    portfolioDb().from("life_tasks").select("*").or(`done_on.is.null,done_on.gte.${START}`).order("day").order("created_at").order("id").range(a, b));
  return rows.map(toTask);
}
async function listWants(): Promise<Want[]> {
  const { data, error } = await portfolioDb().from("life_wants").select("*").order("created_at");
  if (error) fail("Could not read wants", error);
  return (data ?? []).map(toWant);
}

export async function todayData(): Promise<TodayData> {
  const t = today();
  const db = portfolioDb();
  // The database is a trip away, so everything is asked for at once.
  const [habits, logs, sessions, weights, spendDays, tasks, wants, plans, month, jobs, stepDays] = await Promise.all([
    listHabits({ includeInactive: true }),
    getLogs(START, t),
    readAll<{ day: string; plan_name: string; sets_done: number; sets_total: number }>("Could not read workouts", (a, b) =>
      db.from("workout_sessions").select("day,plan_name,sets_done,sets_total").gte("day", START).order("day").order("id").range(a, b)),
    readAll<{ day: string; weight_kg: number | null }>("Could not read weight", (a, b) =>
      db.from("body_logs").select("day,weight_kg").gte("day", START).order("day").range(a, b)),
    // Repeat expenses add themselves, so they don't count as logging.
    readAll<{ id: string; spent_on: string }>("Could not read spending days", (a, b) =>
      db.from("expenses").select("id,spent_on").gte("spent_on", START).in("source", ["manual", "bank"]).order("spent_on").order("id").range(a, b)),
    listTasks(), listWants(), listPlans(), spendingMonth(t.slice(0, 7)),
    readAll<{ status: string; applied_at: string | null }>("Could not read job applications", (a, b) =>
      db.from("job_applications").select("status,applied_at").order("id").range(a, b)),
    stepDaysDone(),
  ]);

  const group = <T>(rows: T[], dayOf: (r: T) => string | null) => {
    const m = new Map<string, T[]>();
    for (const r of rows) { const d = dayOf(r); if (d) m.set(d, [...(m.get(d) ?? []), r]); }
    return (day: string) => m.get(day) ?? [];
  };
  const byId = new Map(habits.map((h) => [h.id, h]));
  const logsOn = group(logs, (l) => l.day), sessionsOn = group(sessions, (s) => s.day), tasksOn = group(tasks, (x) => x.done_on);
  const weightOn = new Map(weights.filter((w) => w.weight_kg != null).map((w) => [w.day, Number(w.weight_kg)]));
  const bought = new Set(wants.map((w) => w.id)); // buying a want logs itself too
  const spent = new Set(spendDays.filter((s) => !bought.has(s.id)).map((s) => s.spent_on));
  const logOf = (day: string): DayLog => ({
    habits: logsOn(day).flatMap((l) => {
      const h = byId.get(l.habit_id);
      return h ? [{ points: h.points, count: l.count, workout: isWorkout(h) }] : [];
    }),
    workoutShare: workoutShare(sessionsOn(day)),
    weighed: weightOn.has(day),
    spendingLogged: spent.has(day),
    tasksDone: tasksOn(day).length,
    stepsDone: stepDays.filter((d) => d === day).length,
  });

  let standing = SEED;
  const past: PastDay[] = [];
  for (let day = START; day < t; day = shiftDay(day, 1)) {
    const points = dayPoints(logOf(day));
    const { next, result } = closeDay(standing, points);
    standing = next;
    past.push({ day, points, result });
  }
  const now = logsOn(t);
  const { budgetLeft } = summarize(month.month, month.expenses, { budget: month.settings.monthlyBudget, today: t });
  return {
    today: t,
    standing,
    past: past.slice(-SHOWN),
    habits: habits.flatMap((h) => {
      const l = now.find((x) => x.habit_id === h.id);
      if (!h.active && !l) return [];
      return [{
        id: h.id, name: h.name, icon: h.icon, target: h.target_per_day, points: h.points, weekdays: h.weekdays ?? [], active: h.active,
        count: l?.count ?? 0, eveningOnly: !!l?.evening_only,
      }];
    }),
    workoutShare: workoutShare(sessionsOn(t)),
    workoutName: sessionsOn(t).at(-1)?.plan_name ?? "",
    plans: plans.filter((p) => p.weekdays.includes(weekdayOf(t))).map(({ id, name }) => ({ id, name })),
    weight: weightOn.get(t) ?? null,
    spendingLogged: spent.has(t),
    tasks: tasks.filter((x) => !x.done_on || x.done_on === t),
    stepsDone: stepDays.filter((d) => d === t).length,
    wants,
    room: { budget: budgetLeft, money: month.balance.expected },
    jobs: {
      total: jobs.length,
      active: jobs.filter((j) => ["screening", "interview", "offer"].includes(j.status)).length,
      week: jobs.filter((j) => j.applied_at && j.applied_at > shiftDay(t, -7) && j.applied_at <= t).length,
      last: jobs.reduce<string | null>((a, j) => (j.applied_at && (!a || j.applied_at > a) ? j.applied_at : a), null),
    },
  };
}
/** Points he can still spend. */
export const pointsLeft = (d: TodayData) => withToday(d.standing, pointsToday(d)).earned - spentPoints(d.wants);

// ------------------------------ tasks ------------------------------

/** Add a task, or change one. The page makes the id, so sending a new one twice adds it once. */
export async function saveTask(input: { id?: string; title?: string; day?: string; done?: boolean }): Promise<Task> {
  const db = portfolioDb();
  const patch: Record<string, unknown> = {};
  if (input.title !== undefined) patch.title = input.title.trim();
  if (input.day !== undefined) patch.day = input.day;
  if (input.done !== undefined) patch.done_on = input.done ? today() : null;
  if (input.id && Object.keys(patch).length) {
    const { data, error } = await db.from("life_tasks").update(patch).eq("id", input.id).select("*").maybeSingle();
    if (error) fail("Could not save the task", error);
    if (data) return toTask(data);
  }
  if (!patch.title) throw createError({ statusCode: input.id ? 404 : 400, message: input.id ? "That task is gone." : "A task needs a title." });
  const { data, error } = await db.from("life_tasks").insert({ ...(input.id ? { id: input.id } : {}), day: today(), ...patch }).select("*").single();
  if (error) fail("Could not save the task", error);
  return toTask(data);
}
export async function deleteTask(id: string) {
  const { error } = await portfolioDb().from("life_tasks").delete().eq("id", id);
  if (error) fail("Could not delete the task", error);
  return { deleted: id };
}

// ------------------------------ wants ------------------------------

async function findWant(id: string): Promise<Want> {
  const { data, error } = await portfolioDb().from("life_wants").select("*").eq("id", id).maybeSingle();
  if (error) fail("Could not read the want", error);
  if (!data) throw createError({ statusCode: 404, message: "That want is gone." });
  return toWant(data);
}
/** Add a want, or change one that isn't bought yet. */
export async function saveWant(input: { id?: string; name?: string; price?: number; costsMoney?: boolean }): Promise<Want> {
  const db = portfolioDb();
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.price !== undefined) patch.price = Math.ceil(input.price);
  if (input.costsMoney !== undefined) patch.costs_money = input.costsMoney;
  if (input.id && Object.keys(patch).length) {
    const { data, error } = await db.from("life_wants").update(patch).eq("id", input.id).is("bought_on", null).select("*").maybeSingle();
    if (error) fail("Could not save the want", error);
    if (data) return toWant(data);
  }
  if (!patch.name || !patch.price) throw createError({ statusCode: input.id ? 404 : 400, message: input.id ? "That want is gone or already bought." : "A want needs a name and a price." });
  const { data, error } = await db.from("life_wants").insert({ ...(input.id ? { id: input.id } : {}), ...patch }).select("*").single();
  if (error) fail("Could not save the want", error);
  return toWant(data);
}
export async function deleteWant(id: string) {
  // A bought one stays: its points are spent.
  const { error } = await portfolioDb().from("life_wants").delete().eq("id", id).is("bought_on", null);
  if (error) fail("Could not delete the want", error);
  return { deleted: id };
}

/**
 * Pay for a want with points. One that costs money is also logged in Spending, under the want's own
 * id, so buying it twice can't log it twice and taking it back finds the entry.
 */
export async function buyWant(id: string): Promise<Want> {
  const want = await findWant(id);
  if (want.bought_on) return want;
  const d = await todayData();
  const state = wantState(want, pointsLeft(d), d.room);
  if (!state.ok) {
    const why = {
      points: `You need ${state.short} more points for this.`,
      budget: `This month's budget is ${baht(state.short)} short for this.`,
      money: `Your accounts are ${baht(state.short)} short for this.`,
    }[state.why];
    throw createError({ statusCode: 409, message: why });
  }
  const db = portfolioDb();
  const { data, error } = await db.from("life_wants").update({ bought_on: today(), points_spent: want.price }).eq("id", id).is("bought_on", null).select("*").maybeSingle();
  if (error) fail("Could not buy it", error);
  if (!data) return findWant(id); // bought a moment ago by another tap
  if (want.costs_money) {
    const guess = guessCategory(want.name).category;
    try {
      await saveEntries([{ id, kind: "out", amount: want.price, category: guess === "Other" ? "Shopping" : guess, need: false, note: want.name, spent_on: today() }]);
    } catch (e) {
      await db.from("life_wants").update({ bought_on: null, points_spent: null }).eq("id", id);
      throw e;
    }
  }
  return toWant(data);
}
/** Take it back: the points return and its entry in Spending goes. */
export async function returnWant(id: string): Promise<Want> {
  const want = await findWant(id);
  if (!want.bought_on) return want;
  if (want.costs_money) await deleteExpense(id).catch((e) => { if ((e as { statusCode?: number }).statusCode !== 404) throw e; });
  const { data, error } = await portfolioDb().from("life_wants").update({ bought_on: null, points_spent: null }).eq("id", id).select("*").single();
  if (error) fail("Could not take it back", error);
  return toWant(data);
}
