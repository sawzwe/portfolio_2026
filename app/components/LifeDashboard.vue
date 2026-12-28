<!-- components/LifeDashboard.vue — the Life app on a computer: the day, money, streak, body, wants, habits and jobs on one page.
     A card's title opens its full page. The phone shows the same things as tabs. -->
<template>
  <div class="dash">
    <section class="card day"><LifeToday @error="(m) => emit('error', m)" @message="(m) => emit('message', m)" /></section>

    <section class="card money">
      <DashHead title="Money" tab="spending" :side="monthName" />
      <template v-if="summary && month">
        <div class="pair">
          <div><strong class="big">{{ baht(summary.total) }}</strong><span v-if="budgetText" class="note" :class="{ red: over }">{{ budgetText }}</span></div>
          <div class="right"><strong>{{ month.balance.expected === null ? "–" : baht(month.balance.expected) }}</strong><span class="note">left</span></div>
        </div>
        <svg class="bars" viewBox="0 0 310 100" preserveAspectRatio="none" role="img" :aria-label="`Spending each day in ${monthName}`">
          <rect v-for="(b, i) in bars" :key="i" :x="b.x" :y="100 - b.h" :width="b.w" :height="b.h" :class="{ high: b.high }"><title>{{ b.label }}</title></rect>
          <line v-if="line !== null" x1="0" x2="310" :y1="100 - line" :y2="100 - line" />
        </svg>
        <div class="ends"><span>1 {{ monthName.slice(0, 3) }}</span><span v-if="perDay">Dark is over {{ baht(perDay) }} a day</span></div>
      </template>
      <div v-else class="sk" />
    </section>

    <section class="card streak">
      <div class="head"><h2>Streak</h2><span v-if="standing">{{ standing.streak }} day{{ standing.streak === 1 ? "" : "s" }}, best {{ standing.best }}</span></div>
      <LifeStreak v-if="standing" /><div v-else class="sk" />
    </section>

    <section class="card body">
      <DashHead title="Body" tab="body" />
      <div v-if="next" class="next">
        <div><strong>{{ next.plan.name }}</strong><span class="note">{{ next.when }}, {{ setsIn(next.plan) }} sets</span></div>
        <button type="button" class="lf-btn go" :disabled="!next.plan.items.length" @click="navigateTo({ path: '/admin/life', query: { tab: 'body', start: next.plan.id } })"><LifeIcon name="play" :size="16" />Start</button>
      </div>
      <template v-if="last">
        <div class="weight"><strong>{{ last.v }} <small>kg</small></strong><span class="note">{{ changeText }}</span></div>
        <LifeWeightLine :points="points" />
      </template>
      <p v-else-if="growth" class="note">No weight logged yet.</p>
      <div v-else class="sk" />
    </section>

    <section class="card wants">
      <DashHead title="Wants" tab="wants" :side="`${Math.max(0, toSpend).toLocaleString('en-US')} points`" />
      <ul v-if="data">
        <li v-for="w in wants" :key="w.id">
          <div><span>{{ w.name }}</span><span class="note">{{ wantPrice(w) }}</span></div>
          <i class="bar"><i :style="{ width: Math.max(0, Math.min(1, toSpend / w.price)) * 100 + '%' }" /></i>
          <span class="note small">{{ wantText(stateOf(w)) }}</span>
        </li>
        <li v-if="!wants.length" class="note">Add something you'd like to buy or do, and pay for it with points.</li>
      </ul>
      <div v-else class="sk" />
      <NuxtLink v-if="data && !wants.length" :to="{ path: '/admin/life', query: { tab: 'wants' } }" class="add">Add a want</NuxtLink>
    </section>

    <section v-if="goals?.length" class="card goals">
      <DashHead title="Goals" tab="goals" :side="`${totalDone(goals)} of ${activeGoals(goals).length * STEPS} steps`" />
      <ul v-if="upNext.length">
        <li v-for="n in upNext" :key="n.goal.id">
          <span class="tile" :style="{ background: goalColor(n.goal.grp) }"><LifeIcon :name="goalIcon(n.goal.art)" :size="22" /></span>
          <div><strong>{{ n.step.title }}</strong><span class="note">{{ n.goal.name }}, {{ n.step.due < today ? "was due" : "by" }} {{ shortDay(n.step.due) }}</span></div>
        </li>
      </ul>
      <p v-else class="note">Every step is done.</p>
    </section>

    <section class="card habits">
      <DashHead title="Habits" tab="habits" side="Last 7 days" />
      <HabitRows v-if="habits.length" compact :habits="habits" :days="week" :today="today" @tick="tick" />
      <div v-else-if="habitsLoading" class="sk" />
    </section>

    <section class="card jobs">
      <DashHead title="Job applications" to="/admin?tab=Applications" />
      <dl v-if="data">
        <div><dt>This week</dt><dd>{{ data.jobs.week }}</dd></div>
        <div><dt>In progress</dt><dd>{{ data.jobs.active }}</dd></div>
        <div><dt>All time</dt><dd>{{ data.jobs.total }}</dd></div>
        <div><dt>Last one</dt><dd>{{ data.jobs.last ? shortDay(data.jobs.last) : "–" }}</dd></div>
      </dl>
      <div v-else class="sk" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { setsIn, shortDay, useBody } from "~/composables/useBody";
