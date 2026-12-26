// "Use this one" on a row, or taking that back.
import { createError, defineEventHandler, getRouterParam, readBody } from "h3";
import { z } from "zod";
import { requireAdmin } from "../../../utils/admin-auth";
import { chooseSkill } from "../../../utils/skills-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = z.string().uuid().safeParse(getRouterParam(event, "id"));
  const b = z.object({ chosen: z.boolean() }).safeParse(await readBody(event));
  if (!id.success || !b.success) throw createError({ statusCode: 400, message: "Bad request" });
  return chooseSkill(id.data, b.data.chosen);
});
