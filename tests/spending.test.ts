import { describe, expect, it } from "vitest";
import {
  NO_FILTER, balanceEffect, dayLabel, entryTitle, filterEntries, groupByDay, guessIncome, parseQuickLine, ringSlices, summarize, type Entry,
} from "../shared/spending";

let n = 0;
const e = (o: Partial<Entry>): Entry => ({
  id: String(++n), kind: "out", spent_on: "2026-12-10", amount: 100, currency: "THB", category: "Food", need: true, note: "", source: "manual",
  created_at: `2026-12-10T05:00:${String(n % 60).padStart(2, "0")}Z`, ...o,
});
const opts = { budget: 15000, today: "2026-12-24" };

describe("summarize", () => {
  it("keeps business and money in out of the spending total; loans and family count", () => {
    const s = summarize("2026-12", [
      e({ amount: 100 }), e({ category: "Loans", amount: 50 }), e({ category: "Family", amount: 25 }),
      e({ category: "Business", amount: 9000 }), e({ kind: "in", category: "From family", amount: 5000 }),
    ], opts);
    expect(s.total).toBe(175);
    expect(s.business.total).toBe(9000);
    expect(s.moneyIn.total).toBe(5000);
    expect(s.budgetLeft).toBe(14825);
  });
  it("today counts toward the average only once something is logged", () => {
    const rows = [e({ spent_on: "2026-12-01", amount: 230 })];
    expect(summarize("2026-12", rows, opts).perDay).toBe(10);
    const s = summarize("2026-12", [...rows, e({ spent_on: "2026-12-24", amount: 10 })], opts);
    expect(s.today).toBe(10);
    expect(s.perDay).toBe(10);
  });
  it("handles an empty month, no budget, other months and other currencies", () => {
    const s = summarize("2027-02", [e({}), e({ spent_on: "2027-02-03", currency: "USD", amount: 5 })], { budget: null, today: "2026-12-24" });
    expect([s.total, s.perDay, s.budgetLeft, s.daily.length]).toEqual([0, 0, null, 28]);
  });
});

describe("ringSlices", () => {
  it("gives December's real split and always adds to 100", () => {
    const list = Object.entries({ Food: 8446.15, Loans: 3315, Bills: 2504.24, Shopping: 1847, Family: 1200, Fun: 838, Subscriptions: 800, Transport: 738, Betting: 500, Other: 309, Groceries: 219 })
      .map(([category, amount]) => ({ category, amount }));
    const s = ringSlices(list);
    expect(s.map((x) => [x.label, x.percent])).toEqual([["Food", 41], ["Loans", 16], ["Bills", 12], ["Shopping", 9], ["Family", 6], ["Everything else", 16]]);
    expect(s[5]!.categories).toContain("Betting");
  });
  it("one category is 100%, none is empty, and three equal ones still add to 100", () => {
    expect(ringSlices([{ category: "Food", amount: 3 }])[0]!.percent).toBe(100);
    expect(ringSlices([])).toEqual([]);
    expect(ringSlices(["Food", "Fun", "Bills"].map((category) => ({ category, amount: 1 }))).reduce((k, x) => k + x.percent, 0)).toBe(100);
  });
});

