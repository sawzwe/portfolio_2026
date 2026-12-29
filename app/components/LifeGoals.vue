<!-- components/LifeGoals.vue — the Goals page, in paper cutout: the chart with the character, the skill tree, what's waiting in Later,
     the badges, his numbers, what the character wears and what he can already do. Claude changes the same things over MCP. -->
<template>
  <div class="goals lf">
    <div v-if="loading" class="wait" aria-busy="true" aria-label="Loading"><div /><div /></div>
    <template v-else-if="data">
      <div ref="top" class="top">
        <GoalStage ref="stage" v-model:share="share" :goals="goals" :today="today" :picked="picked" :wear="wear" @pick="(id: string) => pick(id)" />
        <div class="side">
          <section v-if="wide && goal" class="lf-card"><GoalStepCard :key="goal.id + step" :goal="goal" :goals="goals" :step="step" :busy="busy" @finish="finish" @undo="undo" @try="stage?.try()" @edit="edit(goal)" /></section>
          <section class="lf-card gains">
            <div class="lf-h first"><h2>Gains</h2><span>{{ on ? "If you stay on plan" : "Today" }}</span></div>
            <ul>
              <li v-for="g in gains" :key="g.id">
                <button type="button" :aria-label="`${g.name}, ${g.text}. Log a new one`" @click="openGain(g.id)">
                  <span class="line"><span>{{ g.name }}</span><span><em>{{ g.change }}</em><b>{{ g.text }}</b></span></span>
                  <i class="bar"><i :style="{ width: g.share * 100 + '%' }" /></i>
                </button>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <section>
        <div class="lf-h"><h2>Skill tree</h2><span>{{ totalDone(goals, on) }} of {{ chart.length * STEPS }} steps</span></div>
        <div v-if="!wide" class="lf-seg group" role="group" aria-label="Group"><button v-for="g in GOAL_GROUPS" :key="g" type="button" :aria-pressed="group === g" @click="group = g">{{ g }}</button></div>
        <div class="trees">
          <GoalTree v-for="g in wide ? COLUMNS : [[group]]" :key="g.join()" :goals="goals" :groups="g" :today="today" :on="on" :picked="picked" :step="step" @pick="pickStep" />
        </div>
      </section>

      <section>
        <div class="lf-h"><h2>Later</h2><button type="button" @click="edit(null)">Add a goal</button></div>
        <div class="later">
          <button v-for="g in laterGoals(goals)" :key="g.id" type="button" :style="{ '--c': goalColor(g.grp) }" @click="edit(g)"><LifeIcon :name="goalIcon(g.art)" :size="22" />{{ g.name }}</button>
          <p v-if="!laterGoals(goals).length" class="lf-sec">Nothing waiting.</p>
        </div>
      </section>

      <section>
        <div class="lf-h"><h2>Badges</h2><span>Each step adds a layer</span></div>
        <div class="badges">
          <button v-for="g in withBadge" :key="g.id" type="button" @click="openBadge(g)">
            <GoalBadge :goal="g" :done="doneSteps(g, on)" /><b>{{ g.name }}</b><span>{{ doneSteps(g, on) === STEPS ? "Complete" : `${doneSteps(g, on)} of ${STEPS} layers` }}</span>
          </button>
        </div>
      </section>

      <div class="two">
        <section v-if="data.wear.length">
          <div class="lf-h"><h2>Wearing</h2><NuxtLink to="/admin/closet">Closet</NuxtLink></div>
          <div class="wears" role="group" aria-label="Trousers">
            <button v-for="c in data.wear" :key="c.id" type="button" :aria-pressed="c.id === wearing?.id" @click="put(c.id)">
              <svg width="40" height="60" viewBox="0 0 40 60" aria-hidden="true"><path :d="legs(trousers(c.color, c.cut))" :fill="trousers(c.color, c.cut).color" /></svg>{{ c.name.replace(/\.$/, "") }}
            </button>
          </div>
        </section>
        <section>
          <div class="lf-h"><h2>Skills you already have</h2><button type="button" @click="openSkills">Edit</button></div>
          <ul class="tags"><li v-for="s in data.skills" :key="s">{{ s }}</li></ul>
        </section>
      </div>
    </template>

    <!-- One step -->
    <UiSheet :open="sheet === 'step'" :title="goal?.name ?? ''" @close="sheet = ''">
      <GoalStepCard v-if="goal" :goal="goal" :goals="goals" :step="step" :busy="busy" @finish="finish" @undo="undo" @try="sheet = ''; stage?.try()" @edit="edit(goal)" />
    </UiSheet>
    <UiSheet :open="sheet === 'edit'" :title="editing ? 'Edit goal' : 'Add a goal'" @close="sheet = ''">
      <GoalForm v-if="sheet === 'edit'" :key="editing?.id ?? 'new'" :goal="editing" :goals="goals" @save="save" @remove="remove" />
    </UiSheet>
    <UiSheet :open="sheet === 'badge'" :title="badge?.name ?? ''" @close="closeBadge">
      <div v-if="badge && sheet === 'badge'" class="lf-sheet show">
        <GoalBadge :key="badge.id" big :goal="badge" :done="doneSteps(badge, fresh ? undefined : on)" :fresh="fresh" />
        <p class="lf-sec">{{ badgeText }}</p>
        <button type="button" class="lf-btn soft" @click="closeBadge">Close</button>
      </div>
    </UiSheet>
    <UiSheet :open="sheet === 'gain'" :title="gain?.name ?? ''" @close="sheet = ''">
      <form v-if="gain" class="lf-sheet" @submit.prevent="saveGain">
        <p v-if="gain.logs.length" class="lf-sec">Last: {{ gainText(gain.logs.at(-1)!.value, gain.unit) }}, {{ dueText(gain.logs.at(-1)!.day, true) }}</p>
        <label class="lf-field">{{ GAIN_LABEL[gain.unit] }}<input v-model="typed" data-autofocus :inputmode="gain.unit === 'time' ? 'text' : 'decimal'" autocomplete="off" enterkeyhint="done" :placeholder="gain.logs.length ? gainText(gain.logs.at(-1)!.value, gain.unit).replace(/ .*/, '') : ''" /></label>
        <button type="submit" class="lf-btn" :disabled="parseGain(typed, gain.unit) === null">Save</button>
      </form>
    </UiSheet>
    <UiSheet :open="sheet === 'skills'" title="Skills you already have" @close="sheet = ''">
      <form class="lf-sheet" @submit.prevent="saveKnown">
        <label class="lf-field">One on each line<textarea v-model="known" rows="8" data-autofocus /></label>
        <button type="submit" class="lf-btn">Save</button>
      </form>
    </UiSheet>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useGoals, type GoalForm } from "~/composables/useGoals";
