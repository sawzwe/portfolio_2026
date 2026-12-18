// Fix one entry: category, need/want, note, amount or date.
import { z } from "zod";
import { createError, defineEventHandler, getRouterParam, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { ALL_CATEGORIES, updateExpense } from "../../../../utils/life-db";

const Body = z.object({
  kind: z.enum(["in", "out"]).optional(),
  category: z.enum(ALL_CATEGORIES).optional(),
  need: z.boolean().optional(),
  note: z.string().max(200).optional(),
  amount: z.number().positive().max(10_000_000).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = getRouterParam(event, "id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 400, message: "Bad id." });
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  const { date, ...rest } = b.data;
  return updateExpense(id, { ...rest, ...(date ? { spent_on: date } : {}) });
});
