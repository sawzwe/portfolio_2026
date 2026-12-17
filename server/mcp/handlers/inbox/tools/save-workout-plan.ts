import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { LIMITS } from "#shared/workouts";
import { findExercise, findPlan, savePlan } from "../../../../utils/workout-db";

export default defineMcpTool({
  name: "save_workout_plan",
  title: "Workout: create or change a plan",
  description: [
    "Create a workout plan, or change one (matched by id, or by name case-insensitively).",
    "Sending items replaces the plan's whole exercise list, in order; leave items out to change only the name, days or note.",
    "Each item names an exercise by id (from search_exercises) or exact name, with sets and either reps or seconds (for holds like planks), and rest in seconds after each set.",
    "Confirm with Saw before creating a new plan or replacing a plan's exercises.",
  ].join(" "),
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    id: z.string().uuid().optional(),
    name: z.string().min(1).max(60).optional(),
    weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional().describe("1 = Monday … 7 = Sunday. Empty = any day."),
    note: z.string().max(300).optional(),
    items: z.array(z.object({
      exercise: z.string().min(1).max(120).describe("Exercise id or exact name."),
      sets: z.number().int().min(1).max(LIMITS.sets),
      reps: z.number().int().min(1).max(LIMITS.reps).optional(),
      seconds: z.number().int().min(1).max(LIMITS.seconds).optional().describe("For timed holds; use instead of reps."),
      rest: z.number().int().min(0).max(LIMITS.rest).optional().describe("Seconds of rest after each set (default 90)."),
      note: z.string().max(LIMITS.note).optional(),
    })).max(LIMITS.items).optional(),
  },
  handler: async (a) => {
    let items;
    if (a.items) {
      items = [];
      for (const it of a.items) {
        const ex = await findExercise(it.exercise);
        if (!ex) throw new Error(`No exercise called "${it.exercise}". Use search_exercises to find its id.`);
        items.push({ ref: ex.id, sets: it.sets, reps: it.seconds ? null : (it.reps ?? 10), seconds: it.seconds ?? null, rest: it.rest ?? 90, note: it.note ?? "" });
      }
    }
    const id = a.id ?? (a.name ? (await findPlan(a.name))?.id : undefined);
    return savePlan({ id, name: a.name, weekdays: a.weekdays, note: a.note, items });
  },
});
