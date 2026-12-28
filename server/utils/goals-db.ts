// server/utils/goals-db.ts — his goals for the year, the numbers behind them, and what the character wears.
// The rules (steps, what opens when) are in shared/goals.ts.
import { createError } from "h3";
import { STEPS, SLOTS, activeGoals, doneSteps, isOpen, mergeSteps, opensText, type Gain, type GainUnit, type Goal, type GoalArt, type GoalGroup, type GoalStep, type GoalsData, type StepInput } from "#shared/goals";
import { readAll, today } from "./life-db";
import { portfolioDb } from "./portfolio-db";

type Row = Record<string, unknown>;
function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}
function no(message: string, statusCode = 400): never {
  throw createError({ statusCode, message });
}

/** What the groups were called before 0018_goal_groups.sql. */
const OLD_GROUPS: Record<string, GoalGroup> = { Body: "Strength", Create: "Spirit", Learn: "Intellect" };
const toGoal = (r: Row): Goal => ({
  id: String(r.id), name: String(r.name), grp: OLD_GROUPS[String(r.grp)] ?? (r.grp as GoalGroup), art: (r.art as GoalArt) || "star",
  slot: r.slot == null ? null : Number(r.slot), after_id: (r.after_id as string) ?? null, after_step: r.after_step == null ? null : Number(r.after_step),
  steps: (r.steps as GoalStep[]).map((s) => ({ title: s.title, short: s.short, due: s.due, done_on: s.done_on ?? null })),
});

export async function listGoals(): Promise<Goal[]> {
  const { data, error } = await portfolioDb().from("life_goals").select("*").order("created_at").order("name");
  if (error) fail("Could not read goals", error);
  return (data ?? []).map(toGoal);
}
/** The day each finished step was done, one entry per step, for the points. */
export async function stepDaysDone(): Promise<string[]> {
  return (await listGoals()).flatMap((g) => g.steps.flatMap((s) => (s.done_on ? [s.done_on] : [])));
}

export async function goalsData(): Promise<GoalsData> {
  const db = portfolioDb();
  const [goals, gains, settings, closet] = await Promise.all([
    listGoals(), listGains(),
    db.from("life_goal_settings").select("skills").eq("id", 1).maybeSingle(),
    db.from("closet_items").select("id,name,color,cut,category,status,favorite,created_at").eq("status", "have").in("category", ["Jeans", "Trousers", "Shorts"]).order("created_at"),
  ]);
  if (settings.error) fail("Could not read your skills", settings.error);
  if (closet.error) fail("Could not read the closet", closet.error);
  return {
    goals, gains,
    skills: (settings.data?.skills as string[] | undefined) ?? [],
    wear: ((closet.data ?? []) as Row[]).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite)).slice(0, 6)
      .map((c) => ({ id: String(c.id), name: String(c.name), color: String(c.color ?? ""), cut: String(c.cut ?? "") })),
  };
}

/** By id, or by name the way he'd say it. */
export async function findGoal(ref: string, goals?: Goal[]): Promise<Goal> {
  const all = goals ?? (await listGoals()), key = ref.trim().toLowerCase();
  const hit = all.find((g) => g.id === key) ?? all.find((g) => g.name.toLowerCase() === key);
  if (hit) return hit;
  const close = all.filter((g) => g.name.toLowerCase().includes(key));
  if (key && close.length === 1) return close[0]!;
  no(`No goal called "${ref}". His goals: ${all.map((g) => g.name).join(", ")}.`, 404);
}

export interface GoalInput {
  id?: string; name?: string; grp?: GoalGroup; art?: GoalArt; steps?: StepInput[];
  /** Put it on the chart in this goal's place; that one goes to Later. */
  swapWith?: string;
  /** true = on the chart if there's a free place, false = to Later. */
  active?: boolean;
  after?: { id: string; step: number } | null;
}
async function write(id: string, patch: Row) {
  const { error } = await portfolioDb().from("life_goals").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) fail("Could not save the goal", error);
}

