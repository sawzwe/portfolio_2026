<!-- components/WorkoutPlanEditor.vue — make or change a plan: name, which days,
     and a list of exercises, each with sets, reps or a time (for holds like planks),
     and the rest between sets. Nothing is saved until Save. -->
<template>
  <WorkoutSheet :title="plan ? 'Edit plan' : 'New plan'" full @close="tryClose">
    <div class="ed">
      <input v-model="name" class="name-in" maxlength="60" placeholder="Plan name, e.g. Pull day" aria-label="Plan name" />

      <div class="blk">
        <div class="lbl">Days <span class="muted">(optional, so it shows on those days)</span></div>
        <div class="days" role="group" aria-label="Days">
          <button v-for="(d, i) in WEEKDAYS" :key="d" type="button" class="day" :class="{ on: weekdays.includes(i + 1) }"
            :aria-pressed="weekdays.includes(i + 1)" @click="toggleDay(i + 1)">{{ d.slice(0, 2) }}</button>
        </div>
      </div>

      <div class="blk">
        <div class="lbl">Exercises <span v-if="items.length" class="muted">{{ items.length }}, about {{ estMin }} min</span></div>
        <p v-if="!items.length" class="empty">No exercises yet. Add some from the library.</p>
        <ol class="items">
          <li v-for="(it, i) in items" :key="it._k" class="it">
            <div class="it-top">
              <button type="button" class="it-open" :aria-label="`${ex(it.ref).name}: see how to do it`" @click="detail = ex(it.ref)">
                <WorkoutPhotos :exercise="ex(it.ref)" size="thumb" />
                <span class="it-name">{{ ex(it.ref).name }}</span>
              </button>
              <div class="it-tools">
                <button type="button" class="ic" :disabled="i === 0" :aria-label="`Move ${ex(it.ref).name} up`" @click="move(i, -1)"><UiIcon name="chevron-up" :size="17" /></button>
                <button type="button" class="ic" :disabled="i === items.length - 1" :aria-label="`Move ${ex(it.ref).name} down`" @click="move(i, 1)"><UiIcon name="chevron-down" :size="17" /></button>
                <button type="button" class="ic" :aria-label="`Remove ${ex(it.ref).name}`" @click="items.splice(i, 1)"><UiIcon name="trash-2" :size="16" /></button>
              </div>
            </div>
            <div class="it-ctl">
              <div class="step" role="group" :aria-label="`Sets for ${ex(it.ref).name}`">
                <button type="button" aria-label="One set fewer" @click="it.sets = clamp(it.sets - 1, 1, LIMITS.sets)"><UiIcon name="minus" :size="15" /></button>
                <span><strong>{{ it.sets }}</strong> {{ it.sets === 1 ? "set" : "sets" }}</span>
                <button type="button" aria-label="One more set" @click="it.sets = clamp(it.sets + 1, 1, LIMITS.sets)"><UiIcon name="plus" :size="15" /></button>
              </div>
              <span class="x" aria-hidden="true">×</span>
              <div class="step" role="group" :aria-label="it.timed ? 'Seconds per set' : 'Reps per set'">
                <button type="button" :aria-label="it.timed ? 'Less time' : 'One rep fewer'" @click="bump(it, -1)"><UiIcon name="minus" :size="15" /></button>
                <label class="val">
                  <input v-model.number="it.value" type="number" inputmode="numeric" min="1" :max="it.timed ? LIMITS.seconds : LIMITS.reps"
                    :aria-label="it.timed ? 'Seconds' : 'Reps'" @blur="fix(it)" />
                  <span>{{ it.timed ? "s" : "reps" }}</span>
                </label>
                <button type="button" :aria-label="it.timed ? 'More time' : 'One more rep'" @click="bump(it, 1)"><UiIcon name="plus" :size="15" /></button>
              </div>
              <div class="seg" role="group" aria-label="Count reps or time">
                <button type="button" :class="{ on: !it.timed }" :aria-pressed="!it.timed" @click="setTimed(it, false)">Reps</button>
                <button type="button" :class="{ on: it.timed }" :aria-pressed="it.timed" @click="setTimed(it, true)">Time</button>
              </div>
              <label class="rest">
                <UiIcon name="timer" :size="15" />
                <select v-model.number="it.rest" :aria-label="`Rest after each set of ${ex(it.ref).name}`">
                  <option v-for="r in REST_CHOICES" :key="r" :value="r">{{ r ? restLabel(r) : "No rest timer" }}</option>
                </select>
              </label>
            </div>
            <input v-model="it.note" class="it-note" maxlength="200" :placeholder="'Note, e.g. slow on the way down'" :aria-label="`Note for ${ex(it.ref).name}`" />
          </li>
        </ol>
        <button type="button" class="add-ex" @click="picking = true"><UiIcon name="plus" :size="18" /> Add exercises</button>
      </div>

      <div class="blk">
        <label class="lbl" for="plan-note">Plan note <span class="muted">(optional)</span></label>
        <textarea id="plan-note" v-model="note" class="note-in" rows="2" maxlength="300" placeholder="e.g. Warm up 5 min first" />
      </div>

      <button v-if="plan" type="button" class="del" @click="askDelete">
        {{ confirmDelete ? "Tap again to delete this plan" : "Delete plan" }}
      </button>
    </div>

    <template #foot>
      <div v-if="leaving" class="leave">
        <span>Leave without saving?</span>
        <button type="button" class="ghost" @click="leaving = false">Keep editing</button>
        <button type="button" class="btn warn" @click="emit('close')">Discard</button>
      </div>
      <button v-else type="button" class="btn big" :disabled="!name.trim() || saving" @click="save">
        {{ saving ? "Saving…" : "Save plan" }}
      </button>
    </template>

    <WorkoutPicker v-if="picking" mode="add" :added="items.map((i) => i.ref)" @close="picking = false" @add="addItem"
      @changed="emit('changed')" @error="emit('error', $event)" />
    <WorkoutExerciseSheet v-if="detail" :exercise="detail" @close="detail = null" />
  </WorkoutSheet>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { LIMITS, WEEKDAYS, estimateMinutes, restLabel, type Exercise, type Plan, type PlanItem } from "#shared/workouts";