import { useWide } from "~/composables/useWide";
import { dueText, goalColor, goalIcon } from "~/utils/goalLooks";
import { trousers, type Trousers } from "~/utils/paper/puppet";
import {
  GOAL_GROUPS, STEPS, activeGoals, doneSteps, gainChange, gainOn, gainShare, gainText, laterGoals, lookAhead, nextSteps, parseGain, totalDone,
  type GainUnit, type Goal, type GoalGroup,
} from "#shared/goals";
import type GoalStageView from "./GoalStage.vue";

const emit = defineEmits<{ error: [string]; message: [string] }>();
const { today, data, loading, setStep, saveGoal, removeGoal, logGain, saveSkills } = useGoals((m) => emit("error", m));
const wide = useWide();
const COLUMNS: GoalGroup[][] = [["Strength"], ["Spirit", "Intellect"]];
const top = ref<HTMLElement>();
const stage = ref<InstanceType<typeof GoalStageView>>();

const goals = computed(() => data.value?.goals ?? []);
const chart = computed(() => activeGoals(goals.value));
/** On the chart, and those in Later he already earned a layer of. */
const withBadge = computed(() => [...chart.value, ...laterGoals(goals.value).filter((g) => doneSteps(g))]);
const share = ref(0);
const on = computed(() => (share.value > 0 ? lookAhead(today.value, share.value) : undefined));

