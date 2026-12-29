<!-- components/GoalTree.vue — the skill tree of one or two groups: every goal is a line of five steps, and a goal that opens after
     a step of another one grows out of it. Across on a computer, down on a phone. -->
<template>
  <div ref="root" class="tree" :style="{ height: plan.h + 'px' }">
    <template v-if="w">
      <svg :width="w" :height="plan.h" aria-hidden="true"><path v-for="(l, i) in plan.lines" :key="i" :d="l.d" :class="{ done: l.done }" :style="{ '--c': l.color }" /></svg>
      <h3 v-for="h in plan.heads" :key="h.text" :style="{ top: h.y + 'px', color: `var(--goal-${h.text.toLowerCase()})` }">{{ h.text }}</h3>
      <span v-for="n in plan.names" :key="n.goal.id" class="name" :class="{ locked: !n.open, down: !wide }" :style="{ left: n.x + 'px', top: n.y + 'px', maxWidth: wide ? undefined : n.w + 'px' }"><b>{{ n.goal.name }}</b><template v-if="wide && !n.open"> {{ opensText(n.goal, goals).toLowerCase() }}</template></span>
      <template v-for="d in plan.dots" :key="d.key">
        <button type="button" class="dot-btn" :class="{ blank: !d.done && !d.now, now: d.now, picked: d.picked }" :style="{ left: d.x - d.r + 'px', top: d.y - d.r + 'px', width: d.r * 2 + 'px', height: d.r * 2 + 'px', '--c': d.color }"
          :aria-label="`${d.goal.name}, step ${d.i + 1}: ${d.step.title}${d.done ? ', done' : d.now ? ', now' : ''}`" @click="emit('pick', d.goal.id, d.i)">
          <PaperDot v-if="d.done || d.now" :size="d.r * 2" :color="d.done ? d.color : '#fff'" :cut="d.i">
            <svg v-if="d.done" :width="d.r" :height="d.r" viewBox="0 0 20 20" class="tick" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>
            <LifeIcon v-else :name="goalIcon(d.goal.art)" :size="d.r" />
          </PaperDot>
          <LifeIcon v-else-if="d.icon" :name="d.icon" :size="Math.round(d.r * 0.9)" />
          <svg v-if="d.now" viewBox="0 0 100 100" class="share" aria-hidden="true"><circle cx="50" cy="50" r="46" /><circle v-if="d.share > 0.02" cx="50" cy="50" r="46" pathLength="100" class="fill" :style="{ strokeDasharray: `${d.share * 100} 100` }" /></svg>
        </button>
        <span class="label" :class="{ now: d.now }" :style="{ left: d.x - d.w / 2 + 'px', top: d.y + d.r + (d.now ? 9 : 5) + 'px', width: d.w + 'px' }">{{ d.step.short }}</span>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useWide } from "~/composables/useWide";
import { goalColor, goalIcon } from "~/utils/goalLooks";
import { activeGoals, doneSteps, isOpen, opensText, shareOf, waitsFor, type Goal, type GoalGroup, type GoalStep } from "#shared/goals";

const props = defineProps<{ goals: Goal[]; groups: GoalGroup[]; today: string; /** Looking ahead to this day. */ on?: string; picked: string; step: number }>();
const emit = defineEmits<{ pick: [id: string, step: number] }>();
const wide = useWide();

const root = ref<HTMLElement>(), w = ref(0);
let sizes: ResizeObserver | null = null;
onMounted(() => {
  w.value = root.value!.clientWidth;
  sizes = new ResizeObserver(() => { w.value = root.value?.clientWidth ?? 0; });
  sizes.observe(root.value!);
});
onBeforeUnmount(() => sizes?.disconnect());

/** The goals of a group, each one followed by the goals that grow out of it. */
function inOrder(grp: GoalGroup): Goal[] {
  const list = activeGoals(props.goals).filter((g) => g.grp === grp), out: Goal[] = [];
  const add = (g: Goal) => {
    if (out.includes(g)) return;
    out.push(g);
    list.filter((c) => waitsFor(c, props.goals)?.id === g.id).forEach(add);
  };
  list.filter((g) => waitsFor(g, props.goals)?.grp !== grp).forEach(add);
  list.forEach(add); // two that wait for each other
  return out;
}

