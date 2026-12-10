import { defineEventHandler, getQuery } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { listExpenses } from "../../../../utils/life-db";

const isDay = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const q = getQuery(event);
  return listExpenses({ from: isDay(q.from) ? String(q.from) : undefined, to: isDay(q.to) ? String(q.to) : undefined });
});
