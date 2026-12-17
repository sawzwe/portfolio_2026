// Save a finished session and tick the Workout habit.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { today } from "../../../../../utils/life-db";
import { finishSession } from "../../../../../utils/workout-db";

const Body = z.object({
  planId: z.string().uuid().nullable().optional(),
  setsDone: z.number().int().min(0).max(1000),
  setsTotal: z.number().int().min(0).max(1000),
  startedAt: z.string().datetime().nullable().optional(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  if (b.data.day && b.data.day > today()) throw createError({ statusCode: 400, message: "Can't log a day in the future." });
  return finishSession(b.data);
});
