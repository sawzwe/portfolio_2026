import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { STEP_POINTS, doneSteps, STEPS } from "#shared/goals";
import { findGoal, setStep } from "../../../../utils/goals-db";
import { isDay } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "finish_goal_step",
  title: "Finish a goal step",
  description: [
    `Mark the next step of one of Saw's goals as done. It gives ${STEP_POINTS} points and adds a layer to the goal's badge.`,
    "Only when he says he did what the step asks for. If what he did falls short, say so and don't mark it. Steps go in order. undo takes back the last one.",
  ].join(" "),
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    goal: z.string().describe("Name or id."),
    step: z.number().int().min(1).max(STEPS).describe("Which step he finished, 1 to 5."),
    date: z.string().refine(isDay, "YYYY-MM-DD").optional().describe("The day he did it (default today, Bangkok)."),
    undo: z.boolean().optional(),
  },
  handler: async (a) => {
    const g = await setStep((await findGoal(a.goal)).id, a.step, !a.undo, a.date);
    const n = doneSteps(g);
    return { goal: g.name, stepsDone: n, points: a.undo ? 0 : STEP_POINTS, next: g.steps[n] ? { title: g.steps[n]!.title, due: g.steps[n]!.due } : null, badge: n === STEPS ? "complete" : `${n} of ${STEPS} layers` };
  },
});
