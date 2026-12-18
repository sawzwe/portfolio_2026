// Add an item (no id) or change one (id). Fields left out stay as they were.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { CLOSET_CATEGORIES, CUTS, FITS, STATUSES } from "#shared/closet";
import { requireAdmin } from "../../../../utils/admin-auth";
import { saveItem } from "../../../../utils/closet-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.object({
  id: z.string().uuid().optional(),
  name: z.string().max(120).optional(),
  category: z.enum(CLOSET_CATEGORIES).optional(),
  brand: z.string().max(80).optional(),
  size_label: z.string().max(40).optional(),
  color: z.string().max(40).optional(),
  fit: z.enum(FITS).nullable().optional(),
  cut: z.enum(CUTS).nullable().optional(),
  fold_to_fold: z.boolean().optional(),
  price: z.number().min(0).nullable().optional(),
  currency: z.string().length(3).optional(),
  bought_from: z.string().max(120).optional(),
  bought_on: DATE.nullable().optional(),
  return_by: DATE.nullable().optional(),
  status: z.enum(STATUSES).optional(),
  favorite: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
  measurements: z.record(z.string(), z.number().nullable()).optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  const { measurements, ...rest } = b.data;
  const m = measurements ? (Object.fromEntries(Object.entries(measurements).filter(([, v]) => v !== null)) as Record<string, number>) : undefined;
  return saveItem({ ...rest, measurements: m });
});
