<!-- components/BackButton.vue — the round back button at the left of the top bar (SiteNav). -->
<template>
  <NuxtLink
    v-if="target"
    :to="target"
    aria-label="Back"
    class="back flex items-center justify-center rounded-full transition-transform duration-200 hover:scale-110"
  >
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
  </NuxtLink>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

// Home has no back button. Project detail returns to the list, everything
// else returns home.
const target = computed<string | null>(() => {
  if (route.path === "/") return null;
  if (route.path.startsWith("/projects/")) return "/projects";
  return "/";
});
</script>

<style scoped>
.back {
  width: 44px;
  height: 44px;
  flex: none;
  background: #111;
  color: #fff;
}
@media (max-width: 760px) {
  .back {
    width: 40px;
    height: 40px;
  }
}
</style>