describe("entries", () => {
  it("names a vague or empty note after its category", () => {
    expect(entryTitle({ note: "Shop QR", category: "Food" })).toEqual({ title: "Food", sub: "Shop QR" });
    expect(entryTitle({ note: "", category: "Other" })).toEqual({ title: "Other", sub: "" });
    expect(entryTitle({ note: "food", category: "Food" })).toEqual({ title: "Food", sub: "" });
    expect(entryTitle({ note: "cinema", category: "Fun" })).toEqual({ title: "Cinema", sub: "Fun" });
  });
  it("filters by text, category, day and group", () => {
    const rows = [e({ note: "cinema", category: "Fun" }), e({ category: "Business" }), e({ kind: "in", category: "Paid back" }), e({ spent_on: "2026-12-11", amount: 172 })];
    expect(filterEntries(rows, NO_FILTER)).toHaveLength(4);
    expect(filterEntries(rows, { ...NO_FILTER, text: " CINE " })).toHaveLength(1);
    expect(filterEntries(rows, { ...NO_FILTER, text: "฿172" })).toHaveLength(1);
    expect(filterEntries(rows, { ...NO_FILTER, text: "฿" })).toHaveLength(0);
    expect(filterEntries(rows, { ...NO_FILTER, group: "in" })[0]!.category).toBe("Paid back");
    expect(filterEntries(rows, { ...NO_FILTER, categories: ["Fun", "Food"] })).toHaveLength(2);
    expect(filterEntries(rows, { ...NO_FILTER, day: "2026-12-11" })).toHaveLength(1);
  });
  it("groups newest day first and leaves business and money in out of the day's total", () => {
    const g = groupByDay([e({ amount: 5 }), e({ spent_on: "2026-12-12", amount: 7 }), e({ category: "Business", amount: 900 }), e({ kind: "in", category: "Salary", amount: 900 })]);
    expect(g.map((d) => [d.day, d.spent, d.entries.length])).toEqual([["2026-12-12", 7, 1], ["2026-12-10", 5, 3]]);
  });
  it("labels days", () => {
    expect([dayLabel("2026-12-24", "2026-12-24"), dayLabel("2026-12-23", "2026-12-24"), dayLabel("2026-12-21", "2026-12-24")]).toEqual(["Today", "Yesterday", "Mon 21 Dec"]);
  });
});

describe("money left", () => {
  const check = { day: "2026-12-24", created_at: "2026-12-24T05:00:00Z" };
  it("only moves for entries after the check", () => {
    expect(balanceEffect(e({ spent_on: "2026-12-23", created_at: "2026-12-24T09:00:00Z" }), check)).toBe(0);
    expect(balanceEffect(e({ spent_on: "2026-12-24", created_at: "2026-12-24T04:00:00Z" }), check)).toBe(0);
    expect(balanceEffect(e({ spent_on: "2026-12-24", created_at: "2026-12-24T06:00:00Z" }), check)).toBe(-100);
    expect(balanceEffect(e({ spent_on: "2026-12-25", kind: "in", category: "Salary" }), check)).toBe(100);
    expect(balanceEffect(e({ spent_on: "2026-12-25", category: "Business" }), check)).toBe(-100);
    expect(balanceEffect(e({}), null)).toBe(0);
  });
});

describe("one-line logging", () => {
  it("reads several entries and the day", () => {
    const r = parseQuickLine("rice 60, BTS 32, grab 120 yesterday", "2026-12-24");
    expect(r.day).toBe("2026-12-23");
    expect(r.items.map((i) => [i.note, i.amount, i.category])).toEqual([["rice", 60, "Food"], ["BTS", 32, "Transport"], ["grab", 120, "Transport"]]);
  });
  it("reads 1,250 as one amount", () => {
    const amounts = (t: string) => parseQuickLine(t, "2026-12-24").items.map((i) => [i.note, i.amount]);
    expect(amounts("laptop stand 1,250, rice 60")).toEqual([["laptop stand", 1250], ["rice", 60]]);
    expect(amounts("rent 12,500.50")).toEqual([["rent", 12500.5]]);
    expect(amounts("rice 60,BTS 32")).toEqual([["rice", 60], ["BTS", 32]]);
    expect(amounts("deposit 1,250,000")).toEqual([["deposit", 1250000]]);
  });
  it("knows money from family and paid back", () => {
    expect(guessIncome("dad")).toBe("From family");
    expect(guessIncome("dad paid back")).toBe("Paid back");
    expect(parseQuickLine("dad 3000", "2026-12-24", "in").items[0]!.category).toBe("From family");
  });
});
