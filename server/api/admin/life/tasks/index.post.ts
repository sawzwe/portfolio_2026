// Add a task or change one (title, day, done).
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { isDay } from "../../../../utils/life-db";
import { saveTask } from "../../../../utils/today-db";

const Body = z.object({
  id: z.string().uuid().toLowerCase().optional(),
  title: z.string().trim().min(1, "A task needs a title.").max(120).optional(),
  day: z.string().refine(isDay, "That date doesn't exist.").optional(),
  done: z.boolean().optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  return saveTask(b.data);
});
