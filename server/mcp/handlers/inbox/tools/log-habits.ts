import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { findHabit, getLogs, habitSummaries, setHabitCount, today } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "log_habits",
  title: "Tick off habits",
  description: [
    "Record that Saw did one or more habits on a day (default: today in Bangkok).",
    "By default each habit goes up by one, but never past its target (so 'brushed my teeth' twice in a day = done).",
    "Use count to set an exact number (up to the target), or count=0 to undo a day.",
    "Only log what Saw says he did; never assume. Unknown habit names are reported back, not created.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    habits: z.array(z.string().min(1)).min(1).max(20).describe("Habit names or ids."),
    date: DATE.optional().describe("YYYY-MM-DD, default today (Bangkok)."),
    count: z.number().int().min(0).max(10).optional().describe("Exact count for the day. Leave out to add one."),
  },
  handler: async ({ habits, date, count }) => {
    const day = date || today();
    if (day > today()) throw createError({ statusCode: 400, message: "Can't log a day in the future." });
    const logged: { habit: string; day: string; count: number; target: number }[] = [];
    const unknown: string[] = [];
    for (const ref of habits) {
      const h = await findHabit(ref);
      if (!h) {
        unknown.push(ref);
        continue;
      }
      let next = count;
      if (next === undefined) {
        const [cur] = await getLogs(day, day, h.id);
        next = Math.min(h.target_per_day, (cur?.count ?? 0) + 1);
      }
      next = await setHabitCount(h.id, day, next, h.target_per_day);
      logged.push({ habit: h.name, day, count: next, target: h.target_per_day });
    }
    const summary = (await habitSummaries(1)).map((h) => ({ name: h.name, doneToday: h.doneToday, streak: h.streak, best: h.best }));
    return { logged, unknown, habits: summary };
  },
});
