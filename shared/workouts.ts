// shared/workouts.ts — Life → Workout: shapes and helpers used by both the admin page and the server.
// The library is free-exercise-db (server/data/exercises.json). Its photos stay on that
// project's GitHub and are loaded from there (see server/data/README.md).

export const MUSCLES = [
  "chest", "shoulders", "triceps", "biceps", "forearms", "lats", "middle back", "lower back", "traps",
  "abdominals", "glutes", "quadriceps", "hamstrings", "calves", "adductors", "abductors", "neck",
] as const;
export type Muscle = (typeof MUSCLES)[number];

/** Equipment filters shown in the picker: label → library values. */
export const EQUIPMENT_FILTERS: { key: string; label: string; values: string[] }[] = [
  { key: "body", label: "Bodyweight", values: ["body only"] },
  { key: "dumbbell", label: "Dumbbell", values: ["dumbbell"] },
  { key: "bands", label: "Bands", values: ["bands"] },
  { key: "kettlebell", label: "Kettlebell", values: ["kettlebells"] },
  { key: "barbell", label: "Barbell", values: ["barbell", "e-z curl bar"] },
  { key: "gym", label: "Machine / cable", values: ["machine", "cable"] },
  { key: "other", label: "Other", values: ["other", "exercise ball", "medicine ball", "foam roll", "none"] },
];

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const; // index 0 = 1 (Monday)

/** One exercise as the app shows it: from the library, or one of Saw's own ("c:<uuid>"). */
export interface Exercise {
  id: string;
  name: string;
  custom: boolean;
  level: string;
  equipment: string;
  category: string;
  primary: string[];
  secondary: string[];
  steps: string[];
  /** Number of photos (0 or 2). Library only. */
  img: number;
  videoUrl: string | null;
}

/** One line of a plan. Either reps or seconds is set (timed exercises like planks use seconds). */
export interface PlanItem {
  ref: string;
  sets: number;
  reps: number | null;
  seconds: number | null;
  /** Rest after each set, in seconds (0 = no timer). */
  rest: number;
  note: string;
}

export interface Plan {
  id: string;
  name: string;
  weekdays: number[];
  note: string;
  items: PlanItem[];
  sort: number;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  plan_id: string | null;
  plan_name: string;
  day: string;
  started_at: string | null;
  finished_at: string;
  sets_done: number;
  sets_total: number;
}

/** A workout in progress, kept in the browser so a reload can pick it up again. */
export interface PlayerState {
  planId: string; pos: number; phase: "ready" | "work" | "rest" | "done"; endsAt: number;
  done: Record<string, boolean>; startedAt: string;
}
export const PLAYER_KEY = "life.workout.active";

export const LIMITS = { sets: 20, reps: 200, seconds: 3600, rest: 900, items: 40, note: 200 } as const;

const IMG_BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises";
/** Photo n (0 = start position, 1 = end position) of a library exercise, or null. */
export function photoUrl(ex: Pick<Exercise, "id" | "img" | "custom">, n = 0): string | null {
  if (ex.custom || !ex.img || n >= ex.img) return null;
  return `${IMG_BASE}/${encodeURIComponent(ex.id)}/${n}.jpg`;
}

/** A YouTube search for the exercise, for ones without photos or to see it moving. */
export function videoSearchUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} exercise proper form`)}`;
}

/** Rough minutes for a plan: ~3 s a rep, the timed sets, and the rests between sets. */
export function estimateMinutes(items: PlanItem[]): number {
  let s = 0;
  for (const it of items) {
    const work = it.seconds ?? (it.reps ?? 10) * 3;
    s += it.sets * work + Math.max(0, it.sets - 1) * it.rest + 20; // +20 s to get set up
  }
  return Math.max(1, Math.round(s / 60));
}

export function targetLabel(it: Pick<PlanItem, "reps" | "seconds">): string {
  if (it.seconds) return it.seconds >= 60 && it.seconds % 60 === 0 ? `${it.seconds / 60} min` : `${it.seconds} s`;
  return `${it.reps ?? "?"} reps`;
}

export function setsLabel(it: PlanItem): string {
  return `${it.sets} × ${targetLabel(it)}`;
}

export function restLabel(sec: number): string {
  if (!sec) return "No rest timer";
  return sec >= 60 && sec % 60 === 0 ? `${sec / 60} min rest` : sec > 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} rest` : `${sec} s rest`;
}

export function weekdaysLabel(days: number[]): string {
  if (!days.length) return "Any day";
  const s = [...days].sort((a, b) => a - b);
  if (s.length === 7) return "Every day";
  return s.map((d) => WEEKDAYS[d - 1]).join(" · ");
}
