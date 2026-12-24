<!-- components/WorkoutPlayer.vue — doing a plan, one set at a time (like openGym's guided session).
     Reps: tap Done after the set. Timed sets (planks): tap Start and it counts down.
     After each set the rest timer runs by itself (−15 / +15 / Skip) and beeps at zero.
     The screen stays awake while it's open. Progress is kept in this browser, so the
     workout can be picked up again if the page reloads. Finishing saves the session
     and ticks the Workout habit. -->
<template>
  <WorkoutSheet :title="plan.name" full @close="askEnd">
    <template #head>
      <span class="clock" aria-label="Time so far">{{ fmt(elapsed) }}</span>
    </template>

    <div class="bar" role="progressbar" :aria-valuenow="setsDone" aria-valuemin="0" :aria-valuemax="total" :aria-label="`${setsDone} of ${total} sets done`">
      <span :style="{ width: total ? (100 * setsDone) / total + '%' : '0' }" />
    </div>

    <!-- Finished -->
    <div v-if="phase === 'done'" class="done">
      <div class="done-ring"><UiIcon name="check" :size="40" /></div>
      <h3>Workout done</h3>
      <p class="done-stats">{{ setsDone }} of {{ total }} sets, {{ fmt(elapsed) }}</p>
      <p v-if="saving" class="muted">Saving…</p>
      <p v-else-if="habitTicked" class="ok">Ticked your {{ habitTicked }} habit for today.</p>
      <p v-else-if="saveError" class="err">{{ saveError }} <button type="button" class="link" @click="finish">Try again</button></p>
    </div>

    <template v-else-if="cur">
      <!-- Rest between sets -->
      <div v-if="phase === 'rest'" class="rest" :class="{ flash }">
        <div class="lbl">Rest</div>
        <div class="big" aria-live="polite">{{ fmt(remaining) }}</div>
        <div class="rest-ctl">
          <button type="button" class="pill" aria-label="15 seconds less" @click="addRest(-15)">−15</button>
          <button type="button" class="pill dark" @click="endRest"><UiIcon name="skip-forward" :size="16" /> Skip</button>
          <button type="button" class="pill" aria-label="15 seconds more" @click="addRest(15)">+15</button>
        </div>
        <div class="next">
          <WorkoutPhotos :exercise="exOf(cur)" size="thumb" />
          <div>
            <div class="next-l">Next</div>
            <div class="next-n">{{ exOf(cur).name }}</div>
            <div class="next-s">Set {{ cur.set }} of {{ itemOf(cur).sets }}, {{ targetLabel(itemOf(cur)) }}</div>
          </div>
        </div>
      </div>

      <!-- The set -->
      <div v-else class="setv">
        <button type="button" class="photo-btn" :aria-label="`${exOf(cur).name}: how to do it`" @click="detail = exOf(cur)">
          <WorkoutPhotos :exercise="exOf(cur)" size="big" animate />
          <span class="how"><UiIcon name="circle-help" :size="15" /> How to</span>
        </button>
        <h3 class="ex-name">{{ exOf(cur).name }}</h3>
        <p v-if="itemOf(cur).note" class="ex-note">{{ itemOf(cur).note }}</p>
        <div class="target">
          <span class="lbl">Set {{ cur.set }} of {{ itemOf(cur).sets }}</span>
          <span v-if="phase === 'work'" class="big" aria-live="polite">{{ fmt(remaining) }}</span>
          <span v-else class="big">{{ targetLabel(itemOf(cur)) }}</span>
        </div>
      </div>
    </template>

    <!-- Overview: every exercise with its sets; tap one to jump there -->
    <ol v-if="phase !== 'done'" class="list" aria-label="Exercises">
      <li v-for="(it, i) in plan.items" :key="i" :class="{ now: cur?.i === i }">
        <button type="button" @click="jump(i)">
          <span class="li-n">{{ exercises[it.ref]?.name ?? "Missing exercise" }}</span>
          <span class="dots" :aria-label="`${doneIn(i)} of ${it.sets} sets done`">
            <span v-for="s in it.sets" :key="s" class="dot" :class="{ full: done[`${i}:${s}`] }" />
          </span>
        </button>
      </li>
    </ol>

    <template #foot>
      <div v-if="ending" class="end">
        <span>End the workout?</span>
        <button type="button" class="ghost" @click="ending = false">Keep going</button>
        <button v-if="setsDone" type="button" class="btn small" @click="endAndSave">Save and end</button>
        <button type="button" class="ghost danger" @click="discard">{{ setsDone ? "Discard" : "Leave" }}</button>
      </div>
      <button v-else-if="phase === 'done'" type="button" class="btn big" @click="close">Close</button>
      <div v-else class="foot-row">
        <button type="button" class="sq" :aria-label="sound ? 'Sound on' : 'Sound off'" :aria-pressed="sound" @click="toggleSound">
          <UiIcon :name="sound ? 'volume-2' : 'volume-x'" :size="18" />
        </button>
        <button v-if="phase === 'rest'" type="button" class="btn big" @click="endRest">Start next set</button>
        <button v-else-if="phase === 'work'" type="button" class="btn big" @click="completeSet">Done early</button>
        <button v-else-if="itemOf(cur!).seconds" type="button" class="btn big" @click="startTimed">
          <UiIcon name="play" :size="17" /> Start {{ targetLabel(itemOf(cur!)) }}
        </button>
        <button v-else type="button" class="btn big" @click="completeSet"><UiIcon name="check" :size="18" /> Done</button>
        <button type="button" class="sq" aria-label="Skip this exercise" @click="skipExercise"><UiIcon name="skip-forward" :size="17" /></button>
      </div>
    </template>

    <WorkoutExerciseSheet v-if="detail" :exercise="detail" @close="detail = null" />
  </WorkoutSheet>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { PLAYER_KEY, targetLabel, type Exercise, type Plan, type PlayerState } from "#shared/workouts";

const props = defineProps<{ plan: Plan; exercises: Record<string, Exercise>; resume?: PlayerState | null }>();
const emit = defineEmits<{ close: []; finished: [] }>();

interface Step { i: number; set: number }
const steps = computed<Step[]>(() => props.plan.items.flatMap((it, i) => Array.from({ length: it.sets }, (_, s) => ({ i, set: s + 1 }))));
const total = computed(() => steps.value.length);

const r = props.resume && props.resume.planId === props.plan.id ? props.resume : null;
const pos = ref(Math.min(r?.pos ?? 0, Math.max(0, steps.value.length - 1)));
const phase = ref<PlayerState["phase"]>(r?.phase === "done" ? "ready" : r?.phase ?? "ready");
const endsAt = ref(r?.endsAt ?? 0);
const done = ref<Record<string, boolean>>(r?.done ?? {});
const startedAt = r?.startedAt ?? new Date().toISOString();
const now = ref(Date.now());
const detail = ref<Exercise | null>(null);
const ending = ref(false);
const flash = ref(false);
const saving = ref(false);
const saveError = ref("");
const habitTicked = ref<string | null>(null);

const cur = computed<Step | undefined>(() => steps.value[pos.value]);
const itemOf = (s: Step) => props.plan.items[s.i]!;
const MISSING: Exercise = { id: "", name: "Missing exercise", custom: true, level: "", equipment: "", category: "", primary: [], secondary: [], steps: [], img: 0, videoUrl: null };
const exOf = (s: Step) => props.exercises[itemOf(s).ref] ?? MISSING;
const setsDone = computed(() => Object.values(done.value).filter(Boolean).length);
const doneIn = (i: number) => Object.keys(done.value).filter((k) => k.startsWith(`${i}:`) && done.value[k]).length;
const remaining = computed(() => Math.max(0, Math.ceil((endsAt.value - now.value) / 1000)));
const elapsed = computed(() => Math.max(0, Math.floor((now.value - Date.parse(startedAt)) / 1000)));
const fmt = (sec: number) => {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

// ---------------- saving progress in this browser ----------------
function persist() {
  try {
    if (phase.value === "done") localStorage.removeItem(PLAYER_KEY);
    else localStorage.setItem(PLAYER_KEY, JSON.stringify({ planId: props.plan.id, pos: pos.value, phase: phase.value, endsAt: endsAt.value, done: done.value, startedAt } satisfies PlayerState));
  } catch { /* private mode */ }
}
watch([pos, phase, endsAt, done], persist, { deep: true });

// ---------------- sound, buzz, flash ----------------
const SOUND_KEY = "life.workout.sound";
const sound = ref(true);
let audio: AudioContext | null = null;
function unlockAudio() {
  if (audio || !sound.value) return;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio = new AC();
    // A silent blip inside the tap, so iOS lets later beeps play.
    const o = audio.createOscillator(), g = audio.createGain();
    g.gain.value = 0;
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + 0.01);
  } catch { audio = null; }
}
function beep(times = 3) {
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  flash.value = true;
  setTimeout(() => (flash.value = false), 900);
  if (!sound.value || !audio) return;
  if (audio.state === "suspended") void audio.resume();
  for (let n = 0; n < times; n++) {
    const t = audio.currentTime + n * 0.28;
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = "sine";
    o.frequency.value = n === times - 1 ? 1320 : 880;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + 0.22);
  }
}
function toggleSound() {
  sound.value = !sound.value;
  try { localStorage.setItem(SOUND_KEY, sound.value ? "1" : "0"); } catch { /* */ }
  if (sound.value) unlockAudio();
}

