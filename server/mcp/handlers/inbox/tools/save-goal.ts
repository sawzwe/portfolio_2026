import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { GOAL_ART, GOAL_GROUPS, STEPS } from "#shared/goals";
import { findGoal, listGoals, saveGoal } from "../../../../utils/goals-db";
import { isDay } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "save_goal",
  title: "Add, change or swap a goal",
  description: [
    "Add a goal for Saw, or change one: its name, group, steps, dates, or whether it's on the chart.",
    `Every goal has ${STEPS} steps, easiest first, each with a date and something he can clearly say is done. Suggest them and let him agree before adding a new goal.`,
    "The chart holds 8 goals. If it's full, a new one waits in Later unless he says which goal to swap it with.",
    "When changing steps, pass all five in order: a step keeps its done day by its place.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    goal: z.string().optional().describe("The goal to change, by name or id. Leave out to add a new one."),
    name: z.string().min(1).max(24).optional().describe("New name. Needed for a new goal."),
    group: z.enum(GOAL_GROUPS).optional().describe("Strength for sport and the body, Spirit for creating and entertainment (music, video, his channel), Intellect for learning."),
    steps: z.array(z.object({
      title: z.string().min(1).max(60).describe("What done looks like, e.g. \"Hold 15 seconds\"."),
      short: z.string().max(14).optional().describe("Up to 14 letters, shown under the step in the tree."),
      due: z.string().refine(isDay, "YYYY-MM-DD"),
    })).length(STEPS).optional(),
    swapWith: z.string().optional().describe("Name or id of the goal on the chart it takes the place of."),
    onChart: z.boolean().optional().describe("true to use a free place on the chart, false to move it to Later."),
    opensAfter: z.object({ goal: z.string(), step: z.number().int().min(1).max(STEPS) }).nullable().optional().describe("It stays locked until this step of another goal is done. null removes that."),
    art: z.enum(GOAL_ART).optional().describe("What the character acts out and which badge it gets. star when nothing fits."),
  },
  handler: async (a) => {
    const goals = await listGoals();
    const cur = a.goal ? await findGoal(a.goal, goals) : null;
    const id = cur?.id ?? crypto.randomUUID();
    const saved = await saveGoal({
      id, name: a.name, grp: a.group, art: a.art, steps: a.steps, active: a.onChart,
      swapWith: a.swapWith ? (await findGoal(a.swapWith, goals)).id : undefined,
      after: a.opensAfter === undefined ? undefined : a.opensAfter && { id: (await findGoal(a.opensAfter.goal, goals)).id, step: a.opensAfter.step },
    });
    const g = saved.find((x) => x.id === id)!;
    return { created: !cur, id, name: g.name, group: g.grp, onChart: g.slot !== null, steps: g.steps };
  },
});
