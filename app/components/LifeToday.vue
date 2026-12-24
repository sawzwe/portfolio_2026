<!-- components/LifeToday.vue — the first tab of the Life app: Buddy and the day's points, what's left to do, and what's done.
     Teeth, skincare and other small care are two rows, the morning's and the evening's; a tap on the name shows each one. -->
<template>
  <div class="lf">
    <div v-if="loading" class="wait" aria-busy="true" aria-label="Loading"><div /><div /></div>
    <template v-else-if="data">
      <section class="lf-card">
        <div class="day">
          <LifeBuddy :share="points / GOAL" :size="72" />
          <div aria-live="polite">
            <strong>{{ headline }}</strong>
            <p class="lf-sec">{{ hint }}</p>
          </div>
        </div>
        <!-- One part for every 10 points -->
        <div class="parts" role="progressbar" aria-valuemin="0" :aria-valuemax="GOAL" :aria-valuenow="Math.min(points, GOAL)" :aria-label="`${points} of ${GOAL} points`">
          <span v-for="k in GOAL / 10" :key="k"><i :style="{ width: Math.min(1, Math.max(0, points / 10 - k + 1)) * 100 + '%' }" /></span>
        </div>
      </section>

      <div class="lf-h"><h2>To do</h2></div>
      <TransitionGroup tag="ul" name="row" class="lf-group">
        <LifeRow v-for="r in open" :key="r.key" :title="r.title" :sub="r.sub" :right="r.right" :check="false" :opens="!!r.open" @check="r.check()" @open="r.open?.()" />
        <LifeRow key="add" title="Add a task" plus @open="editTask(null)" />
      </TransitionGroup>

      <template v-if="done.length">
        <div class="lf-h"><h2>Done</h2></div>
        <TransitionGroup tag="ul" name="row" class="lf-group">
          <LifeRow v-for="r in done" :key="r.key" :title="r.title" :sub="r.sub" :right="r.right" check :opens="!!r.open" @check="r.check()" @open="r.open?.()" />
        </TransitionGroup>
      </template>

      <template v-if="later.length">
        <div class="lf-h"><h2>Later</h2></div>
        <ul class="lf-group"><LifeRow v-for="t in later" :key="t.id" :title="t.title" :right="dayName(t.day)" @open="editTask(t)" /></ul>
      </template>
    </template>

    <!-- One routine -->
    <UiSheet :open="sheet === 'part'" :title="part === 'morning' ? 'Morning routine' : 'Evening routine'" @close="sheet = ''">
      <ul class="flat">
        <LifeRow v-for="h in partHabits(part)" :key="h.id" :title="h.name" :right="`+${partPoints(h, part)}`" :check="partDone(h, part)"
          @check="tick([{ habit: h, to: withPart(h, part, !partDone(h, part)) }])" />
      </ul>
    </UiSheet>

    <!-- Add or change a task -->
    <UiSheet :open="sheet === 'task'" :title="editing ? 'Task' : 'Add a task'" @close="sheet = ''">
      <form id="task" class="lf-sheet" @submit.prevent="submitTask">
        <label class="lf-field">What<input v-model="form.title" data-autofocus maxlength="120" autocomplete="off" enterkeyhint="done" placeholder="Send the visa form" /></label>
        <div class="lf-seg" role="group" aria-label="Day">
          <button type="button" :aria-pressed="form.day === today" @click="form.day = today">Today</button>
          <button type="button" :aria-pressed="form.day === tomorrow" @click="form.day = tomorrow">Tomorrow</button>
        </div>
        <label class="lf-field">Or another day<input v-model="form.day" type="date" :min="today" required /></label>
        <button type="submit" class="lf-btn" :disabled="!form.title.trim()">{{ editing ? "Save" : "Add" }}</button>
        <button v-if="editing" type="button" class="lf-btn quiet" @click="dropTask">Delete</button>
        <div v-if="!editing && extras.length">
          <div class="lf-h extra"><h2>Not planned today</h2></div>
          <ul class="flat"><LifeRow v-for="h in extras" :key="h.id" :title="h.name" :right="`+${h.points}`" :check="false" @check="didExtra(h)" /></ul>
        </div>
      </form>
    </UiSheet>

    <LifeWeigh :open="sheet === 'weigh'" :value="data?.weight ?? null" @close="sheet = ''" @save="(kg) => { sheet = ''; weigh(kg); }" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useToday } from "~/composables/useToday";
