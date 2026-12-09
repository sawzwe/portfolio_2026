import { createError, defineEventHandler, getRouterParam } from "h3";
import { requireAdmin } from "../../../utils/admin-auth";
import { removeInbox } from "../../../utils/gmail";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const email = await removeInbox(String(getRouterParam(event, "id")));
  if (!email) throw createError({ statusCode: 404, message: "Inbox not found." });
  return { removed: email };
});
