// composables/useHabits.ts — every habit with its days, and ticking a day. For the Habits page and the dashboard.
import { computed } from "vue";
import { shiftDay } from "#shared/spending";
import { streakOf } from "#shared/today";
import { saveTick } from "./useHabitTicks";
import { useBangkokToday, useLifeTab } from "./useLifeQuery";

export interface HabitDays {
  id: string; name: string; icon: string;
  target_per_day: number; points: number; weekdays: number[];
  streak: number; best: number;
  days: { day: string; count: number }[];
}
export const countOn = (h: Pick<HabitDays, "days">, day: string) => h.days.find((x) => x.day === day)?.count ?? 0;

export function useHabits(fail: (message: string) => void) {
  const today = useBangkokToday();
  const { data, loading, set, send, refresh } = useLifeTab<{ today: string; habits: HabitDays[] }>("habits", fail);

  // What the server sent, brought up to today: a saved copy can be from yesterday, and ticks change the streak.
  const habits = computed<HabitDays[]>(() => (data.value?.habits ?? []).map((h) => {
    const days = [...h.days];
    const last = days.at(-1)?.day ?? shiftDay(today.value, -1);
    for (let d = shiftDay(last, 1); d <= today.value; d = shiftDay(d, 1)) days.push({ day: d, count: 0 });
    const done = new Set(days.filter((x) => x.count >= h.target_per_day).map((x) => x.day));
    const { streak } = streakOf(done, today.value, h.weekdays);
    return { ...h, days, streak, best: Math.max(h.best, streak) };
  }));

  const patch = (id: string, change: (h: HabitDays) => HabitDays) =>
    set((d) => ({ ...d, habits: d.habits.map((h) => (h.id === id ? change(h) : h)) }));
  const setCount = (id: string, day: string, count: number) =>
    patch(id, (h) => ({
      ...h,
      days: h.days.some((x) => x.day === day)
        ? h.days.map((x) => (x.day === day ? { day, count } : x))
        : [...h.days, { day, count }].sort((a, b) => (a.day < b.day ? -1 : 1)),
    }));
  /** One more on that day; a finished day is cleared. */
  async function tick(h: HabitDays, day: string) {
    const before = countOn(h, day), next = before >= h.target_per_day ? 0 : before + 1;
    setCount(h.id, day, next);
    try {
      await saveTick(h.id, day, { count: before }, { count: next }, send, (was) => setCount(h.id, day, was.count));
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return { today, habits, loading, tick, set, send, refresh };
}
