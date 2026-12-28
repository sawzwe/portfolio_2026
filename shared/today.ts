// shared/today.ts — the rules of the Life app's daily game, used by the page and the server.
// Points come from what was logged, so nothing is stored twice and a late tick still counts.
// A day needs 40 points. Teeth, skincare, a weigh-in and logging spending together give about 20,
// so it takes a workout, a run, job applications or a few tasks to get there.
import { STEP_POINTS } from "./goals";
import { shiftDay } from "./spending";

export const GOAL = 40;
export const WEIGH_POINTS = 2;
export const SPEND_POINTS = 2;
export const TASK_POINTS = 5;
/** Tasks he makes up himself only count up to here in a day. */
export const TASK_LIMIT = 4;
/** A freeze is earned every 7 days of a streak, 2 at most. A missed day uses one. */
export const FREEZE_EVERY = 7;
export const FREEZE_MAX = 2;

/** Points count from this day. The streak up to then is his real one from December 2026, under the first version of the rule. */
export const START = "2026-12-24";
export const SEED: Standing = { streak: 20, best: 20, freezes: 0, earned: 0 };

/** How the days before START went, for the calendar. His logs from December 2026; the 19th and 20th were frozen. */
export function earlierDay(day: string): DayResult | null {
  if (day < "2026-12-02" || day >= START) return null;
  return day === "2026-12-19" || day === "2026-12-20" ? "frozen" : "done";
}

