// composables/useSpending.ts — the Spending page's data: one month at a time from the shared
// Life cache, and the actions that change it. Everything shows at once.
// - New entries go in the outbox (plugins/vue-query.client.ts), stored on the device before they are
//   sent, and stay there until the server confirms them. So an add never fails: it is sent again.
// - A change to a confirmed entry waits on top of what the server last said (`waiting`) and is taken
//   away again if it fails.
// What's on screen is the server's answer, then the outbox, then `waiting`.
import { computed, ref, shallowRef, type ComputedRef, type Ref } from "vue";
import {
  balanceEffect, countedAt, newestFirst, round2,
  type BalanceCheck, type BalanceResult, type Entry, type EntryPatch, type NewEntry, type SpendingMonth,
} from "#shared/spending";
import type { Unsent } from "~/plugins/vue-query.client";
import { LifeError, useLifeCache, useLifeQuery, type LifeKey } from "./useLifeQuery";

const API = "/api/admin/life/spending";
/** Give up on a save after this long. */
const TIMEOUT = 25_000;
const RETRY = 20_000;
const BATCH = 30; // the server's limit for one request

type Method = "POST" | "PATCH" | "DELETE";
const send = <T>(path: string, method: Method, body?: unknown) =>
  useLifeCache().send<T>("spending", API + path, { method, body, timeout: TIMEOUT });
/** Deleting something that isn't there is done. */
const sendDelete = (id: string) => send(`/${id}`, "DELETE").catch((e) => { if ((e as LifeError).status !== 404) throw e; });

// ---------- the months in the cache ----------

/** A month with one entry added, changed or gone, and the money left through the contract's rule.
 *  `was` is the entry before, for a month whose list doesn't have it. */
function put(m: SpendingMonth, id: string, change: (now: Entry | null) => Entry | null, was: Entry | null = null): SpendingMonth {
  const before = m.expenses.find((e) => e.id === id) ?? was;
  const after = change(before);
  const check = m.balance.lastCheck;
  const moved = (after ? balanceEffect(after, check) : 0) - (before ? balanceEffect(before, check) : 0);
  const expenses = m.expenses.filter((e) => e.id !== id);
  if (after?.spent_on.startsWith(m.month)) expenses.push(after);
  return {
    ...m,
    expenses: expenses.sort(newestFirst),
    balance: { ...m.balance, expected: m.balance.expected == null ? null : round2(m.balance.expected + moved) },
  };
}
const months = () => useLifeCache().client.getQueriesData<SpendingMonth>({ queryKey: ["spending"] });
function setMonths(change: (m: SpendingMonth) => SpendingMonth) {
  for (const [key] of months()) useLifeCache().set<SpendingMonth>(key as unknown as LifeKey, change);
}
const fromServer = (e: Entry): Entry => ({ ...e, amount: Number(e.amount) });
const refresh = () => useLifeCache().refreshSoon("spending");
function lastCheck(): BalanceCheck | null {
  const all = months().flatMap(([, m]) => m?.balance.lastCheck ?? []);
  return all.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0] ?? null;
}

// ---------- the outbox ----------

let app: ReturnType<typeof useNuxtApp> | null = null;
const box = () => app!.$lifeStore.outbox;
const current = (id: string) => box().list.value.find((i) => i.entry.id === id);
const same = (a: NewEntry, b: NewEntry) => JSON.stringify(a) === JSON.stringify(b);

/** Already in the number he gave: he said so, or he gave it after adding this. */
const isCounted = (i: Unsent, check: BalanceCheck | null) =>
  check?.day === i.entry.date && (!!i.entry.counted || i.at < new Date(check.created_at).toISOString());

/** A month with an unsent entry on top. If the server's list already has it, that one is replaced, not added to. */
const withUnsent = (m: SpendingMonth, i: Unsent) =>
  put(m, i.entry.id, (now) => {
    if (i.removed) return null;
    const { date, counted: _, ...entry } = i.entry;
    const check = m.balance.lastCheck;
    return {
      currency: "THB", need: true, source: "manual", created_at: isCounted(i, check) ? countedAt(check!) : i.at,
      ...now, ...entry, spent_on: date, unsent: true, problem: i.problem,
    };
  });

