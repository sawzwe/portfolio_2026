<!-- components/LifeWorkout.vue — workout plans (private, /admin/life?tab=workout).
     Saw makes his own plans from the exercise library (free-exercise-db, with start and
     end photos) or his own exercises, then runs one with the guided player: one set at
     a time with a rest timer. Finishing a workout ticks the Workout habit.
     Phone: one column. Desktop: plans on the left, recent workouts on the right. -->
<template>
  <div class="wk" :class="{ half }">
    <p v-if="loading" class="muted">Loading…</p>

    <template v-else>
      <!-- A workout left open (page reloaded, app closed) -->
      <div v-if="resumePlan" class="resume">
        <div>
          <div class="r-l">Workout in progress</div>
          <div class="r-n">{{ resumePlan.name }}, {{ resumeDone }} of {{ setsOf(resumePlan) }} sets</div>
        </div>
        <button type="button" class="ghost" @click="dropResume">Discard</button>
        <button type="button" class="btn" @click="start(resumePlan, true)">Resume</button>
      </div>

      <div class="layout">
        <div class="main-col">
          <!-- Today -->
          <section v-if="plans.length" class="today">
            <div v-if="!half" class="sec-h">
              <h3>Today</h3>
            </div>
            <template v-if="todays.length">
              <article v-for="p in todays" :key="p.id" class="tcard">
                <div class="thumbs">
                  <WorkoutPhotos v-for="(it, i) in p.items.slice(0, 4)" :key="i" :exercise="exercise(it.ref)" size="thumb" />
                </div>
                <div class="t-name">{{ p.name }}</div>
                <div class="t-meta">{{ p.items.length }} exercise{{ p.items.length === 1 ? "" : "s" }}, {{ setsOf(p) }} sets, about {{ estimateMinutes(p.items) }} min</div>
                <div v-if="doneToday(p)" class="t-done"><UiIcon name="check" :size="15" /> Done today</div>
                <button type="button" class="btn big" :disabled="!p.items.length" @click="start(p)">
                  <UiIcon name="play" :size="17" /> {{ doneToday(p) ? "Do it again" : "Start workout" }}
                </button>
              </article>
            </template>
            <p v-else class="muted rest">No plan set for {{ WEEKDAY_NAMES[weekday - 1] }}. Pick any plan below to train anyway.</p>
          </section>

          <!-- All plans -->
          <section>
            <div class="sec-h">
              <h3>Your plans</h3>
              <button type="button" class="btn small" @click="edit(null)"><UiIcon name="plus" :size="16" /> New plan</button>
            </div>

            <div v-if="!plans.length" class="empty">
              <UiIcon name="dumbbell" :size="28" />
              <p><strong>No plans yet.</strong> Make one from about 870 exercises with photos and step-by-step instructions, or add your own.</p>
              <p class="muted">You can also tell Claude: <em>"Make me a pull day plan: pull-ups 5×3, chin-ups 3×5, 90 s rest."</em></p>
              <button type="button" class="btn" @click="edit(null)"><UiIcon name="plus" :size="16" /> Make your first plan</button>
            </div>

            <ul class="plans">
              <li v-for="p in plans" :key="p.id" class="pcard">
                <button type="button" class="p-open" :aria-label="`Edit ${p.name}`" @click="edit(p)">
                  <div class="p-top">
                    <span class="p-name">{{ p.name }}</span>
                    <span class="p-days">{{ weekdaysLabel(p.weekdays) }}</span>
                  </div>
                  <div class="p-meta">
                    {{ p.items.length }} exercise{{ p.items.length === 1 ? "" : "s" }}, about {{ estimateMinutes(p.items) }} min{{ lastDone(p) ? `, last done ${lastDone(p)}` : "" }}
                  </div>
                  <ul v-if="p.items.length" class="p-items">
                    <li v-for="(it, i) in p.items.slice(0, 5)" :key="i">
                      <span>{{ exercise(it.ref).name }}</span><span class="muted">{{ setsLabel(it) }}</span>
                    </li>
                    <li v-if="p.items.length > 5" class="muted">+ {{ p.items.length - 5 }} more</li>
                  </ul>
                </button>
                <div class="p-actions">
                  <button type="button" class="ghost" @click="edit(p)"><UiIcon name="pencil" :size="14" /> Edit</button>
                  <button type="button" class="btn small" :disabled="!p.items.length" @click="start(p)"><UiIcon name="play" :size="15" /> Start</button>
                </div>
              </li>
            </ul>
          </section>
        </div>

        <aside class="side-col">
          <section class="panel">
            <h3>Exercise library</h3>
            <p class="muted note">About 870 exercises with photos, steps and the muscles they work. Add your own for anything missing.</p>
            <button type="button" class="ghost wide" @click="browsing = true"><UiIcon name="search" :size="15" /> Browse exercises</button>
          </section>

          <section class="panel">
            <h3>Recent workouts</h3>
            <p v-if="!sessions.length" class="muted note">Finished workouts show up here.</p>
            <ul v-else class="sess">
              <li v-for="s in sessions.slice(0, 10)" :key="s.id">
                <span class="s-d">{{ shortDate(s.day) }}</span>
                <span class="s-n">{{ s.plan_name }}</span>
                <span class="muted">{{ s.sets_done }}/{{ s.sets_total }} sets</span>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </template>

    <WorkoutPlanEditor v-if="editing" :plan="editing.plan" :exercises="exercises" @close="editing = null"
      @saved="onSaved" @deleted="onDeleted" @changed="onChanged" @error="emit('error', $event)" />
    <WorkoutPicker v-if="browsing" mode="browse" @close="browsing = false" @changed="onChanged" @error="emit('error', $event)" />
    <WorkoutPlayer v-if="playing" :plan="playing.plan" :exercises="exercises" :resume="playing.resume"
      @close="playing = null; readResume()" @finished="onFinished" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import {
  PLAYER_KEY, estimateMinutes, setsLabel, weekdaysLabel,
  type Exercise, type Plan, type PlayerState, type Session,
} from "#shared/workouts";
import { useBangkokToday, useLifeTab } from "~/composables/useLifeQuery";

