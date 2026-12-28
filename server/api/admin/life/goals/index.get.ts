import { defineEventHandler } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { goalsData } from "../../../../utils/goals-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return goalsData();
});
