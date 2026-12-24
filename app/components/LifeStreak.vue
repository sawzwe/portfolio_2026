<!-- components/LifeStreak.vue — this month's days, done, frozen or missed, and the freezes left. In the streak sheet and on the dashboard. -->
<template>
  <div class="st">
    <div class="cal" role="img" :aria-label="`${monthName}: ${calendar.filter((c) => c?.kind === 'done').length} days done`">
      <span v-for="(w, i) in 'MTWTFSS'" :key="'w' + i" class="w">{{ w }}</span>
      <span v-for="(c, i) in calendar" :key="i" :class="['d', c?.kind, { now: c?.now }]">{{ c?.n }}</span>
    </div>
    <p class="freeze"><LifeIcon name="snow" :size="20" /><span>{{ freezeText }}</span></p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useToday } from "~/composables/useToday";
import { daysInMonth } from "#shared/spending";
import { FREEZE_EVERY, GOAL, earlierDay, pointsToday, weekdayOf } from "#shared/today";

const { today, data, standing } = useToday(() => {}); // the page itself says when loading fails
const month = computed(() => today.value.slice(0, 7));
const monthName = computed(() => new Date(month.value + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }));
const calendar = computed(() => {
  const past = new Map(data.value?.past.map((p) => [p.day, p.result]));
  const first = weekdayOf(month.value + "-01");
  const days = Array.from({ length: daysInMonth(month.value) }, (_, i) => {
    const day = `${month.value}-${String(i + 1).padStart(2, "0")}`;
    const now = day === today.value;
    const kind = now ? (data.value && pointsToday(data.value) >= GOAL ? "done" : "") : past.get(day) ?? earlierDay(day) ?? "";
    return { n: i + 1, now, kind };
  });
  return [...Array.from({ length: first - 1 }, () => null), ...days];
});

const freezeText = computed(() => {
  const n = standing.value?.freezes ?? 0;
  const have = n ? `${n} freeze${n === 1 ? "" : "s"} left. A missed day uses one and the streak stays.` : "No freezes left. A missed day ends the streak.";
  return `${have} You get one every ${FREEZE_EVERY} days.`;
});
</script>

<style scoped>
.st { display: grid; gap: 16px; }
.cal { display: grid; grid-template-columns: repeat(7, 1fr); row-gap: 6px; justify-items: center; font-size: 15px; font-variant-numeric: tabular-nums; }
.cal .w { font-size: 13px; line-height: 18px; color: var(--lf-sec); }
.cal .d { width: 34px; height: 34px; border-radius: 17px; display: flex; align-items: center; justify-content: center; box-sizing: border-box; color: var(--lf-sec); }
.cal .done { background: var(--lf-flame); color: #000; font-weight: 600; }
.cal .frozen { background: var(--lf-ice); color: #1d4a70; font-weight: 600; }
.cal .now { box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--lf-ink); }
.freeze { margin: 0; display: flex; gap: 10px; font-size: 15px; line-height: 20px; color: var(--lf-sec); }
.freeze svg { color: #3f7fb3; }
</style>
