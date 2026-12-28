<!-- components/GoalStepCard.vue — one step of a goal: what it is, by when, and the button he holds to finish it. -->
<template>
  <div class="step">
    <div class="head"><PaperDot :size="46" :color="goalColor(goal.grp)"><LifeIcon :name="goalIcon(goal.art)" :size="24" class="icon" /></PaperDot><span class="lf-sec">{{ goal.name }}, step {{ step + 1 }} of {{ STEPS }}</span></div>
    <h2>{{ s.title }}</h2>
    <dl>
      <div><dt>{{ s.done_on ? "Finished" : "Finish by" }}</dt><dd>{{ dueText(s.done_on ?? s.due, true) }}</dd></div>
      <div v-if="!s.done_on"><dt>For finishing</dt><dd>{{ STEP_POINTS }} points and a layer</dd></div>
    </dl>
    <div class="btns">
      <button v-if="s.done_on && step === done - 1" type="button" class="lf-btn soft" :disabled="busy" @click="emit('undo')">Take it back</button>
      <button v-else-if="s.done_on" type="button" class="lf-btn" disabled>Done</button>
      <button v-else-if="!isOpen(goal, goals)" type="button" class="lf-btn" disabled>{{ opensText(goal, goals) }}</button>
      <button v-else-if="step > done" type="button" class="lf-btn" disabled>Finish the step before it first</button>
      <button v-else type="button" class="lf-btn hold" :disabled="busy" @pointerdown.prevent="start" @contextmenu.prevent @keydown.enter.space.prevent="(e) => e.repeat || start()" @keyup="stop">
        <i :style="{ transform: `scaleX(${held})` }" /><span>{{ held ? "Keep holding" : "Hold to finish" }}</span>
      </button>
      <div class="two"><button type="button" class="lf-btn soft" @click="emit('try')">Watch him try</button><button type="button" class="lf-btn soft" @click="emit('edit')">Edit goal</button></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { dueText, goalColor, goalIcon } from "~/utils/goalLooks";
import { STEPS, STEP_POINTS, doneSteps, isOpen, opensText, type Goal } from "#shared/goals";

const props = defineProps<{ goal: Goal; goals: Goal[]; step: number; busy?: boolean }>();
const emit = defineEmits<{ finish: []; undo: []; try: []; edit: [] }>();
const s = computed(() => props.goal.steps[props.step]!);
const done = computed(() => doneSteps(props.goal));

// ---------- hold to finish, so a stray tap can't ----------
const HOLD = 900;
const held = ref(0);
let raf = 0;
function start() {
  if (raf || props.busy) return;
  const from = performance.now();
  const go = (t: number) => {
    held.value = Math.min(1, Math.max(0.001, (t - from) / HOLD));
    if (held.value < 1) { raf = requestAnimationFrame(go); return; }
    raf = 0;
    emit("finish");
    held.value = 0;
  };
  raf = requestAnimationFrame(go);
}
function stop() {
  if (!raf) return;
  cancelAnimationFrame(raf);
  raf = 0;
  held.value = 0;
}
const ENDS = ["pointerup", "pointercancel", "blur"];
onMounted(() => ENDS.forEach((e) => window.addEventListener(e, stop)));
onBeforeUnmount(() => { stop(); ENDS.forEach((e) => window.removeEventListener(e, stop)); });
</script>

<style scoped>
.head { display: flex; align-items: center; gap: 12px; }
.icon { color: #fff; }
h2 { margin: 14px 0 4px; font-size: 26px; line-height: 32px; font-weight: 700; }
dl { margin: 0; }
dl div { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 46px; }
dl div + div { border-top: 1px solid var(--lf-line); }
dt { color: var(--lf-sec); }
dd { margin: 0; text-align: right; }
.btns { display: grid; gap: 10px; margin-top: 12px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.two .lf-btn { padding: 0 8px; font-size: 16px; }
.hold { position: relative; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.hold i { position: absolute; inset: 0; background: #0a4a33; transform-origin: left; }
.hold span { position: relative; }
</style>
