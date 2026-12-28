import { describe, expect, it } from "vitest";
import {
  GOAL, SEED, START, catchUp, closeDay, dayPoints, partDone, pointsToday, streakOf, wantState, weekdayOf, withPart, withToday, workoutShare,
  type DayLog, type TodayData, type TodayHabit,
} from "../shared/today";

const care = (count: number): DayLog["habits"] => Array.from({ length: 4 }, () => ({ points: 2, count, workout: false }));
const day = (o: Partial<DayLog> = {}): DayLog => ({ habits: [], workoutShare: 1, weighed: false, spendingLogged: false, tasksDone: 0, stepsDone: 0, ...o });

describe("points", () => {
  it("daily care, a weigh-in and logging spending are only half a day", () => {
    expect(dayPoints(day({ habits: care(2), weighed: true, spendingLogged: true }))).toBe(20);
  });
  it("a whole workout fills the day by itself, half of one doesn't", () => {
    const w = [{ points: 50, count: 1, workout: true }];
    expect(dayPoints(day({ habits: w }))).toBe(50);
    expect(dayPoints(day({ habits: w, workoutShare: workoutShare([{ sets_done: 10, sets_total: 20 }]) }))).toBe(25);
  });
  it("the best workout of the day counts, and one ticked by hand counts whole", () => {
    expect(workoutShare([{ sets_done: 2, sets_total: 20 }, { sets_done: 20, sets_total: 20 }])).toBe(1);
    expect(workoutShare([])).toBe(1);
    expect(workoutShare([{ sets_done: 0, sets_total: 0 }])).toBe(1);
  });
  it("care plus two job applications is exactly enough on a rest day", () => {
    expect(dayPoints(day({ habits: [...care(2), { points: 10, count: 2, workout: false }], weighed: true, spendingLogged: true }))).toBe(GOAL);
  });
  it("made-up tasks stop counting after four", () => {
    expect(dayPoints(day({ tasksDone: 9 }))).toBe(20);
  });
});

describe("streak", () => {
  it("24 December makes it 21 and earns a freeze", () => {
    expect(START).toBe("2026-12-24");
    expect(withToday(SEED, 50)).toMatchObject({ streak: 21, freezes: 1, earned: 50 });
  });
  it("today can't break it before it's over", () => {
    expect(withToday({ ...SEED, streak: 9 }, 5)).toMatchObject({ streak: 9, earned: 5 });
  });
  it("a missed day uses a freeze and keeps the streak; without one it starts again and points stay", () => {
    const a = closeDay({ streak: 10, best: 12, freezes: 1, earned: 300 }, 8);
    expect(a).toEqual({ result: "frozen", next: { streak: 10, best: 12, freezes: 0, earned: 308 } });
    const b = closeDay(a.next, 0);
    expect(b).toEqual({ result: "missed", next: { streak: 0, best: 12, freezes: 0, earned: 308 } });
  });
  it("never keeps more than two freezes", () => {
    let s = { streak: 0, best: 0, freezes: 0, earned: 0 };
    for (let i = 0; i < 35; i++) s = closeDay(s, 40).next;
    expect(s).toMatchObject({ streak: 35, freezes: 2 });
  });
  it("a freeze isn't wasted when there's no streak", () => {
    expect(closeDay({ streak: 0, best: 3, freezes: 2, earned: 0 }, 0).next.freezes).toBe(2);
  });
});