interface Dot { key: string; goal: Goal; step: GoalStep; i: number; x: number; y: number; r: number; w: number; done: boolean; now: boolean; picked: boolean; icon: string; share: number; color: string }
const plan = computed(() => {
  const W = w.value, r = wide.value ? 19 : 22, at = new Map<string, [number, number][]>();
  const lines: { d: string; done: boolean; color: string }[] = [], heads: { text: GoalGroup; y: number }[] = [], dots: Dot[] = [];
  const names: { goal: Goal; x: number; y: number; w: number; open: boolean }[] = [];
  const shown = props.groups.map((grp) => ({ grp, list: inOrder(grp) }));
  const all = shown.flatMap((s) => s.list);
  let h = 0, cell = 0;
  if (!W) return { h: 200, lines, heads, names, dots };

  if (wide.value) {
    cell = (W - 112) / 6;
    let y = 0;
    for (const { grp, list } of shown) {
      if (!list.length) continue;
      heads.push({ text: grp, y: y + 20 });
      y += 46;
      for (const g of list) {
        const p = waitsFor(g, props.goals), from = p && at.has(p.id) ? Math.min(2, g.after_step!) : 0;
        at.set(g.id, g.steps.map((_, i) => [56 + (from + i) * cell, y + 62]));
        y += 104;
      }
    }
    h = y + 14;
  } else {
    const row = 88;
    cell = W / Math.max(3, all.length);
    all.forEach((g, j) => {
      const p = waitsFor(g, props.goals), parent = p && at.get(p.id)?.[g.after_step! - 1], x = all.length < 3 ? (W * (j + 1)) / (all.length + 1) : cell * (j + 0.5);
      const y = parent ? parent[1] + row * 1.8 : 74;
      at.set(g.id, g.steps.map((_, i) => [x, y + i * row]));
    });
    h = Math.max(120, ...[...at.values()].map((p) => p[4]![1] + 66));
  }

  for (const g of all) {
    const pts = at.get(g.id)!, open = isOpen(g, props.goals, props.on), done = doneSteps(g, props.on), color = goalColor(g.grp), [x0, y0] = pts[0]!;
    const p = waitsFor(g, props.goals), from = p && at.get(p.id), k = g.after_step! - 1;
    if (from) {
      const [a, b] = from[k]!;
      if (wide.value) {
        const m = k < 4 ? (a + from[k + 1]![0]) / 2 : a + cell / 2;
        lines.push({ done: open, color, d: x0 - r > m + 14 ? `M${m} ${b}V${y0 - 14}Q${m} ${y0} ${m + 14} ${y0}H${x0 - r}` : `M${m} ${b}V${y0 - 60}Q${m} ${y0 - 46} ${m - 14} ${y0 - 46}H${x0 + 14}Q${x0} ${y0 - 46} ${x0} ${y0 - 32}` });
      } else {
        const m = b + r + 37, s = x0 > a ? 1 : -1;
        lines.push({ done: open, color, d: `M${a} ${m}H${x0 - 14 * s}Q${x0} ${m} ${x0} ${m + 14}V${y0 - r}` });
      }
    }
    for (let i = 0; i < 4; i++) {
      const [x, y] = pts[i]!, [u, v] = pts[i + 1]!, big = i === 3 ? 4 : 0;
      lines.push({ done: i < done, color, d: wide.value ? `M${x + r + 2} ${y}H${u - r - 2 - big}` : `M${x} ${y + r + (g.steps[i]!.short.length * 6.4 > cell - 6 ? 38 : 23)}V${v - r - 2 - big}` });
    }
    names.push({ goal: g, open, x: wide.value ? x0 - r - 1 : x0, y: wide.value ? y0 - r - 29 : y0 - r - 9, w: cell });
    g.steps.forEach((step, i) => {
      const [x, y] = pts[i]!, now = open && i === done;
      dots.push({
        key: g.id + i, goal: g, step, i, x, y, r: r + (i === 4 ? 4 : 0), w: cell - 4, done: i < done, now, color,
        picked: props.picked === g.id && props.step === i, icon: !open && !i ? "lock-closed" : i === 4 ? goalIcon(g.art) : "",
        share: now && props.on ? shareOf(g, props.goals, props.today, props.on) : 0,
      });
    });
  }
  return { h, lines, heads, names, dots };
});
</script>

<style scoped>
.tree { position: relative; background: var(--lf-card); border-radius: var(--lf-r); overflow: hidden; }
.tree > svg { position: absolute; inset: 0; }
.tree > svg path { fill: none; stroke: #c9cfc6; stroke-width: 2; stroke-dasharray: 5 6; stroke-linecap: round; }
.tree > svg .done { stroke: var(--c); stroke-width: 5; stroke-dasharray: none; }
h3 { position: absolute; left: 24px; margin: 0; font-size: 20px; line-height: 26px; font-weight: 700; }
.name { position: absolute; font-size: 14px; line-height: 20px; color: var(--lf-sec); white-space: nowrap; }
.name b { padding: 2px 4px; margin-left: -4px; background: var(--lf-card); font-size: 15px; font-weight: 600; color: var(--lf-ink); }
.name.locked b { color: var(--lf-sec); }
.name.down { transform: translate(-50%, -100%); text-align: center; white-space: normal; line-height: 15px; }
.name.down b { display: inline-block; margin: 0; padding: 0 2px; font-size: 12.5px; }
.dot-btn { position: absolute; display: flex; align-items: center; justify-content: center; box-sizing: border-box; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; color: #fff; }
.now { color: var(--c); }
.blank { border: 2px dashed #b9c0b6; background: #fbfaf6; color: #7f8a82; }
.picked { --dot-edge: var(--lf-ink); }
.blank.picked { border-color: var(--lf-ink); border-style: solid; }
.dot-btn:active { translate: 0 2px; }
.dot-btn:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 4px; }
.tick path { fill: none; stroke: #fff; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
/* Sized by hand: Safari doesn't stretch an svg with `inset`. */
.share { position: absolute; left: -6px; top: -6px; width: calc(100% + 12px); height: calc(100% + 12px); transform: rotate(-90deg); pointer-events: none; }
.share circle { fill: none; stroke: #e3ddd0; stroke-width: 7; stroke-linecap: round; }
.share .fill { stroke: var(--c); }
.label { position: absolute; text-align: center; font-size: 12px; line-height: 15px; color: var(--lf-sec); pointer-events: none; }
.label.now { color: var(--lf-ink); font-weight: 600; }
</style>
