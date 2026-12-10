<!-- components/UiIcon.vue — draws one icon from app/utils/icons.ts (Lucide, ISC). -->
<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" :stroke-width="stroke"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="ui-icon" v-html="ICONS[name] ?? ICONS['circle-ellipsis']" />
</template>

<script setup lang="ts">
import { ICONS } from "~/utils/icons";

withDefaults(defineProps<{ name: string; size?: number | string; stroke?: number | string }>(), { size: 20, stroke: 1.8 });
</script>

<style scoped>
.ui-icon { flex: none; display: block; }
</style>
