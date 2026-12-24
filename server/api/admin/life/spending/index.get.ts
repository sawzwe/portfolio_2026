// One month of money for the Spending page: ?month=YYYY-MM (this month if left out).
import { createError, defineEventHandler, getQuery } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { spendingMonth, today } from "../../../../utils/life-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const month = String(getQuery(event).month ?? today().slice(0, 7));
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) throw createError({ statusCode: 400, message: "Give the month as YYYY-MM." });
  return spendingMonth(month);
});
