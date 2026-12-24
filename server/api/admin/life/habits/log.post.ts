// Set one habit's count for one day (0 clears it).
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { findHabit, setHabitCount, today } from "../../../../utils/life-db";

const Body = z.object({
  habitId: z.string().uuid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  count: z.number().int().min(0).max(10),
  eveningOnly: z.boolean().optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  const day = b.data.day || today();
  if (day > today()) throw createError({ statusCode: 400, message: "Can't log a day in the future." });
  const habit = await findHabit(b.data.habitId);
  if (!habit) throw createError({ statusCode: 404, message: "Habit not found." });
  return { habitId: habit.id, day, count: await setHabitCount(habit.id, day, b.data.count, habit.target_per_day, b.data.eveningOnly) };
});
