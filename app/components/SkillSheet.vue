<!-- components/SkillSheet.vue — the sheet itself: one row per look, effect or tool, with its before and after.
     Tools that do the same job sit together, and he picks one. Ticked rows can be compared large. On a phone each row is a card. -->
<template>
  <div class="ss">
    <div class="tools">
      <label class="find"><UiIcon name="search" :size="18" /><input v-model="q" type="search" placeholder="Search" aria-label="Search the sheet" enterkeyhint="search" /></label>
      <label class="sw"><input v-model="shown" type="checkbox" />Only with pictures</label>
    </div>
    <div class="chips" role="group" aria-label="Group">
      <button v-for="c in chips" :key="c.name" type="button" :aria-pressed="group === c.key" @click="group = c.key">{{ c.name }}<em>{{ c.n }}</em></button>
    </div>

    <div v-if="loading" class="sk" aria-label="Loading" />
    <p v-else-if="data && !sections.length" class="empty">{{ all.length ? "Nothing in the sheet matches that." : "The sheet is empty. Ask Claude to save the first tool to it." }}</p>

    <section v-for="g in sections" :key="g.name">
      <h2>{{ g.name }}</h2>
      <div class="sheet" role="table" :aria-label="g.name">
        <div class="row head" role="row">
          <span role="columnheader"><span class="sr">Compare</span></span><span role="columnheader">Before</span><span role="columnheader">After</span><span role="columnheader">Name</span>
          <span role="columnheader">What it changes</span><span role="columnheader">Watch out</span><span class="cost" role="columnheader">Cost</span><span role="columnheader">Status</span>
        </div>
        <template v-for="b in g.blocks" :key="b.job + b.skills[0]!.id">
          <div v-if="b.rivals" class="job" role="row">
            <span role="cell"><b>{{ b.job }}</b> {{ b.skills.length > 1 ? `${b.skills.length} tools do this` : "" }}</span>
            <button v-if="b.skills.length > 1" type="button" @click="compareJob(b.skills)">Compare them</button>
          </div>
          <div v-for="s in b.skills" :key="s.id" class="row" :class="{ rival: b.rivals, out: s.status === 'dropped' }" role="row">
            <span class="tick" role="cell"><input type="checkbox" :checked="picked.includes(s.id)" :aria-label="`Compare ${s.name}`" @change="(e) => toggle(s, e.target as HTMLInputElement)" /></span>
            <button type="button" class="pic b" tabindex="-1" aria-hidden="true" @click="open = s.id"><SkillMedia :picture="s.samples[0]?.before" :alt="`${s.name}, before`"><i /></SkillMedia></button>
            <button type="button" class="pic a" :aria-label="`Open ${s.name}`" @click="open = s.id">
              <SkillMedia :picture="s.samples[0]?.after" :video="s.samples[0]?.video" :alt="`${s.name}, after`">Not tested</SkillMedia>
            </button>
            <span class="name" role="rowheader"><button type="button" @click="open = s.id">{{ s.name }}</button><code>{{ s.slug }}</code></span>
            <span class="does" role="cell">{{ s.does }}</span>
            <span class="catch" role="cell">{{ s.catch }}</span>
            <span class="cost" role="cell">{{ s.cost }}</span>
            <span class="state" role="cell">
              <template v-if="b.rivals">
                <button type="button" class="use" :aria-pressed="s.chosen" @click="choose(s)"><UiIcon v-if="s.chosen" name="check" :size="16" />{{ s.chosen ? "Your pick" : "Use this one" }}</button>
                <small v-if="s.suggested && !s.chosen" class="sug">Claude's pick</small>
              </template>
              <small :class="s.status">{{ STATUS_LABEL[s.status] }}</small>
              <a v-if="s.status !== 'tested' && s.link" :href="s.link" target="_blank" rel="noopener">See examples</a>
            </span>
          </div>
        </template>
      </div>
    </section>

    <div v-if="picked.length" class="bar" role="region" aria-label="Compare">
      <span>{{ picked.length }} ticked</span>
      <button type="button" class="clear" @click="picked = []">Clear</button>
      <button type="button" class="lf-btn" :disabled="picked.length < 2" @click="comparing = true">Compare</button>
    </div>

    <SkillCompare :open="comparing" :skills="chosenRows" @close="comparing = false" @choose="choose" @open="(s) => { comparing = false; open = s.id; }" />
    <SkillView :skill="current" :rivals="!!current?.job && rivalsOf(current) > 1" :send="send" @close="open = ''" @choose="choose" @error="(m) => emit('error', m)" @saved="saved" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useLifeTab } from "~/composables/useLifeQuery";
import { SKILL_GROUPS, STATUS_LABEL, blocks, matches, type Skill } from "#shared/skills";

