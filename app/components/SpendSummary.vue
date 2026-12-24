<!-- components/SpendSummary.vue — the top card of Spending: today, this month and the money left,
     then the budget bar. "Left" is real money (the running balance), not budget left.
     A past month shows only its total and what it came to per day. -->
<template>
  <section class="panel" aria-label="Summary">
    <dl class="figs" :class="{ ask: isCurrent && left === null, long: Number(ems) > 9 }" :style="{ '--em': ems }">
      <template v-if="isCurrent">
        <dt>Today</dt>
        <dd>{{ baht(summary.today) }}</dd>
        <dt>This month</dt>
        <dd class="big">{{ baht(summary.total) }}</dd>
        <dt>Left</dt>
        <dd v-if="left !== null">
          <button type="button" class="left" :class="{ neg: left < 0 }" :aria-label="`${baht(left)} left. Update your balance`" @click="emit('setBalance')">{{ baht(left) }}</button>
        </dd>
        <dd v-else class="ask-cell"><button type="button" class="pill two" @click="emit('setBalance')">Add your balance</button></dd>
      </template>
      <template v-else>
        <dt>{{ monthName }}</dt>
        <dd class="big">{{ baht(summary.total) }}</dd>
        <dt>A day</dt>
        <dd>{{ baht(summary.perDay) }}</dd>
      </template>
    </dl>

    <template v-if="budget">
      <div class="bar" role="progressbar" aria-label="Budget used" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(used)">
        <span :class="{ over }" :style="{ width: used + '%' }" />
      </div>
      <p class="line">
        <span :class="{ red: over }">{{ budgetText }}</span>
        <span v-if="isCurrent">{{ baht(summary.perDay) }} a day</span>
      </p>
    </template>
    <div v-else class="line none">
      <button type="button" class="pill" @click="emit('setBudget')">Set a budget</button>
      <span v-if="isCurrent">{{ baht(summary.perDay) }} a day</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { baht, type Balance, type MonthSummary } from "#shared/spending";

const props = defineProps<{ summary: MonthSummary; balance: Balance; isCurrent: boolean; monthName: string }>();
const emit = defineEmits<{ (e: "setBalance"): void; (e: "setBudget"): void }>();

const left = computed(() => props.balance.expected);
const budget = computed(() => props.summary.budget);
const over = computed(() => Math.round(props.summary.budgetLeft ?? 0) < 0);
const used = computed(() => (budget.value ? Math.min(100, (100 * props.summary.total) / budget.value) : 0));
const budgetText = computed(() => {
  const n = props.summary.budgetLeft ?? 0;
  if (!props.isCurrent && !props.summary.total) return `Budget ${baht(budget.value!)}`;
  if (over.value) return `${baht(-n)} over ${baht(budget.value!)}`;
  return props.isCurrent ? `${baht(n)} of budget left` : `${baht(n)} under ${baht(budget.value!)}`;
});

// How wide the figures are at a font size of 1, so the row can use the biggest size that still fits one line.
const wide = (s: string) => [...s].reduce((n, c) => n + (c === "," ? 0.3 : 0.63), 0);
const SMALL = 0.62; // the side figures, against the big one
const ems = computed(() => {
  const sides = props.isCurrent
    ? wide(baht(props.summary.today)) + (left.value === null ? 0 : wide(baht(left.value)))
    : wide(baht(props.summary.perDay));
  return (wide(baht(props.summary.total)) + SMALL * sides).toFixed(2);
});
</script>

<style scoped>
.panel { background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; container-type: inline-size; }
.figs { --gaps: 34px; /* the space between, and the labels that are wider than their figure */
  --big: min(34px, calc((100cqw - var(--gaps)) / var(--em)));
  display: grid; grid-auto-flow: column; grid-template-rows: auto auto; justify-content: space-between; align-items: baseline; gap: 4px 12px; margin: 0; }
.figs.long { --gaps: 24px; }
.figs.ask { --gaps: 132px; }
dt { font-size: 13px; color: var(--lf-sec); white-space: nowrap; }
dd { margin: 0; font-size: calc(var(--big) * 0.62); font-weight: 700; letter-spacing: -0.02em; color: var(--lf-ink); white-space: nowrap; font-variant-numeric: tabular-nums; }
dd.big { font-size: var(--big); letter-spacing: -0.03em; line-height: 1.15; }
.left { font: inherit; letter-spacing: inherit; color: inherit; border: 0; background: none; padding: 10px 8px; margin: -10px -8px; min-width: 40px; cursor: pointer; }
.neg, .red { color: var(--lf-red); }
.ask-cell { align-self: center; }

.bar { height: 8px; margin: 14px 0 8px; border-radius: 4px; background: var(--lf-track); overflow: hidden; }
.bar span { display: block; height: 100%; border-radius: 4px; background: var(--lf-tint); }
.bar span.over { background: var(--lf-red); }
.line { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 0; font-size: 14px; color: var(--lf-ink); }
.line .red { font-weight: 600; }
.none { margin-top: 12px; }
.pill { min-height: 40px; padding: 6px 14px; border: 1px solid var(--lf-edge); border-radius: 99px; background: #fff; color: var(--lf-ink); font: inherit;
  font-size: 13px; font-weight: 600; line-height: 1.2; letter-spacing: 0; cursor: pointer; }
.pill.two { width: 88px; padding: 4px 8px; white-space: normal; }
</style>
