// Create or update a plan (the whole list of exercises is replaced when items is sent).
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { savePlan } from "../../../../../utils/workout-db";

const Item = z.object({
  ref: z.string().min(1).max(120),
  sets: z.number().int(),
  reps: z.number().int().nullable().optional(),
  seconds: z.number().int().nullable().optional(),
  rest: z.number().int(),
  note: z.string().max(200).optional(),
});
const Body = z.object({
  id: z.string().uuid().optional(),
  name: z.string().max(60).optional(),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  note: z.string().max(300).optional(),
  items: z.array(Item).max(40).optional(),
  sort: z.number().int().optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  return (await savePlan(b.data)).plan;
});
