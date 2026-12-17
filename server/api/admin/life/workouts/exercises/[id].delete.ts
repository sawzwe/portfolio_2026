// Delete one of his own exercises (library exercises can't be deleted). Also removes it from plans.
import { createError, defineEventHandler, getRouterParam } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { deleteCustom } from "../../../../../utils/workout-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = decodeURIComponent(getRouterParam(event, "id") ?? "").replace(/^c:/, "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 400, message: "Only your own exercises can be deleted." });
  return deleteCustom(id);
});
