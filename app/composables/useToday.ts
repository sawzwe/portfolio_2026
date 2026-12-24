// composables/useToday.ts — the day in the Life app: points, streak, tasks and wants, and the actions on them.
// Everything shows at once and is taken back if saving fails. The rules are in shared/today.ts.
import { computed } from "vue";
import {
  catchUp, pointsToday, spentPoints, withToday,
  type Task, type TodayData, type TodayHabit, type Want,
} from "#shared/today";
import { saveTick, type Tick } from "./useHabitTicks";
import { useBangkokToday, useLifeCache, useLifeTab } from "./useLifeQuery";

export function useToday(onError: (message: string) => void) {
  const today = useBangkokToday();
  const { data: raw, loading, set, send, refresh } = useLifeTab<TodayData>("today", onError);
  const { also } = useLifeCache();
  /** A copy saved on another day is moved on to today first. */
  const data = computed(() => raw.value && catchUp(raw.value, today.value));
  const change = (fn: (d: TodayData) => TodayData) => set((d) => fn(catchUp(d, today.value)));

  const points = computed(() => (data.value ? pointsToday(data.value) : 0));
  const standing = computed(() => data.value && withToday(data.value.standing, points.value));
  const toSpend = computed(() => (standing.value ? standing.value.earned - spentPoints(data.value!.wants) : 0));
  const fail = (e: unknown) => onError((e as Error).message || "That didn't save. Try again.");

  // ---------- habits ----------
  const setTick = (id: string, t: Tick) =>
    change((d) => ({ ...d, habits: d.habits.map((h) => (h.id === id ? { ...h, count: t.count, eveningOnly: !!t.eveningOnly } : h)) }));
  /** Several at once is a whole routine: one message if some of them fail. */
  async function tick(list: { habit: TodayHabit; to: Tick }[]) {
    const day = today.value;
    const results = await Promise.allSettled(list.map(({ habit, to }) => {
      setTick(habit.id, to);
      return saveTick(habit.id, day, { count: habit.count, eveningOnly: habit.eveningOnly }, to, send, (was) => { if (day === today.value) setTick(habit.id, was); });
    }));
    const bad = results.find((r) => r.status === "rejected");
    if (bad) fail((bad as PromiseRejectedResult).reason);
  }

  // ---------- tasks ----------
  const putTask = (id: string, task: Task | null) =>
    change((d) => ({ ...d, tasks: task ? (d.tasks.some((t) => t.id === id) ? d.tasks.map((t) => (t.id === id ? task : t)) : [...d.tasks, task]) : d.tasks.filter((t) => t.id !== id) }));
  const taskNow = (id: string) => data.value?.tasks.find((t) => t.id === id) ?? null;
  async function saveTask(input: { id?: string; title?: string; day?: string; done?: boolean }) {
    const id = input.id ?? crypto.randomUUID();
    const was = taskNow(id);
    putTask(id, {
      id, title: input.title ?? was?.title ?? "", day: input.day ?? was?.day ?? today.value,
      done_on: input.done === undefined ? was?.done_on ?? null : input.done ? today.value : null,
    });
    try {
      await send("/api/admin/life/tasks", { method: "POST", body: { ...input, id } });
    } catch (e) {
      putTask(id, was);
      fail(e);
    }
  }
  async function removeTask(id: string) {
    const was = taskNow(id);
    putTask(id, null);
    try {
      await send(`/api/admin/life/tasks/${id}`, { method: "DELETE" });
    } catch (e) {
      if (was) putTask(id, was);
      fail(e);
    }
  }

  // ---------- weight ----------
  async function weigh(kg: number) {
    const was = data.value?.weight ?? null;
    change((d) => ({ ...d, weight: kg }));
    try {
      await send("/api/admin/life/body/log", { method: "POST", body: { day: today.value, values: { weight_kg: kg } } });
      also("growth");
    } catch (e) {
      change((d) => ({ ...d, weight: was }));
      fail(e);
    }
  }

  // ---------- wants ----------
  const putWant = (id: string, want: Want | null) =>
    change((d) => ({ ...d, wants: want ? (d.wants.some((w) => w.id === id) ? d.wants.map((w) => (w.id === id ? want : w)) : [...d.wants, want]) : d.wants.filter((w) => w.id !== id) }));
  const wantNow = (id: string) => data.value?.wants.find((w) => w.id === id) ?? null;
  async function saveWant(input: { id?: string; name: string; price: number; costsMoney: boolean }) {
    const id = input.id ?? crypto.randomUUID();
    const was = wantNow(id);
    putWant(id, { id, name: input.name, price: Math.ceil(input.price), costs_money: input.costsMoney, bought_on: null, points_spent: null });
    try {
      await send("/api/admin/life/wants", { method: "POST", body: { ...input, id } });
    } catch (e) {
      putWant(id, was);
      fail(e);
    }
  }
  async function removeWant(id: string) {
    const was = wantNow(id);
    putWant(id, null);
    try {
      await send(`/api/admin/life/wants/${id}`, { method: "DELETE" });
    } catch (e) {
      if (was) putWant(id, was);
      fail(e);
    }
  }
  /** Not shown before the server agrees: it checks the points, the budget and the money. */
  async function buy(id: string, undo = false): Promise<boolean> {
    try {
      const want = await send<Want>(`/api/admin/life/wants/${id}/buy`, { method: "POST", body: { undo } });
      putWant(id, want);
      also("spending");
      void refresh();
      return true;
    } catch (e) {
      fail(e);
      void refresh();
      return false;
    }
  }

  return { today, data, loading, points, standing, toSpend, tick, saveTask, removeTask, weigh, saveWant, removeWant, buy };
}
