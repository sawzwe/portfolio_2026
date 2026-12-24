// Create a habit, or change one (id or name match).
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { HABIT_ICONS, saveHabit } from "../../../../utils/life-db";

const Body = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(60).optional(),
  icon: z.enum(HABIT_ICONS).optional(),
  targetPerDay: z.number().int().min(1).max(10).optional(),
  points: z.number().int().min(0).max(100).optional(),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  active: z.boolean().optional(),
  sort: z.number().int().optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  const a = b.data;
  return saveHabit({ id: a.id, name: a.name, icon: a.icon, target_per_day: a.targetPerDay, points: a.points, weekdays: a.weekdays, active: a.active, sort: a.sort });
});
