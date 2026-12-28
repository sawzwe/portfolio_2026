import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { saveKnownSkills } from "../../../../utils/goals-db";

const Body = z.object({ skills: z.array(z.string().trim().max(40)).max(30) });

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: "Keep each skill under 40 letters, 30 at most." });
  return saveKnownSkills(b.data.skills);
});