// ---------------- keep the screen on ----------------
let lock: { release: () => Promise<void> } | null = null;
async function wake() {
  try {
    const wl = (navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (wl && document.visibilityState === "visible") lock = await wl.request("screen");
  } catch { lock = null; }
}
function onVisible() {
  if (document.visibilityState === "visible") { now.value = Date.now(); void wake(); }
}

// ---------------- the flow ----------------
function completeSet() {
  const s = cur.value;
  if (!s) return;
  unlockAudio();
  done.value = { ...done.value, [`${s.i}:${s.set}`]: true };
  if (navigator.vibrate) navigator.vibrate(15);
  const rest = itemOf(s).rest;
  const next = nextOpen();
  if (next < 0) return finish();
  pos.value = next;
  if (rest > 0) {
    phase.value = "rest";
    endsAt.value = Date.now() + rest * 1000;
  } else {
    phase.value = "ready";
  }
}
/** The next set not done yet: after this one, or else the first one skipped earlier. -1 when all are done. */
function nextOpen() {
  const open = (k: number) => !done.value[`${steps.value[k]!.i}:${steps.value[k]!.set}`];
  for (let k = pos.value + 1; k < steps.value.length; k++) if (open(k)) return k;
  for (let k = 0; k < pos.value; k++) if (open(k)) return k;
  return -1;
}
function startTimed() {
  unlockAudio();
  const s = cur.value;
  if (!s) return;
  phase.value = "work";
  endsAt.value = Date.now() + (itemOf(s).seconds ?? 30) * 1000;
}
function addRest(sec: number) {
  endsAt.value = Math.max(Date.now() + 1000, endsAt.value + sec * 1000);
}
function endRest() {
  phase.value = "ready";
  endsAt.value = 0;
}
/** Jump to the first set of an exercise that isn't done yet. */
function jump(i: number) {
  const firstOpen = steps.value.findIndex((s) => s.i === i && !done.value[`${s.i}:${s.set}`]);
  const idx = firstOpen >= 0 ? firstOpen : steps.value.findIndex((s) => s.i === i);
  if (idx < 0) return;
  pos.value = idx;
  phase.value = "ready";
  endsAt.value = 0;
}
function skipExercise() {
  const s = cur.value;
  if (!s) return;
  const next = steps.value.findIndex((x, k) => k > pos.value && x.i !== s.i);
  if (next < 0) return askEnd();
  pos.value = next;
  phase.value = "ready";
  endsAt.value = 0;
}

let tick: ReturnType<typeof setInterval> | undefined;
watch(now, () => {
  if ((phase.value === "rest" || phase.value === "work") && endsAt.value && now.value >= endsAt.value) {
    const wasWork = phase.value === "work";
    endsAt.value = 0;
    beep(wasWork ? 2 : 3);
    if (wasWork) completeSet();
    else phase.value = "ready";
  }
});

async function finish() {
  phase.value = "done";
  ending.value = false;
  saving.value = true;
  saveError.value = "";
  try {
    const res = await $fetch<{ habitTicked: string | null }>("/api/admin/life/workouts/sessions", {
      method: "POST",
      body: { planId: props.plan.id, setsDone: setsDone.value, setsTotal: total.value, startedAt },
    });
    habitTicked.value = res.habitTicked;
    emit("finished");
  } catch (e) {
    saveError.value = (e as { data?: { message?: string } })?.data?.message || "Couldn't save the session.";
  } finally {
    saving.value = false;
  }
}

function askEnd() {
  if (phase.value === "done") return close();
  if (!setsDone.value) return discard();
  ending.value = true;
}
function endAndSave() {
  void finish();
}
function discard() {
  try { localStorage.removeItem(PLAYER_KEY); } catch { /* */ }
  emit("close");
}
function close() {
  try { localStorage.removeItem(PLAYER_KEY); } catch { /* */ }
  emit("close");
}

onMounted(() => {
  try { sound.value = localStorage.getItem(SOUND_KEY) !== "0"; } catch { /* */ }
  tick = setInterval(() => (now.value = Date.now()), 250);
  document.addEventListener("visibilitychange", onVisible);
  void wake();
  persist();
});
onBeforeUnmount(() => {
  clearInterval(tick);
  document.removeEventListener("visibilitychange", onVisible);
  void lock?.release().catch(() => {});
  void audio?.close().catch(() => {});
});
</script>

<style scoped>
.clock { font-size: 14px; font-variant-numeric: tabular-nums; color: var(--lf-sec); font-weight: 600; }
.bar { height: 5px; background: var(--lf-track); border-radius: 3px; overflow: hidden; margin: 2px 0 16px; }
.bar span { display: block; height: 100%; background: var(--lf-tint); transition: width 0.25s; }
.lbl { font-size: 13px; color: var(--lf-sec); font-weight: 700; }
.big { font-size: 56px; font-weight: 700; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; color: var(--lf-ink); }

.setv { display: grid; gap: 10px; }
.photo-btn { position: relative; display: block; border: 0; padding: 0; background: none; cursor: pointer; width: 100%; max-width: 520px; margin: 0 auto; }
.how { position: absolute; right: 10px; bottom: 10px; display: inline-flex; align-items: center; gap: 5px; background: rgba(255, 255, 255, 0.92);
  border: 1px solid var(--lf-line); border-radius: 99px; padding: 5px 10px; font-size: 12px; font-weight: 600; color: var(--lf-ink); }
.ex-name { margin: 6px 0 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; color: var(--lf-ink); }
.ex-note { margin: 0; font-size: 14px; color: var(--lf-ink); }
.target { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 14px 0 4px; border-top: 1px solid var(--lf-line); }

.rest { display: grid; justify-items: center; gap: 14px; padding: 18px 0 8px; border-radius: 16px; transition: background 0.3s; }
.rest .big { font-size: 84px; }
.rest.flash { background: var(--lf-tint); }
.rest.flash .big, .rest.flash .lbl { color: #fff; }
.rest-ctl { display: flex; gap: 8px; }
.pill { border: 1px solid var(--lf-edge); background: #fff; border-radius: 99px; padding: 10px 18px; font-size: 15px; font-weight: 700; color: var(--lf-ink); cursor: pointer;
  display: inline-flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
.pill.dark { background: var(--lf-tint); border-color: var(--lf-tint); color: #fff; }
.next { display: flex; align-items: center; gap: 12px; width: 100%; max-width: 420px; background: #fff; border-radius: var(--lf-r, 24px); padding: 10px 12px; margin-top: 6px; }
.next-l { font-size: 13px; color: var(--lf-sec); font-weight: 700; }
.next-n { font-size: 15px; font-weight: 700; color: var(--lf-ink); }
.next-s { font-size: 13px; color: var(--lf-sec); }

.list { list-style: none; margin: 22px 0 0; padding: 0; border-top: 1px solid var(--lf-line); }
.list li button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; border: 0; background: none;
  padding: 11px 4px; border-bottom: 1px solid var(--lf-line); cursor: pointer; text-align: left; }
.list li.now button { font-weight: 700; }
.li-n { font-size: 14px; color: var(--lf-ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.list li.now .li-n { color: var(--lf-ink); }
.dots { display: flex; gap: 4px; flex: none; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--lf-track); }
.dot.full { background: var(--lf-tint); }

.done { display: grid; justify-items: center; text-align: center; gap: 6px; padding: 30px 0 10px; }
.done-ring { width: 76px; height: 76px; border-radius: 50%; background: var(--lf-tint); color: #fff; display: grid; place-items: center; margin-bottom: 8px; }
.done h3 { margin: 0; font-size: 24px; letter-spacing: -0.02em; }
.done-stats { margin: 0; color: var(--lf-ink); font-size: 15px; }
.ok { color: var(--lf-tint); font-size: 14px; margin: 6px 0 0; }
.err { color: var(--lf-red); font-size: 14px; margin: 6px 0 0; }
.muted { color: var(--lf-sec); font-size: 14px; }
.link { border: 0; background: none; color: var(--lf-ink); text-decoration: underline; cursor: pointer; font-size: 14px; }

.foot-row { display: flex; align-items: center; gap: 8px; }
.sq { width: 50px; height: 50px; flex: none; border-radius: 12px; border: 1px solid var(--lf-edge); background: #fff; color: var(--lf-ink); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.sq[aria-pressed="false"] { color: var(--lf-sec); }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 12px; background: var(--lf-tint); color: #fff; font-size: 16px; font-weight: 700; padding: 14px 18px; cursor: pointer; min-height: 50px; }
.btn.big { flex: 1; width: 100%; }
.btn.small { min-height: 0; padding: 10px 14px; font-size: 14px; }
.end { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; font-size: 14px; }
.end span { margin-right: auto; font-weight: 600; }
.ghost { border: 1px solid var(--lf-edge); background: #fff; border-radius: 12px; padding: 10px 14px; font-size: 14px; cursor: pointer; }
.ghost.danger { color: var(--lf-red); }
</style>
