import { z } from "zod";
import { createError, defineEventHandler, readBody } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { setHeight } from "../../../../utils/body-db";

const Body = z.object({ heightCm: z.number().min(100).max(250) });

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: "Height must be between 100 and 250 cm." });
  return setHeight(b.data.heightCm);
});
