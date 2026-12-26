<!-- components/SkillCompare.vue — two to four rows, large and side by side, on the same test when they share one. -->
<template>
  <UiSheet :open="open" :title="title" wide @close="emit('close')">
    <div class="sc">
      <label v-if="before" class="sw"><input v-model="showBefore" type="checkbox" />Show the before too</label>
      <ul :class="`n${tiles}`">
        <li v-if="before && showBefore"><SkillMedia :picture="before" alt="Before" /><div class="t"><b>Before</b></div></li>
        <li v-for="s in skills" :key="s.id">
          <SkillMedia :picture="sampleOf(s)?.after" :video="sampleOf(s)?.video" :alt="s.name">Not tested yet</SkillMedia>
          <div class="t"><b>{{ s.name }}</b><span v-if="s.chosen" class="mark pick">Your pick</span><span v-else-if="s.suggested" class="mark">Claude's pick</span></div>
          <p>{{ s.does }}</p>
          <dl>
            <template v-if="s.catch"><dt>Watch out</dt><dd>{{ s.catch }}</dd></template>
            <template v-if="s.cost"><dt>Cost</dt><dd>{{ s.cost }}</dd></template>
            <template v-if="s.needs"><dt>Needs</dt><dd>{{ s.needs }}</dd></template>
            <template v-if="s.note"><dt>Result</dt><dd>{{ s.note }}</dd></template>
          </dl>
          <button v-if="job" type="button" class="lf-btn" :class="{ soft: s.chosen }" :aria-pressed="s.chosen" @click="emit('choose', s)">{{ s.chosen ? "Your pick" : "Use this one" }}</button>
          <button v-else type="button" class="lf-btn soft" @click="emit('open', s)">Open</button>
        </li>
      </ul>
    </div>
  </UiSheet>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Skill } from "#shared/skills";

const props = defineProps<{ open: boolean; skills: Skill[] }>();
const emit = defineEmits<{ close: []; choose: [s: Skill]; open: [s: Skill] }>();
const showBefore = ref(true);
// Two and the before fit next to each other. With more, the before would push the rest off the screen.
watch(() => [props.open, props.skills.length] as const, ([, n]) => { showBefore.value = n < 3; });

/** What all of them were tried on, or else each one's first result. */
const shared = computed(() => props.skills[0]?.samples.map((x) => x.subject).find((sub) => props.skills.every((s) => s.samples.some((x) => x.subject === sub))));
const sampleOf = (s: Skill) => s.samples.find((x) => x.subject === shared.value) ?? s.samples[0];
/** The same before for all of them, or none: different ones would only confuse. */
const before = computed(() => {
  const b = props.skills.map((s) => sampleOf(s)?.before).filter(Boolean);
  return b.length && new Set(b).size === 1 ? b[0]! : "";
});
const job = computed(() => (props.skills[0]?.job && props.skills.every((s) => s.job === props.skills[0]!.job) ? props.skills[0]!.job : ""));
const title = computed(() => job.value || `Compare ${props.skills.length}`);
const tiles = computed(() => props.skills.length + (before.value && showBefore.value ? 1 : 0));
</script>

<style scoped>
.sc { font-size: 15px; line-height: 20px; }
.sw { display: inline-flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; }
.sw input { width: 20px; height: 20px; margin: 0; accent-color: var(--lf-tint); }
ul { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 24px 20px; }
@media (min-width: 700px) { ul { grid-template-columns: repeat(2, minmax(0, 1fr)); } .n3, .n5 { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
li { display: flex; flex-direction: column; gap: 10px; min-width: 0; --sm-r: 16px; }
.t { display: flex; align-items: center; gap: 10px; min-height: 24px; font-size: 17px; line-height: 22px; }
.mark { padding: 3px 10px; border-radius: 12px; background: var(--lf-bg); color: var(--lf-sec); font-size: 13px; line-height: 18px; font-weight: 600; }
.mark.pick { background: var(--lf-soft); color: var(--lf-tint); }
p { margin: 0; }
dl { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 6px 10px; margin: 0; }
dt { color: var(--lf-sec); } dd { margin: 0; }
.lf-btn { margin-top: auto; min-height: 48px; font: inherit; font-size: 15px; font-weight: 600; }
</style>
