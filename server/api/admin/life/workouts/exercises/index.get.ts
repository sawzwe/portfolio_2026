// Search the exercise library and his own exercises.
import { z } from "zod";
import { createError, defineEventHandler, getQuery } from "h3";
import { EQUIPMENT_FILTERS } from "#shared/workouts";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { searchExercises } from "../../../../../utils/workout-db";

const Query = z.object({
  q: z.string().max(80).optional(),
  muscle: z.string().max(30).optional(),
  equipment: z.string().max(20).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const q = Query.safeParse(getQuery(event));
  if (!q.success) throw createError({ statusCode: 400, message: q.error.issues[0]?.message || "Bad request" });
  const eq = EQUIPMENT_FILTERS.find((f) => f.key === q.data.equipment)?.values;
  return searchExercises({ q: q.data.q, muscle: q.data.muscle || undefined, equipment: eq, limit: q.data.limit, offset: q.data.offset });
});
