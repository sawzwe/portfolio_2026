<!-- components/SkillSlider.vue — before and after on top of each other, with a line to drag between them. Arrow keys work too. -->
<template>
  <div ref="box" class="sl" @pointerdown="start" @pointermove="move" @pointerup="held = false" @pointercancel="held = false">
    <SkillMedia class="after" :picture="after" :video="video" :alt="`${name}, after`" />
    <div class="before" :style="{ clipPath: `inset(0 ${100 - at}% 0 0)` }"><SkillMedia :picture="before" :alt="`${name}, before`" /></div>
    <span class="tag l" :class="{ off: at < 14 }">Before</span><span class="tag r" :class="{ off: at > 86 }">After</span>
    <div class="line" :style="{ left: at + '%' }">
      <input v-model.number="at" type="range" min="0" max="100" aria-label="How much of the before to show" />
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="21" /><path d="M17 15l-7 7 7 7M27 15l7 7-7 7" /></svg>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";

defineProps<{ name: string; before: string; after?: string | null; video?: string | null }>();
const box = ref<HTMLElement | null>(null);
const at = ref(50), held = ref(false);
function to(e: PointerEvent) {
  const r = box.value!.getBoundingClientRect();
  at.value = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
}
function start(e: PointerEvent) {
  if ((e.target as HTMLElement).closest(".go")) return;
  held.value = true;
  box.value!.setPointerCapture(e.pointerId);
  to(e);
}
const move = (e: PointerEvent) => { if (held.value) to(e); };
</script>

<style scoped>
.sl { position: relative; cursor: ew-resize; user-select: none; -webkit-user-select: none; touch-action: pan-y; border-radius: 18px; overflow: hidden; --sm-r: 0; }
.before { position: absolute; inset: 0; pointer-events: none; }
.line { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: #fff; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.12); pointer-events: none; }
.line svg { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); }
circle { fill: #fff; stroke: rgba(0, 0, 0, 0.12); }
path { fill: none; stroke: var(--lf-tint); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
input { position: absolute; top: 50%; left: -21px; width: 44px; height: 44px; margin: -22px 0 0; opacity: 0; }
input:focus-visible + svg circle { stroke: var(--lf-tint); stroke-width: 3; }
.tag { position: absolute; bottom: 14px; padding: 6px 12px; border-radius: 16px; background: rgba(16, 21, 18, 0.72); color: #fff; font-size: 13px; line-height: 18px; font-weight: 600; pointer-events: none; transition: opacity 0.15s; }
.tag.off { opacity: 0; }
.l { left: 14px; } .r { right: 14px; }
</style>
