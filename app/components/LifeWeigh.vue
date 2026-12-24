<!-- components/LifeWeigh.vue — today's weight, in a sheet. Used on Today and on Body. -->
<template>
  <UiSheet :open="open" title="Weigh in" @close="emit('close')">
    <form class="lf-sheet" @submit.prevent="save">
      <label class="lf-field">Weight today, kg<input v-model="text" data-autofocus inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="51.2" /></label>
      <p v-if="text && kg === null" class="lf-sec">Give it as a number between 20 and 300.</p>
      <button type="submit" class="lf-btn" :disabled="kg === null">Save</button>
    </form>
  </UiSheet>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";

const props = defineProps<{ open: boolean; value: number | null }>();
const emit = defineEmits<{ close: []; save: [number] }>();
const text = ref("");
watch(() => props.open, (o) => { if (o) text.value = props.value === null ? "" : String(props.value); });
const kg = computed(() => {
  const n = Number(text.value.trim().replace(",", "."));
  return text.value.trim() && n >= 20 && n <= 300 ? Math.round(n * 100) / 100 : null;
});
function save() { if (kg.value !== null) emit("save", kg.value); }
</script>
