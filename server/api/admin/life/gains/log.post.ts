// Save one of his numbers for today: a longer run, more pull-ups. What he types on the page always counts.
import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { logGain } from "../../../../utils/goals-db";

const Body = z.object({ id: z.string().uuid(), value: z.number().min(0).max(100_000) });

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: "Bad request." });
  return logGain(b.data.id, b.data.value, undefined, true);
});
