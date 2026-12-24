<!-- components/WorkoutPicker.vue — search the exercise library (and his own exercises).
     mode "add": each row has a + to add it to the plan being edited; the sheet stays
     open so several can be added in a row. mode "browse": just look things up.
     The bottom of the list lets him add his own exercise when the library hasn't got it. -->
<template>
  <WorkoutSheet :title="mode === 'add' ? 'Add exercises' : 'Exercises'" full @close="emit('close')">
    <template v-if="mode === 'add' && addedNow" #head>
      <span class="count">{{ addedNow }} added</span>
    </template>

    <div class="filters">
      <label class="search">
        <UiIcon name="search" :size="17" />
        <input ref="searchEl" v-model="q" type="search" enterkeyhint="search" placeholder="Search, e.g. pull up, plank, lunge"
          aria-label="Search exercises" autocomplete="off" />
        <button v-if="q" type="button" class="clear" aria-label="Clear search" @click="q = ''"><UiIcon name="x" :size="15" /></button>
      </label>
      <div class="chips" role="group" aria-label="Equipment">
        <button type="button" class="chip" :class="{ on: !equipment }" @click="equipment = ''">Any equipment</button>
        <button v-for="f in EQUIPMENT_FILTERS" :key="f.key" type="button" class="chip" :class="{ on: equipment === f.key }"
          :aria-pressed="equipment === f.key" @click="equipment = equipment === f.key ? '' : f.key">{{ f.label }}</button>
      </div>
      <div class="chips" role="group" aria-label="Muscle">
        <button type="button" class="chip" :class="{ on: !muscle }" @click="muscle = ''">All muscles</button>
        <button v-for="m in MUSCLES" :key="m" type="button" class="chip cap" :class="{ on: muscle === m }"
          :aria-pressed="muscle === m" @click="muscle = muscle === m ? '' : m">{{ m }}</button>
      </div>
    </div>

    <p class="muted small" aria-live="polite">{{ loading ? "Searching…" : `${total} exercise${total === 1 ? "" : "s"}` }}</p>
    <ul class="results">
      <li v-for="ex in items" :key="ex.id" class="row">
        <button type="button" class="open" :aria-label="`${ex.name}: see how to do it`" @click="detail = ex">
          <WorkoutPhotos :exercise="ex" size="thumb" />
          <span class="txt">
            <span class="nm">{{ ex.name }}<span v-if="ex.custom" class="mine">yours</span></span>
            <span class="sub">{{ ex.primary.join(", ") || "Other" }}, {{ eqLabel(ex.equipment) }}</span>
          </span>
        </button>
        <button v-if="mode === 'add'" type="button" class="add" :class="{ in: added.includes(ex.id), flash: flashed === ex.id }"
          :aria-label="`Add ${ex.name} to the plan`" @click="add(ex)">
          <UiIcon :name="flashed === ex.id ? 'check' : 'plus'" :size="18" />
        </button>
      </li>
    </ul>
    <button v-if="items.length < total" type="button" class="more" :disabled="loading" @click="search(true)">Show more</button>

    <!-- Own exercise -->
    <section class="own">
      <button v-if="!creating" type="button" class="own-open" @click="startCreate">
        <UiIcon name="plus" :size="16" /> Can't find it? Add your own exercise
      </button>
      <form v-else class="own-form" @submit.prevent="create">
        <h3>Your own exercise</h3>
        <label class="lbl">Name<input v-model="form.name" class="in" maxlength="80" required placeholder="e.g. Bicep curl on pull-up bar" /></label>
        <div class="lbl">Main muscles
          <div class="chips wrap">
            <button v-for="m in MUSCLES" :key="m" type="button" class="chip cap" :class="{ on: form.muscles.includes(m) }"
              :aria-pressed="form.muscles.includes(m)" @click="toggleMuscle(m)">{{ m }}</button>
          </div>
        </div>
        <label class="lbl">Equipment<input v-model="form.equipment" class="in" maxlength="30" placeholder="body only" /></label>
        <label class="lbl">How to do it (one step per line)
          <textarea v-model="form.steps" class="in" rows="4" placeholder="Hang from the bar with palms facing you.&#10;Pull up only with your arms…" />
        </label>
        <label class="lbl">Video link (optional)<input v-model="form.videoUrl" class="in" type="url" inputmode="url" placeholder="https://youtube.com/…" /></label>
        <div class="own-actions">
          <button type="button" class="ghost" @click="creating = false">Cancel</button>
          <button type="submit" class="btn" :disabled="!form.name.trim() || saving">{{ saving ? "Saving…" : mode === "add" ? "Save and add" : "Save" }}</button>
        </div>
      </form>
    </section>

    <WorkoutExerciseSheet v-if="detail" :exercise="detail" :action-label="mode === 'add' ? 'Add to plan' : undefined" can-delete
      @close="detail = null" @action="add($event); detail = null" @delete="remove" />
  </WorkoutSheet>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from "vue";
