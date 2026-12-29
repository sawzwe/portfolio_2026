<!-- components/GoalStage.vue — the chart: the character in a paper valley with his eight goals around him, and the slider
     that looks ahead to the end of the year. Tapping a goal picks it and he tries it. -->
<template>
  <section ref="stage" class="stage" aria-label="You and your goals">
    <canvas ref="sky" /><canvas ref="sun" class="sun" /><canvas ref="land" />
    <button v-for="p in places" :key="p.goal.id" type="button" class="goal" :class="{ on: p.goal.id === picked, locked: !p.open }"
      :style="{ left: p.x + 'px', top: p.y + 'px', '--c': goalColor(p.goal.grp) }" :aria-pressed="p.goal.id === picked"
      :aria-label="`${p.goal.name}, ${p.done} of ${STEPS} steps${p.open ? '' : ', locked'}`" @click="tap(p.goal, $event)">
      <span class="face">
        <PaperDot :size="wide ? 74 : 60" :color="p.open ? goalColor(p.goal.grp) : '#e7dfd0'" :cut="p.goal.slot!"><LifeIcon :name="goalIcon(p.goal.art)" :size="wide ? 32 : 28" /></PaperDot>
        <svg viewBox="0 0 70 70" aria-hidden="true"><circle cx="35" cy="35" r="33" /><circle v-if="p.share" cx="35" cy="35" r="33" pathLength="100" class="fill" :style="{ strokeDasharray: `${p.share * 100} 100` }" /></svg>
      </span>
      <span class="tag">{{ p.goal.name }}</span>
    </button>
    <canvas ref="him" class="him" />
    <span v-for="f in floats" :key="f.id" class="float" :style="f.style" aria-hidden="true" @animationend="floats = floats.filter((x) => x.id !== f.id)"><LifeIcon :name="f.icon" :size="28" /></span>

    <div class="dock">
      <div class="who">
        <PaperDot ref="badge" :size="44" color="var(--lf-tint)" :cut="1"><b class="level">{{ total + 1 }}</b></PaperDot>
        <div><strong>{{ goal?.name ?? "Your goals" }}</strong><p>{{ now }}</p></div>
      </div>
      <div v-if="lastDay > today" class="year">
        <button type="button" class="play" :aria-label="playing ? 'Pause' : 'Play the year'" @click="playing ? pause() : play()">
          <svg v-if="playing" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M5 2v14M13 2v14" /></svg><LifeIcon v-else name="play" :size="20" />
        </button>
        <input :value="share" type="range" min="0" max="1" step="0.004" aria-label="Look ahead in the year" :aria-valuetext="label" :style="{ '--p': share * 100 + '%' }" @input="slide" />
        <output>{{ label }}</output>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useWide } from "~/composables/useWide";
import { goalColor, goalIcon } from "~/utils/goalLooks";
import { makePuppet, type Puppet, type Trousers } from "~/utils/paper/puppet";
import { paperStyles, throwPaper } from "~/utils/paper/paper";
import { drawValley, type Valley } from "~/utils/paper/valley";
import { SLOTS, STEPS, YEAR_END, activeGoals, doneSteps, isOpen, lookAhead, opensText, shareOf, totalDone, type Goal } from "#shared/goals";

const props = defineProps<{ goals: Goal[]; today: string; picked: string; share: number; wear: Trousers }>();
const emit = defineEmits<{ pick: [string]; "update:share": [number] }>();
const wide = useWide(), lastDay = YEAR_END;

const on = computed(() => (props.share > 0 ? lookAhead(props.today, props.share) : undefined));
const chart = computed(() => activeGoals(props.goals));
const goal = computed(() => props.goals.find((g) => g.id === props.picked));
const total = computed(() => totalDone(props.goals, on.value));
const now = computed(() => {
  const g = goal.value;
  if (!g) return "";
  if (!isOpen(g, props.goals, on.value)) return opensText(g, props.goals);
  const step = g.steps[doneSteps(g, on.value)];
  return step ? `Now: ${step.title}` : "Finished";
});
const label = computed(() => (!on.value ? "Today" : on.value === YEAR_END ? "31 Dec" : new Date(on.value + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })));

