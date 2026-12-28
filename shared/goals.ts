// shared/goals.ts — the rules of the Goals page, used by the page and the server.
// Eight goals are active at a time and sit around him on the chart; the rest wait in Later.
// Every goal has five steps, done in order. Each one is worth points (shared/today.ts) and a layer of the goal's badge.
import { shiftDay } from "./spending";

export const GOAL_GROUPS = ["Strength", "Spirit", "Intellect"] as const;
export type GoalGroup = (typeof GOAL_GROUPS)[number];
export const SLOTS = 8;
export const STEPS = 5;
export const STEP_POINTS = 100;
/** The page looks ahead to here. */
export const YEAR_END = "2027-12-31";

/** What he acts out, and which badge a goal gets. "star" is for everything without its own drawing. */
export const GOAL_ART = ["run", "hand", "body", "flip", "edit", "channel", "guitar", "ai", "climb", "badminton", "football", "sprint", "star"] as const;
export type GoalArt = (typeof GOAL_ART)[number];

export interface GoalStep { title: string; short: string; due: string; done_on: string | null }
export interface Goal {
  id: string; name: string; grp: GoalGroup; art: GoalArt;
  /** 1-8 on the chart: 1-4 down the right side, 5-8 down the left. Null = waiting in Later. */
  slot: number | null;
  /** Opens when this step (1-5) of another goal is done. */
  after_id: string | null; after_step: number | null;
  steps: GoalStep[];
}

/** A number that shows how he's getting stronger. `plan` is where it should be on a day, for looking ahead. */
export interface Gain {
  id: string; name: string; unit: GainUnit; lower_better: boolean; plan: { day: string; value: number }[];
  /** Oldest first. Weight comes from the body log. */
  logs: { day: string; value: number }[];
  weight: boolean;
}
export const GAIN_UNITS = ["km", "time", "reps", "s", "kg", ""] as const;
export type GainUnit = (typeof GAIN_UNITS)[number];

/** GET /api/admin/life/goals */
export interface GoalsData {
  goals: Goal[]; gains: Gain[];
  /** What he can already do, in his own words. */
  skills: string[];
  /** Trousers from his closet, for the character. */
  wear: { id: string; name: string; color: string; cut: string }[];
}

// ---------- steps ----------

export const activeGoals = (goals: Goal[]) => goals.filter((g) => g.slot !== null).sort((a, b) => a.slot! - b.slot!);
export const laterGoals = (goals: Goal[]) => goals.filter((g) => g.slot === null);
export const isDueSet = (due: string) => /^\d{4}-\d{2}-\d{2}$/.test(due);

/** Steps done. With `on`, as if every step due by that day was done too. */
export function doneSteps(g: Pick<Goal, "steps">, on?: string): number {
  let n = 0;
  for (const s of g.steps) {
    if (!s.done_on && !(on && s.due <= on)) break;
    n++;
  }
  return n;
}
/** The goal this one waits for. One that isn't on the chart doesn't hold anything back. */
export function waitsFor(g: Goal, goals: Goal[]): Goal | null {
  if (!g.after_id || !g.after_step) return null;
  const p = goals.find((x) => x.id === g.after_id);
  return p && p.slot !== null && p.id !== g.id ? p : null;
}
export function isOpen(g: Goal, goals: Goal[], on?: string): boolean {
  const p = waitsFor(g, goals);
  // One he already started stays open, also when the other goal is changed later.
  return !p || g.steps.some((s) => s.done_on) || doneSteps(p, on) >= g.after_step!;
}
export function opensText(g: Goal, goals: Goal[]): string {
  const p = waitsFor(g, goals);
  return p ? `Opens after ${p.name}: ${p.steps[g.after_step! - 1]?.short ?? ""}` : "";
}
export const totalDone = (goals: Goal[], on?: string) => activeGoals(goals).reduce((n, g) => n + doneSteps(g, on), 0);

/** How far the time for the current step has gone on a day, for looking ahead. */
export function shareOf(g: Goal, goals: Goal[], today: string, on: string): number {
  const n = doneSteps(g, on), step = g.steps[n];
  if (!step || !isOpen(g, goals, on)) return 0;
  const p = waitsFor(g, goals);
  const from = [today, g.steps[n - 1]?.due ?? "", p?.steps[g.after_step! - 1]?.due ?? ""].reduce((a, b) => (a > b ? a : b));
  const span = daysBetween(from, step.due);
  return span > 0 ? Math.max(0, Math.min(0.95, daysBetween(from, on) / span)) : 0;
}
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);