/** Beside the measurements on a computer, so in one column. */
defineProps<{ half?: boolean }>();
const emit = defineEmits<{ error: [string]; message: [string] }>();
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

interface WorkoutData { today: string; weekday: number; plans: Plan[]; exercises: Record<string, Exercise>; custom: Exercise[]; sessions: Session[] }
const { data, loading, set, touch, refresh, alsoRefresh } = useLifeTab<WorkoutData>("workout", (m) => emit("error", m));
const today = useBangkokToday();
// 1 = Monday … 7 = Sunday
const weekday = computed(() => ((new Date(`${today.value}T12:00:00Z`).getUTCDay() + 6) % 7) + 1);
const plans = computed(() => data.value?.plans ?? []);
const exercises = computed<Record<string, Exercise>>(() => ({
  ...Object.fromEntries((data.value?.custom ?? []).map((e) => [e.id, e])), ...data.value?.exercises,
}));
const sessions = computed(() => data.value?.sessions ?? []);
const editing = ref<{ plan: Plan | null } | null>(null);
const browsing = ref(false);
const playing = ref<{ plan: Plan; resume: PlayerState | null } | null>(null);
const resume = ref<PlayerState | null>(null);

const MISSING: Exercise = { id: "", name: "Missing exercise", custom: true, level: "", equipment: "", category: "", primary: [], secondary: [], steps: [], img: 0, videoUrl: null };
const exercise = (ref: string) => exercises.value[ref] ?? { ...MISSING, id: ref };
const setsOf = (p: Plan) => p.items.reduce((n, it) => n + it.sets, 0);
const todays = computed(() => plans.value.filter((p) => p.weekdays.includes(weekday.value)));
const doneToday = (p: Plan) => sessions.value.some((s) => s.plan_id === p.id && s.day === today.value);

function shortDate(day: string) {
  if (day === today.value) return "Today";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}
function lastDone(p: Plan) {
  const s = sessions.value.find((x) => x.plan_id === p.id);
  return s ? shortDate(s.day).replace(/^Today$/, "today") : "";
}

// ---- a workout left open ----
const resumePlan = computed(() => (resume.value ? plans.value.find((p) => p.id === resume.value!.planId) ?? null : null));
const resumeDone = computed(() => Object.values(resume.value?.done ?? {}).filter(Boolean).length);
function readResume() {
  try {
    const raw = localStorage.getItem(PLAYER_KEY);
    resume.value = raw ? (JSON.parse(raw) as PlayerState) : null;
  } catch { resume.value = null; }
}
function dropResume() {
  try { localStorage.removeItem(PLAYER_KEY); } catch { /* */ }
  resume.value = null;
}

function start(p: Plan, fromResume = false) {
  if (!fromResume && resume.value && resume.value.planId !== p.id) dropResume();
  playing.value = { plan: p, resume: resume.value?.planId === p.id ? resume.value : null };
}
function edit(p: Plan | null) {
  editing.value = { plan: p };
}
function onSaved(p: Plan, known: Record<string, Exercise>) {
  touch();
  set((d) => ({
    ...d,
    exercises: { ...d.exercises, ...known },
    plans: d.plans.some((x) => x.id === p.id) ? d.plans.map((x) => (x.id === p.id ? p : x)) : [...d.plans, p],
  }));
  editing.value = null;
  emit("message", "Plan saved");
}
function onDeleted(id: string) {
  touch();
  set((d) => ({ ...d, plans: d.plans.filter((p) => p.id !== id) }));
  editing.value = null;
  emit("message", "Plan deleted");
}
async function onFinished() {
  resume.value = null;
  alsoRefresh("habits"); // finishing ticks the Workout habit
  alsoRefresh("today");
  await onChanged();
}
/** The editor, the library or the player saved something. */
async function onChanged() {
  touch();
  await refresh();
}

