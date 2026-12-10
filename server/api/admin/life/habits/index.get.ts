import { defineEventHandler, getQuery } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { habitSummaries, today } from "../../../../utils/life-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const q = getQuery(event);
  const days = Math.min(371, Math.max(7, Number(q.days) || 84));
  return { today: today(), habits: await habitSummaries(days, { includeInactive: q.all === "1" }) };
});