import { useHabits } from "~/composables/useHabits";
import { useSpendingMonth } from "~/composables/useSpending";
import { useGoals } from "~/composables/useGoals";
import { useToday } from "~/composables/useToday";
import { goalColor, goalIcon } from "~/utils/goalLooks";
import { wantPrice, wantText, wantsToShow } from "~/utils/wants";
import { STEPS, activeGoals, nextSteps, totalDone } from "#shared/goals";
import { baht, daysInMonth, shiftDay, summarize } from "#shared/spending";
import { wantState, type Want } from "#shared/today";

const emit = defineEmits<{ error: [string]; message: [string] }>();
const fail = (m: string) => emit("error", m);
const { today, data, standing, toSpend } = useToday(() => {}); // LifeToday, in the first card, says when this fails

// ---------- money ----------
const { data: month } = useSpendingMonth(computed(() => today.value.slice(0, 7)));
const monthName = computed(() => new Date(today.value + "T00:00:00Z").toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }));
const summary = computed(() => month.value && summarize(month.value.month, month.value.expenses, { budget: month.value.settings.monthlyBudget, today: today.value }));
const over = computed(() => (summary.value?.budgetLeft ?? 0) < 0);
const budgetText = computed(() => {
  const s = summary.value;
  if (!s?.budget) return "";
  return over.value ? `${baht(-s.budgetLeft!)} over ${baht(s.budget)}` : `${baht(s.budgetLeft!)} of ${baht(s.budget)} left`;
});
const perDay = computed(() => (summary.value?.budget ? summary.value.budget / daysInMonth(today.value.slice(0, 7)) : 0));
/** One huge day would flatten the rest, so bars stop at about three times a normal one. */
const top = computed(() => {
  const spent = (summary.value?.daily ?? []).map((d) => d.amount).filter((n) => n > 0).sort((a, b) => a - b);
  const middle = spent[Math.floor(spent.length / 2)] ?? 0;
  return Math.max(perDay.value * 1.5, Math.min(spent.at(-1) ?? 0, middle * 4), 1);
});
const bars = computed(() => {
  const days = summary.value?.daily ?? [], w = 310 / (days.length || 1);
  return days.map((d, i) => ({
    x: i * w + 1.5, w: w - 3, h: d.amount ? Math.max(3, Math.min(1, d.amount / top.value) * 98) : 0,
    high: perDay.value > 0 && d.amount > perDay.value, label: `${shortDay(d.day)}: ${baht(d.amount)}`,
  }));
});
const line = computed(() => (perDay.value ? (perDay.value / top.value) * 98 : null));

// ---------- body ----------
const { growth, next, points } = useBody(data, fail);
const last = computed(() => points.value.at(-1));
const changeText = computed(() => {
  const a = points.value[0], b = last.value;
  if (!a || !b || a.day === b.day) return "";
  const d = Math.round((b.v - a.v) * 100) / 100;
  return d ? `${Math.abs(d)} kg ${d > 0 ? "up" : "down"} since ${shortDay(a.day)}` : `Same as ${shortDay(a.day)}`;
});

// ---------- wants ----------
const stateOf = (w: Want) => wantState(w, toSpend.value, data.value!.room);
const wants = computed(() => wantsToShow(data.value?.wants ?? [], stateOf).slice(0, 3));

// ---------- goals ----------
const { data: goalsData } = useGoals(fail);
const goals = computed(() => goalsData.value?.goals);
const upNext = computed(() => nextSteps(goals.value ?? []).slice(0, 3));

