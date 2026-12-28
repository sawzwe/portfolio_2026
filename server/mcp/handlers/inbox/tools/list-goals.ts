import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { activeGoals, doneSteps, gainText, isOpen, laterGoals, nextSteps, opensText, type Goal } from "#shared/goals";
import { goalsData } from "../../../../utils/goals-db";

export default defineMcpTool({
  name: "list_goals",
  title: "Goals for the year",
  description: "Saw's goals: the eight on his chart with their five steps and dates, the ones waiting in Later, the numbers he's improving (runs, pull-ups, weight), and the skills he already has. Read it before changing a goal.",
  annotations: { readOnlyHint: true },
  inputSchema: {},
  handler: async () => {
    const { goals, gains, skills } = await goalsData();
    const show = (g: Goal) => ({
      id: g.id, name: g.name, group: g.grp, stepsDone: doneSteps(g), ...(g.slot !== null && !isOpen(g, goals) ? { locked: opensText(g, goals) } : {}),
      steps: g.steps.map((s, i) => ({ step: i + 1, title: s.title, due: s.due, doneOn: s.done_on })),
    });
    return {
      next: nextSteps(goals).slice(0, 5).map((n) => ({ goal: n.goal.name, step: n.step.title, due: n.step.due })),
      chart: activeGoals(goals).map(show), later: laterGoals(goals).map(show),
      numbers: gains.map((g) => { const l = g.logs.at(-1); return { name: g.name, unit: g.unit, now: l ? gainText(l.value, g.unit) : null, on: l?.day ?? null, target: g.plan.at(-1) ?? null }; }),
      skillsHeHas: skills,
    };
  },
});
