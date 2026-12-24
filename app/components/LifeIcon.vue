<!-- components/LifeIcon.vue — draws one filled icon from app/utils/lifeIcons.ts (Ionicons, MIT). -->
<template>
  <svg :width="size" :height="size" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true" class="life-icon" v-html="LIFE_ICONS[name]" />
</template>

<script setup lang="ts">
import { LIFE_ICONS } from "~/utils/lifeIcons";

withDefaults(defineProps<{ name: string; size?: number }>(), { size: 24 });
</script>

<style scoped>
.life-icon { flex: none; display: block; }
</style>
