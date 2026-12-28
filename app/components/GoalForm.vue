<!-- components/GoalForm.vue — add a goal or change one: its name, group and five steps, and whose place on the chart it takes. -->
<template>
  <form class="lf-sheet" @submit.prevent="submit">
    <label class="lf-field">Name<input v-model="name" :data-autofocus="goal ? undefined : ''" maxlength="24" autocomplete="off" placeholder="Badminton" /></label>
    <div class="lf-seg" role="group" aria-label="Group"><button v-for="g in GOAL_GROUPS" :key="g" type="button" :aria-pressed="grp === g" @click="grp = g">{{ g }}</button></div>
    <div class="lf-field">
      Five steps, easiest first
      <div v-for="(s, i) in steps" :key="i" class="row">
        <input v-model="s.title" maxlength="60" autocomplete="off" :aria-label="`Step ${i + 1}`" :placeholder="HINTS[i]" />
        <select v-model="s.month" :aria-label="`Month for step ${i + 1}`"><option v-for="m in months" :key="m.value" :value="m.value">{{ m.text }}</option></select>
      </div>
    </div>
    <label v-if="!goal || goal.slot === null" class="lf-field">Start it now
      <select v-model="swap"><option value="">Not yet, keep it in Later</option><option v-for="g in chart" :key="g.id" :value="g.id">Swap with {{ g.name }}</option></select>
    </label>
    <p v-if="missing" class="lf-sec">{{ missing }}</p>
    <button type="submit" class="lf-btn" :disabled="!!missing">{{ goal ? "Save" : "Add" }}</button>
    <button v-if="goal && !goal.steps.some((s) => s.done_on)" type="button" class="lf-btn quiet" @click="emit('remove', goal.id)">Delete goal</button>
  </form>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type { GoalForm } from "~/composables/useGoals";
import { GOAL_GROUPS, activeGoals, type Goal, type GoalGroup } from "#shared/goals";
import { daysInMonth } from "#shared/spending";

const props = defineProps<{ goal: Goal | null; goals: Goal[] }>();
const emit = defineEmits<{ save: [GoalForm]; remove: [string] }>();
const HINTS = ["Play one game", "Play 4 weeks in a row", "Win a game", "Join a group", "Enter a competition"];
const FIRST = ["2027-02", "2027-04", "2027-07", "2027-09", "2027-12"];
/** Steps nobody has written yet. */
const isBlank = (t: string) => /^Step \d$/.test(t);

const name = ref(props.goal?.name ?? ""), grp = ref<GoalGroup>(props.goal?.grp ?? "Strength"), swap = ref("");
const steps = reactive(Array.from({ length: 5 }, (_, i) => {
  const s = props.goal?.steps[i];
  return { title: s && !isBlank(s.title) ? s.title : "", month: s?.due.slice(0, 7) ?? FIRST[i]!, was: s };
}));
const chart = computed(() => activeGoals(props.goals));
const months = computed(() => {
  const all = new Set(["2026-12", ...Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}`), ...steps.map((s) => s.month)]);
  if (!steps.some((s) => s.month === "2026-12")) all.delete("2026-12");
  return [...all].sort().map((value) => ({ value, text: new Date(value + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", ...(value.startsWith("2027") ? {} : { year: "2-digit" }), timeZone: "UTC" }) }));
});
/** What's still needed. In Later the steps can wait, on the chart they can't. */
const missing = computed(() => {
  if (!name.value.trim()) return "Give it a name.";
  if (props.goals.some((g) => g.id !== props.goal?.id && g.name.toLowerCase() === name.value.trim().toLowerCase())) return "You already have a goal with that name.";
  const starts = !!swap.value || (props.goal?.slot ?? null) !== null;
  return starts && steps.some((s) => !s.title.trim()) ? "Fill in all five steps to start it." : "";
});
function submit() {
  if (missing.value) return;
  emit("save", {
    ...(props.goal ? { id: props.goal.id } : {}), name: name.value.trim(), grp: grp.value, ...(swap.value ? { swapWith: swap.value } : {}),
    // The exact day stays while the month does, or else it's the last day of the new month.
    steps: steps.map((s, i) => ({ title: s.title.trim() || `Step ${i + 1}`, due: s.was?.due.startsWith(s.month) ? s.was.due : `${s.month}-${daysInMonth(s.month)}` })),
  });
}
</script>

<style scoped>
.row { display: grid; grid-template-columns: minmax(0, 1fr) 92px; gap: 8px; }
.row + .row { margin-top: 2px; }
select { box-sizing: border-box; width: 100%; height: 50px; padding: 0 12px; border: 0; border-radius: 14px; background: var(--lf-bg); font: inherit; font-size: 17px; color: var(--lf-ink); }
select:focus-visible { outline: 2px solid var(--lf-tint); }
</style>