// ---------- picking ----------
const pickedId = ref(""), step = ref(0), group = ref<GoalGroup>("Strength");
const goal = computed(() => goals.value.find((g) => g.id === pickedId.value) ?? null);
const picked = computed(() => goal.value?.id ?? "");
function pick(id: string, i?: number) {
  const g = goals.value.find((x) => x.id === id);
  if (!g) return;
  pickedId.value = id;
  step.value = i ?? Math.min(STEPS - 1, doneSteps(g, on.value));
  group.value = g.grp;
}
function pickStep(id: string, i: number) {
  pick(id, i);
  // The step is shown next to the chart. When that is scrolled away, or on a phone, it opens on top.
  if (wide.value && top.value!.getBoundingClientRect().bottom > window.innerHeight * 0.6) stage.value?.try();
  else sheet.value = "step";
}
// Starts on the step that is due first.
watch(goals, (all) => { if (all.length && !goal.value) pick(nextSteps(all)[0]?.goal.id ?? chart.value[0]?.id ?? ""); }, { immediate: true });

// ---------- finishing a step ----------
const sheet = ref<"" | "step" | "edit" | "badge" | "gain" | "skills">("");
const busy = ref(false), fresh = ref(false), badgeId = ref("");
const badge = computed(() => goals.value.find((g) => g.id === badgeId.value) ?? null);
const badgeText = computed(() => {
  const g = badge.value;
  if (!g) return "";
  const n = doneSteps(g, fresh.value ? undefined : on.value);
  if (n === STEPS) return "All five layers. Yours for good.";
  return n ? `${n} of ${STEPS} layers. Next: ${g.steps[n]!.title}` : "Not cut out yet. The first step adds the first layer.";
});
async function finish() {
  if (!goal.value || busy.value) return;
  const id = goal.value.id;
  busy.value = true;
  share.value = 0;
  const ok = await setStep(id, true);
  busy.value = false;
  if (!ok) return;
  pick(id);
  fresh.value = true;
  badgeId.value = id;
  sheet.value = "badge";
  stage.value?.levelUp();
}
async function undo() {
  if (!goal.value || busy.value) return;
  busy.value = true;
  if (await setStep(goal.value.id, false)) emit("message", "Taken back");
  busy.value = false;
}
function openBadge(g: Goal) {
  fresh.value = false;
  badgeId.value = g.id;
  sheet.value = "badge";
}
function closeBadge() {
  sheet.value = "";
  if (fresh.value) stage.value?.try();
  fresh.value = false;
}

// ---------- changing goals ----------
const editing = ref<Goal | null>(null);
function edit(g: Goal | null) {
  editing.value = g;
  sheet.value = "edit";
}
async function save(form: GoalForm) {
  sheet.value = "";
  const id = await saveGoal(form);
  if (id && goals.value.find((g) => g.id === id)?.slot != null) pick(id);
}
function remove(id: string) {
  sheet.value = "";
  void removeGoal(id);
}

// ---------- numbers ----------
const GAIN_LABEL: Record<GainUnit, string> = { km: "Kilometers", time: "Time, like 34:20", reps: "How many", s: "Seconds", kg: "Kilos", "": "New number" };
const gains = computed(() => (data.value?.gains ?? []).map((g) => {
  const now = gainOn(g, today.value, today.value), then = on.value ? gainOn(g, today.value, on.value) : now;
  return { id: g.id, name: g.name, text: then === null ? "–" : gainText(then, g.unit), change: on.value && now !== null ? gainChange(now, then!, g.unit) : "", share: then === null ? 0 : gainShare(g, then) };
}));
const gainId = ref(""), typed = ref("");
const gain = computed(() => data.value?.gains.find((g) => g.id === gainId.value) ?? null);
function openGain(id: string) {
  gainId.value = id;
  typed.value = "";
  sheet.value = "gain";
}
function saveGain() {
  const v = gain.value && parseGain(typed.value, gain.value.unit);
  if (v === null) return;
  sheet.value = "";
  void logGain(gain.value!.id, v);
}

// ---------- what he wears, kept on this device ----------
const WEAR = "goals-wear";
const wearId = ref("");
onMounted(() => { try { wearId.value = localStorage.getItem(WEAR) ?? ""; } catch { /* no storage */ } });
const wearing = computed(() => data.value?.wear.find((c) => c.id === wearId.value) ?? data.value?.wear[0] ?? null);
const wear = computed<Trousers>(() => trousers(wearing.value?.color ?? "black", wearing.value?.cut ?? ""));
function put(id: string) {
  wearId.value = id;
  try { localStorage.setItem(WEAR, id); } catch { /* no storage */ }
  stage.value?.admire();
}
const legs = (t: Trousers) => `M6 2H34L${22 + t.hem * 0.5} 58H${22 + 1}L20.5 22H19.500L17 58H${18 - t.hem * 0.5}Z`;

