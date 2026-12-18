import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { ALL_CATEGORIES, addExpenses } from "../../../../utils/life-db";

const Body = z.object({
  kind: z.enum(["in", "out"]).default("out"),
  amount: z.number().positive().max(10_000_000),
  category: z.enum(ALL_CATEGORIES),
  need: z.boolean().default(true),
  note: z.string().max(200).default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  const [saved] = await addExpenses([{ ...b.data, spent_on: b.data.date }]);
  return saved;
});
