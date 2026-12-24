<!-- components/LifeRow.vue — one line in a white group. With `check` it has a circle on the left that ticks it off
     (emits "check"); the rest of the line emits "open", or ticks too when there's nothing to open. -->
<template>
  <li class="lf-row" :class="{ tall: !!sub }">
    <button v-if="check !== undefined" type="button" class="tick" role="checkbox" :aria-checked="check" :aria-label="title" @click="emit('check')">
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <template v-if="check"><circle cx="12" cy="12" r="12" class="on" /><path d="M7 12.4l3.4 3.4L17 9" /></template>
        <circle v-else cx="12" cy="12" r="11.2" class="off" />
      </svg>
    </button>
    <span v-else-if="icon" class="lead"><span class="tile"><LifeIcon :name="icon" :size="19" /></span></span>
    <span v-else-if="plus" class="lead"><svg width="18" height="18" viewBox="0 0 18 18" class="plus" aria-hidden="true"><path d="M9 1.5v15M1.5 9h15" /></svg></span>
    <button type="button" class="main" :class="{ bare: check === undefined && !icon && !plus }" @click="opens || check === undefined ? emit('open') : emit('check')">
      <span class="text">
        <span class="t" :class="{ done: check, tint: plus, red }">{{ title }}</span>
        <span v-if="sub" class="s">{{ sub }}</span>
        <span v-if="share !== undefined" class="bar" aria-hidden="true"><i :style="{ width: Math.min(1, share) * 100 + '%' }" /></span>
      </span>
      <span v-if="right" class="r">{{ right }}</span>
      <svg v-if="chevron" width="8" height="14" viewBox="0 0 8 14" class="chev" aria-hidden="true"><path d="M1.2 1.2L6.8 7l-5.6 5.8" /></svg>
    </button>
  </li>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  title: string; sub?: string; right?: string;
  check?: boolean; opens?: boolean; icon?: string; plus?: boolean; chevron?: boolean; red?: boolean;
  /** A thin bar under the text, 0 to 1. */
  share?: number;
}>(), { check: undefined }); // a missing boolean would otherwise be false
const emit = defineEmits<{ check: []; open: [] }>();
</script>

<style scoped>
.lf-row { display: flex; align-items: stretch; min-height: 52px; }
.lf-row.tall { min-height: 68px; }
button { border: 0; background: none; padding: 0; color: inherit; cursor: pointer; text-align: left; }
.tick { flex: none; display: flex; align-items: center; width: calc(var(--lf-x, 20px) + 36px); padding-left: var(--lf-x, 20px); box-sizing: border-box; }
.lead { flex: none; display: flex; align-items: center; justify-content: center; width: 24px; margin: 0 12px 0 var(--lf-x, 20px); }
.lead:has(.tile) { width: 30px; }
.tile { display: flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 8px; background: var(--lf-soft); color: var(--lf-tint); }
.on { fill: var(--lf-tint); }
.off { fill: none; stroke: var(--lf-ring); stroke-width: 1.6; }
.tick path { fill: none; stroke: #fff; stroke-width: 2.3; stroke-linecap: round; stroke-linejoin: round; }
.plus path { fill: none; stroke: var(--lf-tint); stroke-width: 2.2; stroke-linecap: round; }
.main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 8px var(--lf-x, 20px) 8px 0; border-bottom: 1px solid var(--lf-line); }
.main.bare { margin-left: var(--lf-x, 20px); }
.lf-row:last-child .main { border-bottom: 0; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.t { overflow-wrap: anywhere; }
.t.done { color: var(--lf-sec); }
.t.tint { color: var(--lf-tint); }
.t.red { color: var(--lf-red); }
.s { font-size: 15px; line-height: 20px; color: var(--lf-sec); }
.r { flex: none; color: var(--lf-sec); white-space: nowrap; font-variant-numeric: tabular-nums; }
.main:has(.bar) { padding-top: 14px; padding-bottom: 14px; }
.main:has(.bar) .r { min-width: 88px; text-align: right; } /* so the bars line up */
.chev { flex: none; }
.chev path { fill: none; stroke: var(--lf-ring); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.bar { height: 4px; margin: 6px 0 2px; border-radius: 2px; background: var(--lf-track); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: 2px; background: var(--lf-tint); }
.tick:focus-visible, .main:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: -3px; border-radius: 12px; }
</style>
