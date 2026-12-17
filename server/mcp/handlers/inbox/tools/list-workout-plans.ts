import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { estimateMinutes, setsLabel, restLabel, weekdaysLabel } from "#shared/workouts";
import { today } from "../../../../utils/life-db";
import { listCustom, listPlans, listSessions, resolver } from "../../../../utils/workout-db";

export default defineMcpTool({
  name: "list_workout_plans",
  title: "Workout: plans and recent sessions",
  description: "Saw's workout plans (exercises, sets, reps or time, rest, which weekdays) and his recent finished sessions.",
  annotations: { readOnlyHint: true },
  inputSchema: {},
  handler: async () => {
    const [plans, custom, sessions] = await Promise.all([listPlans(), listCustom(), listSessions(15)]);
    const resolve = resolver(custom);
    return {
      today: today(),
      plans: plans.map((p) => ({
        id: p.id, name: p.name, days: weekdaysLabel(p.weekdays), weekdays: p.weekdays, note: p.note,
        minutes: estimateMinutes(p.items),
        items: p.items.map((it) => ({ ...it, name: resolve(it.ref).name, summary: `${setsLabel(it)}, ${restLabel(it.rest)}` })),
      })),
      recentSessions: sessions.map((s) => ({ day: s.day, plan: s.plan_name, sets: `${s.sets_done}/${s.sets_total}` })),
    };
  },
});
