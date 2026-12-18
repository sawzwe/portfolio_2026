// Saw types what his banks and wallets add up to right now; the app compares it with its running balance.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { checkBalance } from "../../../../utils/life-db";

const Body = z.object({
  amount: z.number().min(-10_000_000).max(100_000_000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(200).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  return checkBalance({ amount: b.data.amount, day: b.data.date, note: b.data.note });
});
