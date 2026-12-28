<!-- components/GoalBadge.vue — a paper badge. Small it's one picture; `big` has every sheet on its own, to tilt with a finger or the mouse.
     `fresh` lays the newest sheet down with a bit of paper thrown in. -->
<template>
  <div v-if="big" ref="box" class="big" @pointermove="move"><!-- the sheets go in here --></div>
  <canvas v-else ref="small" role="img" :aria-label="`${goal.name} badge, ${done} of 5 layers`" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { badgeSheets, drawBadge } from "~/utils/paper/badges";
import { throwPaper } from "~/utils/paper/paper";
import type { Goal } from "#shared/goals";

const props = defineProps<{ goal: Goal; done: number; big?: boolean; fresh?: boolean }>();
const small = ref<HTMLCanvasElement>(), box = ref<HTMLElement>();
const density = () => Math.min(2, window.devicePixelRatio || 1);
const paint = () => { if (small.value) drawBadge(small.value, props.goal, props.done, Math.round(180 * density())); };

let raf = 0, timer: ReturnType<typeof setTimeout> | undefined, mx = 0, my = 0, moved = -9999, x = 0, y = 0;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function move(e: PointerEvent) {
  const r = box.value!.getBoundingClientRect();
  mx = (e.clientX - r.left) / r.width - 0.5;
  my = (e.clientY - r.top) / r.height - 0.5;
  moved = performance.now();
}
function tilt(t: number) {
  const el = box.value;
  if (!el) return;
  if (t - moved > 1500 && !calm()) { mx = Math.sin(t / 900) * 0.3; my = Math.cos(t / 1300) * 0.2; }
  x += (mx - x) * 0.12;
  y += (my - y) * 0.12;
  el.style.transform = `perspective(700px) rotateY(${x * 26}deg) rotateX(${-y * 26}deg)`;
  [...el.children].forEach((c, i) => { (c as HTMLElement).style.translate = `${-x * i * 7}px ${-y * i * 7}px`; });
  raf = requestAnimationFrame(tilt);
}
onMounted(() => {
  if (!props.big) return paint();
  const sheets = badgeSheets(props.goal, props.done, Math.round(box.value!.clientWidth * density()));
  box.value!.append(...sheets);
  raf = requestAnimationFrame(tilt);
  const top = sheets.at(-1)!;
  if (!props.fresh || !props.done) return;
  top.style.opacity = "0";
  timer = setTimeout(() => {
    top.style.opacity = "1";
    if (!calm()) top.animate([{ transform: "scale(1.9) rotate(-14deg)", opacity: 0 }, { transform: "scale(0.96) rotate(1.5deg)", opacity: 1, offset: 0.6 }, { transform: "scale(1.02)", offset: 0.8 }, { transform: "none" }], { duration: 520, easing: "ease-out" });
    const r = box.value!.getBoundingClientRect();
    throwPaper(r.left + r.width / 2, r.top + r.height / 2);
  }, 380);
});
watch(() => [props.done, props.goal.name, props.goal.grp, props.goal.steps[4]!.short], paint);
onBeforeUnmount(() => { cancelAnimationFrame(raf); clearTimeout(timer); });
</script>

<style scoped>
canvas { display: block; width: 100%; aspect-ratio: 1; }
.big { position: relative; width: min(300px, 76vw); aspect-ratio: 1; margin: 4px auto 18px; touch-action: none; }
.big :deep(canvas) { position: absolute; inset: 0; width: 100%; height: 100%; }
</style>