// ---------- where everything stands ----------
const size = ref({ w: 0, h: 0 });
const places = computed(() => {
  const { w, h } = size.value;
  if (!w) return [];
  return chart.value.map((g) => {
    // 1-4 down the right side, 5-8 down the left.
    const right = g.slot! <= SLOTS / 2, row = (g.slot! - 1) % (SLOTS / 2), done = doneSteps(g, on.value), room = h - (wide.value ? 150 : 140);
    const x = wide.value ? w / 2 + (right ? 1 : -1) * (w * 0.27 + Math.sin(((row + 0.5) / 4) * Math.PI) * w * 0.13) : right ? w - 54 : 54;
    return {
      goal: g, x, y: wide.value ? 78 + (row * (room - 150)) / 3 : 52 + (row * (room - 104)) / 3, done, open: isOpen(g, props.goals, on.value),
      share: (done + (on.value ? shareOf(g, props.goals, props.today, on.value) : 0)) / STEPS,
    };
  });
});

const stage = ref<HTMLElement>(), sky = ref<HTMLCanvasElement>(), sun = ref<HTMLCanvasElement>(), land = ref<HTMLCanvasElement>(), him = ref<HTMLCanvasElement>();
const badge = ref<{ $el: HTMLElement }>();
let puppet: Puppet | null = null, valley: Valley | null = null, box = { x: 0, y: 0, u: 1 };
function layout() {
  const el = stage.value;
  if (!el || !puppet) return;
  const w = el.clientWidth, h = el.clientHeight, density = Math.min(2, window.devicePixelRatio || 1);
  if (!w || (w === size.value.w && h === size.value.h)) return;
  size.value = { w, h };
  const below = wide.value ? 176 : 158;
  valley = drawValley(sky.value!, sun.value!, land.value!, w, h, density, below);
  him.value!.width = Math.round(w * density);
  him.value!.height = Math.round(h * density);
  const u = (wide.value ? Math.min(590, (h - below) * 1.02) : 430) / 400;
  box = { x: w / 2 - 150 * u, y: valley.ground - 374 * u, u };
  puppet.place({ ...box, density });
  moveSun();
}
function moveSun() {
  if (!valley || !sun.value) return;
  const { w, h } = size.value, s = props.share;
  sun.value.style.transform = `translate(${w * (0.16 + 0.68 * s) - valley.sun}px, ${h * (0.24 - 0.13 * Math.sin(Math.PI * s)) - valley.sun}px)`;
}

// ---------- what floats up from him ----------
const floats = ref<{ id: number; icon: string; style: Record<string, string> }[]>([]);
let made = 0;
function float(icon: string, n: number, x: number, y: number, color: string) {
  for (let i = 0; i < n; i++) later(() => {
    floats.value.push({ id: ++made, icon, style: {
      color, left: `${box.x + 3 * x * box.u + Math.random() * 30 - 15}px`, top: `${box.y + 4 * y * box.u}px`,
      "--dx": `${Math.random() * 90 - 45}px`, "--r": `${Math.random() * 50 - 25}deg`,
    } });
  }, i * 330);
}
const timers = new Set<ReturnType<typeof setTimeout>>();
function later(fn: () => void, ms: number) {
  const t = setTimeout(() => { timers.delete(t); fn(); }, ms);
  timers.add(t);
}

// ---------- tapping ----------
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const pop = (el: Element | null | undefined, from: number) =>
  calm() || el?.animate([{ transform: `scale(${from})` }, { transform: `scale(${1 + (1 - from) * 0.35})`, offset: 0.45 }, { transform: `scale(${1 - (1 - from) * 0.12})`, offset: 0.72 }, { transform: "none" }], { duration: 420, easing: "ease-out" });
