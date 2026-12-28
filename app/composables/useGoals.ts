// composables/useGoals.ts — his goals and numbers on the Goals page, and the changes he makes to them.
// Changes show at once and are taken back if saving fails. The rules are in shared/goals.ts.
import { doneSteps, mergeSteps, type Goal, type GoalGroup, type GoalsData } from "#shared/goals";
import { useBangkokToday, useLifeCache, useLifeTab } from "./useLifeQuery";

export interface GoalForm { id?: string; name: string; grp: GoalGroup; steps: { title: string; due: string }[]; swapWith?: string }

export function useGoals(onError: (message: string) => void) {
  const today = useBangkokToday();
  const { data, loading, set, send, refresh } = useLifeTab<GoalsData>("goals", onError);
  const { also } = useLifeCache();
  const fail = (e: unknown) => onError((e as Error).message || "That didn't save. Try again.");
  const put = (goals: Goal[]) => set((d) => ({ ...d, goals }));
  const putOne = (g: Goal) => set((d) => ({ ...d, goals: d.goals.map((x) => (x.id === g.id ? g : x)) }));

  /** Finish the next step, or take back the last one. */
  async function setStep(id: string, done: boolean): Promise<boolean> {
    const was = data.value?.goals.find((g) => g.id === id);
    if (!was) return false;
    const step = doneSteps(was) + (done ? 1 : 0);
    putOne({ ...was, steps: was.steps.map((s, i) => (i === step - 1 ? { ...s, done_on: done ? today.value : null } : s)) });
    try {
      putOne(await send<Goal>(`/api/admin/life/goals/${id}/step`, { method: "POST", body: { step, done } }));
      return true;
    } catch (e) {
      putOne(was);
      fail(e);
      return false;
    }
  }
  /** Gives back the goal's id, or null when it didn't save. */
  async function saveGoal(form: GoalForm): Promise<string | null> {
    const id = form.id ?? crypto.randomUUID(), was = data.value?.goals ?? [];
    const cur = was.find((g) => g.id === id), other = was.find((g) => g.id === form.swapWith);
    const next: Goal = {
      id, name: form.name, grp: form.grp, art: cur?.art ?? "star", after_id: cur?.after_id ?? null, after_step: cur?.after_step ?? null,
      slot: other ? other.slot : cur?.slot ?? null, steps: mergeSteps(form.steps, cur?.steps),
    };
    put([...was.filter((g) => g.id !== id).map((g) => (g.id === other?.id ? { ...g, slot: null } : g)), next]);
    try {
      put(await send<Goal[]>("/api/admin/life/goals", { method: "POST", body: { ...form, id } }));
      return id;
    } catch (e) {
      put(was);
      fail(e);
      void refresh();
      return null;
    }
  }
  async function removeGoal(id: string) {
    const was = data.value?.goals ?? [];
    put(was.filter((g) => g.id !== id));
    try {
      await send(`/api/admin/life/goals/${id}`, { method: "DELETE" });
    } catch (e) {
      put(was);
      fail(e);
    }
  }
  /** Weight goes to the body log, the rest to its own. */
  async function logGain(id: string, value: number) {
    const was = data.value?.gains ?? [], g = was.find((x) => x.id === id);
    if (!g) return;
    const day = today.value;
    set((d) => ({ ...d, gains: d.gains.map((x) => (x.id === id ? { ...x, logs: [...x.logs.filter((l) => l.day !== day), { day, value }] } : x)) }));
    try {
      if (g.weight) {
        await send("/api/admin/life/body/log", { method: "POST", body: { day, values: { weight_kg: value } } });
        also("growth");
      } else await send("/api/admin/life/gains/log", { method: "POST", body: { id, value } });
    } catch (e) {
      set((d) => ({ ...d, gains: was }));
      fail(e);
    }
  }
  async function saveSkills(skills: string[]) {
    const was = data.value?.skills ?? [];
    set((d) => ({ ...d, skills }));
    try {
      await send("/api/admin/life/goals/skills", { method: "POST", body: { skills } });
    } catch (e) {
      set((d) => ({ ...d, skills: was }));
      fail(e);
    }
  }
  return { today, data, loading, setStep, saveGoal, removeGoal, logGain, saveSkills };
}
