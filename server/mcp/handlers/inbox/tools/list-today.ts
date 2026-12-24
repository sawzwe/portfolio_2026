import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { GOAL, isPlanned, isWorkout, pointsToday, wantState, withToday } from "#shared/today";
import { pointsLeft, todayData } from "../../../../utils/today-db";

export default defineMcpTool({
  name: "list_today",
  title: "Today: points, streak, tasks and wants",
  description: [
    "Saw's day in the Life app: points today against the daily goal, his streak and freezes, what's done and still open, and his wants.",
    "A want can be bought when he has the points (1 point = 1 baht) and this month's budget and his accounts have room for it.",
  ].join(" "),
  annotations: { readOnlyHint: true },
  inputSchema: {},
  handler: async () => {
    const d = await todayData();
    const points = pointsToday(d), now = withToday(d.standing, points), left = pointsLeft(d);
    return {
      today: d.today,
      points: { today: points, goal: GOAL, toSpend: left },
      streak: now.streak, bestStreak: now.best, freezes: now.freezes,
      habits: d.habits.filter((h) => h.active && (isWorkout(h) ? d.plans.length || h.count : isPlanned(h, d.today) || h.count))
        .map((h) => ({ name: h.name, done: h.count, target: h.target, points: h.points })),
      plannedWorkouts: d.plans.map((p) => p.name),
      weighedIn: d.weight !== null, spendingLogged: d.spendingLogged,
      tasks: d.tasks.map((t) => ({ id: t.id, title: t.title, day: t.day, done: !!t.done_on })),
      wants: d.wants.map((w) => ({ id: w.id, name: w.name, price: w.price, costsMoney: w.costs_money, boughtOn: w.bought_on, canBuy: w.bought_on ? null : wantState(w, left, d.room) })),
    };
  },
});
