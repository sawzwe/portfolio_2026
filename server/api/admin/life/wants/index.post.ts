// Add a want or change one that isn't bought yet.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { saveWant } from "../../../../utils/today-db";

const Body = z.object({
  id: z.string().uuid().toLowerCase().optional(),
  name: z.string().trim().min(1, "A want needs a name.").max(80).optional(),
  price: z.number().min(1, "The price must be at least 1.").max(1_000_000).optional(),
  costsMoney: z.boolean().optional(),
});

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  return saveWant(b.data);
});
