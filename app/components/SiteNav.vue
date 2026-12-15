<!-- components/SiteNav.vue
     The top bar on every public page: back button on the left, the four links on the
     right. Clear at the very top of a page; once you scroll it gets the page colour and a
     hairline, slides away while you scroll down and comes back as soon as you scroll up.
     Phones: the links move into a full-screen menu. -->
<template>
  <header
    class="site-bar"
    :class="{ scrolled, hidden: hidden && !menuOpen, open: menuOpen }"
  >
    <div class="bar-inner">
      <BackButton />
      <nav class="links" aria-label="Primary">
        <NuxtLink
          v-for="item in items"
          :key="item.to"
          :to="item.to"
          class="link"
          :class="{ active: isActive(item) }"
          :aria-current="isActive(item) ? 'page' : undefined"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
      <button
        type="button"
        class="menu-btn"
        :aria-expanded="menuOpen"
        aria-controls="site-menu"
        @click="menuOpen = !menuOpen"
      >
        {{ menuOpen ? "Close" : "Menu" }}
      </button>
    </div>
  </header>

  <Transition name="menu">
    <div v-if="menuOpen" id="site-menu" class="menu" role="dialog" aria-modal="true" aria-label="Menu">
      <nav aria-label="Primary">
        <NuxtLink
          v-for="(item, i) in items"
          :key="item.to"
          :to="item.to"
          class="menu-link"
          :class="{ active: isActive(item) }"
          :style="{ transitionDelay: `${60 + i * 40}ms` }"
          @click="menuOpen = false"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

const items = [
  { label: "Home", to: "/" },
  { label: "Projects", to: "/projects" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

function isActive(item: { to: string }) {
  if (item.to === "/") return route.path === "/";
  return route.path.startsWith(item.to);
}

const scrolled = ref(false);
const hidden = ref(false);
const menuOpen = ref(false);
let lastY = 0;
let ticking = false;

function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    const y = window.scrollY;
    scrolled.value = y > 8;
    // Hide only after a real scroll down past the top; any scroll up brings it back.
    if (y > 120 && y > lastY + 4) hidden.value = true;
    else if (y < lastY - 4 || y <= 120) hidden.value = false;
    lastY = y;
    ticking = false;
  });
}
function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") menuOpen.value = false;
}

watch(() => route.fullPath, () => {
  menuOpen.value = false;
  hidden.value = false;
});
watch(menuOpen, (open) => {
  if (import.meta.client) document.documentElement.style.overflow = open ? "hidden" : "";
});

onMounted(() => {
  lastY = window.scrollY;
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("keydown", onKey);
});
onBeforeUnmount(() => {
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("keydown", onKey);
  document.documentElement.style.overflow = "";
});
</script>

<style scoped>
.site-bar {
  position: fixed;
  inset: 0 0 auto 0;
  z-index: 60;
  transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1), background-color 0.25s, box-shadow 0.25s;
}
.site-bar.scrolled {
  background: rgba(252, 252, 251, 0.82);
  backdrop-filter: saturate(1.4) blur(14px);
  -webkit-backdrop-filter: saturate(1.4) blur(14px);
  box-shadow: 0 1px 0 #e4e4e0;
}
.site-bar.hidden {
  transform: translateY(-100%);
}
.site-bar.open {
  background: transparent;
  backdrop-filter: none;
  box-shadow: none;
}
.bar-inner {
  height: 76px;
  padding: 0 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.links {
  display: flex;
  align-items: center;
  gap: 32px;
  margin-left: auto;
}
.link {
  position: relative;
  font-size: 13px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #a3a39e;
  padding: 6px 0;
  transition: color 0.2s;
}
.link:hover {
  color: #111;
}
.link.active {
  color: #111;
  font-weight: 700;
}
.link::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1.5px;
  background: #111;
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.25s;
}
.link.active::after,
.link:hover::after {
  transform: scaleX(1);
}
.menu-btn {
  display: none;
  margin-left: auto;
  border: 1.5px solid #111;
  background: #fcfcfb;
  color: #111;
  border-radius: 99px;
  padding: 9px 18px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
}
.open .menu-btn {
  background: #111;
  color: #fff;
}

/* Full-screen menu (phones) */
.menu {
  position: fixed;
  inset: 0;
  z-index: 55;
  background: #fcfcfb;
  display: flex;
  align-items: center;
  padding: 0 28px;
}
.menu nav {
  display: grid;
  gap: 6px;
}
.menu-link {
  font-size: clamp(40px, 12vw, 64px);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
  color: #c8c8c4;
  transition: color 0.2s, opacity 0.35s, transform 0.35s;
}
.menu-link.active {
  color: #111;
}
.menu-enter-from .menu-link {
  opacity: 0;
  transform: translateY(14px);
}
.menu-enter-active,
.menu-leave-active {
  transition: opacity 0.25s;
}
.menu-enter-from,
.menu-leave-to {
  opacity: 0;
}

@media (max-width: 760px) {
  .bar-inner {
    height: 64px;
    padding: 0 20px;
  }
  .links {
    display: none;
  }
  .menu-btn {
    display: inline-flex;
  }
}
</style>
