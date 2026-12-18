// Monthly budget and the "check this" thresholds.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { setSpendingSettings } from "../../../../utils/life-db";

const Body = z.object({
  monthlyBudget: z.number().positive().max(10_000_000).nullable().optional(),
  bigItem: z.number().positive().max(1_000_000).optional(),
  bigDay: z.number().positive().max(1_000_000).optional(),
  balanceTolerance: z.number().min(0).max(100_000).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  return setSpendingSettings(b.data);
});
