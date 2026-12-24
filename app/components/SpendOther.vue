<!-- components/SpendOther.vue — money that isn't personal spending: what came in, and business costs.
     A line that is zero is left out, and so is the whole panel when both are. -->
<template>
  <section v-if="rows.length" class="panel" aria-label="Money in and business">
    <button v-for="r in rows" :key="r.group" type="button" class="row" @click="emit('pick', r.group)">
      <span class="what">
        <span class="name">{{ r.name }}</span>
        <span v-if="r.sub" class="sub">{{ r.sub }}</span>
      </span>
      <strong :class="{ green: r.group === 'in' }">{{ r.amount }}</strong>
      <UiIcon name="chevron-right" :size="16" />
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { baht, type MonthSummary } from "#shared/spending";

const props = defineProps<{ moneyIn: MonthSummary["moneyIn"]; business: MonthSummary["business"] }>();
const emit = defineEmits<{ (e: "pick", group: "in" | "business"): void }>();

const rows = computed(() => [
  ...(props.moneyIn.total ? [{ group: "in" as const, name: "Money in", amount: "+" + baht(props.moneyIn.total),
    sub: props.moneyIn.byCategory.slice(0, 2).map((c) => c.category).join(", ") }] : []),
  ...(props.business.total ? [{ group: "business" as const, name: "Business", amount: baht(props.business.total), sub: "" }] : []),
]);
</script>

<style scoped>
.panel { background: #fff; border-radius: var(--lf-r, 24px); overflow: hidden; }
.row { width: 100%; min-height: 52px; display: flex; align-items: center; gap: 8px; padding: 8px 16px 8px 20px; border: 0; background: none;
  font: inherit; font-size: 17px; color: var(--lf-ink); text-align: left; cursor: pointer; }
.row + .row { border-top: 1px solid var(--lf-line); }
.row:hover { background: var(--lf-bg); }
.row:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: -2px; border-radius: 14px; }
.row :deep(svg) { color: var(--lf-sec); }
.what { flex: 1; min-width: 0; display: grid; }
.name { font-weight: 600; }
.sub { font-size: 13px; color: var(--lf-sec); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
strong { font-weight: 700; font-variant-numeric: tabular-nums; }
.green { color: var(--lf-tint); }
</style>