/** The server looked at it and said no. Anything else (no connection, a crash, signed out) is worth another try. */
const refused = (e: unknown) => [400, 404, 409, 413, 422].includes((e as LifeError).status);
let again = false;
async function refuse(i: Unsent, e: unknown) {
  await box().change((l) => l.map((x) => (x.entry.id === i.entry.id && same(x.entry, i.entry) ? { ...x, problem: (e as Error).message } : x)));
  if (!current(i.entry.id)?.problem) again = true; // changed meanwhile: try the new version
}

let sending: Promise<void> | null = null;
/** Send what's in the outbox. One sender at a time, also across tabs. Resolves when it's empty or has to wait. */
export function sendOutbox(): Promise<void> {
  listen();
  again = true;
  const run = async () => {
    while (again && navigator.onLine && box().list.value.some((i) => !i.problem)) {
      again = false;
      await sendOnce();
    }
  };
  return (sending ??= (async () => {
    try {
      const cache = await app!.runWithContext(useLifeCache);
      await Promise.all([box().open(), cache.restored]);
      if (!box().list.value.length) return;
      await (navigator.locks ? navigator.locks.request("life-outbox", run) : run());
    } catch { /* tried again later */ } finally { sending = null; }
  })());
}

async function sendOnce() {
  // Marked first: from here on the server may have it, whatever we hear back.
  const all = await box().change((l) => l.map((i) => (i.problem || i.sent ? i : { ...i, sent: i.entry.date })));
  const todo = all.filter((i) => !i.problem);
  for (const { entry: { id } } of todo.filter((i) => i.removed)) {
    await sendDelete(id);
    setMonths((m) => put(m, id, () => null));
    await box().change((l) => l.filter((i) => i.entry.id !== id));
  }
  const adds = todo.filter((i) => !i.removed).map((i) => i.entry.id);
  if (adds.length > BATCH) again = true;
  if (adds.length) await sendAdds(adds.slice(0, BATCH));
  void refresh();
}

async function sendAdds(ids: string[]): Promise<void> {
  const batch = ids.flatMap((id) => current(id) ?? []).filter((i) => !i.removed && !i.problem);
  if (!batch.length) return;
  const check = lastCheck();
  let saved: Entry[];
  try {
    const items = batch.map((i) => ({ ...i.entry, counted: isCounted(i, check) || undefined }));
    saved = (await send<{ saved: Entry[] }>("", "POST", { items })).saved;
  } catch (e) {
    if (!refused(e)) throw e;
    // One bad entry turns down the whole request: find it, and let the others through.
    if (batch.length === 1) await refuse(batch[0]!, e);
    else for (const i of batch) await sendAdds([i.entry.id]);
    return;
  }
  for (const i of batch) await settle(i.entry.id, saved.find((e) => e.id === i.entry.id));
}

/** The server has it. If it has changed here since (or an earlier try got through first), send the difference; then it's done. */
async function settle(id: string, row: Entry | undefined) {
  const i = current(id);
  if (i?.removed) again = true;
  if (!row || !i || i.removed) return;
  const { kind, amount, category, note, date } = i.entry;
  const patch: EntryPatch = {};
  if (kind !== row.kind) patch.kind = kind;
  if (round2(amount) !== round2(Number(row.amount))) patch.amount = amount;
  if (category !== row.category) patch.category = category;
  if (note !== row.note) patch.note = note;
  if (date !== row.spent_on) patch.date = date;
  if (Object.keys(patch).length) {
    try { row = await send<Entry>(`/${id}`, "PATCH", patch); } catch (e) {
      if (!refused(e)) throw e;
      return refuse(i, e);
    }
  }
  const now = current(id);
  if (!now || now.removed || !same(now.entry, i.entry)) { again = true; return; } // changed while that was on its way
  const done = fromServer(row);
  setMonths((m) => put(m, id, () => done)); // into the cache and out of the outbox in one go, so nothing blinks
  await box().change((l) => l.filter((x) => !(x.entry.id === id && !x.removed && same(x.entry, i.entry))));
}