describe("habit streaks", () => {
  it("rest days don't break a habit that's planned on some weekdays", () => {
    // Tue 22, Thu 24, Sat 26 December
    const done = new Set(["2026-12-22", "2026-12-24"]);
    expect(streakOf(done, "2026-12-26", [2, 4, 6])).toEqual({ streak: 2, best: 2 });
    expect(streakOf(done, "2026-12-27", [2, 4, 6])).toEqual({ streak: 0, best: 2 });
  });
  it("every day: today not done yet keeps it, a gap breaks it", () => {
    expect(streakOf(new Set(["2026-12-22", "2026-12-23"]), "2026-12-24")).toEqual({ streak: 2, best: 2 });
    expect(streakOf(new Set(["2026-12-21", "2026-12-22", "2026-12-24"]), "2026-12-24")).toEqual({ streak: 1, best: 2 });
    expect(streakOf(new Set(), "2026-12-24")).toEqual({ streak: 0, best: 0 });
  });
  it("knows the weekday", () => expect([weekdayOf("2026-12-24"), weekdayOf("2026-12-27")]).toEqual([4, 7]));
});

describe("morning and evening", () => {
  const h = (count: number, eveningOnly = false, target = 2) => ({ count, eveningOnly, target });
  it("ticking the evening first doesn't tick the morning", () => {
    const e = { ...h(0), ...withPart(h(0), "evening", true) };
    expect([e.count, partDone(e, "morning"), partDone(e, "evening")]).toEqual([1, false, true]);
    const both = { ...e, ...withPart(e, "morning", true) };
    expect(both).toMatchObject({ count: 2, eveningOnly: false });
  });
  it("unticking one leaves the other", () => {
    expect(withPart(h(2), "morning", false)).toEqual({ count: 1, eveningOnly: true });
    expect(withPart(h(2), "evening", false)).toEqual({ count: 1, eveningOnly: false });
  });
  it("three times a day: the evening is the other two", () => {
    expect(withPart(h(1, false, 3), "evening", true)).toEqual({ count: 3, eveningOnly: false });
    expect(partDone(h(2, false, 3), "evening")).toBe(false);
  });
  it("once a day has no evening", () => expect(partDone(h(1, false, 1), "evening")).toBe(false));
});

describe("wants", () => {
  const w = { price: 500, costs_money: true };
  it("needs the points, then the budget, then the money", () => {
    expect(wantState(w, 499, { budget: 900, money: 900 })).toEqual({ ok: false, why: "points", short: 1 });
    expect(wantState(w, 500, { budget: -5716, money: 900 })).toEqual({ ok: false, why: "budget", short: 6216 });
    expect(wantState(w, 500, { budget: 900, money: 100 })).toEqual({ ok: false, why: "money", short: 400 });
    expect(wantState(w, 500, { budget: 500, money: 500 })).toEqual({ ok: true });
    expect(wantState(w, 500, { budget: null, money: null })).toEqual({ ok: true });
  });
  it("a treat that costs no money only needs points", () => {
    expect(wantState({ price: 100, costs_money: false }, 100, { budget: -1, money: 0 })).toEqual({ ok: true });
  });
});

describe("a saved copy from an earlier day", () => {
  const habit: TodayHabit = { id: "a", name: "Workout", icon: "", target: 1, points: 50, weekdays: [], active: true, count: 1, eveningOnly: false };
  const d: TodayData = {
    today: "2026-12-24", standing: SEED, past: [], habits: [habit], workoutShare: 1, workoutName: "Pull", plans: [{ id: "p", name: "Pull" }], weight: 51.2, spendingLogged: true,
    tasks: [{ id: "1", title: "x", day: "2026-12-24", done_on: "2026-12-24" }, { id: "2", title: "y", day: "2026-12-24", done_on: null }],
    stepsDone: 0,
    wants: [], room: { budget: null, money: null }, jobs: { total: 0, active: 0, week: 0, last: null },
  };
  it("closes the days in between and starts today empty", () => {
    const n = catchUp(d, "2026-12-26");
    expect(n.standing).toEqual({ streak: 21, best: 21, freezes: 0, earned: 59 });
    expect(n.past.map((p) => p.result)).toEqual(["done", "frozen"]);
    expect(pointsToday(n)).toBe(0);
    expect(n.tasks.map((t) => t.id)).toEqual(["2"]);
  });
  it("leaves today's copy alone", () => expect(catchUp(d, "2026-12-24")).toBe(d));
});
