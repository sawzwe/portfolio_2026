import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { GAIN_UNITS, gainChange, gainText } from "#shared/goals";
import { findGain, logGain, saveGain } from "../../../../utils/goals-db";
import { isDay } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "log_gain",
  title: "Log a run, a best or another number",
  description: [
    "Save one of the numbers Saw is improving: his longest run in km, his 5 km time in seconds (35:40 = 2140), pull-ups in a row, seconds of free handstand.",
    "Longest run is his best so far, so log a run there only if it is longer than the one from list_goals. Same for the other bests. Weight goes to log_body.",
    "add starts a new number; only when he asks for it.",
    "If the number also completes a goal step, ask him before calling finish_goal_step.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    name: z.string().min(1).max(40).describe("e.g. \"Longest run\""),
    value: z.number().min(0).max(100_000),
    date: z.string().refine(isDay, "YYYY-MM-DD").optional().describe("Default today, Bangkok."),
    fix: z.boolean().optional().describe("true when the value already saved for that day was wrong."),
    add: z.object({ unit: z.enum(GAIN_UNITS), lowerBetter: z.boolean().optional(), target: z.number().optional().describe("Where he wants it at the end of 2027.") }).optional(),
  },
  handler: async (a) => {
    if (a.add) await saveGain({ name: a.name, ...a.add });
    const g = await findGain(a.name), was = g.logs.at(-1);
    const saved = await logGain(g.id, a.value, a.date, a.fix);
    return { ...saved, text: gainText(saved.value, g.unit), before: was ? gainText(was.value, g.unit) : null, change: was ? gainChange(was.value, saved.value, g.unit) || "none" : null };
  },
});