const emit = defineEmits<{ error: [string]; message: [string]; count: [string] }>();
const { data, loading, set, send, refresh } = useLifeTab<{ skills: Skill[] }>("skills", (m) => emit("error", m));
const all = computed(() => data.value?.skills ?? []);
const tested = computed(() => all.value.filter((s) => s.samples.length).length);
watch([all, tested], () => emit("count", all.value.length ? `${all.value.length} in the sheet, ${tested.value} with pictures` : ""), { immediate: true });

// ---------- which rows ----------
const q = ref(""), group = ref(""), shown = ref(false);
const found = computed(() => all.value.filter((s) => (!shown.value || s.samples.length) && (!q.value.trim() || matches(s, q.value))));
const chips = computed(() => [
  { key: "", name: "All", n: found.value.length },
  ...SKILL_GROUPS.map((g) => ({ key: g as string, name: g as string, n: found.value.filter((s) => s.group === g).length })).filter((c) => c.n || c.key === group.value),
]);
const sections = computed(() => SKILL_GROUPS.filter((g) => !group.value || g === group.value)
  .map((name) => ({ name, blocks: blocks(found.value.filter((s) => s.group === name), all.value) })).filter((g) => g.blocks.length));

// ---------- one row, large ----------
const open = ref("");
const current = computed(() => all.value.find((s) => s.id === open.value) ?? null);
const rivalsOf = (s: Skill) => all.value.filter((x) => x.job === s.job && x.status !== "dropped").length;

// ---------- a few side by side ----------
const picked = ref<string[]>([]), comparing = ref(false);
const chosenRows = computed(() => picked.value.map((id) => all.value.find((s) => s.id === id)).filter((s): s is Skill => !!s));
function toggle(s: Skill, box: HTMLInputElement) {
  if (picked.value.includes(s.id)) picked.value = picked.value.filter((x) => x !== s.id);
  else if (picked.value.length < 4) picked.value = [...picked.value, s.id];
  else { box.checked = false; emit("error", "Four at a time. Untick one first."); }
}
function compareJob(list: Skill[]) {
  picked.value = list.slice(0, 4).map((s) => s.id);
  comparing.value = true;
}

// ---------- his pick ----------
const mark = (job: string, id: string) => set((d) => ({ ...d, skills: d.skills.map((s) => (s.job === job ? { ...s, chosen: s.id === id } : s)) }));
async function choose(s: Skill) {
  const was = all.value.find((x) => x.job === s.job && x.chosen)?.id ?? "";
  const chosen = !s.chosen;
  mark(s.job, chosen ? s.id : "");
  try {
    await send(`/api/admin/skills/${s.id}`, { method: "PATCH", body: { chosen } });
  } catch (e) {
    mark(s.job, was);
    emit("error", (e as Error).message);
  }
}
async function saved(message: string) {
  await refresh();
  emit("message", message);
}
</script>

