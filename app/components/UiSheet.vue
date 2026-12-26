<!-- components/UiSheet.vue — a sheet over the page: up from the bottom on a phone,
     a centred dialog on a wide screen. The backdrop, Escape and the X all close it.
     The body scrolls and the footer stays in view, also above the iPhone keyboard.
     The field to focus on open is the one marked data-autofocus. -->
<template>
  <Teleport to="body">
    <Transition name="uis">
      <div v-if="open" ref="root" class="uis" :class="{ kb: keyboard, wide }" :style="frame">
        <div class="uis-dim" @click="emit('close')" />
        <div ref="panel" class="uis-panel" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
          <div class="uis-grab" aria-hidden="true" />
          <header class="uis-head">
            <h2 :id="titleId">{{ title }}</h2>
            <button type="button" class="uis-x" aria-label="Close" @click="emit('close')"><UiIcon name="x" :size="20" /></button>
          </header>
          <div ref="body" class="uis-body"><slot /></div>
          <footer v-if="$slots.footer" class="uis-foot"><slot name="footer" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";

const props = defineProps<{ open: boolean; title: string; /** Room for big pictures on a computer. */ wide?: boolean }>();
const emit = defineEmits<{ close: [] }>();

const titleId = useId();
const root = ref<HTMLElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const body = ref<HTMLElement | null>(null);

// ---------- the part of the screen the keyboard leaves free ----------
const frame = ref<Record<string, string>>({});
const keyboard = ref(false);
function fit() {
  const v = window.visualViewport;
  if (!v || v.scale > 1.01) return; // zoomed in by hand: leave the sheet where it is
  const covered = window.innerHeight - v.height;
  keyboard.value = covered > 100;
  frame.value = keyboard.value ? { top: `${v.offsetTop}px`, height: `${v.height}px`, bottom: "auto" } : {};
}

