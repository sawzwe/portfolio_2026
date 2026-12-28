<!-- components/PaperDot.vue — a round piece of cut paper with something on it. The shapes come from utils/paper/paper.ts. -->
<template><span class="dot" :style="{ width: size + 'px', height: size + 'px', '--dot': color, '--cut': `var(--paper-${(cut % 4) + 1}, circle(49%))` }"><slot /></span></template>

<script setup lang="ts">
withDefaults(defineProps<{ size: number; color?: string; cut?: number }>(), { color: "#fff", cut: 0 });
</script>

<style scoped>
.dot { position: relative; flex: none; display: flex; align-items: center; justify-content: center; filter: drop-shadow(1.5px 3px 2px rgba(45, 30, 60, 0.42)); }
.dot::before, .dot::after { content: ""; position: absolute; inset: 0; background: var(--dot-edge, #fffdf8); clip-path: var(--cut); }
.dot::after { inset: 3px; background: var(--paper-grain, none), var(--dot); background-blend-mode: multiply; }
.dot > :slotted(*) { position: relative; z-index: 1; }
</style>
