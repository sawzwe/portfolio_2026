// composables/useBody.ts — the next planned workout and the weight line, for the Body tab and the dashboard.
import { computed } from "vue";
import { shiftDay } from "#shared/spending";
import { weekdayOf, type TodayData } from "#shared/today";
import type { Plan, Session } from "#shared/workouts";
import type { Ref } from "vue";
import { useBangkokToday, useLifeTab } from "./useLifeQuery";

export const shortDay = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const setsIn = (p: Plan) => p.items.reduce((n, it) => n + it.sets, 0);

/** `day` has a weight that was just saved, before the full list comes back. */
export function useBody(day: Readonly<Ref<TodayData | undefined>>, fail: (message: string) => void) {
  const today = useBangkokToday();
  const { data: workouts } = useLifeTab<{ plans: Plan[]; sessions: Session[] }>("workout", fail);
  const { data: growth } = useLifeTab<{ logs: { day: string; weight_kg?: number | null }[] }>("growth", fail);

  /** Today's plan if it isn't done yet, or else the next one this week. */
  const next = computed(() => {
    const w = workouts.value;
    if (!w) return null;
    for (let i = 0; i <= 7; i++) {
      const d = shiftDay(today.value, i);
      const plan = w.plans.find((p) => p.weekdays.includes(weekdayOf(d)) && !(i === 0 && w.sessions.some((s) => s.day === d && s.plan_id === p.id)));
      if (plan) return { plan, when: i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }) };
    }
    return null;
  });

  /** The last three months, placed by date in a 326 x 92 box. */
  const points = computed(() => {
    const all = (growth.value?.logs ?? []).filter((l) => l.weight_kg != null).map((l) => ({ day: l.day, v: Number(l.weight_kg) }));
    const now = day.value?.weight;
    const list = now == null ? all : [...all.filter((l) => l.day !== today.value), { day: today.value, v: now }];
    const recent = list.filter((l) => l.day >= shiftDay(today.value, -92));
    const use = recent.length > 1 ? recent : list.slice(-2);
    if (!use.length) return [];
    const t = (d: string) => Date.parse(d + "T00:00:00Z");
    const from = t(use[0]!.day), span = t(use.at(-1)!.day) - from || 1;
    const vs = use.map((p) => p.v), low = Math.min(...vs), range = Math.max(...vs) - low || 1;
    return use.map((p) => ({ ...p, x: 8 + ((t(p.day) - from) / span) * 310, y: 82 - ((p.v - low) / range) * 72 }));
  });
  return { workouts, growth, next, points };
}
