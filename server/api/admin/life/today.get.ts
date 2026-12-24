// Points, streak, today's list and the wants, in one answer.
import { defineEventHandler } from "h3";
import { requireAdmin } from "../../../utils/admin-auth";
import { todayData } from "../../../utils/today-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  return todayData();
});
