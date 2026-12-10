// Save numbers for one day (fields left out stay as they were; null clears one).
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { METRIC_KEYS, saveLog, type Metric } from "../../../../utils/body-db";
import { today } from "../../../../utils/life-db";

const Body = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  values: z.record(z.string(), z.number().nullable()).default({}),
  note: z.string().max(500).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  const patch: Partial<Record<Metric, number | null>> = {};
  for (const [k, v] of Object.entries(b.data.values)) {
    if (!(METRIC_KEYS as string[]).includes(k)) throw createError({ statusCode: 400, message: `Unknown measurement: ${k}` });
    patch[k as Metric] = v;
  }
  return saveLog(b.data.day || today(), { ...patch, note: b.data.note });
});
