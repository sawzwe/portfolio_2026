<!-- pages/admin/skills.vue — the skill sheet (/admin/skills): every look, effect and tool with a before and after. -->
<template>
  <LifeShell app="skills" title="Skills" :sub="count">
    <template #phone-top><LifeTop title="Skills" app="skills" /></template>
    <p v-if="note" class="lf-toast" :class="{ bad: note.bad }" role="status">{{ note.text }}</p>
    <SkillSheet @error="(m) => say(m, true)" @message="(m) => say(m)" @count="(c) => (count = c)" />
  </LifeShell>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useToast } from "~/composables/useToast";

definePageMeta({ layout: false });
useHead({ title: "Skills" });
const { note, say } = useToast();
const count = ref("");
</script>
