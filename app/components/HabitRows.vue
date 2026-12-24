<!-- components/HabitRows.vue — habits with one square per day: empty, half or done. A tap on a square ticks that day.
     On a phone the squares go under the name. `compact` is the dashboard's version, without the goal, the best and the menu. -->
<template>
  <div class="hr" :class="{ compact }" role="table" aria-label="Habits">
    <div class="row head" role="row">
      <span role="columnheader">Habit</span><span v-if="!compact" class="goal" role="columnheader">Goal</span>
      <span class="days" role="columnheader"><i v-for="d in days" :key="d" :class="{ now: d === today }">{{ letter(d) }}</i></span>
      <span class="num" role="columnheader">In a row</span><span v-if="!compact" class="num best" role="columnheader">Best</span><span v-if="!compact" />
    </div>
    <div v-for="h in habits" :key="h.id" class="row" role="row">
      <span class="name" role="cell"><span class="tile"><UiIcon :name="h.icon || 'check'" :size="19" /></span><b>{{ h.name }}</b></span>
      <span v-if="!compact" class="goal" role="cell">{{ goal(h) }}</span>
      <span class="days" role="cell">
        <button v-for="d in days" :key="d" type="button" :class="state(h, d)" :aria-label="`${h.name}, ${label(d)}: ${countOn(h, d)} of ${h.target_per_day}`" @click="emit('tick', h, d)" />
      </span>
      <span class="num" role="cell">{{ h.streak }}<em> day{{ h.streak === 1 ? "" : "s" }}</em></span>
      <span v-if="!compact" class="num best" role="cell">{{ h.best }}</span>
      <button v-if="!compact" type="button" class="more" :aria-label="`Change ${h.name}`" @click="emit('edit', h)">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.8" /><circle cx="10" cy="10" r="1.8" /><circle cx="16" cy="10" r="1.8" /></svg>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { countOn, type HabitDays } from "~/composables/useHabits";
import { weekdayOf } from "#shared/today";
import { WEEKDAYS } from "#shared/workouts";

defineProps<{ habits: HabitDays[]; days: string[]; today: string; compact?: boolean }>();
const emit = defineEmits<{ tick: [h: HabitDays, day: string]; edit: [h: HabitDays] }>();

const letter = (d: string) => WEEKDAYS[weekdayOf(d) - 1]![0];
const label = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const state = (h: HabitDays, d: string) => (countOn(h, d) >= h.target_per_day ? "full" : countOn(h, d) ? "half" : "");
const goal = (h: HabitDays) => (h.weekdays.length ? h.weekdays.map((w) => WEEKDAYS[w - 1]).join(", ") : `${h.target_per_day} a day`);
</script>

<style scoped>
.row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: "name num more" "days days days"; align-items: center; gap: 10px 8px; padding: 14px 0; border-top: 1px solid var(--lf-line); }
.row:nth-child(2) { border-top: 0; }
.head { display: none; }
.name { grid-area: name; display: flex; align-items: center; gap: 12px; min-width: 0; }
.name b { font-weight: 600; font-size: 17px; line-height: 22px; overflow-wrap: anywhere; }
.tile { flex: none; display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 9px; background: var(--lf-soft); color: var(--lf-tint); }
.goal, .best { display: none; }
.num { grid-area: num; font-size: 15px; color: var(--lf-sec); white-space: nowrap; font-variant-numeric: tabular-nums; }
em { font-style: normal; }
.days { grid-area: days; display: flex; gap: 6px; }
.days button { flex: 1; height: 36px; padding: 0; border: 0; border-radius: 10px; background: var(--lf-track); cursor: pointer; -webkit-tap-highlight-color: transparent; }
.days .half { background: var(--lf-mid); }
.days .full { background: var(--lf-tint); }
.more { grid-area: more; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; margin: -6px -12px -6px 0; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--lf-sec); cursor: pointer; }
.more circle { fill: currentColor; }
button:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; }

@media (min-width: 900px) {
  .row, .head { display: grid; grid-template-columns: minmax(0, 1fr) 130px 244px 80px 60px 44px; grid-template-areas: none; gap: 0 20px; padding: 0; min-height: 60px; font-size: 15px; }
  .compact .row { grid-template-columns: minmax(0, 1fr) 244px 70px; min-height: 48px; }
  .row > * { grid-area: auto; }
  .head { min-height: 36px; border: 0; font-size: 13px; color: var(--lf-sec); }
  .row:nth-child(2) { border-top: 1px solid var(--lf-line); }
  .name b { font-size: 15px; line-height: 20px; }
  .goal, .best { display: block; color: var(--lf-sec); }
  .num:not(.best) { color: var(--lf-ink); }
  .head .num { font-size: 13px; color: var(--lf-sec); }
  .compact em { display: none; }
  .days { gap: 8px; }
  .days button, .days i { flex: none; width: 28px; height: 28px; border-radius: 9px; }
  .days i { height: auto; font-style: normal; text-align: center; }
  .days .now { color: var(--lf-ink); font-weight: 600; }
  .more { margin: 0; }
  .more:hover { background: var(--lf-bg); }
}
@media (hover: hover) { .days button:hover { box-shadow: inset 0 0 0 2px var(--lf-tint); } }
</style>