import { dayLabel, shiftDay } from "#shared/spending";
import {
  GOAL, SPEND_POINTS, TASK_LIMIT, TASK_POINTS, WEIGH_POINTS, hasPart, isCare, isPlanned, isWorkout, partDone, withPart,
  type Part, type Task, type TodayHabit,
} from "#shared/today";

const emit = defineEmits<{ error: [string]; message: [string] }>();
const { today, data, loading, points, toSpend, tick, saveTask, removeTask, weigh } = useToday((m) => emit("error", m));

const habits = computed(() => data.value?.habits.filter((h) => h.active) ?? []);
const care = computed(() => habits.value.filter(isCare));
const partHabits = (p: Part) => care.value.filter((h) => hasPart(h, p));
const partPoints = (h: TodayHabit, p: Part) => h.points * (p === "morning" ? 1 : h.target - 1);
const workout = computed(() => habits.value.find(isWorkout));
const isExtra = (h: TodayHabit) => !isCare(h) && h.count === 0 && (isWorkout(h) ? !data.value!.plans.length : !isPlanned(h, today.value));
const extras = computed(() => (data.value ? habits.value.filter(isExtra) : []));

// ---------- the rows ----------
interface Row { key: string; title: string; sub?: string; right: string; worth: number; done: boolean; check: () => void; open?: () => void }

function routine(p: Part): Row[] {
  const list = partHabits(p);
  if (!list.length) return [];
  const n = list.filter((h) => partDone(h, p)).length, all = n === list.length;
  const worth = list.reduce((s, h) => s + partPoints(h, p), 0);
  return [{
    key: p, title: p === "morning" ? "Morning routine" : "Evening routine", worth, done: all,
    right: n && !all ? `${n} of ${list.length}` : `+${worth}`,
    check: () => void tick(list.filter((h) => partDone(h, p) === all).map((h) => ({ habit: h, to: withPart(h, p, !all) }))),
    open: () => { part.value = p; sheet.value = "part"; },
  }];
}
const rows = computed<Row[]>(() => {
  const d = data.value;
  if (!d) return [];
  const w = workout.value;
  const out: Row[] = [];
  if (w && !isExtra(w)) {
    const worth = Math.round(w.points * d.workoutShare);
    out.push({
      key: "workout", title: (w.count && d.workoutName) || d.plans.map((p) => p.name).join(" and ") || "Workout", worth, right: `+${worth}`, done: w.count >= w.target,
      check: () => void tick([{ habit: w, to: { count: w.count >= w.target ? 0 : w.target } }]),
      open: () => void navigateTo({ path: "/admin/life", query: { tab: "workout", ...(d.plans[0] && !w.count ? { start: d.plans[0].id } : {}) } }),
    });
  }
  for (const h of habits.value) {
    if (isWorkout(h) || isCare(h) || isExtra(h)) continue;
    const all = h.count >= h.target;
    out.push({
      key: h.id, title: h.name, worth: h.points * h.target, done: all,
      right: h.target > 1 && !all ? `${h.count} of ${h.target}` : `+${h.points * h.target}`,
      check: () => void tick([{ habit: h, to: { count: all ? h.target - 1 : h.count + 1 } }]),
    });
  }
  out.push(...routine("morning"), ...routine("evening"));
  let counted = d.tasks.filter((t) => t.done_on).length;
  for (const t of d.tasks) {
    if (!t.done_on && t.day > today.value) continue;
    // Only the first few tasks of a day are worth points.
    const worth = t.done_on ? TASK_POINTS : counted < TASK_LIMIT ? TASK_POINTS : 0;
    out.push({
      key: t.id, title: t.title, sub: !t.done_on && t.day < today.value ? `From ${dayName(t.day).toLowerCase()}` : undefined,
      worth, right: worth ? `+${worth}` : "", done: !!t.done_on,
      check: () => void saveTask({ id: t.id, done: !t.done_on }), open: () => editTask(t),
    });
  }
  out.push({ key: "weigh", title: "Weigh in", worth: WEIGH_POINTS, right: d.weight === null ? `+${WEIGH_POINTS}` : `${d.weight} kg`, done: d.weight !== null,
    check: () => (sheet.value = "weigh"), open: () => (sheet.value = "weigh") });
  const money = () => void navigateTo({ path: "/admin/life", query: { tab: "spending", ...(d.spendingLogged ? {} : { add: "1" }) } });
  out.push({ key: "spend", title: "Log spending", worth: SPEND_POINTS, right: `+${SPEND_POINTS}`, done: d.spendingLogged, check: money, open: money });
  return out;
});
const open = computed(() => rows.value.filter((r) => !r.done));
const done = computed(() => rows.value.filter((r) => r.done));
const later = computed(() => data.value?.tasks.filter((t) => !t.done_on && t.day > today.value) ?? []);
const dayName = (d: string) => (d === tomorrow.value ? "Tomorrow" : dayLabel(d, today.value));