/** The steps to work on next, the soonest first: one for each open goal. */
export function nextSteps(goals: Goal[]) {
  return activeGoals(goals).flatMap((g) => {
    const i = doneSteps(g), step = g.steps[i];
    return step && isOpen(g, goals) ? [{ goal: g, index: i, step }] : [];
  }).sort((a, b) => (a.step.due < b.step.due ? -1 : a.step.due > b.step.due ? 1 : 0));
}

/** A label that fits under a step in the tree: whole words, 14 letters at most. */
export function shortLabel(title: string): string {
  const t = title.trim();
  if (t.length <= 14) return t;
  let out = "";
  for (const w of t.split(/\s+/)) {
    if ((out + " " + w).trim().length > 14) break;
    out = (out + " " + w).trim();
  }
  return out.replace(/[,.:;]$/, "") || t.slice(0, 13) + "…";
}

export interface StepInput { title: string; due: string; short?: string }
/** New steps over the old ones. A step keeps its done day while its place in the list stays. */
export function mergeSteps(next: StepInput[], old: GoalStep[] = []): GoalStep[] {
  return next.map((s, i) => {
    const was = old[i], title = s.title.trim();
    return { title, short: s.short?.trim() || (was?.title === title ? was.short : shortLabel(title)), due: s.due, done_on: was?.done_on ?? null };
  });
}

// ---------- gains ----------

/** Where a number is on a day: his last one today, then along the plan. */
export function gainOn(g: Gain, today: string, on: string): number | null {
  const last = g.logs.at(-1)?.value;
  if (last === undefined) return null;
  if (on <= today) return last;
  let from = { day: today, value: last };
  for (const p of g.plan) {
    // He may already be past what was planned.
    const to = { day: p.day, value: g.lower_better ? Math.min(from.value, p.value) : Math.max(from.value, p.value) };
    if (p.day <= from.day) continue;
    if (on <= p.day) return from.value + ((to.value - from.value) * daysBetween(from.day, on)) / daysBetween(from.day, to.day);
    from = to;
  }
  return from.value;
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const oneDecimal = (v: number) => String(Math.round(v * 10) / 10);
export function gainText(v: number, unit: GainUnit): string {
  if (unit === "time") return clock(Math.round(v));
  if (unit === "km" || unit === "kg") return `${oneDecimal(v)} ${unit}`;
  return `${Math.floor(v + 0.01)}${unit === "s" ? " s" : ""}`;
}
/** "+3" or "-1:20", or nothing when it's too small to say. */
export function gainChange(from: number, to: number, unit: GainUnit): string {
  const d = to - from, a = Math.abs(d), sign = d > 0 ? "+" : "-";
  if (unit === "time") return a >= 1 ? sign + clock(Math.round(a)) : "";
  if (unit === "km" || unit === "kg") return a >= 0.05 ? sign + oneDecimal(a) : "";
  return a >= 0.99 ? sign + Math.floor(a + 0.01) : "";
}
/** "35:40", "35.5" or "2140" typed for a number. Null = not one. */
export function parseGain(text: string, unit: GainUnit): number | null {
  const t = text.trim().replace(",", ".");
  if (unit === "time") {
    const m = /^(\d{1,3}):([0-5]\d)$/.exec(t);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  return /^\d{1,5}(\.\d{1,2})?$/.test(t) ? Number(t) : null;
}
/** How full its bar is: from where he started to the end of the plan. */
export function gainShare(g: Gain, value: number): number {
  const goal = g.plan.at(-1)?.value;
  if (!goal || !value) return 0;
  return Math.max(0, Math.min(1, g.lower_better ? goal / value : value / goal));
}

/** The day the slider is on: 0 is today, 1 is the end of the year. */
export const lookAhead = (today: string, share: number) => (share <= 0 || today >= YEAR_END ? today : shiftDay(today, Math.round(daysBetween(today, YEAR_END) * Math.min(1, share))));
