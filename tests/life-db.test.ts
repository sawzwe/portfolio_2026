// The Spending page's server side against a small in-memory stand-in for the database:
// how many trips a page load takes, saving twice, long lists, repeat expenses and money left.
import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let db: Record<string, Row[]> = {};
let calls: { method: string; table: string; wave: number }[] = [];
let wave = 0, open = 0;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** The bits of the Supabase API that life-db uses, including its 1000-row cap. */
const fakeFetch = async (input: unknown, init: RequestInit = {}) => {
  const url = new URL(String(input)), table = url.pathname.split("/").pop()!, method = init.method ?? "GET";
  if (!open++) wave++;
  calls.push({ method, table, wave });
  await new Promise((r) => setTimeout(r, 5));
  open--;
  const rows = (db[table] ??= []);
  let out: Row[] = [];
  if (method === "POST") {
    const key = url.searchParams.get("on_conflict");
    // In a batch, a column that only some rows have becomes null in the others, unless asked otherwise.
    const cols = new Headers(init.headers).get("prefer")?.includes("missing=default") ? [] : (url.searchParams.get("columns") ?? "").split(",").filter(Boolean);
    for (const given of [JSON.parse(String(init.body))].flat() as Row[]) {
      const item = { ...Object.fromEntries(cols.map((c) => [c.replaceAll('"', ""), null])), ...given };
      if (key && item[key] != null && rows.some((r) => r[key] === item[key])) continue;
      const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), expected: null, ...item };
      rows.push(row); out.push(row);
    }
  } else {
    out = rows.filter((r) => [...url.searchParams].every(([k, v]) => {
      const [op, ...rest] = v.split("."), val = rest.join("."), x = String(r[k]);
      if (["select", "order", "offset", "limit", "columns"].includes(k)) return true;
      return op === "eq" ? x === val : op === "gte" ? x >= val : op === "lte" ? x <= val : op === "in" && val.slice(1, -1).split(",").includes(x);
    }));
    for (const o of (url.searchParams.get("order") ?? "").split(",").reverse()) {
      const [col, dir] = o.split(".");
      if (col) out.sort((a, b) => (dir === "desc" ? -1 : 1) * (a[col]! < b[col]! ? -1 : a[col]! > b[col]! ? 1 : 0));
    }
    if (method === "PATCH") for (const row of out) Object.assign(row, JSON.parse(String(init.body)));
    if (method === "DELETE") db[table] = rows.filter((x) => !out.includes(x));
    const skip = Number(url.searchParams.get("offset") ?? 0);
    out = out.slice(skip, skip + Math.min(1000, Number(url.searchParams.get("limit") ?? 1000)));
  }
  const single = new Headers(init.headers).get("accept")?.includes("pgrst.object");
  return new Response(JSON.stringify(single ? out[0] : out), { status: 200, headers: { "content-type": "application/json" } });
};
const client = createClient("https://db.test", "key", { global: { fetch: fakeFetch as typeof fetch }, auth: { persistSession: false } });
vi.mock("../server/utils/portfolio-db", () => ({ portfolioDb: () => client }));
const { addExpenses, balanceNow, checkBalance, deleteExpense, isDay, listExpenses, saveEntries, saveRecurring, spendingMonth } = await import("../server/utils/life-db");

const entry = (o: Row): Row => ({
  id: crypto.randomUUID(), kind: "out", spent_on: "2026-12-10", amount: 10, currency: "THB", category: "Food", need: true, note: "",
  source: "manual", source_ref: null, created_at: "2026-12-10T05:00:00Z", ...o,
});
const check = (day: string) => ({ id: id(1), day, amount: 3000, expected: null, note: "", created_at: day + "T05:00:00Z" });
const phone = { id: id(9), amount: 299, currency: "THB", category: "Bills", need: true, note: "Phone", day_of_month: 5, active: true };

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-24T06:00:00Z"), toFake: ["Date"] });
  db = {}; calls = []; wave = 0;
});

