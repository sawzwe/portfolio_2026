// Log money. { items: [...] } from the page, each with an id it made, so sending it twice
// saves it once. A single entry without an id also works.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { ALL_CATEGORIES, addExpenses, isDay, saveEntries, toEntry, today } from "../../../../utils/life-db";

const Day = z.string().refine(isDay, "That date doesn't exist.").refine((d) => d <= today(), "Can't log a day in the future.");
const Single = z.object({
  kind: z.enum(["in", "out"]).default("out"),
  amount: z.number().min(0.01, "The amount must be more than 0.").max(10_000_000),
  category: z.enum(ALL_CATEGORIES),
  need: z.boolean().default(true),
  note: z.string().max(200).default(""),
  date: Day.optional(),
});
const Many = z.object({
  items: z.array(Single.extend({ id: z.string().uuid().toLowerCase(), kind: z.enum(["in", "out"]), date: Day, counted: z.boolean().optional() })).min(1).max(30),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const body = await readBody(event);
  const bad = (e: z.ZodError) => createError({ statusCode: 400, message: e.issues[0]?.message || "Bad request" });
  if (body && typeof body === "object" && "items" in body) {
    const b = Many.safeParse(body);
    if (!b.success) throw bad(b.error);
    const saved = await saveEntries(b.data.items.map(({ date, ...i }) => ({ ...i, spent_on: date })));
    return { saved: saved.map(toEntry) };
  }
  const b = Single.safeParse(body);
  if (!b.success) throw bad(b.error);
  const { date, ...item } = b.data;
  const [saved] = await addExpenses([{ ...item, spent_on: date }]);
  return toEntry(saved!);
});
