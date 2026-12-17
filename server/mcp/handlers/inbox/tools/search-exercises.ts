import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { EQUIPMENT_FILTERS, MUSCLES } from "#shared/workouts";
import { searchExercises } from "../../../../utils/workout-db";

export default defineMcpTool({
  name: "search_exercises",
  title: "Workout: search exercises",
  description: [
    "Search the exercise library (about 870 exercises, free-exercise-db) and Saw's own exercises.",
    "Returns ids to use in save_workout_plan, with muscles, equipment, level and steps.",
    "Saw trains at home with bodyweight, a pull-up bar and a push-up board, so prefer equipment 'body' unless he says otherwise.",
  ].join(" "),
  annotations: { readOnlyHint: true },
  inputSchema: {
    q: z.string().max(80).optional().describe("Words in the name, e.g. 'pull up', 'plank', 'lunge'."),
    muscle: z.enum(MUSCLES).optional(),
    equipment: z.enum(EQUIPMENT_FILTERS.map((f) => f.key) as [string, ...string[]]).optional()
      .describe("body = bodyweight only; dumbbell, bands, kettlebell, barbell, gym (machine/cable), other."),
    limit: z.number().int().min(1).max(50).optional(),
    withSteps: z.boolean().optional().describe("Include the step-by-step instructions (default false)."),
  },
  handler: async ({ q, muscle, equipment, limit, withSteps }) => {
    const eq = EQUIPMENT_FILTERS.find((f) => f.key === equipment)?.values;
    const r = await searchExercises({ q, muscle, equipment: eq, limit: limit ?? 15 });
    return {
      total: r.total,
      items: r.items.map(({ steps, img, ...e }) => ({ ...e, hasPhotos: img > 0, ...(withSteps ? { steps } : {}) })),
    };
  },
});
