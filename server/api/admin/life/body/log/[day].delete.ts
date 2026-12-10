import { createError, defineEventHandler, getRouterParam } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { deleteLog } from "../../../../../utils/body-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const day = getRouterParam(event, "day") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw createError({ statusCode: 400, message: "Bad date." });
  return deleteLog(day);
});
