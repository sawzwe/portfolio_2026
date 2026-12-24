import { createError, defineEventHandler, getRouterParam } from "h3";
import { z } from "zod";
import { requireAdmin } from "../../../../utils/admin-auth";
import { deleteWant } from "../../../../utils/today-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = z.string().uuid().safeParse(getRouterParam(event, "id"));
  if (!id.success) throw createError({ statusCode: 400, message: "Bad id." });
  return deleteWant(id.data);
});
