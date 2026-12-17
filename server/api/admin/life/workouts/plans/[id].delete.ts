import { createError, defineEventHandler, getRouterParam } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { deletePlan } from "../../../../../utils/workout-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = getRouterParam(event, "id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 400, message: "Bad plan id." });
  return deletePlan(id);
});