describe("spendingMonth", () => {
  it("reads everything in one go and writes nothing", async () => {
    db.balance_checks = [check("2026-12-20")];
    db.recurring_expenses = [phone];
    db.expenses = [entry({}), entry({ spent_on: "2026-12-21", amount: 100 }), entry({ source_ref: `rec:${id(9)}:2026-12`, spent_on: "2026-12-05" })];
    const m = await spendingMonth("2026-12");
    expect(m.expenses).toHaveLength(3);
    expect(m.expenses[0]).not.toHaveProperty("source_ref");
    expect(m.balance.expected).toBe(2900);
    expect(calls.every((c) => c.method === "GET" && c.wave === 1)).toBe(true);
    expect(calls).toHaveLength(5);
  });
  it("gives the balance as of now for an old month, and reaches back past an old check", async () => {
    db.balance_checks = [check("2026-08-01")];
    db.expenses = [entry({ spent_on: "2026-09-01", amount: 500 }), entry({ kind: "in", category: "From family", amount: 200 })];
    const m = await spendingMonth("2026-09");
    expect(m.expenses).toHaveLength(1);
    expect(m.balance.expected).toBe(2700);
  });
  it("adds a due repeat expense once, even with two pages opening together", async () => {
    db.recurring_expenses = [phone, { ...phone, id: id(8), day_of_month: 28 }];
    expect((await spendingMonth("2026-11")).expenses).toHaveLength(0);
    const both = await Promise.all([spendingMonth("2026-12"), spendingMonth("2026-12")]);
    expect(both.map((m) => m.expenses.map((e) => [e.note, e.spent_on]))).toEqual([[["Phone", "2026-12-05"]], [["Phone", "2026-12-05"]]]);
    expect(db.expenses).toHaveLength(1);
  });
  it("counts more than 1000 entries", async () => {
    db.balance_checks = [check("2026-12-01")];
    db.expenses = Array.from({ length: 2300 }, () => entry({ amount: 1 }));
    const m = await spendingMonth("2026-12");
    expect(m.expenses).toHaveLength(2300);
    expect(m.balance.expected).toBe(700);
  });
});

describe("saving and balance", () => {
  it("the same id twice, or at the same moment, is one row and keeps later edits", async () => {
    const item = { id: id(5), kind: "out" as const, amount: 60, category: "Food", note: "rice", spent_on: "2026-12-24" };
    const [a, b] = await Promise.all([saveEntries([item]), saveEntries([item])]);
    expect([a.length, b.length, db.expenses!.length]).toEqual([1, 1, 1]);
    db.expenses![0]!.note = "edited";
    expect((await saveEntries([item]))[0]!.note).toBe("edited");
  });
  it("the page and the MCP tool agree on money left", async () => {
    db.balance_checks = [check("2026-12-10")];
    db.expenses = [entry({ created_at: "2026-12-10T04:00:00Z", amount: 999 }), entry({ created_at: "2026-12-10T06:00:00Z", amount: 100 }), entry({ kind: "in", spent_on: "2026-12-12", amount: 500 })];
    const now = await balanceNow();
    expect(now.sinceCheck).toEqual({ moneyIn: 500, moneyOut: 100, entries: 2 });
    expect([now.expected, now.tolerance]).toEqual([3400, 200]);
    expect((await listExpenses()).balance).toEqual(now);
    expect((await spendingMonth("2026-12")).balance.expected).toBe(3400);
  });
  it("knows real days", () => {
    expect(["2026-02-28", "2026-02-31", "2026-13-01", "26-1-1", null].map(isDay)).toEqual([true, false, false, false, false]);
  });
});

