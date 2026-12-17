// Add (or change) one of his own exercises.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { saveCustom } from "../../../../../utils/workout-db";

const Body = z.object({
  id: z.string().max(60).optional(),
  name: z.string().min(1).max(80),
  muscles: z.array(z.string().max(30)).max(8).optional(),
  equipment: z.string().max(30).optional(),
  steps: z.array(z.string().max(300)).max(12).optional(),
  videoUrl: z.string().max(300).nullable().optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  return saveCustom(b.data);
});
