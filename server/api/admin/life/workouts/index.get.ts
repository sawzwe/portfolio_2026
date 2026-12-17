// Plans (with their exercises filled in), his own exercises, and recent sessions.
import { defineEventHandler } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { today } from "../../../../utils/life-db";
import { listCustom, listPlans, listSessions, resolver } from "../../../../utils/workout-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const [plans, custom, sessions] = await Promise.all([listPlans(), listCustom(), listSessions(30)]);
  const resolve = resolver(custom);
  const exercises: Record<string, ReturnType<typeof resolve>> = {};
  for (const p of plans) for (const it of p.items) exercises[it.ref] ??= resolve(it.ref);
  const t = today();
  // 1 = Monday … 7 = Sunday, for the Bangkok date.
  const weekday = ((new Date(`${t}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  return { today: t, weekday, plans, exercises, custom, sessions };
});
