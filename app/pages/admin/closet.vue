<!-- pages/admin/closet.vue — the closet as an app of its own, out of the Life app (/admin/closet). Same frame, same sign-in. -->
<template>
  <LifeShell app="closet" title="Closet">
    <template #phone-top><LifeTop title="Closet" app="closet" /></template>
    <p v-if="note" class="lf-toast" :class="{ bad: note.bad }" role="status">{{ note.text }}</p>
    <LifeCloset @error="(m) => say(m, true)" @message="(m) => say(m)" />
  </LifeShell>
</template>

<script setup lang="ts">
import { useToast } from "~/composables/useToast";

definePageMeta({ layout: false });
useHead({ title: "Closet" });
const { note, say } = useToast();
</script>
