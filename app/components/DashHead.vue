<!-- components/DashHead.vue — a dashboard card's title, which opens its full page, and a short note on the right. -->
<template>
  <div class="dh">
    <h2>
      <NuxtLink :to="to ?? { path: '/admin/life', query: { tab } }">{{ title }}<svg width="7" height="12" viewBox="0 0 8 14" aria-hidden="true"><path d="M1.200 1.200L6.800 7l-5.600 5.800" /></svg></NuxtLink>
    </h2>
    <span v-if="side">{{ side }}</span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; tab?: string; to?: string; side?: string }>();
</script>

<style scoped>
.dh { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 16px; font-size: 15px; line-height: 20px; color: var(--lf-sec); }
h2 { margin: 0; font-size: 17px; line-height: 22px; font-weight: 600; }
a { display: inline-flex; align-items: center; gap: 8px; color: var(--lf-ink); }
a:hover { color: var(--lf-tint); }
path { fill: none; stroke: var(--lf-ring); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
a:hover path { stroke: var(--lf-tint); }
a:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 4px; border-radius: 6px; }
</style>
