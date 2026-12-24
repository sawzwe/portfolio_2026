// Fix one entry: in or out, category, note, amount or date. Only what is sent changes.
import { z } from "zod";
import { createError, defineEventHandler, getRouterParam, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { ALL_CATEGORIES, isDay, toEntry, today, updateExpense } from "../../../../utils/life-db";

const Body = z.object({
  kind: z.enum(["in", "out"]).optional(),
  category: z.enum(ALL_CATEGORIES).optional(),
  need: z.boolean().optional(),
  note: z.string().max(200).optional(),
  amount: z.number().min(0.01, "The amount must be more than 0.").max(10_000_000).optional(),
  date: z.string().refine(isDay, "That date doesn't exist.").refine((d) => d <= today(), "Can't log a day in the future.").optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = getRouterParam(event, "id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 400, message: "Bad id." });
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  const { date, note, ...rest } = b.data;
  const patch = { ...rest, ...(note !== undefined ? { note: note.trim() } : {}), ...(date ? { spent_on: date } : {}) };
  if (!Object.keys(patch).length) throw createError({ statusCode: 400, message: "Nothing to change." });
  return toEntry(await updateExpense(id, patch));
});
