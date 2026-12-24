// Add or change a repeat expense (rent, phone, subscriptions).
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { EXPENSE_CATEGORIES, saveRecurring } from "../../../../../utils/life-db";

const Body = z.object({
  /** Change this one. */
  id: z.string().uuid().optional(),
  /** Id for a new one, made by the page: sent twice, it is added once. */
  newId: z.string().uuid().toLowerCase().optional(),
  amount: z.number().positive().max(10_000_000).optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  need: z.boolean().optional(),
  note: z.string().max(200).optional(),
  dayOfMonth: z.number().int().min(1).max(28).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  if (!b.data.id && !b.data.amount) throw createError({ statusCode: 400, message: "A new repeat expense needs an amount." });
  return saveRecurring(b.data);
});