/** Try again when the connection or the app comes back, and every so often. */
function listen() {
  if (app) return;
  app = useNuxtApp();
  const go = () => { if (document.visibilityState === "visible" && box().list.value.some((i) => !i.problem)) void sendOutbox(); };
  for (const e of ["online", "focus", "pageshow", "visibilitychange"]) window.addEventListener(e, go);
  setInterval(go, RETRY);
  void box().open();
  box().onOtherTab(async () => {
    const now = await box().peek();
    // Sent by the other tab: get the server's list first, so the entry doesn't blink.
    if (box().list.value.some((i) => !now.some((x) => x.entry.id === i.entry.id))) {
      await Promise.race([app!.runWithContext(refresh), new Promise((r) => setTimeout(r, 1500))]);
    }
    await box().sync();
  });
}

// ---------- changes to confirmed entries ----------

interface Change { was: Entry; patch: EntryPatch | null }
const waiting = shallowRef<Change[]>([]);
const running = ref(0);
const forget = () => { waiting.value = []; };
const patched = (e: Entry, { date, ...rest }: EntryPatch): Entry => ({ ...e, ...rest, ...(date ? { spent_on: date } : {}) });
const withChange = (m: SpendingMonth, { was, patch }: Change) => put(m, was.id, (now) => (patch ? patched(now!, patch) : null), was);
const onScreen = (m: SpendingMonth) =>
  waiting.value.reduce(withChange, (app ? box().list.value : []).reduce(withUnsent, m));

/** An entry as the page shows it now. */
function find(id: string): Entry | undefined {
  for (const [, m] of months()) {
    const hit = m && onScreen(m).expenses.find((e) => e.id === id);
    if (hit) return hit;
  }
}

/** One save at a time, in the order they were made. */
let last: Promise<unknown> = Promise.resolve();
async function run<T>(change: Change | null, request: () => Promise<T>, done: (r: T) => void): Promise<T> {
  if (change) waiting.value = [...waiting.value, change];
  running.value++;
  const drop = () => { waiting.value = waiting.value.filter((c) => c !== change); };
  // Offline fails now, not after whatever is ahead of it.
  const mine = navigator.onLine ? last.then(request) : request();
  last = mine.catch(() => {});
  try {
    const r = await mine;
    done(r);
    drop();
    return r;
  } catch (e) {
    drop();
    throw e instanceof Error ? e : new LifeError(String(e));
  } finally {
    running.value--;
    // Also after a failure: the answer may have been lost on the way back.
    if (!running.value) void refresh();
  }
}

// ---------- for the page ----------

export function useSpendingMonth(month: Ref<string>): {
  data: Ref<SpendingMonth | undefined>; isPending: Ref<boolean>; isFetching: Ref<boolean>; error: Ref<Error | null>;
} {
  listen();
  const q = useLifeQuery<SpendingMonth>(() => ["spending", month.value]);
  const data = computed(() => {
    const m = q.data.value as SpendingMonth | undefined;
    return m?.month === month.value ? onScreen(m) : undefined;
  });
  return {
    data,
    isPending: computed(() => !data.value && !q.error.value),
    isFetching: computed(() => q.isFetching.value),
    error: computed(() => q.error.value as Error | null),
  };
}

export interface SpendingActions {
  /** Resolves once they're stored on this device. Never fails. */
  add(items: NewEntry[]): Promise<void>;
  edit(id: string, patch: EntryPatch): Promise<void>;
  remove(id: string): Promise<void>;
  setBudget(v: number | null): Promise<void>;
  /** `id` stays the same when the same attempt is sent again, so it's saved once. */
  checkBalance(amount: number, id: string): Promise<BalanceResult>;
  saveRepeat(r: { note: string; amount: number; category: string; dayOfMonth: number; id: string }): Promise<void>;
  stopRepeat(id: string): Promise<void>;
  saving: ComputedRef<boolean>;
  /** New entries the server hasn't confirmed, and how many of those it refused. */
  unsent: ComputedRef<number>;
  refused: ComputedRef<number>;
  /** Try everything again now, also what was refused. */
  sendNow(): Promise<void>;
}

