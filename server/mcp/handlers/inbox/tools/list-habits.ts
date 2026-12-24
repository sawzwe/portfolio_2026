import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { habitSummaries, today } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "list_habits",
  title: "List habits and streaks",
  description: [
    "Saw's daily habits with today's progress, current streak (days in a row) and best streak.",
    "A day counts as done when its count reaches the habit's target per day (e.g. brushing teeth = 2).",
    "Days are Bangkok dates.",
  ].join(" "),
  annotations: { readOnlyHint: true },
  inputSchema: {
    days: z.number().int().min(1).max(120).default(7).describe("How many recent days of history to include (default 7)."),
    includeArchived: z.boolean().default(false),
  },
  handler: async ({ days, includeArchived }) => {
    const habits = await habitSummaries(days, { includeInactive: includeArchived });
    return {
      today: today(),
      doneToday: habits.filter((h) => h.doneToday).length,
      total: habits.length,
      habits: habits.map((h) => ({
        id: h.id,
        name: h.name,
        icon: h.icon,
        targetPerDay: h.target_per_day,
        points: h.points,
        weekdays: h.weekdays,
        active: h.active,
        today: h.today,
        doneToday: h.doneToday,
        streak: h.streak,
        best: h.best,
        recent: h.days,
      })),
    };
  },
});
