import { createError, defineEventHandler, getRouterParam } from "h3";
import { requireAdmin } from "../../../utils/admin-auth";
import { deleteApplication } from "../../../utils/applications-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = String(getRouterParam(event, "id"));
  if (!(await deleteApplication(id))) throw createError({ statusCode: 404, message: "Application not found." });
  return { deleted: id };
});
