<!-- components/LifeBody.vue — the Body tab: the next workout, weight, and the way to plans and measurements. -->
<template>
  <div class="lf">
    <section class="lf-card">
      <template v-if="next">
        <div class="lf-sec">{{ next.when }}</div>
        <div class="name">{{ next.plan.name }}</div>
        <div class="lf-sec meta">{{ next.plan.items.length }} exercises, {{ setsIn(next.plan) }} sets</div>
        <button type="button" class="lf-btn" :disabled="!next.plan.items.length" @click="go('workout', { start: next.plan.id })"><LifeIcon name="play" :size="18" />Start</button>
      </template>
      <template v-else>
        <div class="name">{{ workouts ? "No workout planned" : "Workouts" }}</div>
        <div class="lf-sec meta">Give a plan its weekdays and the next one shows here.</div>
        <button type="button" class="lf-btn soft" @click="go('workout')">Workout plans</button>
      </template>
    </section>

    <div class="lf-h"><h2>Weight</h2><button type="button" @click="weighing = true">Weigh in</button></div>
    <section class="lf-card">
      <template v-if="last">
        <div class="kg">{{ last.v }} <small>kg</small></div>
        <LifeWeightLine :points="points" class="line" />
      </template>
      <p v-else class="lf-sec none">{{ growth ? "Nothing logged yet." : "Loading" }}</p>
    </section>

    <ul class="lf-group more">
      <LifeRow title="Workout plans" icon="list" :right="workouts ? String(workouts.plans.length) : ''" chevron @open="go('workout')" />
      <LifeRow title="Measurements and photos" icon="resize" chevron @open="go('growth')" />
    </ul>

    <LifeWeigh :open="weighing" :value="data?.weight ?? null" @close="weighing = false" @save="(kg) => { weighing = false; weigh(kg); }" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { setsIn, useBody } from "~/composables/useBody";
import { useToday } from "~/composables/useToday";

const emit = defineEmits<{ error: [string] }>();
const fail = (m: string) => emit("error", m);
const { data, weigh } = useToday(fail);
const { workouts, growth, next, points } = useBody(data, fail);
const last = computed(() => points.value.at(-1));
const weighing = ref(false);
const go = (tab: string, more = {}) => navigateTo({ path: "/admin/life", query: { tab, ...more } });
</script>

<style scoped>
.name { margin-top: 4px; font-size: 28px; line-height: 34px; font-weight: 700; }
.meta { margin: 4px 0 20px; }
.kg { font-size: 34px; line-height: 41px; font-weight: 700; }
.kg small { font-size: 17px; font-weight: 400; color: var(--lf-sec); }
.line { margin-top: 8px; }
.none { margin: 0; }
.more { margin-top: 32px; }
</style>