function tryGoal(g: Goal | undefined = goal.value) {
  if (g) void puppet?.act(g.art, doneSteps(g, on.value));
}
function tap(g: Goal, e: Event) {
  pause();
  emit("pick", g.id);
  pop((e.currentTarget as HTMLElement).querySelector(".face"), 0.8);
  tryGoal(g);
}
/** Bring him into view. Says how long that takes. */
function bringIn(): number {
  if (wide.value && stage.value!.getBoundingClientRect().bottom > window.innerHeight * 0.6) return 0;
  stage.value?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "center" });
  return 450;
}
defineExpose({
  try: () => later(() => tryGoal(), bringIn()),
  admire: () => { bringIn(); void puppet?.admire(); },
  levelUp: () => pop(badge.value?.$el, 1.6),
});

// ---------- looking ahead ----------
const playing = ref(false);
let raf = 0;
function slide(e: Event) {
  pause();
  emit("update:share", Number((e.target as HTMLInputElement).value));
}
function pause() {
  cancelAnimationFrame(raf);
  playing.value = false;
}
function play() {
  let at = props.share >= 1 ? 0 : props.share, last = performance.now(), next = at;
  const order = [1, 6, 3, 2, 5, 7].flatMap((slot) => chart.value.find((g) => g.slot === slot) ?? []);
  const end = chart.value.find((g) => g.art === "flip") ?? chart.value[0];
  playing.value = true;
  let n = 0;
  const step = (t: number) => {
    at = Math.min(1, at + (t - last) / 15_000);
    last = t;
    emit("update:share", at);
    if (at >= next && at < 0.92 && order.length) {
      const g = order[n++ % order.length]!;
      emit("pick", g.id);
      void puppet?.act(g.art, doneSteps(g, lookAhead(props.today, at)));
      next = at + 1 / 6;
    }
    if (at < 1) { raf = requestAnimationFrame(step); return; }
    pause();
    if (end) { emit("pick", end.id); void puppet?.act(end.art, STEPS); }
    const r = stage.value!.getBoundingClientRect();
    throwPaper(r.left + r.width / 2, r.top + r.height * 0.45, 130);
  };
  raf = requestAnimationFrame(step);
}

// ---------- life cycle ----------
watch(() => props.share, moveSun);
watch([total, () => chart.value.length], () => puppet?.build(total.value / Math.max(1, chart.value.length * STEPS)));
watch(() => props.wear, (w) => puppet?.dress(w));
let sizes: ResizeObserver | null = null, seen: IntersectionObserver | null = null, wait: ReturnType<typeof setTimeout> | undefined;
const onMouse = (e: PointerEvent) => {
  if (e.pointerType === "touch") return;
  const r = stage.value!.getBoundingClientRect();
  puppet?.watch((e.clientX - r.left - r.width / 2) / (300 * box.u), (e.clientY - r.top - box.y - 120 * box.u) / (400 * box.u));
};
let inView = true;
const onHide = () => puppet?.show(inView && !document.hidden);
onMounted(async () => {
  paperStyles();
  puppet = makePuppet(him.value!, { float });
  puppet.dress(props.wear);
  puppet.build(total.value / Math.max(1, chart.value.length * STEPS));
  await nextTick();
  layout();
  puppet.show(true);
  sizes = new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(layout, 120); });
  sizes.observe(stage.value!);
  seen = new IntersectionObserver(([e]) => { inView = !!e?.isIntersecting; onHide(); });
  seen.observe(stage.value!);
  stage.value!.addEventListener("pointermove", onMouse);
  document.addEventListener("visibilitychange", onHide);
});
onBeforeUnmount(() => {
  pause();
  clearTimeout(wait);
  timers.forEach(clearTimeout);
  sizes?.disconnect();
  seen?.disconnect();
  document.removeEventListener("visibilitychange", onHide);
  puppet?.stop();
});
</script>

