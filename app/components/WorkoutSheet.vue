<!-- components/WorkoutSheet.vue — a sheet over the page: slides up from the bottom on a
     phone, a centred panel on a wide screen. Esc or the backdrop closes it.
     full: takes the whole screen on a phone (the exercise picker, the workout). -->
<template>
  <Teleport to="body">
    <div ref="root" class="ws-back" :class="{ full }" @click.self="emit('close')">
      <div class="ws" role="dialog" aria-modal="true" :aria-label="title" :class="{ full }">
        <header class="ws-head">
          <button v-if="back" type="button" class="ws-x" aria-label="Back" @click="emit('back')"><UiIcon name="chevron-left" :size="20" /></button>
          <h2 class="ws-title">{{ title }}</h2>
          <slot name="head" />
          <button type="button" class="ws-x" aria-label="Close" @click="emit('close')"><UiIcon name="x" :size="20" /></button>
        </header>
        <div class="ws-body"><slot /></div>
        <footer v-if="$slots.foot" class="ws-foot"><slot name="foot" /></footer>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

defineProps<{ title: string; full?: boolean; back?: boolean }>();
const emit = defineEmits<{ close: []; back: [] }>();

const root = ref<HTMLElement | null>(null);
// Esc closes only the sheet on top.
function onKey(e: KeyboardEvent) {
  if (e.key !== "Escape") return;
  const all = document.querySelectorAll(".ws-back");
  if (all[all.length - 1] === root.value) emit("close");
}
// Sheets can stack (picker → exercise), so count them before unlocking the page.
let locked = false;
onMounted(() => {
  window.addEventListener("keydown", onKey);
  const html = document.documentElement;
  html.dataset.sheets = String(Number(html.dataset.sheets || 0) + 1);
  html.style.overflow = "hidden";
  locked = true;
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  if (!locked) return;
  const html = document.documentElement;
  const n = Math.max(0, Number(html.dataset.sheets || 1) - 1);
  html.dataset.sheets = String(n);
  if (!n) html.style.overflow = "";
});
</script>

<style>
.ws-back { position: fixed; inset: 0; z-index: 60; background: rgba(17, 17, 17, 0.38); display: flex; align-items: flex-end; justify-content: center; }
.ws { background: var(--lf-bg); width: 100%; max-height: 92dvh; border-radius: 18px 18px 0 0; display: flex; flex-direction: column;
  box-shadow: 0 -8px 40px rgba(0, 0, 0, 0.12); animation: ws-up 0.22s ease-out; }
.ws.full { height: 100dvh; max-height: 100dvh; border-radius: 0; }
@keyframes ws-up { from { transform: translateY(24px); opacity: 0.6; } }
.ws-head { display: flex; align-items: center; gap: 8px; padding: 12px 12px 8px 18px; padding-top: max(12px, env(safe-area-inset-top)); }
.ws-title { flex: 1; min-width: 0; margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -0.01em; color: var(--lf-ink);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ws-x { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%;
  border: 0; background: var(--lf-bg); color: var(--lf-ink); cursor: pointer; flex: none; }
.ws-body { flex: 1; overflow-y: auto; padding: 6px 18px 18px; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
.ws-foot { padding: 12px 18px; padding-bottom: max(12px, env(safe-area-inset-bottom)); border-top: 1px solid var(--lf-line); background: var(--lf-bg); }
@media (min-width: 760px) {
  .ws-back { align-items: center; padding: 24px; }
  .ws { max-width: 560px; border-radius: 18px; max-height: 88vh; }
  .ws.full { max-width: 720px; height: 88vh; max-height: 88vh; border-radius: 18px; }
}
</style>
