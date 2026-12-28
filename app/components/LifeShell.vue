<!-- components/LifeShell.vue — the frame of the Life app, the closet and the skill sheet: the page head, no accidental zoom, and on a
     wide screen one title row with the way back and the menu. The phone's header and tab bar come in through the slots. -->
<template>
  <div class="ls">
    <slot name="phone-top" />
    <header class="top">
      <NuxtLink v-if="back" :to="back" class="back" aria-label="Back to the dashboard">
        <svg width="11" height="18" viewBox="0 0 11 18" aria-hidden="true"><path d="M9.5 1.5L2 9l7.500 7.500" /></svg>
      </NuxtLink>
      <div class="titles"><h1>{{ title }}</h1><p v-if="sub">{{ sub }}</p></div>
      <slot name="actions" />
      <button type="button" class="app" @click="menu = true">
        <svg v-if="app === 'life'" width="28" height="28" viewBox="0 0 100 100" aria-hidden="true">
          <path d="M50 14C74 14 90 32 90 56C90 78 76 88 50 88C24 88 10 78 10 56C10 32 26 14 50 14Z" fill="currentColor" />
          <path d="M27 53q7-9 14 0M59 53q7-9 14 0M41 66q9 9 18 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <LifeIcon v-else :name="app === 'closet' ? 'shirt' : 'grid'" :size="22" />
        {{ { life: "Life", closet: "Closet", skills: "Skills" }[app] }}
        <svg width="10" height="16" viewBox="0 0 10 16" class="updown" aria-hidden="true"><path d="M2 6l3-3 3 3M2 10l3 3 3-3" /></svg>
      </button>
    </header>
    <main><slot /></main>
    <slot name="phone-bottom" />
    <LifeMenu :open="menu" :app="app" @close="menu = false" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import "~/assets/css/life.css";
import { useSendOutbox } from "~/composables/useSignOut";
import type { LifeApp } from "~/utils/lifeIcons";

defineProps<{ app: LifeApp; title: string; sub?: string; back?: string }>();
const menu = ref(false);
defineExpose({ openMenu: () => { menu.value = true; } });

useHead({
  htmlAttrs: { class: "life-app" },
  meta: [
    { name: "robots", content: "noindex, nofollow" },
    { name: "theme-color", content: "#f4f6f3" },
    { name: "apple-mobile-web-app-capable", content: "yes" },
    { name: "mobile-web-app-capable", content: "yes" },
    { name: "apple-mobile-web-app-title", content: "Life" },
    { name: "apple-mobile-web-app-status-bar-style", content: "default" },
    { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no" },
  ],
  link: [{ rel: "manifest", href: "/life.webmanifest" }, { rel: "apple-touch-icon", href: "/life-buddy-180.png" }],
});

// Safari can zoom with a pinch even when the page asks it not to.
const noZoom = (e: Event) => e.preventDefault();
const GESTURES = ["gesturestart", "gesturechange", "gestureend"];
const { $lifeStore } = useNuxtApp();
const sendOutbox = useSendOutbox();
onMounted(async () => {
  for (const g of GESTURES) document.addEventListener(g, noZoom, { passive: false });
  // Entries left from last time (closed too soon, signed out by itself) go out from any page.
  await $lifeStore.outbox.open();
  if ($lifeStore.outbox.list.value.length) void sendOutbox().catch(() => {});
});
onBeforeUnmount(() => { for (const g of GESTURES) document.removeEventListener(g, noZoom); });
</script>

<style scoped>
.ls { min-height: 100vh; background: var(--lf-bg); color: var(--lf-ink); font-family: -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Helvetica, Arial, sans-serif; }
.top { display: none; }
main { box-sizing: border-box; padding: 16px 16px 130px; } /* the tab bar: 21px off the bottom, 64px tall */
@media (min-width: 900px) {
  .top, main { max-width: 1360px; margin: 0 auto; box-sizing: border-box; padding-left: 40px; padding-right: 40px; }
  .top { display: flex; align-items: center; gap: 16px; min-height: 96px; }
  main { padding-top: 0; padding-bottom: 56px; }
}
.titles { flex: 1; min-width: 0; }
h1 { margin: 0; font-size: 28px; line-height: 34px; font-weight: 700; }
p { margin: 0; font-size: 15px; line-height: 20px; color: var(--lf-sec); }
.back, .app { display: flex; align-items: center; height: 48px; border: 0; border-radius: 24px; background: var(--lf-card); color: var(--lf-ink); font: inherit; font-weight: 600; cursor: pointer; }
.back { justify-content: center; width: 48px; }
.back:hover { color: var(--lf-tint); }
.back path, .updown path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
.app { gap: 10px; padding: 0 18px 0 12px; font-size: 15px; }
.app > svg:first-child { color: var(--lf-tint); }
.app .updown { color: var(--lf-sec); }
.updown path { stroke-width: 1.8; }
.back:focus-visible, .app:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; }
</style>