export function useSpendingActions(): SpendingActions {
  listen();
  useLifeCache();
  app!.$lifeStore.onWipe(forget);
  void sendOutbox();

  /** Change an entry in the outbox. False if it isn't there (any more). */
  async function changeUnsent(id: string, change: (i: Unsent) => Unsent[]) {
    if (!current(id)) return false;
    let there = false; // the last run, on the stored list, decides
    await box().change((l) => {
      there = l.some((i) => i.entry.id === id);
      return l.flatMap((i) => (i.entry.id === id ? change(i) : [i]));
    });
    if (there) void sendOutbox();
    return there;
  }

  return {
    async add(items) {
      if (!items.length) return;
      const check = lastCheck();
      // Never before the last check: a slow clock would leave the money left as it was.
      const at = new Date(Math.max(Date.now(), check ? Date.parse(check.created_at) + 1 : 0)).toISOString();
      const added = items.map<Unsent>((i) => ({ entry: { ...i, note: i.note.trim() }, at }));
      await box().change((l) => [...l, ...added.filter((a) => !l.some((i) => i.entry.id === a.entry.id))]);
      void sendOutbox();
    },
    async edit(id, patch) {
      const p = patch.note === undefined ? patch : { ...patch, note: patch.note.trim() };
      if (await changeUnsent(id, (i) => [{ ...i, entry: { ...i.entry, ...p }, problem: undefined }])) return;
      const was = find(id);
      await run(was ? { was, patch: p } : null, () => send<Entry>(`/${id}`, "PATCH", p),
        (r) => { if (was && r?.id) setMonths((m) => put(m, id, () => fromServer(r), was)); });
    },
    async remove(id) {
      if (await changeUnsent(id, (i) => (i.sent ? [{ ...i, removed: true, problem: undefined }] : []))) return;
      const was = find(id);
      await run(was ? { was, patch: null } : null, () => sendDelete(id),
        () => { if (was) setMonths((m) => put(m, id, () => null, was)); });
    },
    async setBudget(v) {
      await run(null, () => send("/settings", "POST", { monthlyBudget: v }),
        () => setMonths((m) => ({ ...m, settings: { ...m.settings, monthlyBudget: v } })));
    },
    async checkBalance(amount, id) {
      // Everything he added so far first: the server dates an entry when it arrives, so one that comes
      // after the check would be taken off again.
      await sendOutbox();
      if (box().list.value.some((i) => !i.problem)) throw new LifeError("Some entries aren't saved yet. Try again when you're online.");
      const r = await run(null, () => send<BalanceResult & { check?: BalanceCheck }>("/balance", "POST", { amount, id }), ({ check }) => {
        if (check) setMonths((m) => ({ ...m, balance: { ...m.balance, expected: check.amount, lastCheck: check } }));
      });
      return { gap: r.gap, matches: r.matches, tolerance: r.tolerance };
    },
    async saveRepeat({ id, ...r }) {
      await run(null, () => send("/recurring", "POST", { ...r, newId: id }), () => {});
      await refresh(); // the new one comes back in the list
    },
    async stopRepeat(id) {
      await run(null, () => send(`/recurring/${id}`, "DELETE"),
        () => setMonths((m) => ({ ...m, recurring: m.recurring.filter((x) => x.id !== id) })));
    },
    saving: computed(() => running.value > 0),
    unsent: computed(() => box().list.value.filter((i) => !i.removed).length),
    refused: computed(() => box().list.value.filter((i) => i.problem).length),
    async sendNow() {
      if (box().list.value.some((i) => i.problem)) await box().change((l) => l.map((i) => ({ ...i, problem: undefined })));
      await sendOutbox();
    },
  };
}