onMounted(readResume);

// Opened from Today or Body with a plan to start (?start=<plan id>).
const route = useRoute();
const router = useRouter();
watch([plans, () => route.query.start], ([list, id]) => {
  const plan = id && list.find((p) => p.id === id);
  if (!plan) return;
  void router.replace({ path: route.path, query: { ...route.query, start: undefined } });
  if (plan.items.length) start(plan);
}, { immediate: true, flush: "post" });
</script>

<style scoped>
.muted { color: var(--lf-sec); font-size: 13px; }
.note { font-size: 13px; line-height: 1.5; margin: 0 0 12px; }
.layout { display: grid; gap: 20px; }
.main-col { display: grid; gap: 22px; align-content: start; min-width: 0; }
.side-col { display: grid; gap: 20px; align-content: start; }
@media (min-width: 1000px) {
  .layout { grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
  .side-col { position: sticky; top: 24px; }
}
.sec-h { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.sec-h h3 { margin: 0; font-size: 17px; line-height: 22px; font-weight: 600; }

.resume { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 8px; background: var(--lf-tint); color: #fff; border-radius: var(--lf-r); padding: 16px 20px; margin-bottom: 18px; }
.resume > div { flex: 1 1 220px; min-width: 0; }
.r-l { font-size: 13px; color: var(--lf-mid); font-weight: 600; }
.r-n { font-size: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.resume .btn { background: #fff; color: var(--lf-ink); }
.resume .ghost { background: transparent; color: #fff; border-color: rgba(255, 255, 255, 0.4); }

.tcard { background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; display: grid; gap: 6px; }
.tcard + .tcard { margin-top: 10px; }
.thumbs { display: flex; gap: 6px; margin-bottom: 6px; }
.t-name { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; color: var(--lf-ink); }
.t-meta { font-size: 14px; color: var(--lf-ink); }
.t-done { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--lf-tint); font-weight: 600; }
.tcard .btn { margin-top: 8px; }
.rest { margin: 0; background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; line-height: 1.5; }

.empty { display: grid; justify-items: start; gap: 8px; background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; color: var(--lf-ink); }
.empty p { margin: 0; font-size: 14px; line-height: 1.55; }
.empty .btn { margin-top: 6px; }

.plans { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; }
@media (min-width: 1200px) { .plans { grid-template-columns: 1fr 1fr; } }
.pcard { background: #fff; border-radius: var(--lf-r, 24px); display: flex; flex-direction: column; }
.p-open { flex: 1; border: 0; background: none; text-align: left; padding: 20px 20px 8px; cursor: pointer; display: grid; gap: 4px; align-content: start; color: inherit; }
.p-top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.p-name { font-size: 17px; font-weight: 700; color: var(--lf-ink); }
.p-days { font-size: 12px; color: var(--lf-sec); white-space: nowrap; }
.p-meta { font-size: 13px; color: var(--lf-sec); }
.p-items { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 4px; }
.p-items li { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; color: var(--lf-ink); }
.p-items li span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.p-items .muted { white-space: nowrap; }
.p-actions { display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 8px 20px 20px; }
.p-actions > button { height: 44px; padding-top: 0; padding-bottom: 0; line-height: 1; }

.panel { background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; }
.panel h3 { margin: 0 0 8px; font-size: 17px; line-height: 22px; font-weight: 600; }
.sess { list-style: none; margin: 0; padding: 0; }
.sess li { display: grid; grid-template-columns: 82px minmax(0, 1fr) auto; gap: 8px; align-items: baseline; padding: 8px 0; border-top: 1px solid var(--lf-line); font-size: 14px; }
.sess li:first-child { border-top: 0; }
.s-d { color: var(--lf-sec); font-size: 13px; }
.s-n { color: var(--lf-ink); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 99px; background: var(--lf-tint); color: #fff;
  font-size: 15px; font-weight: 600; padding: 12px 16px; cursor: pointer; }
.btn.big { width: 100%; padding: 14px 18px; font-size: 16px; }
.btn.small { min-height: 44px; padding: 0 18px 0 14px; }
.btn:disabled { opacity: 0.4; cursor: default; }
.ghost { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--lf-edge); background: #fff; color: var(--lf-ink);
  border-radius: 99px; padding: 0 18px; min-height: 44px; font-size: 15px; font-weight: 600; cursor: pointer; }
.ghost.wide { width: 100%; }
.half .layout { grid-template-columns: minmax(0, 1fr); gap: 20px; }
.half .side-col { position: static; }
.half .plans { grid-template-columns: minmax(0, 1fr); }
</style>
