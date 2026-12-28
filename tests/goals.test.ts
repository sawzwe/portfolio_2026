import { describe, expect, it } from "vitest";
import {
  STEP_POINTS, YEAR_END, activeGoals, doneSteps, gainChange, gainOn, gainShare, gainText, isOpen, laterGoals, lookAhead, mergeSteps, nextSteps, opensText, parseGain, shareOf, shortLabel, totalDone,
  type Gain, type Goal,
} from "../shared/goals";
import { dayPoints } from "../shared/today";

const TODAY = "2026-12-28";
const goal = (o: Partial<Goal> & { id: string }, done = 0): Goal => ({
  name: o.id, grp: "Strength", art: "star", slot: 1, after_id: null, after_step: null,
  steps: ["2027-02-28", "2027-04-30", "2027-07-31", "2027-09-30", "2027-12-31"].map((due, i) => ({ title: `Step ${i + 1}`, short: `S${i + 1}`, due, done_on: i < done ? "2026-12-28" : null })), ...o,
});
const run: Gain = { id: "r", name: "5 km", unit: "time", lower_better: true, weight: false, plan: [{ day: "2027-04-30", value: 1979 }, { day: "2027-12-31", value: 1740 }], logs: [{ day: "2026-11-30", value: 2140 }] };

describe("goals", () => {
  it("counts steps in order, and looking ahead counts what is due by then", () => {
    const g = goal({ id: "a" }, 1);
    expect(doneSteps(g)).toBe(1);
    expect(doneSteps(g, "2027-07-31")).toBe(3);
    expect(doneSteps(g, YEAR_END)).toBe(5);
    const gap = goal({ id: "b" });
    gap.steps[2]!.done_on = "2026-12-28"; // can't count before the ones in front of it
    expect(doneSteps(gap)).toBe(0);
  });
  it("a goal opens when the step it waits for is done", () => {
    const body = goal({ id: "body" }), flip = goal({ id: "flip", slot: 2, after_id: "body", after_step: 2 });
    expect(isOpen(flip, [body, flip])).toBe(false);
    expect(opensText(flip, [body, flip])).toBe("Opens after body: S2");
    expect(isOpen(flip, [goal({ id: "body" }, 2), flip])).toBe(true);
    expect(isOpen(flip, [body, flip], "2027-04-30")).toBe(true);
    // Not held back by a goal that went to Later, or once it has been started.
    expect(isOpen(flip, [{ ...body, slot: null }, flip])).toBe(true);
    expect(isOpen({ ...flip, steps: goal({ id: "x" }, 1).steps }, [body, flip])).toBe(true);
  });
  it("splits the chart from Later and lists what's next, soonest first", () => {
    const a = goal({ id: "a", slot: 5 }, 1), b = goal({ id: "b", slot: 2 }), c = goal({ id: "c", slot: null }), full = goal({ id: "d", slot: 3 }, 5);
    const all = [a, b, c, full];
    expect(activeGoals(all).map((g) => g.id)).toEqual(["b", "d", "a"]);
    expect(laterGoals(all).map((g) => g.id)).toEqual(["c"]);
    expect(nextSteps(all).map((n) => `${n.goal.id}${n.index + 1}`)).toEqual(["b1", "a2"]);
    expect(totalDone(all)).toBe(6);
  });
  it("keeps a done day when the wording changes, and his own short label when it doesn't", () => {
    const old = goal({ id: "a" }, 1).steps;
    const next = mergeSteps(old.map((s, i) => ({ title: i ? s.title : "Play one game with a friend", due: s.due })), old);
    expect(next[0]).toMatchObject({ short: "Play one game", done_on: "2026-12-28" });
    expect(next[1]!.short).toBe("S2");
  });
  it("makes labels that fit", () => {
    expect(shortLabel("3 songs")).toBe("3 songs");
    expect(shortLabel("Hold 15 seconds")).toBe("Hold 15");
    expect(shortLabel("Supercalifragilistic")).toBe("Supercalifrag…");
  });
  it("fills the current step by date only when looking ahead", () => {
    const g = goal({ id: "a" });
    expect(shareOf(g, [g], TODAY, TODAY)).toBe(0);
    expect(shareOf(g, [g], TODAY, "2027-01-28")).toBeCloseTo(0.5, 1);
    expect(shareOf(goal({ id: "a" }, 5), [], TODAY, TODAY)).toBe(0);
  });
  it("a finished step is worth 100 points", () => {
    expect(dayPoints({ habits: [], workoutShare: 1, weighed: false, spendingLogged: false, tasksDone: 0, stepsDone: 2 })).toBe(2 * STEP_POINTS);
  });
});

describe("gains", () => {
  it("follow the plan from today's number", () => {
    expect(gainOn(run, TODAY, TODAY)).toBe(2140);
    expect(gainOn(run, TODAY, "2027-04-30")).toBeCloseTo(1979);
    expect(gainOn(run, TODAY, YEAR_END)).toBeCloseTo(1740);
    expect(gainOn({ ...run, logs: [] }, TODAY, TODAY)).toBeNull();
    // Already faster than planned for April: it doesn't get worse again.
    expect(gainOn({ ...run, logs: [{ day: TODAY, value: 1900 }] }, TODAY, "2027-04-30")).toBe(1900);
  });
  it("read well", () => {
    expect(gainText(2140, "time")).toBe("35:40");
    expect(gainText(8.5, "km")).toBe("8.5 km");
    expect(gainText(4.6, "s")).toBe("4 s");
    expect(gainChange(2140, 1979, "time")).toBe("-2:41");
    expect(gainChange(3, 3.5, "reps")).toBe("");
    expect(gainShare(run, 2140)).toBeCloseTo(0.81, 2);
  });
  it("take what he types", () => {
    expect(parseGain("35:40", "time")).toBe(2140);
    expect(parseGain("35.40", "time")).toBeNull();
    expect(parseGain("12,5", "km")).toBe(12.5);
    expect(parseGain("abc", "reps")).toBeNull();
  });
});

describe("looking ahead", () => {
  it("runs from today to the last day of the year", () => {
    expect(lookAhead(TODAY, 0)).toBe(TODAY);
    expect(lookAhead(TODAY, 1)).toBe(YEAR_END);
    expect(lookAhead("2028-01-05", 0.5)).toBe("2028-01-05");
  });
});
