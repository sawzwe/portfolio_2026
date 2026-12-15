<!--
  Copyright line. The copyright itself is the (hidden) entry point to the admin panel:
  clicking it goes to /admin. On the home page it stays fixed at the bottom left (the hero
  is laid out around it); on every other page it sits at the end of the page so it never
  covers content.
-->
<template>
  <div class="site-footer" :class="{ fixed: isHome }">
    <NuxtLink to="/admin" aria-label="© Sawzwe" class="copy">© {{ year }} Sawzwe</NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const isHome = computed(() => route.path === "/");
const year = new Date().getFullYear();
</script>

<style scoped>
.site-footer {
  padding: 0 44px 32px;
}
.site-footer.fixed {
  position: fixed;
  bottom: 30px;
  left: 44px;
  z-index: 40;
  padding: 0;
}
.copy {
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #b3b3af;
  transition: color 0.2s;
}
.copy:hover {
  color: #111;
}
@media (max-width: 760px) {
  .site-footer {
    padding: 0 20px 28px;
  }
}
</style>