// ---------- habits ----------
const { habits, loading: habitsLoading, tick } = useHabits(fail);
const week = computed(() => Array.from({ length: 7 }, (_, i) => shiftDay(today.value, i - 6)));
</script>

<style scoped>
.dash { display: grid; gap: 20px; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-areas: "day money" "day streak" "body wants" "goals goals" "habits habits" "jobs jobs"; align-items: stretch; }
@media (min-width: 1160px) {
  .dash { grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: "day money streak" "day body wants" "goals goals goals" "habits habits jobs"; }
}
.day { grid-area: day; } .money { grid-area: money; } .streak { grid-area: streak; } .body { grid-area: body; } .wants { grid-area: wants; } .goals { grid-area: goals; } .habits { grid-area: habits; } .jobs { grid-area: jobs; }
.card { min-width: 0; padding: 24px; border-radius: var(--lf-r, 24px); background: var(--lf-card); }
.head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 16px; font-size: 15px; line-height: 20px; color: var(--lf-sec); }
.head h2 { margin: 0; font-size: 17px; line-height: 22px; font-weight: 600; color: var(--lf-ink); }
.sk { height: 180px; border-radius: 16px; background: var(--lf-bg); }
.note { display: block; font-size: 14px; line-height: 20px; color: var(--lf-sec); }
.note.red { color: var(--lf-red); font-weight: 600; }
.note.small { font-size: 13px; line-height: 18px; }
strong { font-weight: 700; font-variant-numeric: tabular-nums; }

/* The day: the phone's Today inside one card, so its own cards lose their edges */
.day { --lf-x: 0px; }
.day :deep(.lf) { max-width: none; }
.day :deep(.lf-card), .day :deep(.lf-group) { padding: 0; border-radius: 0; background: none; overflow: visible; }
.day :deep(.lf-h) { margin: 28px 0 4px; }
.day :deep(.lf-h h2) { font-size: 17px; line-height: 22px; font-weight: 600; }

.pair { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
.pair strong { display: block; font-size: 20px; line-height: 26px; }
.pair .big { font-size: 34px; line-height: 40px; letter-spacing: -0.02em; }
.right { text-align: right; }
.bars { display: block; width: 100%; height: 132px; margin-top: 24px; }
.bars rect { fill: var(--lf-mid); }
.bars .high { fill: var(--lf-tint); }
.bars line { stroke: var(--lf-sec); stroke-width: 1; stroke-dasharray: 4 4; vector-effect: non-scaling-stroke; }
.ends { display: flex; justify-content: space-between; margin-top: 8px; font-size: 13px; line-height: 18px; color: var(--lf-sec); }

.next { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 20px; margin-bottom: 20px; border-bottom: 1px solid var(--lf-line); }
.next strong { font-size: 20px; line-height: 26px; }
.go { width: auto; min-height: 44px; font: inherit; font-size: 15px; font-weight: 600; }
.weight { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
.weight strong { font-size: 20px; line-height: 26px; }
.weight small { font-size: 14px; font-weight: 400; color: var(--lf-sec); }
p { margin: 0; }

ul { list-style: none; margin: -8px 0 0; padding: 0; }
.wants li { padding: 14px 0; font-size: 15px; line-height: 20px; }
.wants li + li { border-top: 1px solid var(--lf-line); }
.wants li > div { display: flex; justify-content: space-between; gap: 12px; }
.bar { display: block; height: 6px; margin: 8px 0 6px; border-radius: 3px; background: var(--lf-track); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: 3px; background: var(--lf-tint); }
.add { display: inline-flex; align-items: center; height: 44px; padding: 0 20px; border-radius: 22px; background: var(--lf-soft); color: var(--lf-tint); font-size: 15px; font-weight: 600; }

.goals ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin: 0; }
.goals li { display: flex; align-items: center; gap: 12px; min-width: 0; font-size: 15px; line-height: 20px; }
.goals li div { min-width: 0; }
.goals strong { display: block; font-weight: 600; }
.tile { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 13px; color: #fff; }

.habits { padding-bottom: 12px; }
dl { margin: 0; }
dl div { display: flex; justify-content: space-between; align-items: center; min-height: 48px; border-top: 1px solid var(--lf-line); font-size: 15px; }
dl div:first-child { border-top: 0; }
dt { color: var(--lf-sec); }
dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
</style>