// ---------- the words next to Buddy ----------
const left = computed(() => Math.max(0, GOAL - points.value));
const headline = computed(() => (left.value ? `${left.value} to go` : "Done for today"));
const hint = computed(() => {
  if (!left.value) return `${toSpend.value.toLocaleString("en-US")} points to spend`;
  const one = open.value.find((r) => r.worth >= left.value);
  if (one) return `${one.title} gets you there`;
  const n = open.value.length;
  return n ? `${n} thing${n === 1 ? "" : "s"} left on your list` : "Add a task to get there";
});

// ---------- sheets ----------
const sheet = ref<"" | "part" | "task" | "weigh">("");
const part = ref<Part>("morning");
const editing = ref<Task | null>(null);
const form = reactive({ title: "", day: "" });
const tomorrow = computed(() => shiftDay(today.value, 1));
function editTask(t: Task | null) {
  editing.value = t;
  form.title = t?.title ?? "";
  form.day = t && t.day > today.value ? t.day : today.value;
  sheet.value = "task";
}
function submitTask() {
  const title = form.title.trim();
  if (!title || !form.day) return;
  sheet.value = "";
  // An older task keeps its day unless it's moved.
  const kept = editing.value && editing.value.day < today.value && form.day === today.value;
  void saveTask({ id: editing.value?.id, title, ...(kept ? {} : { day: form.day }) });
}
function dropTask() {
  sheet.value = "";
  if (editing.value) void removeTask(editing.value.id);
}
function didExtra(h: TodayHabit) {
  sheet.value = "";
  void tick([{ habit: h, to: { count: h.target } }]);
}
</script>

<style scoped>
.day { display: flex; align-items: center; gap: 16px; }
.day strong { display: block; font-size: 28px; line-height: 34px; font-weight: 700; }
.day p { margin: 4px 0 0; }
.parts { display: flex; gap: 6px; margin-top: 20px; }
.parts span { flex: 1; height: 8px; border-radius: 4px; background: var(--lf-track); overflow: hidden; }
.parts i { display: block; height: 100%; border-radius: 4px; background: var(--lf-tint); transition: width 0.4s ease-out; }
.flat { list-style: none; margin: 0 -20px; padding: 0; font-size: 17px; line-height: 22px; }
.extra { margin: 4px 0 0; }
.wait { display: grid; gap: 72px; }
.wait div { height: 140px; border-radius: var(--lf-r, 24px); background: var(--lf-track); }
.wait div + div { height: 312px; }
.row-enter-active { transition: opacity 0.25s ease-out; }
.row-enter-from { opacity: 0; }
.row-move { transition: transform 0.25s ease-out; }
@media (prefers-reduced-motion: reduce) { .row-enter-active, .row-move, .parts i { transition: none; } }
</style>