<style scoped>
.stage { position: relative; height: 604px; border-radius: var(--lf-r); overflow: hidden; background: #f3d3a4; isolation: isolate; }
canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }
.him { z-index: 2; }
.goal { position: absolute; z-index: 1; width: 100px; margin: -34px 0 0 -50px; padding: 0; border: 0; background: none; text-align: center; cursor: pointer; }
.face { position: relative; display: block; width: 60px; height: 60px; margin: 0 auto 4px; color: #fff; }
.locked .face { color: #7b7264; }
/* Sized by hand: Safari doesn't stretch an svg with `inset`. */
.face > svg { position: absolute; left: -5px; top: -5px; width: calc(100% + 10px); height: calc(100% + 10px); z-index: 1; transform: rotate(-90deg); }
.face circle { fill: none; stroke: rgba(255, 253, 248, 0.75); stroke-width: 4; stroke-linecap: round; }
.face .fill { stroke: var(--c); transition: stroke-dasharray 0.4s; }
.tag { display: inline-block; padding: 1px 7px 2px; background: #fffdf8; color: var(--lf-ink); font-size: 12.5px; line-height: 17px; font-weight: 600; white-space: nowrap; box-shadow: 1px 2px 2px rgba(45, 30, 60, 0.3); }
.on .tag { background: var(--lf-ink); color: #fff; }
.goal:focus-visible { outline: 3px solid var(--lf-ink); outline-offset: 2px; border-radius: 12px; }

.dock { position: absolute; z-index: 3; left: 12px; right: 12px; bottom: 12px; padding: 12px 14px 10px 12px; border-radius: 20px; background: rgba(255, 253, 248, 0.82); -webkit-backdrop-filter: blur(18px) saturate(1.5); backdrop-filter: blur(18px) saturate(1.5); }
.who { display: flex; align-items: center; gap: 12px; color: var(--lf-ink); }
.who > div { flex: 1; min-width: 0; }
.level { color: #fff; font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums; }
.who strong { display: block; font-weight: 600; }
.who p { margin: 0; font-size: 14px; line-height: 18px; color: var(--lf-sec); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.year { display: flex; align-items: center; gap: 12px; margin-top: 8px; }
.play { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 22px; background: var(--lf-tint); color: #fff; cursor: pointer; }
.play path { stroke: currentColor; stroke-width: 4; stroke-linecap: round; }
.play:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; }
input { flex: 1; min-width: 0; -webkit-appearance: none; appearance: none; height: 44px; margin: 0; background: none; touch-action: none; cursor: pointer; }
input::-webkit-slider-runnable-track { height: 8px; border-radius: 4px; background: linear-gradient(90deg, var(--lf-tint) var(--p), rgba(29, 42, 36, 0.2) var(--p)); }
input::-moz-range-track { height: 8px; border-radius: 4px; background: rgba(29, 42, 36, 0.2); }
input::-moz-range-progress { height: 8px; border-radius: 4px; background: var(--lf-tint); }
input::-webkit-slider-thumb { -webkit-appearance: none; width: 28px; height: 28px; margin-top: -10px; border-radius: 14px; background: #fff; box-shadow: 0 1px 6px rgba(0, 0, 0, 0.35); }
input::-moz-range-thumb { width: 28px; height: 28px; border: 0; border-radius: 14px; background: #fff; box-shadow: 0 1px 6px rgba(0, 0, 0, 0.35); }
input:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: -4px; border-radius: 16px; }
output { flex: none; width: 58px; text-align: right; font-size: 15px; font-weight: 600; }

.float { position: absolute; z-index: 3; pointer-events: none; filter: drop-shadow(1px 2px 1px rgba(45, 30, 60, 0.4)); animation: float 1.9s steps(16) forwards; }
@keyframes float {
  0% { opacity: 0; transform: scale(0.4); }
  15% { opacity: 1; transform: translate(calc(var(--dx) * 0.3), -24px) scale(1); }
  80% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--dx), -130px) rotate(var(--r)) scale(0.9); }
}
@media (min-width: 900px) {
  .stage { height: 100%; min-height: 720px; }
  .goal { width: 130px; margin: -42px 0 0 -65px; }
  .face { width: 74px; height: 74px; margin-bottom: 6px; }
  .tag { font-size: 15px; line-height: 20px; }
  .dock { left: 50%; right: auto; bottom: 20px; width: min(560px, 100% - 40px); transform: translateX(-50%); }
}
</style>
<style>
.stage .sun { width: auto; height: auto; } /* sized by utils/paper/valley.ts */
</style>
