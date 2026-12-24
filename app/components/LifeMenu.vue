<!-- components/LifeMenu.vue — everything outside the page he's on: the other apps, the site and signing out. -->
<template>
  <UiSheet :open="open" title="More" @close="emit('close')">
    <ul class="menu">
      <LifeRow v-for="m in items" :key="m.title" :title="m.title" :icon="m.icon" chevron @open="go(m.to)" />
      <LifeRow title="Sign out" icon="log-out" red @open="signOut" />
    </ul>
  </UiSheet>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useSignOut } from "~/composables/useSignOut";

const props = defineProps<{ open: boolean; app: "life" | "closet" }>();
const emit = defineEmits<{ close: [] }>();
const signOut = useSignOut();
const items = computed(() => [
  props.app === "life" ? { title: "Closet", icon: "shirt", to: "/admin/closet" } : { title: "Life", icon: "today", to: "/admin/life" },
  ...(props.app === "life" ? [{ title: "Habits and history", icon: "time", to: "/admin/life?tab=habits" }] : []),
  { title: "Job applications", icon: "briefcase", to: "/admin?tab=Applications" },
  { title: "Portfolio", icon: "person", to: "/admin?tab=Projects" },
  { title: "Gmail inboxes", icon: "mail", to: "/admin?tab=Integrations" },
  { title: "View site", icon: "open", to: "/" },
]);
function go(to: string) {
  emit("close");
  void navigateTo(to);
}
</script>

<style scoped>
.menu { list-style: none; margin: 0 -20px; padding: 0; font-size: 17px; line-height: 22px; }
.menu :deep(button) { font: inherit; }
</style>
