// Add a goal, change one, or swap it with one on the chart.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { GOAL_GROUPS, STEPS } from "#shared/goals";
import { requireAdmin } from "../../../../utils/admin-auth";
import { isDay } from "../../../../utils/life-db";
import { saveGoal } from "../../../../utils/goals-db";

const Id = z.string().uuid().toLowerCase();
const Body = z.object({
  id: Id.optional(),
  name: z.string().trim().min(1, "A goal needs a name.").max(24, "Keep the name under 24 letters.").optional(),
  grp: z.enum(GOAL_GROUPS).optional(),
  steps: z.array(z.object({
    title: z.string().trim().min(1, "Every step needs a few words.").max(60),
    due: z.string().refine(isDay, "That date doesn't exist."),
  })).length(STEPS, `A goal has ${STEPS} steps.`).optional(),
  swapWith: Id.optional(),
  active: z.boolean().optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  return saveGoal(b.data);
});
