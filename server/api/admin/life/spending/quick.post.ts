// One-line logging: "rice 60, BTS 32, grab 120 yesterday". preview=true only parses.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { addExpenses, parseQuickLine, today } from "../../../../utils/life-db";

const Body = z.object({
  text: z.string().trim().min(1).max(1000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  preview: z.boolean().default(false),
  /** "in": everything on the line is money coming in (salary 30000, Ko paid back 500). */
  kind: z.enum(["in", "out"]).default("out"),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  const parsed = parseQuickLine(b.data.text, b.data.date || today(), b.data.kind);
  if (parsed.day > today()) throw createError({ statusCode: 400, message: "Can't log a day in the future." });
  if (b.data.preview || !parsed.items.length) return { ...parsed, saved: [] };
  return { ...parsed, saved: await addExpenses(parsed.items) };
});
