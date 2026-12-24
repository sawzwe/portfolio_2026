<!-- components/LifeBodyWide.vue — Body on a computer: workouts on the left, weight, measurements and photos on the right. -->
<template>
  <div class="bw">
    <section>
      <h2>Workouts</h2>
      <LifeWorkout half @error="(m) => emit('error', m)" @message="(m) => emit('message', m)" />
    </section>
    <section>
      <h2>Measurements</h2>
      <LifeGrowth half @error="(m) => emit('error', m)" @message="(m) => emit('message', m)" />
    </section>
  </div>
</template>

<script setup lang="ts">
const emit = defineEmits<{ error: [string]; message: [string] }>();
</script>

<style scoped>
.bw { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
h2 { margin: 0 0 12px; font-size: 22px; line-height: 28px; font-weight: 700; }
</style>
