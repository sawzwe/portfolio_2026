<!-- components/AdminShell.vue — the frame around every admin page.
     Pages are grouped into sections: Portfolio, Career, Life, Settings.
     Wide screens: a sidebar with every page, grouped by section.
     Phones: a bottom bar with the sections, and the pages of the
     current section as pills under the title. Add any admin page to the
     Home Screen and it opens full screen (public/life.webmanifest). -->
<template>
  <div class="shell">
    <!-- Sidebar (wide screens) -->
    <aside class="side">
      <div class="brand">
        <div class="kicker">Admin</div>
        <div class="email" :title="user?.email ?? ''">{{ user?.email }}</div>
      </div>
      <nav aria-label="Admin">
        <div v-for="s in SECTIONS" :key="s.name" class="group">
          <div class="group-name">{{ s.name }}</div>
          <NuxtLink v-for="it in s.items" :key="it.key" :to="it.to" class="item" :class="{ on: it.key === active }"
            :aria-current="it.key === active ? 'page' : undefined">
            <UiIcon :name="it.icon" :size="19" />
            {{ it.label }}
          </NuxtLink>
        </div>
      </nav>
      <div class="side-foot">
        <NuxtLink to="/" target="_blank" class="foot-link">
          <UiIcon name="external-link" :size="18" />View site
        </NuxtLink>
        <button type="button" class="foot-link danger" @click="signOut">
          <UiIcon name="log-out" :size="18" />Sign out
        </button>
      </div>
    </aside>

    <!-- Page -->
    <div class="main">
      <header class="top">
        <div class="titles">
          <div class="kicker">{{ kicker || section?.name }}</div>
          <h1>{{ item?.label }}</h1>
        </div>
        <div class="top-actions">
          <NuxtLink to="/" target="_blank" class="icon-btn" aria-label="View site">
            <UiIcon name="external-link" />
          </NuxtLink>
          <button type="button" class="icon-btn" aria-label="Sign out" @click="signOut">
            <UiIcon name="log-out" />
          </button>
        </div>
      </header>

      <!-- Pages in this section (phones) -->
      <div v-if="section && section.items.length > 1" class="pills" role="tablist">
        <NuxtLink v-for="it in section.items" :key="it.key" :to="it.to" class="pill" :class="{ on: it.key === active }"
          role="tab" :aria-selected="it.key === active">
          {{ it.label }}
        </NuxtLink>
      </div>

      <div class="content" :class="{ narrow }">
        <slot />
      </div>
    </div>

    <!-- Bottom bar (phones) -->
    <nav class="bottom" aria-label="Sections">
      <NuxtLink v-for="s in SECTIONS" :key="s.name" :to="s.items[0]!.to" class="tab" :class="{ on: s === section }">
        <UiIcon :name="s.icon" :size="23" />
        {{ s.name }}
      </NuxtLink>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";

const props = defineProps<{
  /** Key of the current page, e.g. "Projects", "Habits". */
  active: string;
  /** Small line above the title; defaults to the section name. */
  kicker?: string;
  /** Keep the content to a phone-width column (Life pages). */
  narrow?: boolean;
}>();

const SECTIONS = [
  {
    name: "Portfolio",
    icon: "layers",
    items: [
      { key: "Projects", label: "Projects", icon: "layout-grid", to: { path: "/admin", query: { tab: "Projects" } } },
      { key: "Timeline", label: "Timeline", icon: "git-commit-vertical", to: { path: "/admin", query: { tab: "Timeline" } } },
      { key: "Site", label: "Profile", icon: "user", to: { path: "/admin", query: { tab: "Site" } } },
    ],
  },
  {
    name: "Career",
    icon: "briefcase",
    items: [
      { key: "Applications", label: "Job applications", icon: "briefcase", to: { path: "/admin", query: { tab: "Applications" } } },
    ],
  },
  {
    name: "Life",
    icon: "heart",
    items: [
      { key: "Habits", label: "Habits", icon: "circle-check", to: { path: "/admin/life", query: {} } },
      { key: "Spending", label: "Spending", icon: "wallet", to: { path: "/admin/life", query: { tab: "spending" } } },
      { key: "Growth", label: "Growth", icon: "trending-up", to: { path: "/admin/life", query: { tab: "growth" } } },
      { key: "Workout", label: "Workout", icon: "dumbbell", to: { path: "/admin/life", query: { tab: "workout" } } },
      { key: "Closet", label: "Closet", icon: "shirt", to: { path: "/admin/life", query: { tab: "closet" } } },
    ],
  },
  {
    name: "Settings",
    icon: "settings",
    items: [
      { key: "Integrations", label: "Integrations", icon: "plug", to: { path: "/admin", query: { tab: "Integrations" } } },
    ],
  },
];

const section = computed(() => SECTIONS.find((s) => s.items.some((i) => i.key === props.active)));
const item = computed(() => section.value?.items.find((i) => i.key === props.active));