<style scoped>
.ss { font-size: 15px; line-height: 20px; padding-bottom: 88px; }
.ss button, .ss input { font: inherit; }
.tools { display: flex; align-items: center; gap: 12px 24px; flex-wrap: wrap; }
.find { flex: 1; min-width: 200px; max-width: 420px; display: flex; align-items: center; gap: 10px; height: 48px; padding: 0 16px; box-sizing: border-box; border-radius: 24px; background: var(--lf-card); color: var(--lf-sec); }
.find input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; font-size: 17px; color: var(--lf-ink); }
.find:focus-within { outline: 2px solid var(--lf-tint); }
.sw { display: inline-flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; }
.sw input, .tick input { width: 20px; height: 20px; margin: 0; accent-color: var(--lf-tint); cursor: pointer; }
.chips { display: flex; gap: 8px; margin: 12px -16px 0; padding: 0 16px 4px; overflow-x: auto; scrollbar-width: none; }
.chips button { flex: none; min-height: 44px; padding: 0 16px; border: 0; border-radius: 22px; background: var(--lf-card); color: var(--lf-ink); cursor: pointer; }
.chips button[aria-pressed="true"] { background: var(--lf-tint); color: #fff; font-weight: 600; }
.chips em { margin-left: 8px; font-style: normal; font-weight: 400; color: var(--lf-sec); font-variant-numeric: tabular-nums; }
.chips button[aria-pressed="true"] em { color: var(--lf-mid); }
.sk { height: 420px; margin-top: 20px; border-radius: var(--lf-r); background: var(--lf-track); }
.empty { margin: 32px 0; font-size: 17px; line-height: 24px; color: var(--lf-sec); }
h2 { margin: 32px 0 12px; font-size: 22px; line-height: 28px; font-weight: 700; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
button:focus-visible, a:focus-visible, .tick input:focus-visible { outline: 2px solid var(--lf-tint); outline-offset: 2px; }

/* ---------- phone: a card per row ---------- */
.sheet { display: grid; gap: 16px; }
.row.head { display: none; }
.row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: "b a" "name tick" "does does" "state state"; gap: 10px 8px; padding: 12px 12px 16px; border-radius: var(--lf-r); background: var(--lf-card); }
.b { grid-area: b; } .a { grid-area: a; } .name { grid-area: name; } .tick { grid-area: tick; } .does { grid-area: does; } .state { grid-area: state; }
.catch, .cost { display: none; }
.pic { display: block; padding: 0; border: 0; border-radius: 14px; background: none; cursor: pointer; --sm-r: 14px; }
.name { grid-column: 1 / 3; padding: 0 52px 0 4px; }
.name button { display: block; padding: 0; border: 0; background: none; color: var(--lf-ink); font-size: 17px; line-height: 22px; font-weight: 600; text-align: left; cursor: pointer; }
.name code { font: inherit; font-size: 13px; line-height: 18px; color: var(--lf-sec); overflow-wrap: anywhere; }
.tick { position: relative; z-index: 1; justify-self: end; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; }
.does { padding: 0 4px; }
.state { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 0 4px; }
small { font-size: 13px; line-height: 18px; color: var(--lf-sec); }
small.tested { color: var(--lf-tint); font-weight: 600; }
.sug { padding: 3px 10px; border-radius: 12px; background: var(--lf-soft); color: var(--lf-tint); font-weight: 600; }
.state a { color: var(--lf-tint); font-size: 13px; line-height: 18px; text-decoration: underline; text-underline-offset: 2px; }
.use { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 16px; border: 1px solid var(--lf-edge); border-radius: 22px; background: none; color: var(--lf-ink); font-weight: 600 !important; cursor: pointer; }
.use[aria-pressed="true"] { border-color: var(--lf-tint); background: var(--lf-tint); color: #fff; }
.out { opacity: 0.55; }
.job { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 4px 0; color: var(--lf-sec); }
.job b { color: var(--lf-ink); margin-right: 8px; }
.job button { min-height: 44px; padding: 0 4px; border: 0; background: none; color: var(--lf-tint); font-weight: 600; cursor: pointer; }

/* ---------- computer: a spreadsheet ---------- */
@media (min-width: 900px) {
  .chips { flex-wrap: wrap; margin: 16px 0 0; padding: 0; overflow: visible; }
  .sheet { display: block; border-radius: var(--lf-r); background: var(--lf-card); }
  .row { --pic: 150px; grid-template-columns: 24px var(--pic) var(--pic) minmax(120px, 0.8fr) minmax(150px, 1.35fr) minmax(130px, 1.1fr) 112px; grid-template-areas: none; align-items: center; gap: 0 16px; padding: 12px 20px; border-radius: 0; background: none; border-top: 1px solid var(--lf-line); }
  .row > * { grid-area: auto; }
  .row.head { display: grid; position: sticky; top: 0; z-index: 4; padding: 12px 20px; border: 0; border-radius: var(--lf-r) var(--lf-r) 0 0; background: var(--lf-card); box-shadow: 0 1px 0 var(--lf-line); font-size: 13px; line-height: 18px; color: var(--lf-sec); }
  .head + .row, .head + .job { border-top: 0; }
  .catch { display: block; color: var(--lf-sec); }
  .name, .does, .state { padding: 0; }
  .name { grid-column: auto; }
  .tick { width: 24px; }
  .tick input { width: 22px; height: 22px; }
  .state { flex-direction: column; align-items: flex-start; gap: 6px; }
  .use { min-height: 38px; padding: 0 10px; white-space: nowrap; font-size: 14px !important; }
  .job { padding: 14px 20px 10px; border-top: 1px solid var(--lf-line); background: var(--lf-bg); box-shadow: inset 0 0 0 4px var(--lf-card); border-radius: 14px; }
  .job button { min-height: 32px; }
  .job + .row { border-top: 0; }
  .row:not(.head):hover { background: #fafbf9; }
  .row:last-child { border-radius: 0 0 var(--lf-r) var(--lf-r); }
}
@media (min-width: 1240px) {
  .row { --pic: 192px; grid-template-columns: 24px var(--pic) var(--pic) minmax(120px, 0.8fr) minmax(150px, 1.35fr) minmax(130px, 1.1fr) 82px 128px; }
  .cost { display: block; color: var(--lf-sec); }
}

/* ---------- what's ticked ---------- */
.bar { position: fixed; z-index: 20; left: 50%; bottom: calc(env(safe-area-inset-bottom) + 20px); transform: translateX(-50%); display: flex; align-items: center; gap: 8px; padding: 8px 8px 8px 22px; border-radius: 32px; background: var(--lf-ink); color: #fff; box-shadow: 0 10px 34px rgba(0, 0, 0, 0.22); white-space: nowrap; }
.bar .lf-btn { width: auto; min-height: 48px; font-size: 15px; font-weight: 600; }
.bar .lf-btn:disabled { background: #333a36; color: #a9b5ad; }
.clear { min-height: 48px; padding: 0 12px; border: 0; background: none; color: #cfd8d0; cursor: pointer; }
</style>
