<!-- components/LifeTop.vue — the top of every Life page on a phone: the title, the streak and the S menu.
     The streak opens a month of days and how the points work. S has everything outside the four tabs (LifeMenu). -->
<template>
  <header class="lt lf">
    <NuxtLink v-if="back" :to="{ path: '/admin/life', query: back === 'today' ? {} : { tab: back } }" class="round" :aria-label="`Back to ${back}`">
      <svg width="11" height="18" viewBox="0 0 11 18" aria-hidden="true"><path d="M9.5 1.5L2 9l7.500 7.500" /></svg>
    </NuxtLink>
    <h1 :class="{ small: back }">{{ title }}</h1>
    <PointsPill v-if="points" />
    <button v-else-if="standing && app === 'life'" type="button" class="pill" :aria-label="`${standing.streak} day streak`" @click="sheet = 'streak'">
      <LifeIcon name="flame" :size="22" class="flame" />{{ standing.streak }}
    </button>
    <button type="button" class="round" aria-label="More pages and settings" @click="sheet = 'menu'">S</button>
  </header>

  <UiSheet :open="sheet === 'streak'" title="Streak" @close="sheet = ''">
    <div v-if="standing" class="lf-sheet">
      <div class="big">
        <LifeIcon name="flame" :size="44" class="flame" />
        <div><strong>{{ standing.streak }} day{{ standing.streak === 1 ? "" : "s" }}</strong><span class="lf-sec">Best {{ standing.best }}</span></div>
      </div>
      <LifeStreak />
      <div>
        <div class="lf-h how"><h2>Points</h2><span>{{ GOAL }} a day</span></div>
        <dl class="rules">
          <template v-for="r in rules" :key="r[0]"><dt>{{ r[0] }}</dt><dd>{{ r[1] }}</dd></template>
        </dl>
      </div>
    </div>
  </UiSheet>

  <LifeMenu :open="sheet === 'menu'" :app="app" @close="sheet = ''" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useToday } from "~/composables/useToday";
import type { LifeApp } from "~/utils/lifeIcons";
import { STEP_POINTS } from "#shared/goals";
import { GOAL, SPEND_POINTS, TASK_LIMIT, TASK_POINTS, WEIGH_POINTS, isCare, isWorkout } from "#shared/today";

defineProps<{ title: string; back?: "today" | "body" | "goals"; /** His points in place of the streak, on Goals. */ points?: boolean; app: LifeApp }>();
const { data, standing } = useToday(() => {}); // the page itself says when loading fails
const sheet = ref<"" | "streak" | "menu">("");

const rules = computed(() => {
  const hs = (data.value?.habits ?? []).filter((h) => h.active && h.points);
  const care = hs.filter(isCare);
  return [
    ...hs.filter((h) => !isCare(h)).map((h) => [isWorkout(h) ? "Workout, all sets" : h.name, h.target > 1 ? `${h.points} each, up to ${h.target}` : `${h.points}`]),
    [`Task`, `${TASK_POINTS} each, up to ${TASK_LIMIT}`],
    ...(care.length ? [["Teeth, skincare and other care", `${Math.max(...care.map((h) => h.points))} each time`]] : []),
    ["Weigh in", `${WEIGH_POINTS}`],
    ["Log spending", `${SPEND_POINTS}`],
    ["Finish a goal step", `${STEP_POINTS}`],
  ];
});
</script>

<style scoped>
.lt { display: flex; align-items: center; gap: 8px; max-width: none; min-height: 44px; padding: calc(max(env(safe-area-inset-top), 12px) + 8px) 16px 0; }
h1 { flex: 1; min-width: 0; margin: 0; font-size: 34px; line-height: 41px; font-weight: 700; letter-spacing: 0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
h1.small { font-size: 22px; line-height: 28px; }
.round, .pill { flex: none; height: 44px; border: 0; border-radius: 22px; background: var(--lf-card); color: var(--lf-ink); font-weight: 600; cursor: pointer; }
.round { display: flex; align-items: center; justify-content: center; width: 44px; padding: 0; }
.round path { fill: none; stroke: currentColor; stroke-width: 2.400; stroke-linecap: round; stroke-linejoin: round; }
.pill { display: flex; align-items: center; gap: 5px; padding: 0 14px 0 11px; font-variant-numeric: tabular-nums; }
.flame { color: var(--lf-flame); }
.round:focus-visible, .pill:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; }
@media (min-width: 900px) { .lt { display: none; } }

.big { display: flex; align-items: center; gap: 12px; }
.big strong { display: block; font-size: 28px; line-height: 34px; font-weight: 700; }
.how { margin: 8px 0 4px; }
.rules { display: grid; grid-template-columns: 1fr auto; margin: 0; }
.rules dt, .rules dd { margin: 0; padding: 9px 0; border-bottom: 1px solid var(--lf-line); }
.rules dd { color: var(--lf-sec); text-align: right; }
.rules dt:last-of-type, .rules dd:last-of-type { border-bottom: 0; }
</style>