const user = useSupabaseUser();
const supabase = useSupabaseClient();
const nuxtApp = useNuxtApp();
const { $lifeStore } = nuxtApp;
const sendOutbox = () => import("~/composables/useSpending").then((m) => nuxtApp.runWithContext(() => m.sendOutbox()));
// Entries left from last time (closed too soon, signed out by itself) go out from any admin page.
onMounted(async () => {
  await $lifeStore.outbox.open();
  if ($lifeStore.outbox.list.value.length) void sendOutbox().catch(() => {});
});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let leaving = false;
async function signOut() {
  if (leaving) return;
  leaving = true;
  try { await sendThenLeave(); } finally { leaving = false; }
}
async function sendThenLeave() {
  // Entries the server hasn't got yet: one more try, then his choice.
  const { outbox } = $lifeStore;
  await outbox.open();
  if ((await outbox.peek()).length) {
    await Promise.race([sendOutbox().catch(() => {}), wait(4000)]);
    const n = (await outbox.peek()).length;
    if (n && !confirm(n === 1 ? "1 entry hasn't been saved yet. Sign out and lose it?" : `${n} entries haven't been saved yet. Sign out and lose them?`)) return;
    await outbox.change(() => []);
  }
  // The saved Life pages go first, so they're gone even if the auth server can't be reached.
  await $lifeStore.wipe();
  await Promise.race([supabase.auth.signOut().catch(() => {}), wait(4000)]);
  $lifeStore.forget();
  await $lifeStore.wipe(); // anything loaded in between
  await navigateTo("/admin/login");
}

useHead({
  meta: [
    { name: "robots", content: "noindex, nofollow" },
    { name: "theme-color", content: "#fcfcfb" },
    { name: "apple-mobile-web-app-capable", content: "yes" },
    { name: "mobile-web-app-capable", content: "yes" },
    { name: "apple-mobile-web-app-title", content: "Life" },
    { name: "apple-mobile-web-app-status-bar-style", content: "default" },
    { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
  ],
  link: [
    { rel: "manifest", href: "/life.webmanifest" },
    { rel: "apple-touch-icon", href: "/life-icon-180.png" },
  ],
});
</script>

<style scoped>
.shell { min-height: 100vh; font-family: "Inter", "Helvetica Neue", Helvetica, Arial, sans-serif; }
.kicker { font-size: 12px; letter-spacing: 0.16em; text-transform: uppercase; color: #8a8a8a; }

/* ---------- sidebar ---------- */
.side { display: none; }
.main { min-width: 0; }
.top { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px;
  padding: calc(env(safe-area-inset-top) + 20px) 16px 0; }
.top h1 { margin: 4px 0 0; font-size: 30px; font-weight: 700; letter-spacing: -0.03em; }
.top-actions { display: flex; gap: 4px; }
.icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 38px; height: 38px; border-radius: 50%;
  border: 0; background: transparent; color: #6f6f6f; cursor: pointer; }
.icon-btn:hover { background: #f0f0ec; color: #111; }

.pills { display: flex; gap: 6px; padding: 14px 16px 0; overflow-x: auto; scrollbar-width: none; }
.pills::-webkit-scrollbar { display: none; }
.pill { flex: none; padding: 8px 16px; border-radius: 99px; border: 1px solid #d9d9d5; background: #fff; color: #3c3c3a;
  font-size: 14px; font-weight: 600; text-decoration: none; }
.pill.on { background: #111; border-color: #111; color: #fff; }

.content { padding: 18px 16px calc(env(safe-area-inset-bottom) + 96px); box-sizing: border-box; }
.content.narrow { max-width: 560px; margin: 0 auto; }

/* ---------- bottom bar (phones) ---------- */
.bottom { position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; display: flex; justify-content: space-around;
  padding: 6px 12px calc(env(safe-area-inset-bottom) + 6px);
  background: rgba(252, 252, 251, 0.94); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  border-top: 1px solid #e4e4e0; }
.tab { flex: 1; max-width: 120px; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 0;
  color: #9a9a96; font-size: 11px; font-weight: 600; letter-spacing: 0.03em; text-decoration: none; -webkit-tap-highlight-color: transparent; }
.tab.on { color: #111; }

/* ---------- wide screens ---------- */
@media (min-width: 900px) {
  .shell { display: grid; grid-template-columns: 236px minmax(0, 1fr); }
  .side { display: flex; flex-direction: column; position: sticky; top: 0; height: 100vh; box-sizing: border-box;
    padding: 32px 16px 24px; border-right: 1px solid #e4e4e0; background: #f7f7f4; }
  .brand { padding: 0 10px 22px; }
  .email { margin-top: 6px; font-size: 12px; color: #6f6f6f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  nav { flex: 1; overflow-y: auto; }
  .group { margin-bottom: 22px; }
  .group-name { padding: 0 10px 8px; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #9a9a96; }
  .item { display: flex; align-items: center; gap: 12px; padding: 9px 10px; border-radius: 10px; color: #3c3c3a;
    font-size: 14px; font-weight: 500; text-decoration: none; }
  .item:hover { background: #ececE8; }
  .item.on { background: #111; color: #fff; font-weight: 600; }
  .side-foot { display: grid; gap: 2px; border-top: 1px solid #e4e4e0; padding-top: 14px; }
  .foot-link { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 10px; border: 0; background: none;
    color: #6f6f6f; font-size: 13px; text-decoration: none; cursor: pointer; text-align: left; }
  .foot-link:hover { background: #ececE8; color: #111; }
  .foot-link.danger:hover { color: #b00020; }

  .top { padding: 36px 44px 0; }
  .top-actions, .pills, .bottom { display: none; }
  .content { padding: 28px 44px 80px; }
  .content.narrow { max-width: 1180px; margin: 0; }
}
</style>