const props = defineProps<{ plan: Plan | null; exercises: Record<string, Exercise> }>();
const emit = defineEmits<{ close: []; saved: [Plan, Record<string, Exercise>]; deleted: [string]; changed: []; error: [string] }>();

const REST_CHOICES = [0, 15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

interface Row { _k: number; ref: string; sets: number; timed: boolean; value: number; rest: number; note: string }
let k = 0;
const toRow = (it: PlanItem): Row => ({
  _k: ++k, ref: it.ref, sets: it.sets, timed: !!it.seconds, value: it.seconds ?? it.reps ?? 10, rest: it.rest, note: it.note,
});
const name = ref(props.plan?.name ?? "");
const weekdays = ref<number[]>([...(props.plan?.weekdays ?? [])]);
const note = ref(props.plan?.note ?? "");
const items = ref<Row[]>((props.plan?.items ?? []).map(toRow));
const known = reactive<Record<string, Exercise>>({ ...props.exercises });
const start = JSON.stringify(snapshot());

const estMin = computed(() => estimateMinutes(snapshot().items));
const picking = ref(false);
const detail = ref<Exercise | null>(null);
const saving = ref(false);
const leaving = ref(false);
const confirmDelete = ref(false);

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n) || lo));
const errText = (e: unknown) => (e as { data?: { message?: string } })?.data?.message || (e as Error)?.message || "Something went wrong";
const MISSING: Exercise = { id: "", name: "Missing exercise", custom: true, level: "", equipment: "", category: "", primary: [], secondary: [], steps: [], img: 0, videoUrl: null };
const ex = (ref: string) => known[ref] ?? { ...MISSING, id: ref };

function toggleDay(d: number) {
  weekdays.value = weekdays.value.includes(d) ? weekdays.value.filter((x) => x !== d) : [...weekdays.value, d].sort();
}
function move(i: number, dir: number) {
  const a = items.value;
  const [row] = a.splice(i, 1);
  a.splice(i + dir, 0, row!);
}
function bump(it: Row, dir: number) {
  if (!it.timed) it.value = clamp(it.value + dir, 1, LIMITS.reps);
  else {
    const step = it.value >= 60 ? 15 : 5;
    it.value = clamp(it.value + dir * step, 5, LIMITS.seconds);
  }
}
function fix(it: Row) {
  it.value = clamp(it.value, 1, it.timed ? LIMITS.seconds : LIMITS.reps);
}
function setTimed(it: Row, timed: boolean) {
  if (it.timed === timed) return;
  it.timed = timed;
  it.value = timed ? 30 : 10;
}

/** Holds (planks, hangs) start as timed; everything else as reps. */
function addItem(e: Exercise) {
  known[e.id] = e;
  const timed = /plank|hold|hang|wall sit|stretch/i.test(e.name) || e.category === "stretching";
  items.value.push({ _k: ++k, ref: e.id, sets: 3, timed, value: timed ? 30 : 10, rest: timed ? 60 : 90, note: "" });
}

function snapshot() {
  return {
    name: name.value.trim(), weekdays: weekdays.value, note: note.value.trim(),
    items: items.value.map((r) => ({ ref: r.ref, sets: r.sets, reps: r.timed ? null : r.value, seconds: r.timed ? r.value : null, rest: r.rest, note: r.note.trim() })),
  };
}

function tryClose() {
  if (JSON.stringify(snapshot()) === start) emit("close");
  else leaving.value = true;
}

async function save() {
  items.value.forEach(fix);
  saving.value = true;
  try {
    const saved = await $fetch<Plan>("/api/admin/life/workouts/plans", {
      method: "POST",
      body: { ...(props.plan ? { id: props.plan.id } : {}), ...snapshot() },
    });
    emit("saved", saved, { ...known });
  } catch (e) {
    emit("error", errText(e));
  } finally {
    saving.value = false;
  }
}