/** Add a goal or change one. The page makes the id, so sending a new one twice adds it once. */
export async function saveGoal(input: GoalInput): Promise<Goal[]> {
  const goals = await listGoals(), db = portfolioDb();
  let cur = input.id ? goals.find((g) => g.id === input.id) ?? null : null;
  const name = input.name?.trim();
  if (name && goals.some((g) => g.id !== cur?.id && g.name.toLowerCase() === name.toLowerCase())) no(`There is already a goal called ${name}.`, 409);
  if (input.steps && input.steps.length !== STEPS) no(`A goal has ${STEPS} steps.`);
  const other = input.swapWith ? goals.find((g) => g.id === input.swapWith) : undefined;
  if (input.swapWith && (!other || other.slot === null)) no("The goal to swap with isn't on the chart.", 409);
  if (other && (cur?.slot ?? null) !== null) no("That goal is already on the chart.", 409);
  if (input.after) {
    const p = goals.find((g) => g.id === input.after!.id);
    if (!p || p.id === cur?.id) no("The goal it waits for doesn't exist.");
    if (p.after_id && p.after_id === cur?.id) no(`${p.name} already waits for this one.`);
  }

  const patch: Row = {};
  if (name !== undefined) patch.name = name;
  if (input.grp) patch.grp = input.grp;
  if (input.art) patch.art = input.art;
  if (input.steps) patch.steps = mergeSteps(input.steps, cur?.steps);
  if (input.after !== undefined) Object.assign(patch, { after_id: input.after?.id ?? null, after_step: input.after?.step ?? null });

  if (!cur) {
    if (!patch.name || !patch.grp || !patch.steps) no("A new goal needs a name, a group and five steps.");
    const { data, error } = await db.from("life_goals").insert({ ...(input.id ? { id: input.id } : {}), art: "star", ...patch }).select("*").single();
    if (error) fail("Could not add the goal", error);
    cur = toGoal(data as Row);
    goals.push(cur);
  } else if (Object.keys(patch).length) await write(cur.id, patch);

  if (other) {
    // The place has to be empty first: two goals can't share one.
    const slot = other.slot;
    await write(other.id, { slot: null });
    try {
      await write(cur.id, { slot });
    } catch (e) {
      await write(other.id, { slot });
      throw e;
    }
  } else if (input.active === false && cur.slot !== null) await write(cur.id, { slot: null });
  else if (input.active && cur.slot === null) {
    const used = new Set(activeGoals(goals).map((g) => g.slot));
    const free = Array.from({ length: SLOTS }, (_, i) => i + 1).find((n) => !used.has(n));
    if (!free) no(`All ${SLOTS} places on the chart are taken. Say which goal to swap it with.`, 409);
    await write(cur.id, { slot: free });
  }
  return listGoals();
}

export async function deleteGoal(id: string) {
  const goal = (await listGoals()).find((g) => g.id === id);
  if (goal?.steps.some((s) => s.done_on)) no("You already finished a step of this goal. Move it to Later instead, so you keep the points and the badge.", 409);
  const { error } = await portfolioDb().from("life_goals").delete().eq("id", id);
  if (error) fail("Could not delete the goal", error);
  return { deleted: id };
}

/** Finish the next step, or take back the last one. `step` (1-5) is the one he means: finishing it twice changes nothing. */
export async function setStep(id: string, step: number, done: boolean, day = today()): Promise<Goal> {
  const goals = await listGoals(), g = goals.find((x) => x.id === id);
  if (!g) no("That goal is gone.", 404);
  const n = doneSteps(g);
  if (done ? step <= n : step > n) return g;
  if (done) {
    if (g.slot === null) no("Put this goal on the chart first.", 409);
    if (!isOpen(g, goals)) no(`${opensText(g, goals)}.`, 409);
    if (step !== n + 1) no(`Finish "${g.steps[n]!.title}" first.`, 409);
    if (day > today()) no("That day hasn't happened yet.");
  } else if (step !== n) no("Only the last finished step can be taken back.", 409);
  const steps = g.steps.map((s, i) => (i === step - 1 ? { ...s, done_on: done ? day : null } : s));
  await write(id, { steps });
  return { ...g, steps };
}

