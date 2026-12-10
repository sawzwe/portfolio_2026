// Change a photo's day or pose.
import { z } from "zod";
import { createError, defineEventHandler, getRouterParam, readBody } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { POSES, updatePhoto } from "../../../../../utils/body-db";

const Body = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), pose: z.enum(POSES).optional() });

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = getRouterParam(event, "id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 400, message: "Bad id." });
  const b = Body.safeParse(await readBody(event));
  if (!b.success) throw createError({ statusCode: 400, message: b.error.issues[0]?.message || "Bad request" });
  return updatePhoto(id, b.data);
});