import { EQUIPMENT_FILTERS, MUSCLES, type Exercise } from "#shared/workouts";

const props = withDefaults(defineProps<{ mode?: "add" | "browse"; added?: string[] }>(), { mode: "browse", added: () => [] });
const emit = defineEmits<{ close: []; add: [Exercise]; changed: []; error: [string] }>();

const PREF = "life.workout.equipment";
const q = ref("");
const muscle = ref("");
// He trains at home, so bodyweight is the first filter; the last choice is remembered.
const equipment = ref("body");
const items = ref<Exercise[]>([]);
const total = ref(0);
const loading = ref(false);
const detail = ref<Exercise | null>(null);
const addedNow = ref(0);
const flashed = ref("");
const searchEl = ref<HTMLInputElement | null>(null);

const eqLabel = (e: string) => (e === "body only" ? "bodyweight" : e || "—");
const errText = (e: unknown) => (e as { data?: { message?: string } })?.data?.message || (e as Error)?.message || "Something went wrong";

let seq = 0;
async function search(more = false) {
  const my = ++seq;
  loading.value = true;
  try {
    const r = await $fetch<{ total: number; items: Exercise[] }>("/api/admin/life/workouts/exercises", {
      query: { q: q.value.trim() || undefined, muscle: muscle.value || undefined, equipment: equipment.value || undefined, limit: 30, offset: more ? items.value.length : 0 },
    });
    if (my !== seq) return;
    total.value = r.total;
    items.value = more ? [...items.value, ...r.items] : r.items;
  } catch (e) {
    emit("error", errText(e));
  } finally {
    if (my === seq) loading.value = false;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
watch(q, () => {
  clearTimeout(timer);
  timer = setTimeout(() => search(), 220);
});
watch([muscle, equipment], () => {
  try { localStorage.setItem(PREF, equipment.value); } catch { /* private mode */ }
  search();
});

function add(ex: Exercise) {
  if (props.mode !== "add") return;
  emit("add", ex);
  addedNow.value++;
  flashed.value = ex.id;
  if (navigator.vibrate) navigator.vibrate(10);
  setTimeout(() => flashed.value === ex.id && (flashed.value = ""), 900);
}

// ---- own exercise ----
const creating = ref(false);
const saving = ref(false);
const form = reactive({ name: "", muscles: [] as string[], equipment: "body only", steps: "", videoUrl: "" });
function startCreate() {
  Object.assign(form, { name: q.value.trim(), muscles: muscle.value ? [muscle.value] : [], equipment: "body only", steps: "", videoUrl: "" });
  creating.value = true;
}
function toggleMuscle(m: string) {
  form.muscles = form.muscles.includes(m) ? form.muscles.filter((x) => x !== m) : [...form.muscles, m];
}
async function create() {
  saving.value = true;
  try {
    const ex = await $fetch<Exercise>("/api/admin/life/workouts/exercises", {
      method: "POST",
      body: { name: form.name.trim(), muscles: form.muscles, equipment: form.equipment, steps: form.steps.split("\n"), videoUrl: form.videoUrl.trim() || null },
    });
    creating.value = false;
    emit("changed");
    if (props.mode === "add") add(ex);
    q.value = ex.name;
  } catch (e) {
    emit("error", errText(e));
  } finally {
    saving.value = false;
  }
}
async function remove(ex: Exercise) {
  try {
    await $fetch(`/api/admin/life/workouts/exercises/${encodeURIComponent(ex.id)}`, { method: "DELETE" });
    detail.value = null;
    emit("changed");
    search();
  } catch (e) {
    emit("error", errText(e));
  }
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(PREF);
    if (saved !== null) equipment.value = saved;
  } catch { /* private mode */ }
  search();
  // Phones: don't pop the keyboard over the list straight away.
  if (window.matchMedia("(min-width: 760px)").matches) searchEl.value?.focus();
});
</script>