const known = ref("");
function openSkills() {
  known.value = (data.value?.skills ?? []).join("\n");
  sheet.value = "skills";
}
function saveKnown() {
  sheet.value = "";
  void saveSkills([...new Set(known.value.split("\n").map((s) => s.trim().slice(0, 40)).filter(Boolean))].slice(0, 30));
}
</script>

<style scoped>
.goals { max-width: 560px; }
.top, .side { display: grid; gap: 16px; align-content: start; }
/* Not every button: that would take the color off the ones in the sheets. */
.later button, .badges button, .wears button, .gains button { border: 0; background: none; color: inherit; cursor: pointer; }
ul { list-style: none; margin: 0; padding: 0; }
.first { margin: 0 0 4px; }
.gains li + li { border-top: 1px solid var(--lf-line); }
.gains li button { display: block; width: 100%; padding: 10px 0; text-align: left; }
.line { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.gains b { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
.gains em { margin-right: 8px; font-style: normal; font-size: 14px; font-weight: 600; color: var(--lf-tint); }
.bar { display: block; height: 8px; margin-top: 7px; border-radius: 4px; background: var(--lf-track); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: 4px; background: var(--lf-tint); }
.group { margin-bottom: 12px; background: var(--lf-track); }
.trees { display: grid; gap: 20px; }
.later { display: flex; flex-wrap: wrap; gap: 10px; }
.later button { display: flex; align-items: center; gap: 8px; height: 48px; padding: 0 18px 0 12px; border-radius: 24px; background: var(--lf-card); }
.later :deep(svg) { color: var(--c); }
.badges { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.badges button { padding: 16px 8px 14px; border-radius: var(--lf-r); background: var(--lf-card); text-align: center; }
.badges :deep(canvas) { max-width: 180px; margin: 0 auto 8px; }
.badges b { display: block; font-weight: 600; }
.badges span { font-size: 14px; line-height: 18px; color: var(--lf-sec); }
.show { text-align: center; }
.lf-h a { font-size: 15px; line-height: 20px; color: var(--lf-tint); }
.wears { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.wears button { display: grid; justify-items: center; align-content: start; gap: 8px; padding: 14px 8px 12px; border-radius: 20px; background: var(--lf-card); font-size: 14px; line-height: 18px; }
.wears button[aria-pressed="true"] { box-shadow: inset 0 0 0 3px var(--lf-tint); font-weight: 600; }
.tags { display: flex; flex-wrap: wrap; gap: 10px; }
.tags li { padding: 10px 16px; border-radius: 14px; background: var(--lf-card); }
textarea { box-sizing: border-box; width: 100%; padding: 12px 16px; border: 0; border-radius: 14px; background: var(--lf-bg); font: inherit; font-size: 17px; line-height: 26px; color: var(--lf-ink); resize: vertical; }
button:focus-visible, textarea:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; }
.wait { display: grid; gap: 16px; }
.wait div { height: 604px; border-radius: var(--lf-r); background: var(--lf-track); }
.wait div + div { height: 280px; }
@media (min-width: 900px) {
  .goals { max-width: none; }
  .top { grid-template-columns: minmax(0, 1.62fr) minmax(0, 1fr); gap: 20px; align-content: stretch; }
  .side { gap: 20px; grid-template-rows: auto 1fr; }
  .gains { display: flex; flex-direction: column; padding: 24px; }
  .gains ul { flex: 1; display: flex; flex-direction: column; justify-content: space-around; }
  .gains li + li { border: 0; }
  .gains li button { padding: 4px 0; }
  .badges { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 20px; }
  .badges button { padding: 24px 12px 20px; }
  .two { display: grid; grid-template-columns: 1fr 1.4fr; gap: 20px; }
  .wait { grid-template-columns: 1.62fr 1fr; }
  .wait div, .wait div + div { height: 720px; }
}
@media (min-width: 1200px) {
  .trees { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .trees > * { min-height: 100%; }
}
</style>