/** 1 = Monday ... 7 = Sunday */
export const weekdayOf = (day: string) => ((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;

// ---------- habits ----------

export interface TodayHabit {
  id: string; name: string; icon: string;
  target: number; points: number;
  /** 1-7, empty = every day */
  weekdays: number[];
  active: boolean;
  count: number;
  eveningOnly: boolean;
}
type Planned = Pick<TodayHabit, "weekdays">;
export const isPlanned = (h: Planned, day: string) => !h.weekdays.length || h.weekdays.includes(weekdayOf(day));
/** The habit that finishing a workout ticks. */
export const isWorkout = (h: Pick<TodayHabit, "name">) => h.name.trim().toLowerCase() === "workout";
/** Small daily care such as teeth and skincare: shown together as a morning and an evening routine. */
export const isCare = (h: Pick<TodayHabit, "name" | "points" | "weekdays">) => h.points < 10 && !h.weekdays.length && !isWorkout(h);

export type Part = "morning" | "evening";
type Ticks = Pick<TodayHabit, "count" | "target" | "eveningOnly">;
/** Done once a day: only the morning has it. More often: the first is the morning's, the rest the evening's. */
export const hasPart = (h: Pick<TodayHabit, "target">, part: Part) => part === "morning" || h.target > 1;
export function partDone(h: Ticks, part: Part): boolean {
  if (part === "morning") return h.count >= 1 && !h.eveningOnly;
  return h.target > 1 && (h.count >= h.target || (h.eveningOnly && h.count >= h.target - 1));
}
/** The count after ticking or unticking one part of the day. */
export function withPart(h: Ticks, part: Part, on: boolean): { count: number; eveningOnly: boolean } {
  const morning = part === "morning" ? on : partDone(h, "morning");
  const evening = part === "evening" ? on : partDone(h, "evening");
  return { count: (morning ? 1 : 0) + (evening ? h.target - 1 : 0), eveningOnly: evening && !morning };
}

/** Days in a row done, ending today, or the last planned day if today's isn't done yet. Days it isn't planned don't break it. */
export function streakOf(done: Set<string>, today: string, weekdays: number[] = []) {
  if (!done.size) return { streak: 0, best: 0 };
  const first = [...done].reduce((a, b) => (a < b ? a : b));
  let run = 0, best = 0;
  for (let d = first; d <= today; d = shiftDay(d, 1)) {
    if (done.has(d)) best = Math.max(best, ++run);
    else if (d !== today && isPlanned({ weekdays }, d)) run = 0;
  }
  return { streak: run, best };
}

// ---------- points ----------

/** How much of a workout counts: the part of its sets that were done. Ticked by hand counts whole. */
export const workoutShare = (sessions: { sets_done: number; sets_total: number }[]) =>
  sessions.length ? Math.max(...sessions.map((s) => (s.sets_total > 0 ? Math.min(1, s.sets_done / s.sets_total) : 1))) : 1;

export interface DayLog {
  habits: { points: number; count: number; workout: boolean }[];
  workoutShare: number;
  weighed: boolean;
  spendingLogged: boolean;
  tasksDone: number;
  /** Steps of his goals finished that day. */
  stepsDone: number;
}
export function dayPoints(d: DayLog): number {
  const habits = d.habits.reduce((n, h) => n + Math.round(h.points * h.count * (h.workout ? d.workoutShare : 1)), 0);
  return habits + (d.weighed ? WEIGH_POINTS : 0) + (d.spendingLogged ? SPEND_POINTS : 0) + Math.min(d.tasksDone, TASK_LIMIT) * TASK_POINTS + d.stepsDone * STEP_POINTS;
}

// ---------- the streak ----------

/** After a day is over. `earned` is every point so far, before any were spent. */
export interface Standing { streak: number; best: number; freezes: number; earned: number }
export type DayResult = "done" | "frozen" | "missed";
export function closeDay(s: Standing, points: number): { next: Standing; result: DayResult } {
  const earned = s.earned + points;
  if (points >= GOAL) {
    const streak = s.streak + 1;
    const freezes = streak % FREEZE_EVERY === 0 ? Math.min(FREEZE_MAX, s.freezes + 1) : s.freezes;
    return { next: { streak, best: Math.max(s.best, streak), freezes, earned }, result: "done" };
  }
  if (s.streak && s.freezes) return { next: { ...s, freezes: s.freezes - 1, earned }, result: "frozen" };
  return { next: { ...s, streak: 0, earned }, result: "missed" };
}
/** With today on top: today only adds to it, it can't be missed until it's over. */
export const withToday = (s: Standing, points: number): Standing =>
  points >= GOAL ? closeDay(s, points).next : { ...s, earned: s.earned + points };

export interface PastDay { day: string; points: number; result: DayResult }

// ---------- tasks and wants ----------

export interface Task { id: string; title: string; day: string; done_on: string | null }
export interface Want { id: string; name: string; price: number; costs_money: boolean; bought_on: string | null; points_spent: number | null }

/** The money a want can use: what's left of this month's budget, and what's left in his accounts. Null = not known. */
export interface Room { budget: number | null; money: number | null }
export type WantState =
  | { ok: true }
  | { ok: false; why: "points" | "budget" | "money"; short: number };
/** A want needs the points first, then room for it in the budget and the accounts. */
export function wantState(w: Pick<Want, "price" | "costs_money">, points: number, room: Room): WantState {
  if (points < w.price) return { ok: false, why: "points", short: w.price - points };
  if (!w.costs_money) return { ok: true };
  if (room.budget !== null && room.budget < w.price) return { ok: false, why: "budget", short: Math.ceil(w.price - room.budget) };
  if (room.money !== null && room.money < w.price) return { ok: false, why: "money", short: Math.ceil(w.price - room.money) };
  return { ok: true };
}
export const spentPoints = (wants: Pick<Want, "bought_on" | "points_spent">[]) => wants.reduce((n, w) => n + (w.bought_on ? w.points_spent ?? 0 : 0), 0);

// ---------- what the page gets ----------

/** GET /api/admin/life/today */
export interface TodayData {
  today: string;
  /** After yesterday. */
  standing: Standing;
  /** The last weeks, oldest first, without today. */
  past: PastDay[];
  habits: TodayHabit[];
  workoutShare: number;
  /** The workout he finished today, if he used the player. */
  workoutName: string;
  /** Plans set for today. */
  plans: { id: string; name: string }[];
  weight: number | null;
  spendingLogged: boolean;
  /** Not done yet, or done today. */
  tasks: Task[];
  /** Steps of his goals finished today. */
  stepsDone: number;
  wants: Want[];
  room: Room;
  /** From the job tracker. */
  jobs: { total: number; active: number; week: number; last: string | null };
}

const logOf = (d: TodayData): DayLog => ({
  habits: d.habits.map((h) => ({ points: h.points, count: h.count, workout: isWorkout(h) })),
  workoutShare: d.workoutShare,
  weighed: d.weight !== null,
  spendingLogged: d.spendingLogged,
  tasksDone: d.tasks.filter((t) => t.done_on === d.today).length,
  stepsDone: d.stepsDone,
});
export const pointsToday = (d: TodayData) => dayPoints(logOf(d));

/** A copy saved on an earlier day, moved on to today: the days between are closed and today starts empty. */
export function catchUp(d: TodayData, today: string): TodayData {
  if (d.today >= today) return d;
  let standing = d.standing;
  const past = [...d.past];
  for (let day = d.today, points = pointsToday(d); day < today; day = shiftDay(day, 1), points = 0) {
    const { next, result } = closeDay(standing, points);
    standing = next;
    past.push({ day, points, result });
  }
  return {
    ...d, today, standing, past,
    habits: d.habits.map((h) => ({ ...h, count: 0, eveningOnly: false })),
    workoutShare: 1, workoutName: "", plans: [], weight: null, spendingLogged: false, stepsDone: 0,
    tasks: d.tasks.filter((t) => !t.done_on),
  };
}