<style scoped>
.count { font-size: 13px; font-weight: 700; color: var(--lf-tint); background: var(--lf-soft); padding: 5px 10px; border-radius: 99px; white-space: nowrap; }
.filters { position: sticky; top: -6px; z-index: 2; background: var(--lf-bg); padding: 6px 0 8px; margin: -6px 0 0; display: grid; gap: 8px; }
.search { display: flex; align-items: center; gap: 8px; border: 1px solid var(--lf-edge); border-radius: 12px; background: #fff; padding: 0 10px 0 12px; color: var(--lf-sec); }
.search input { flex: 1; min-width: 0; border: 0; outline: 0; font-size: 16px; padding: 12px 0; background: transparent; color: var(--lf-ink); }
.search input::-webkit-search-cancel-button { display: none; }
.clear { border: 0; background: var(--lf-bg); color: var(--lf-ink); width: 26px; height: 26px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.chips { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; margin: 0 -18px; padding: 0 18px; }
.chips::-webkit-scrollbar { display: none; }
.chips.wrap { flex-wrap: wrap; overflow: visible; margin: 6px 0 0; padding: 0; }
.chip { flex: none; border: 1px solid var(--lf-edge); background: #fff; color: var(--lf-ink); border-radius: 99px; padding: 7px 12px; font-size: 13px; cursor: pointer; white-space: nowrap; }
.chip.cap { text-transform: capitalize; }
.chip.on { background: var(--lf-tint); border-color: var(--lf-tint); color: #fff; }
.muted { color: var(--lf-sec); }
.small { font-size: 12px; margin: 4px 0 6px; }
.results { list-style: none; margin: 0; padding: 0; }
.row { display: flex; align-items: center; gap: 8px; border-bottom: 1px solid var(--lf-line); }
.open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; border: 0; background: none; padding: 10px 0; text-align: left; cursor: pointer; color: inherit; }
.txt { min-width: 0; display: grid; gap: 2px; }
.nm { font-size: 15px; font-weight: 600; color: var(--lf-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mine { font-size: 11px; font-weight: 600; margin-left: 6px; padding: 2px 7px; border-radius: 99px; background: var(--lf-bg); color: var(--lf-sec); vertical-align: 2px; }
.sub { font-size: 13px; color: var(--lf-sec); text-transform: capitalize; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.add { flex: none; width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--lf-edge); background: #fff; color: var(--lf-ink); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.add.in { border-color: var(--lf-tint); }
.add.flash { background: var(--lf-tint); color: #fff; border-color: var(--lf-tint); }
.more { display: block; width: 100%; margin: 12px 0 0; padding: 12px; border: 1px solid var(--lf-edge); background: #fff; border-radius: 12px; font-size: 14px; font-weight: 600; cursor: pointer; }
.own { margin-top: 22px; }
.own-open { display: inline-flex; align-items: center; gap: 8px; border: 1px dashed var(--lf-edge); background: none; border-radius: 12px; padding: 12px 14px; width: 100%; font-size: 14px; font-weight: 600; color: var(--lf-ink); cursor: pointer; }
.own-form { display: grid; gap: 12px; background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; }
.own-form h3 { margin: 0; font-size: 15px; }
.lbl { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: var(--lf-sec); }
.in { font: inherit; font-size: 16px; font-weight: 400; color: var(--lf-ink); padding: 10px 12px; border: 1px solid var(--lf-edge); border-radius: 10px; background: #fff; min-width: 0; }
textarea.in { resize: vertical; line-height: 1.5; }
.own-actions { display: flex; justify-content: flex-end; gap: 8px; }
.btn { border: 0; border-radius: 10px; background: var(--lf-tint); color: #fff; font-size: 15px; font-weight: 700; padding: 11px 16px; cursor: pointer; }
.btn:disabled { opacity: 0.4; cursor: default; }
.ghost { border: 1px solid var(--lf-edge); background: #fff; border-radius: 10px; padding: 11px 16px; font-size: 15px; cursor: pointer; }
</style>