describe("round two", () => {
  const item = (n: number, o = {}) => ({ id: id(n), kind: "out" as const, amount: 100, category: "Food", note: "", spent_on: "2026-12-24", ...o });
  const at = (iso: string) => vi.setSystemTime(new Date(iso));

  it("an entry already counted in today's check doesn't move the money left, and a retry doesn't change that", async () => {
    db.balance_checks = [check("2026-12-24")];
    const batch = [item(1, { counted: true }), item(2), item(3, { counted: true, spent_on: "2026-12-23" })];
    await saveEntries(batch);
    const created = () => db.expenses!.map((e) => e.created_at);
    expect(created()).toEqual(["2026-12-24T04:59:59.000Z", "2026-12-24T06:00:00.000Z", "2026-12-24T06:00:00.000Z"]);
    expect((await balanceNow()).expected).toBe(2900);
    const before = created();
    at("2026-12-24T08:00:00Z");
    await saveEntries(batch.map((i) => ({ ...i, counted: false })));
    expect(created()).toEqual(before);
    await addExpenses([{ amount: 50, category: "Food", counted: true }, { amount: 5, category: "Food" }]);
    expect((await balanceNow()).expected).toBe(2895);
  });
  it("counted does nothing without a check on that day", async () => {
    await saveEntries([item(1, { counted: true })]);
    expect(db.expenses![0]!.created_at).toBe("2026-12-24T06:00:00.000Z");
  });
  it("the same balance twice, or at once, is one check with one answer", async () => {
    db.balance_checks = [check("2026-12-20")];
    db.expenses = [entry({ spent_on: "2026-12-21", amount: 100 })];
    const send = () => checkBalance({ id: id(2), amount: 2500 });
    const [a, b] = await Promise.all([send(), send()]);
    at("2026-12-24T07:00:00Z");
    await saveEntries([item(4)]);
    const c = await send();
    expect([a.expected, a.gap, a.matches]).toEqual([2900, -400, false]);
    expect([b, c]).toEqual([a, a]);
    expect(db.balance_checks).toHaveLength(2);
  });
  it("a repeat due today is in the money left before the check, not taken off after it", async () => {
    db.balance_checks = [check("2026-12-20")];
    db.recurring_expenses = [{ ...phone, day_of_month: 24 }];
    expect((await checkBalance({ amount: 2701 })).gap).toBe(0);
    at("2026-12-24T07:00:00Z");
    expect((await spendingMonth("2026-12")).balance.expected).toBe(2701);
  });
  it("adding a repeat twice with one newId is one repeat and one entry", async () => {
    const add = () => saveRecurring({ newId: id(7), amount: 159, note: "Music", category: "Subscriptions", dayOfMonth: 3, active: true });
    const all = [...(await Promise.all([add(), add()])), await add()];
    expect(all.map((x) => x.id)).toEqual([id(7), id(7), id(7)]);
    expect([db.recurring_expenses!.length, db.expenses!.length]).toEqual([1, 1]);
  });
  it("a deleted repeat entry stays away that month and comes back the next", async () => {
    db.recurring_expenses = [{ ...phone, skipped: [] }];
    const [e] = (await spendingMonth("2026-12")).expenses;
    calls = [];
    await deleteExpense(e!.id);
    expect(calls.filter((c) => c.method !== "GET").map((c) => c.method + " " + c.table)).toEqual(["PATCH recurring_expenses", "DELETE expenses"]);
    expect((await spendingMonth("2026-12")).expenses).toHaveLength(0);
    at("2027-01-06T06:00:00Z");
    expect((await spendingMonth("2027-01")).expenses).toHaveLength(1);
    await expect(deleteExpense(e!.id)).rejects.toMatchObject({ statusCode: 404 });
  });
  it("deleting a repeat entry still works before the skipped column exists", async () => {
    db.recurring_expenses = [phone];
    const [e] = (await spendingMonth("2026-12")).expenses;
    await deleteExpense(e!.id);
    expect(db.expenses).toHaveLength(0);
  });
  it("overview and budget cover the whole month whatever the filter", async () => {
    db.spending_settings = [{ id: 1, monthly_budget: 1000 }];
    db.expenses = [entry({ amount: 300 }), entry({ category: "Fun", amount: 50, spent_on: "2026-12-24" }), entry({ category: "Business", amount: 9000 }), entry({ spent_on: "2026-11-30", amount: 70 })];
    const all = await listExpenses();
    expect([all.budget!.left, all.overview.spending.total, all.count]).toEqual([650, 350, 3]);
    for (const range of [{ category: "Fun" }, { from: "2026-12-24" }, { from: "2026-11-01" }]) {
      const some = await listExpenses(range);
      expect([some.budget, some.overview]).toEqual([all.budget, all.overview]);
    }
    expect((await listExpenses({ category: "Fun" })).totals.THB!.total).toBe(50);
  });
});
