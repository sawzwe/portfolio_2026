<!-- components/PointsPill.vue — the points he can spend. Opens his wants. -->
<template>
  <NuxtLink v-if="data" :to="{ path: '/admin/life', query: { tab: 'wants' } }" class="points" :aria-label="`${text} points, open your wants`"><LifeIcon name="gift" :size="20" />{{ text }}</NuxtLink>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useToday } from "~/composables/useToday";

const { data, toSpend } = useToday(() => {}); // the page itself says when loading fails
const text = computed(() => Math.max(0, toSpend.value).toLocaleString("en-US"));
</script>

<style scoped>
.points { flex: none; display: flex; align-items: center; gap: 6px; height: 44px; padding: 0 16px 0 12px; border-radius: 22px; background: var(--lf-card); color: var(--lf-ink); font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
.points:hover { color: var(--lf-ink); }
.points :deep(svg) { color: var(--lf-tint); }
.points:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; }
@media (min-width: 900px) { .points { height: 48px; border-radius: 24px; } }
</style>