// ------------------------------ gains ------------------------------

export async function listGains(): Promise<Gain[]> {
  const db = portfolioDb();
  const [gains, logs, weights] = await Promise.all([
    db.from("life_gains").select("*").order("sort").order("name"),
    readAll<{ gain_id: string; day: string; value: number | string }>("Could not read gains", (a, b) => db.from("life_gain_logs").select("gain_id,day,value").order("day").order("gain_id").range(a, b)),
    readAll<{ day: string; weight_kg: number | string | null }>("Could not read weight", (a, b) => db.from("body_logs").select("day,weight_kg").order("day").range(a, b)),
  ]);
  if (gains.error) fail("Could not read gains", gains.error);
  return ((gains.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), name: String(r.name), unit: r.unit as GainUnit, lower_better: !!r.lower_better, weight: !!r.weight,
    plan: ((r.plan as Gain["plan"]) ?? []).map((p) => ({ day: p.day, value: Number(p.value) })),
    logs: r.weight ? weights.flatMap((w) => (w.weight_kg == null ? [] : [{ day: w.day, value: Number(w.weight_kg) }]))
      : logs.filter((l) => l.gain_id === r.id).map((l) => ({ day: l.day, value: Number(l.value) })),
  }));
}
export async function findGain(ref: string): Promise<Gain> {
  const all = await listGains(), key = ref.trim().toLowerCase();
  const hit = all.find((g) => g.id === key) ?? all.find((g) => g.name.toLowerCase() === key) ?? all.filter((g) => g.name.toLowerCase().includes(key))[0];
  if (!key || !hit) no(`No number called "${ref}". There is: ${all.map((g) => g.name).join(", ")}.`, 404);
  return hit;
}
/** One value a day. For a best, a worse one on the same day doesn't replace it unless `fix` says it was wrong. */
export async function logGain(id: string, value: number, day = today(), fix = false) {
  const g = (await listGains()).find((x) => x.id === id);
  if (!g) no("That number is gone.", 404);
  if (g.weight) no("Weight is saved with a weigh-in.");
  if (day > today()) no("That day hasn't happened yet.");
  const was = g.logs.find((l) => l.day === day)?.value;
  const keep = was !== undefined && !fix && (g.lower_better ? was < value : was > value);
  if (!keep) {
    const { error } = await portfolioDb().from("life_gain_logs").upsert({ gain_id: id, day, value, updated_at: new Date().toISOString() }, { onConflict: "gain_id,day" });
    if (error) fail("Could not save it", error);
  }
  return { id, name: g.name, day, value: keep ? was! : value };
}
export async function saveGain(input: { name: string; unit?: GainUnit; lowerBetter?: boolean; target?: number; targetDay?: string }) {
  const { data, error } = await portfolioDb().from("life_gains").insert({
    name: input.name.trim(), unit: input.unit ?? "", lower_better: !!input.lowerBetter,
    plan: input.target ? [{ day: input.targetDay ?? "2027-12-31", value: input.target }] : [],
  }).select("id,name").single();
  if (error) (error as { code?: string }).code === "23505" ? no(`There is already a number called ${input.name}.`, 409) : fail("Could not add it", error);
  return data as { id: string; name: string };
}

export async function saveKnownSkills(skills: string[]) {
  const clean = [...new Set(skills.map((s) => s.trim()).filter(Boolean))];
  const { error } = await portfolioDb().from("life_goal_settings").upsert({ id: 1, skills: clean, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) fail("Could not save your skills", error);
  return { skills: clean };
}