async function askDelete() {
  if (!props.plan) return;
  if (!confirmDelete.value) {
    confirmDelete.value = true;
    setTimeout(() => (confirmDelete.value = false), 4000);
    return;
  }
  try {
    await $fetch(`/api/admin/life/workouts/plans/${props.plan.id}`, { method: "DELETE" });
    emit("deleted", props.plan.id);
  } catch (e) {
    emit("error", errText(e));
  }
}
</script>

<style scoped>
.ed { display: grid; gap: 22px; padding-bottom: 8px; }
.name-in { font: inherit; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; border: 0; border-bottom: 1px solid var(--lf-edge);
  background: transparent; padding: 8px 0; color: var(--lf-ink); outline: 0; border-radius: 0; width: 100%; }
.name-in:focus { border-bottom-color: var(--lf-tint); }
.blk { display: grid; gap: 10px; }
.lbl { font-size: 13px; color: var(--lf-sec); font-weight: 700; }
.lbl .muted { text-transform: none; letter-spacing: 0; font-weight: 400; color: var(--lf-sec); }
.days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
.day { border: 1px solid var(--lf-edge); background: #fff; border-radius: 10px; padding: 10px 0; font-size: 14px; font-weight: 600; color: var(--lf-ink); cursor: pointer; }
.day.on { background: var(--lf-tint); border-color: var(--lf-tint); color: #fff; }
.empty { margin: 0; font-size: 14px; color: var(--lf-sec); }
.items { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.it { background: #fff; border-radius: var(--lf-r, 24px); padding: 10px 10px 10px 12px; display: grid; gap: 10px; }
.it-top { display: flex; align-items: center; gap: 8px; }
.it-open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; border: 0; background: none; padding: 0; text-align: left; cursor: pointer; }
.it-name { font-size: 15px; font-weight: 700; color: var(--lf-ink); line-height: 1.3; }
.it-tools { display: flex; gap: 2px; }
.ic { width: 34px; height: 34px; border-radius: 50%; border: 0; background: transparent; color: var(--lf-ink); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.ic:disabled { opacity: 0.25; cursor: default; }
.ic:not(:disabled):hover { background: var(--lf-bg); }
.it-ctl { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.x { color: var(--lf-sec); }
.step { display: inline-flex; align-items: center; border: 1px solid var(--lf-edge); border-radius: 10px; height: 38px; background: #fff; }
.step > button { width: 34px; height: 100%; border: 0; background: none; color: var(--lf-ink); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.step > span { font-size: 14px; color: var(--lf-ink); padding: 0 2px; white-space: nowrap; }
.val { display: inline-flex; align-items: baseline; gap: 3px; font-size: 13px; color: var(--lf-sec); }
.val input { width: 42px; border: 0; text-align: right; font: inherit; font-size: 16px; font-weight: 700; color: var(--lf-ink); background: transparent; padding: 0; -moz-appearance: textfield; }
.val input::-webkit-outer-spin-button, .val input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.seg { display: inline-flex; border: 1px solid var(--lf-edge); border-radius: 99px; padding: 2px; background: #fff; }
.seg button { border: 0; background: transparent; padding: 6px 11px; border-radius: 99px; font-size: 13px; color: var(--lf-sec); cursor: pointer; }
.seg button.on { background: var(--lf-tint); color: #fff; }
.rest { display: inline-flex; align-items: center; gap: 6px; color: var(--lf-sec); border: 1px solid var(--lf-edge); border-radius: 10px; padding: 0 8px; height: 38px; background: #fff; }
.rest select { border: 0; background: transparent; font: inherit; font-size: 16px; color: var(--lf-ink); padding: 0; outline: 0; }
.it-note { font: inherit; font-size: 14px; border: 0; border-top: 1px solid var(--lf-line); padding: 8px 2px 0; color: var(--lf-ink); background: transparent; outline: 0; border-radius: 0; }
.add-ex { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 1px dashed var(--lf-edge); background: transparent; border-radius: 14px; padding: 14px; font-size: 15px; font-weight: 700; color: var(--lf-ink); cursor: pointer; }
.note-in { font: inherit; font-size: 15px; border: 1px solid var(--lf-edge); border-radius: 10px; padding: 10px 12px; background: #fff; resize: vertical; }
.del { justify-self: start; border: 0; background: none; color: var(--lf-red); font-size: 14px; padding: 4px 0; cursor: pointer; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 12px; background: var(--lf-tint); color: #fff; font-size: 16px; font-weight: 700; padding: 14px 18px; cursor: pointer; }
.btn.big { width: 100%; }
.btn:disabled { opacity: 0.4; cursor: default; }
.btn.warn { background: var(--lf-red); padding: 10px 14px; font-size: 14px; }
.ghost { border: 1px solid var(--lf-edge); background: #fff; border-radius: 12px; padding: 10px 14px; font-size: 14px; cursor: pointer; }
.leave { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; font-size: 14px; }
.leave span { margin-right: auto; font-weight: 600; }
.muted { color: var(--lf-sec); font-weight: 400; }
</style>
