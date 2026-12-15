import { defineEventHandler } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { listRecurring } from "../../../../../utils/life-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return { recurring: await listRecurring() };
});