// ---------- focus ----------
let before: HTMLElement | null = null;
const FOCUSABLE = "button, input, select, textarea, a[href], [tabindex]:not([tabindex='-1'])";
const focusables = () =>
  [...(panel.value?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => !el.matches(":disabled") && el.tabIndex >= 0 && el.getClientRects().length > 0);
const isTop = () => {
  const all = document.querySelectorAll(".uis, .ws-back");
  return all[all.length - 1] === root.value;
};
function onKey(e: KeyboardEvent) {
  if (e.isComposing || !isTop()) return;
  if (e.key === "Escape") {
    e.preventDefault();
    emit("close");
  } else if (e.key === "Tab") {
    const els = focusables();
    const first = els[0], last = els[els.length - 1];
    const at = document.activeElement as HTMLElement | null;
    if (!first || !last) return e.preventDefault();
    const outside = !panel.value?.contains(at) || at === panel.value;
    if (e.shiftKey ? at === first || outside : at === last || outside) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }
}

// ---------- hold the page behind still ----------
// overflow: hidden does it on a computer. iOS can still drag the page from parts of the
// sheet that don't scroll, so those touches are stopped.
function onTouch(e: TouchEvent) {
  if (e.touches.length > 1) return;
  const b = body.value;
  if (!(b && b.contains(e.target as Node) && b.scrollHeight > b.clientHeight)) e.preventDefault();
}
let locked = false;
let pageY = 0;
function lock() {
  if (locked) return;
  locked = true;
  pageY = window.scrollY;
  const html = document.documentElement;
  const n = Number(html.dataset.sheets || 0); // shared with WorkoutSheet, sheets can stack
  const bar = window.innerWidth - html.clientWidth;
  if (!n && bar > 0) document.body.style.paddingRight = `${bar}px`;
  html.dataset.sheets = String(n + 1);
  html.style.overflow = "hidden";
}
function unlock() {
  if (!locked) return;
  locked = false;
  const html = document.documentElement;
  const n = Math.max(0, Number(html.dataset.sheets || 1) - 1);
  html.dataset.sheets = String(n);
  if (n) return;
  html.style.overflow = "";
  document.body.style.paddingRight = "";
  if (Math.abs(window.scrollY - pageY) > 1) window.scrollTo({ top: pageY, behavior: "instant" });
}

/**
 * The second tap of a double tap comes when the sheet is already gone, and would press whatever
 * was behind it (Save sits right over the bottom bar). Ignore taps for a moment after closing.
 */
function ignoreTaps() {
  const eat = (e: MouseEvent) => {
    if (!e.detail) return; // from the keyboard or a script
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener("click", eat, true);
  setTimeout(() => window.removeEventListener("click", eat, true), 350);
}

async function start() {
  before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  lock();
  window.addEventListener("keydown", onKey);
  window.visualViewport?.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("scroll", fit);
  fit();
  // Straight after the tap, or iOS won't bring up the keyboard.
  await nextTick();
  root.value?.addEventListener("touchmove", onTouch, { passive: false });
  (panel.value?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.value)?.focus({ preventScroll: true });
}
let running = false;
function stop() {
  if (!running) return;
  running = false;
  ignoreTaps();
  window.removeEventListener("keydown", onKey);
  window.visualViewport?.removeEventListener("resize", fit);
  window.visualViewport?.removeEventListener("scroll", fit);
  unlock();
  // Not back into a text field, such as the search box: that brings up the iPhone keyboard.
  const typing = before?.matches("textarea, [contenteditable], input:not([type=button], [type=submit], [type=checkbox], [type=radio])");
  if (before?.isConnected && !typing) before.focus({ preventScroll: true });
  else (document.activeElement as HTMLElement | null)?.blur?.();
  before = null;
}
function sync(open: boolean) {
  if (open && !running) {
    running = true;
    void start();
  } else if (!open) stop();
}
onMounted(() => sync(props.open));
watch(() => props.open, sync);
onBeforeUnmount(stop);
</script>

<style>
/* Not scoped to a parent: the sheet sits in <body>, outside AdminShell, so it sets its own font. */
.uis { position: fixed; inset: 0; z-index: 60; display: flex; align-items: flex-end; justify-content: center; color: var(--lf-ink);
  font-family: -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Helvetica, Arial, sans-serif; }
.uis-dim { position: fixed; inset: 0; background: rgba(17, 17, 17, 0.38); -webkit-tap-highlight-color: transparent; }
.uis-panel { position: relative; width: 100%; max-height: min(92dvh, 100% - 8px); display: flex; flex-direction: column; box-sizing: border-box;
  background: #fff; border-radius: 20px 20px 0 0; outline: none; overflow: hidden; }
.uis-grab { flex: none; width: 36px; height: 4px; border-radius: 2px; background: var(--lf-track); margin: 8px auto 0; }
.uis-head { flex: none; display: flex; align-items: center; gap: 12px; padding: 4px 10px 4px 20px; }
.uis-head h2 { flex: 1; min-width: 0; margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -0.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.uis-x { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border: 0; border-radius: 50%;
  background: none; color: var(--lf-sec); cursor: pointer; }
.uis-x:hover { background: var(--lf-bg); color: var(--lf-ink); }
.uis-x:focus-visible { outline-offset: -3px; }
.uis-body { flex: 1 1 auto; min-height: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; padding: 6px 20px 20px; }
.uis-body:last-child { padding-bottom: calc(env(safe-area-inset-bottom) + 24px); }
.uis-foot { flex: none; padding: 12px 20px calc(env(safe-area-inset-bottom) + 14px); background: #fff; border-top: 1px solid var(--lf-line); }
.uis.kb .uis-foot { padding-bottom: 12px; }
.uis.kb .uis-body:last-child { padding-bottom: 20px; }

@media (min-width: 700px) {
  .uis { align-items: center; }
  .uis-panel { width: 440px; max-height: min(86dvh, 100% - 32px); border-radius: 18px; }
  .uis.wide .uis-panel { width: min(1240px, 100% - 48px); max-height: calc(100dvh - 48px); }
  .uis-grab { display: none; }
  .uis-head { padding: 10px 10px 4px 20px; }
}

.uis-enter-active, .uis-leave-active { transition: opacity 0.2s ease-out; }
.uis-enter-active .uis-panel, .uis-leave-active .uis-panel { transition: transform 0.2s ease-out; }
.uis-enter-from, .uis-leave-to { opacity: 0; }
.uis-enter-from .uis-panel, .uis-leave-to .uis-panel { transform: translateY(32px); }
.uis-leave-active { pointer-events: none; }
@media (prefers-reduced-motion: reduce) {
  .uis-enter-active, .uis-leave-active, .uis-enter-active .uis-panel, .uis-leave-active .uis-panel { transition: none; }
}
</style>
