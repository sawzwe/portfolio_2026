import { defineEventHandler } from "h3";
import { requireAdmin } from "../../../utils/admin-auth";
import { listInboxes } from "../../../utils/gmail";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return listInboxes();
});
