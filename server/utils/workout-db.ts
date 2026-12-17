// server/utils/workout-db.ts
// Life → Workout: the exercise library (a JSON file), Saw's own exercises, his plans,
// and finished sessions. Tables are server-only (RLS on, no policies).
import { createError } from "h3";
import { LIMITS, type Exercise, type Plan, type PlanItem, type Session } from "#shared/workouts";
import { portfolioDb } from "./portfolio-db";
import { findHabit, getLogs, setHabitCount, today } from "./life-db";
import library from "../data/exercises.json";

interface LibRow {
  id: string; name: string; level: string; equipment: string; category: string; force: string;
  primary: string[]; secondary: string[]; steps: string[]; img: number;
}
const LIB: Exercise[] = (library as LibRow[]).map((r) => ({
  id: r.id, name: r.name, custom: false, level: r.level, equipment: r.equipment, category: r.category,
  primary: r.primary, secondary: r.secondary, steps: r.steps, img: r.img, videoUrl: null,
}));
const LIB_BY_ID = new Map(LIB.map((e) => [e.id, e]));

function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}
function bad(message: string): never {
  throw createError({ statusCode: 400, message });
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// ------------------------------ own exercises ------------------------------

interface CustomRow { id: string; name: string; muscles: string[]; equipment: string; steps: string[]; video_url: string | null }
const fromCustom = (r: CustomRow): Exercise => ({
  id: `c:${r.id}`, name: r.name, custom: true, level: "", equipment: r.equipment, category: "",
  primary: r.muscles ?? [], secondary: [], steps: r.steps ?? [], img: 0, videoUrl: r.video_url,
});

export async function listCustom(): Promise<Exercise[]> {
  const { data, error } = await portfolioDb().from("workout_exercises").select("*").order("name");
  if (error) fail("Could not read your exercises", error);
  return ((data ?? []) as CustomRow[]).map(fromCustom);
}

export async function saveCustom(input: { id?: string; name: string; muscles?: string[]; equipment?: string; steps?: string[]; videoUrl?: string | null }) {
  const db = portfolioDb();
  const name = input.name.trim();
  if (!name) bad("Give the exercise a name.");
  if (!input.id && LIB.some((e) => norm(e.name) === norm(name))) bad(`"${name}" is already in the library. Search for it instead.`);
  const row = {
    name,
    muscles: (input.muscles ?? []).map((m) => m.trim().toLowerCase()).filter(Boolean).slice(0, 8),
    equipment: (input.equipment ?? "body only").trim() || "body only",
    steps: (input.steps ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 12),
    video_url: input.videoUrl?.trim() || null,
  };
  if (row.video_url && !/^https?:\/\//i.test(row.video_url)) bad("The video link should start with https://");
  const id = input.id?.replace(/^c:/, "");
  const q = id
    ? db.from("workout_exercises").update(row).eq("id", id).select("*").single()
    : db.from("workout_exercises").insert(row).select("*").single();
  const { data, error } = await q;
  if (error) {
    if (/duplicate|unique/i.test(error.message)) bad(`You already have an exercise called "${name}".`);
    fail("Could not save the exercise", error);
  }
  return fromCustom(data as CustomRow);
}

/** Delete one of his own exercises and take it out of every plan. */
export async function deleteCustom(ref: string) {
  const id = ref.replace(/^c:/, "");
  const db = portfolioDb();
  const { error } = await db.from("workout_exercises").delete().eq("id", id);
  if (error) fail("Could not delete the exercise", error);
  const plans = await listPlans();
  for (const p of plans) {
    const items = p.items.filter((i) => i.ref !== `c:${id}`);
    if (items.length !== p.items.length) {
      const { error: e2 } = await db.from("workout_plans").update({ items, updated_at: new Date().toISOString() }).eq("id", p.id);
      if (e2) fail("Could not update a plan", e2);
    }
  }
  return { deleted: true };
}

// ------------------------------ library search ------------------------------

export function libraryExercise(id: string) {
  return LIB_BY_ID.get(id) ?? null;
}

/** Search the library and his own exercises. Words must all appear in the name or muscles. */
export async function searchExercises(opts: { q?: string; muscle?: string; equipment?: string[]; limit?: number; offset?: number }) {
  const custom = await listCustom();
  const words = norm(opts.q ?? "").split(" ").filter(Boolean);
  const all = [...custom, ...LIB];
  const scored: { e: Exercise; score: number }[] = [];
  for (const e of all) {
    if (opts.muscle && !e.primary.includes(opts.muscle) && !e.secondary.includes(opts.muscle)) continue;
    if (opts.equipment?.length && !opts.equipment.includes(e.equipment)) continue;
    const name = norm(e.name);
    let score = 0;
    if (words.length) {
      const hay = `${name} ${e.primary.join(" ")} ${e.equipment}`;
      // "pushup" should find "Push-Ups": also compare with the spaces taken out.
      const tight = hay.replace(/ /g, "");
      if (!words.every((w) => hay.includes(w) || tight.includes(w))) continue;
      const q = words.join(" ");
      if (name === q) score += 100;
      else if (name.startsWith(q)) score += 50;
      if (words.every((w) => name.includes(w) || name.replace(/ /g, "").includes(w))) score += 20;
    }
    if (e.custom) score += 30;
    if (opts.muscle && e.primary.includes(opts.muscle)) score += 10;
    if (e.img) score += 5;
    if (e.level === "beginner") score += 2;
    score -= name.length / 50; // shorter, plainer names first
    scored.push({ e, score });
  }
  scored.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
  const offset = opts.offset ?? 0, limit = Math.min(opts.limit ?? 30, 100);
  return { total: scored.length, items: scored.slice(offset, offset + limit).map((s) => s.e) };
}

/** Resolve plan refs to exercises. Unknown refs come back as a placeholder so the plan still shows. */
export function resolver(custom: Exercise[]) {
  const byId = new Map(custom.map((e) => [e.id, e]));
  return (ref: string): Exercise =>
    byId.get(ref) ?? LIB_BY_ID.get(ref) ?? {
      id: ref, name: "Missing exercise", custom: true, level: "", equipment: "", category: "",
      primary: [], secondary: [], steps: [], img: 0, videoUrl: null,
    };
}

/** Find an exercise by id or exact name (his own first). */
export async function findExercise(refOrName: string): Promise<Exercise | null> {
  const custom = await listCustom();
  const s = refOrName.trim();
  const byRef = custom.find((e) => e.id === s) ?? LIB_BY_ID.get(s);
  if (byRef) return byRef;
  const n = norm(s);
  return custom.find((e) => norm(e.name) === n) ?? LIB.find((e) => norm(e.name) === n) ?? null;
}

// ------------------------------ plans ------------------------------

function toPlan(r: Record<string, unknown>): Plan {
  return { ...(r as unknown as Plan), items: (r.items as PlanItem[]) ?? [], weekdays: (r.weekdays as number[]) ?? [] };
}

export async function listPlans(): Promise<Plan[]> {
  const { data, error } = await portfolioDb().from("workout_plans").select("*").order("sort").order("created_at");
  if (error) fail("Could not read plans", error);
  return (data ?? []).map(toPlan);
}

export async function findPlan(ref: string): Promise<Plan | null> {
  const plans = await listPlans();
  return plans.find((p) => p.id === ref) ?? plans.find((p) => p.name.toLowerCase() === ref.trim().toLowerCase()) ?? null;
}

function cleanItems(items: Partial<PlanItem>[], custom: Exercise[]): PlanItem[] {
  if (items.length > LIMITS.items) bad(`A plan can have up to ${LIMITS.items} exercises.`);
  const known = new Set(custom.map((e) => e.id));
  return items.map((it, i) => {
    const ref = String(it.ref ?? "");
    if (!LIB_BY_ID.has(ref) && !known.has(ref)) bad(`Exercise ${i + 1} ("${ref}") isn't in the library or your exercises.`);
    const sets = Math.round(Number(it.sets ?? 3));
    if (!(sets >= 1 && sets <= LIMITS.sets)) bad(`Sets must be 1 to ${LIMITS.sets}.`);
    const seconds = it.seconds ? Math.round(Number(it.seconds)) : null;
    const reps = seconds ? null : Math.round(Number(it.reps ?? 10));
    if (seconds !== null && !(seconds >= 1 && seconds <= LIMITS.seconds)) bad(`Time must be 1 to ${LIMITS.seconds} seconds.`);
    if (reps !== null && !(reps >= 1 && reps <= LIMITS.reps)) bad(`Reps must be 1 to ${LIMITS.reps}.`);
    const rest = Math.round(Number(it.rest ?? 90));
    if (!(rest >= 0 && rest <= LIMITS.rest)) bad(`Rest must be 0 to ${LIMITS.rest} seconds.`);
    return { ref, sets, reps, seconds, rest, note: String(it.note ?? "").trim().slice(0, LIMITS.note) };
  });
}

export async function savePlan(input: { id?: string; name?: string; weekdays?: number[]; note?: string; items?: Partial<PlanItem>[]; sort?: number }) {
  const db = portfolioDb();
  const existing = input.id ? await findPlan(input.id) : null;
  if (input.id && !existing) throw createError({ statusCode: 404, message: "Plan not found." });
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.name !== undefined) {
    const name = input.name.trim().slice(0, 60);
    if (!name) bad("Give the plan a name.");
    patch.name = name;
  }
  if (input.weekdays !== undefined) patch.weekdays = [...new Set(input.weekdays.filter((d) => d >= 1 && d <= 7))].sort();
  if (input.note !== undefined) patch.note = input.note.trim().slice(0, 300);
  if (input.items !== undefined) patch.items = cleanItems(input.items, await listCustom());
  if (input.sort !== undefined) patch.sort = input.sort;
  if (existing) {
    const { data, error } = await db.from("workout_plans").update(patch).eq("id", existing.id).select("*").single();
    if (error) fail("Could not save the plan", error);
    return { action: "updated" as const, plan: toPlan(data) };
  }
  if (!patch.name) bad("A new plan needs a name.");
  if (patch.sort === undefined) patch.sort = (await listPlans()).length;
  const { data, error } = await db.from("workout_plans").insert(patch).select("*").single();
  if (error) fail("Could not create the plan", error);
  return { action: "created" as const, plan: toPlan(data) };
}

export async function deletePlan(id: string) {
  const { error } = await portfolioDb().from("workout_plans").delete().eq("id", id);
  if (error) fail("Could not delete the plan", error);
  return { deleted: true };
}

// ------------------------------ sessions ------------------------------

export async function listSessions(limit = 30): Promise<Session[]> {
  const { data, error } = await portfolioDb().from("workout_sessions").select("*")
    .order("day", { ascending: false }).order("finished_at", { ascending: false }).limit(limit);
  if (error) fail("Could not read sessions", error);
  return (data ?? []) as Session[];
}

/**
 * Save a finished session. If any set was done, also tick the "Workout" habit
 * for that day (when Saw has a habit with that name).
 */
export async function finishSession(input: { planId?: string | null; setsDone: number; setsTotal: number; startedAt?: string | null; day?: string }) {
  const day = input.day || today();
  const plan = input.planId ? await findPlan(input.planId) : null;
  const { data, error } = await portfolioDb().from("workout_sessions").insert({
    plan_id: plan?.id ?? null,
    plan_name: plan?.name ?? "Workout",
    day,
    started_at: input.startedAt ?? null,
    sets_done: Math.max(0, Math.round(input.setsDone)),
    sets_total: Math.max(0, Math.round(input.setsTotal)),
  }).select("*").single();
  if (error) fail("Could not save the session", error);
  let habit: string | null = null;
  if (input.setsDone > 0) {
    const h = await findHabit("Workout");
    if (h && h.active) {
      const logs = await getLogs(day, day, h.id);
      const now = logs[0]?.count ?? 0;
      if (now < h.target_per_day) await setHabitCount(h.id, day, now + 1, h.target_per_day);
      habit = h.name;
    }
  }
  return { session: data as Session, habitTicked: habit };
}
