<!-- components/LifeTabs.vue — the Life app's tab bar on a phone: floats 21px off the edges, 64px tall. -->
<template>
  <nav class="tabs" aria-label="Life">
    <NuxtLink v-for="t in TABS" :key="t.key" :to="{ path: '/admin/life', query: t.query }" :class="{ on: t.key === active }"
      :aria-current="t.key === active ? 'page' : undefined">
      <LifeIcon :name="t.icon" :size="26" />{{ t.label }}
    </NuxtLink>
  </nav>
</template>

<script setup lang="ts">
defineProps<{ active: string }>();
const TABS = [
  { key: "today", label: "Today", icon: "today", query: {} },
  { key: "spending", label: "Money", icon: "wallet", query: { tab: "spending" } },
  { key: "body", label: "Body", icon: "barbell", query: { tab: "body" } },
  { key: "goals", label: "Goals", icon: "flag", query: { tab: "goals" } },
];
</script>

<style scoped>
.tabs { position: fixed; z-index: 20; left: 21px; right: 21px; bottom: 21px; height: 64px; box-sizing: border-box; padding: 4px; max-width: 440px; margin: 0 auto;
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid rgba(0, 0, 0, 0.06); border-radius: 32px;
  background: rgba(255, 255, 255, 0.86); -webkit-backdrop-filter: blur(24px) saturate(1.6); backdrop-filter: blur(24px) saturate(1.6); box-shadow: 0 8px 28px rgba(0, 0, 0, 0.12); }
a, a:hover { color: #1a1a1a; }
a { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; border-radius: 28px; font-size: 11px; line-height: 13px; font-weight: 500;
  -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none; }
.on, .on:hover { background: var(--lf-soft); color: var(--lf-tint); font-weight: 600; }
a:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: -2px; }
@media (min-width: 900px) { .tabs { display: none; } }
</style>
