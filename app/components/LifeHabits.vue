<!-- components/LifeHabits.vue — daily habits with streaks (private, /admin/life).
     Tap a habit to tick it off. Habits done more than once a day (e.g. brushing
     teeth, 2x) count up one tap at a time; a tap on a finished habit clears it.
     Phone: one column. Desktop: habits + year heatmap on the left, summary and
     habit settings on the right. -->
<template>
  <div class="habits">
    <div class="layout">
      <div class="main-col">
        <!-- Which day you're ticking: today, yesterday, or any earlier day -->
        <div class="dayrow">
          <div class="seg" role="tablist" aria-label="Day">
            <button v-for="d in dayChoices" :key="d.value" type="button" role="tab"
              :aria-selected="day === d.value" :class="{ on: day === d.value }" @click="day = d.value">
              {{ d.label }}
            </button>
            <label class="seg-date" :class="{ on: isOtherDay }">
              <UiIcon name="calendar" :size="15" />
              <span>{{ isOtherDay ? shortDate(day) : "Pick a day" }}</span>
              <input v-model="day" type="date" :max="today" aria-label="Pick a day" @change="!day && (day = today)" />
            </label>
          </div>
          <span class="muted">{{ doneOn(day) }} of {{ habits.length }} done</span>
        </div>
        <div class="progress" aria-hidden="true">
          <span :style="{ width: habits.length ? (100 * doneOn(day)) / habits.length + '%' : '0%' }" />
        </div>

        <p v-if="loading" class="muted">Loading…</p>
        <p v-else-if="!habits.length" class="muted" style="line-height: 1.6">
          No habits yet. Add one, or tell Claude: <em>"Add sunscreen and brush teeth (twice a day) as habits."</em>
        </p>

        <ul class="list">
          <li v-for="h in habits" :key="h.id" class="card" :class="{ done: countOn(h, day) >= h.target_per_day }"
            role="button" tabindex="0" :aria-label="`${h.name}: ${countOn(h, day)} of ${h.target_per_day}`"
            @click="tap(h)" @keydown.enter.prevent="tap(h)" @keydown.space.prevent="tap(h)">
            <span class="tap">
              <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
                <circle cx="22" cy="22" r="19" class="ring-bg" />
                <circle cx="22" cy="22" r="19" class="ring" :stroke-dasharray="`${ringLen(h)} 200`" transform="rotate(-90 22 22)" />
                <path v-if="countOn(h, day) >= h.target_per_day" d="M14 22.5l5.5 5.5L30.5 17" class="tick" />
                <text v-else-if="h.target_per_day > 1" x="22" y="26.5" text-anchor="middle" class="frac">
                  {{ countOn(h, day) }}/{{ h.target_per_day }}
                </text>
              </svg>
            </span>
            <div class="body">
              <div class="name"><UiIcon :name="h.icon || 'check'" :size="17" class="hicon" />{{ h.name }}</div>
              <div class="meta">
                <strong>{{ h.streak }}</strong> day{{ h.streak === 1 ? "" : "s" }} in a row
                <span v-if="h.best > h.streak" class="muted"> · best {{ h.best }}</span>
              </div>
            </div>
            <div class="week" aria-hidden="true">
              <span v-for="d in h.days.slice(-7)" :key="d.day" class="dot" :title="d.day"
                :class="{ full: d.count >= h.target_per_day, half: d.count > 0 && d.count < h.target_per_day }" />
            </div>
          </li>
        </ul>

        <section v-if="habits.length" class="panel">
          <h3>Every day</h3>
          <LifeHeatmap :habits="habits" :today="today" :selected="day" @select="pickDay" />
        </section>

        <section v-if="habits.length" class="panel">
          <h3>Trend</h3>
          <LifeTrend :habits="habits" :today="today" />
        </section>
      </div>

      <aside class="side-col">
        <!-- Summary -->
        <section v-if="habits.length" class="panel stats">
          <div><div class="v">{{ doneOn(today) }}/{{ habits.length }}</div><div class="l">Done today</div></div>
          <div><div class="v">{{ topStreak.n }}</div><div class="l">Longest run now</div><div class="s">{{ topStreak.name }}</div></div>
          <div><div class="v">{{ bestEver.n }}</div><div class="l">Best ever</div><div class="s">{{ bestEver.name }}</div></div>
        </section>

        <!-- Add -->
        <section class="panel">
          <h3>Add a habit</h3>
          <form class="add" @submit.prevent="add">
            <button type="button" class="icon-pick" :aria-label="`Icon: ${form.icon}. Change`" :aria-expanded="pickerFor === 'new'"
              @click="pickerFor = pickerFor === 'new' ? null : 'new'">
              <UiIcon :name="form.icon" :size="20" />
            </button>
            <input v-model="form.name" class="in grow" maxlength="60" placeholder="e.g. Sunscreen" aria-label="Habit name" required />
            <select v-model.number="form.target" class="in" aria-label="Times per day">
              <option v-for="n in 5" :key="n" :value="n">{{ n }}× a day</option>
            </select>
            <button class="btn" type="submit" :disabled="!form.name.trim()">Add</button>
          </form>
          <div v-if="pickerFor === 'new'" class="picker" role="listbox" aria-label="Choose an icon">
            <button v-for="ic in HABIT_ICONS" :key="ic" type="button" role="option" :aria-selected="form.icon === ic"
              :class="{ on: form.icon === ic }" :aria-label="ic" @click="form.icon = ic; pickerFor = null">
              <UiIcon :name="ic" :size="19" />
            </button>
          </div>
        </section>

        <!-- Manage -->
        <section v-if="habits.length" class="panel">
          <h3>Your habits</h3>
          <ul class="manage">
            <li v-for="h in habits" :key="h.id">
              <div class="mrow">
                <button type="button" class="icon-pick small" :aria-label="`Change icon for ${h.name}`" :aria-expanded="pickerFor === h.id"
                  @click="pickerFor = pickerFor === h.id ? null : h.id">
                  <UiIcon :name="h.icon || 'check'" :size="17" />
                </button>
                <form v-if="renaming === h.id" class="rename" @submit.prevent="rename(h)">
                  <input v-model="newName" class="in" maxlength="60" :aria-label="`New name for ${h.name}`" />
                  <button class="link save" type="submit">Save</button>
                </form>
                <button v-else type="button" class="mname" :aria-label="`Rename ${h.name}`" @click="startRename(h)">
                  {{ h.name }}<UiIcon name="pencil" :size="13" class="pen" />
                </button>
                <div class="step" role="group" :aria-label="`Times a day for ${h.name}`">
                  <button type="button" :disabled="h.target_per_day <= 1" :aria-label="`Fewer times a day for ${h.name}`" @click="setTarget(h, h.target_per_day - 1)">−</button>
                  <span>{{ h.target_per_day }}× a day</span>
                  <button type="button" :disabled="h.target_per_day >= 10" :aria-label="`More times a day for ${h.name}`" @click="setTarget(h, h.target_per_day + 1)">+</button>
                </div>
                <button type="button" class="link" @click="archive(h)">Archive</button>
              </div>
              <div v-if="pickerFor === h.id" class="picker" role="listbox" :aria-label="`Icon for ${h.name}`">
                <button v-for="ic in HABIT_ICONS" :key="ic" type="button" role="option" :aria-selected="h.icon === ic"
                  :class="{ on: h.icon === ic }" :aria-label="ic" @click="setIcon(h, ic)">
                  <UiIcon :name="ic" :size="19" />
                </button>
              </div>
            </li>
          </ul>
        </section>
      </aside>
    </div>
  </div>
</template>

<script lang="ts">
// Taps being saved, by habit and day. Kept outside the component so switching tabs doesn't lose one.
const taps = new Map<string, { habitId: string; day: string; saved: number; sending: number; want: number }>();
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { HABIT_ICONS } from "~/utils/icons";
import { useBangkokToday, useLifeTab } from "~/composables/useLifeQuery";

interface Habit {
  id: string;
  name: string;
  icon: string;
  target_per_day: number;
  streak: number;
  best: number;
  today: number;
  days: { day: string; count: number }[];
}

const emit = defineEmits<{ (e: "error", text: string): void }>();
const today = useBangkokToday();
const { data, loading, set, send, refresh } = useLifeTab<{ today: string; habits: Habit[] }>("habits", (m) => emit("error", m));
const day = ref(today.value);
// Past midnight with "Today" picked: stay on today.
watch(today, (now, before) => { if (day.value === before) day.value = now; });
const form = reactive({ name: "", icon: "check" as string, target: 1 });
const pickerFor = ref<string | null>(null);

const addDays = (d: string, n: number) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const dayChoices = computed(() =>
  today.value ? [{ value: today.value, label: "Today" }, { value: addDays(today.value, -1), label: "Yesterday" }] : [],
);

const isOtherDay = computed(() => !!day.value && !dayChoices.value.some((d) => d.value === day.value));
const shortDate = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
function pickDay(d: string) {
  day.value = d;
  if (window.innerWidth < 1000) window.scrollTo({ top: 0, behavior: "smooth" });
}

const countOn = (h: Habit, d: string) => h.days.find((x) => x.day === d)?.count ?? 0;
const doneOn = (d: string) => habits.value.filter((h) => countOn(h, d) >= h.target_per_day).length;
const RING = 2 * Math.PI * 19;
const ringLen = (h: Habit) => (RING * Math.min(1, countOn(h, day.value) / h.target_per_day)).toFixed(1);

const topStreak = computed(() => {
  const h = [...habits.value].sort((a, b) => b.streak - a.streak)[0];
  return { n: h?.streak ?? 0, name: h && h.streak ? h.name : "" };
});
const bestEver = computed(() => {
  const h = [...habits.value].sort((a, b) => b.best - a.best)[0];
  return { n: h?.best ?? 0, name: h && h.best ? h.name : "" };
});

// What the server sent, brought up to today: a saved copy can be from yesterday, and taps change the streak.
const habits = computed<Habit[]>(() => (data.value?.habits ?? []).map((h) => {
  const days = [...h.days];
  const last = days[days.length - 1]?.day ?? addDays(today.value, -1);
  for (let d = addDays(last, 1); d <= today.value; d = addDays(d, 1)) days.push({ day: d, count: 0 });
  const done = new Set(days.filter((x) => x.count >= h.target_per_day).map((x) => x.day));
  let streak = 0;
  for (let d = done.has(today.value) ? today.value : addDays(today.value, -1); done.has(d); d = addDays(d, -1)) streak++;
  return { ...h, days, streak, best: Math.max(h.best, streak) };
}));

const patchHabit = (id: string, change: (h: Habit) => Habit) =>
  set((d) => ({ ...d, habits: d.habits.map((h) => (h.id === id ? change(h) : h)) }));
const setCount = (id: string, d: string, count: number) =>
  patchHabit(id, (h) => ({
    ...h,
    days: h.days.some((x) => x.day === d)
      ? h.days.map((x) => (x.day === d ? { day: d, count } : x))
      : [...h.days, { day: d, count }].sort((a, b) => (a.day < b.day ? -1 : 1)),
  }));

async function tap(h: Habit) {
  const d = day.value;
  const before = countOn(h, d);
  const next = before >= h.target_per_day ? 0 : before + 1;
  setCount(h.id, d, next);
  if (navigator.vibrate) navigator.vibrate(10);
  // One save at a time per habit and day; quick taps after it go as one, with the last count.
  const key = `${h.id} ${d}`;
  const busy = taps.get(key);
  if (busy) { busy.want = next; return; }
  const t = { habitId: h.id, day: d, saved: before, sending: before, want: next };
  taps.set(key, t);
  try {
    while (t.want !== t.saved) {
      const count = t.want;
      t.sending = count;
      await send("/api/admin/life/habits/log", { method: "POST", body: { habitId: h.id, day: d, count }, keepalive: true });
      t.saved = count;
    }
  } catch (e) {
    setCount(h.id, d, t.saved);
    emit("error", errText(e));
  } finally {
    taps.delete(key);
  }
}

/** Leaving the page or closing the app: taps still waiting for the save before them go out now. */
function sendWaiting() {
  for (const t of taps.values()) {
    if (t.want === t.sending) continue;
    t.sending = t.want;
    void fetch("/api/admin/life/habits/log", {
      method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ habitId: t.habitId, day: t.day, count: t.want }),
    }).catch(() => {});
  }
}
onMounted(() => window.addEventListener("pagehide", sendWaiting));
onBeforeUnmount(() => window.removeEventListener("pagehide", sendWaiting));

async function add() {
  try {
    await send("/api/admin/life/habits", {
      method: "POST",
      body: { name: form.name.trim(), icon: form.icon, targetPerDay: form.target },
    });
    Object.assign(form, { name: "", icon: "check", target: 1 });
    pickerFor.value = null;
    await refresh();
  } catch (e) {
    emit("error", errText(e));
  }
}

async function setIcon(h: Habit, icon: string) {
  const before = h.icon;
  patchHabit(h.id, (x) => ({ ...x, icon }));
  pickerFor.value = null;
  try {
    await send("/api/admin/life/habits", { method: "POST", body: { id: h.id, icon } });
  } catch (e) {
    patchHabit(h.id, (x) => ({ ...x, icon: before }));
    emit("error", errText(e));
  }
}

const renaming = ref<string | null>(null);
const newName = ref("");
function startRename(h: Habit) {
  renaming.value = h.id;
  newName.value = h.name;
}
async function rename(h: Habit) {
  const name = newName.value.trim();
  renaming.value = null;
  if (!name || name === h.name) return;
  try {
    await send("/api/admin/life/habits", { method: "POST", body: { id: h.id, name } });
    patchHabit(h.id, (x) => ({ ...x, name }));
  } catch (e) {
    emit("error", errText(e));
  }
}
// Changing times a day applies from today; past days that were done stay done.
async function setTarget(h: Habit, n: number) {
  if (n < 1 || n > 10) return;
  try {
    await send("/api/admin/life/habits", { method: "POST", body: { id: h.id, targetPerDay: n } });
    await refresh();
  } catch (e) {
    emit("error", errText(e));
  }
}

async function archive(h: Habit) {
  if (!confirm(`Archive "${h.name}"? Its history is kept.`)) return;
  try {
    await send("/api/admin/life/habits", { method: "POST", body: { id: h.id, active: false } });
    set((d) => ({ ...d, habits: d.habits.filter((x) => x.id !== h.id) }));
  } catch (e) {
    emit("error", errText(e));
  }
}

function errText(e: unknown) {
  const d = (e as { data?: { message?: string } })?.data;
  return d?.message || (e instanceof Error ? e.message : String(e));
}
</script>

<style scoped>
.muted { color: #8a8a8a; font-size: 13px; }
.layout { display: grid; gap: 14px; }
.side-col { display: grid; gap: 14px; align-content: start; }
@media (min-width: 1000px) {
  .layout { grid-template-columns: minmax(0, 1fr) 340px; gap: 24px; align-items: start; }
  .side-col { position: sticky; top: 24px; }
}

.dayrow { display: flex; justify-content: space-between; align-items: center; gap: 8px 12px; margin-bottom: 10px; flex-wrap: wrap; }
.seg { display: inline-flex; border: 1px solid #d9d9d5; border-radius: 99px; padding: 2px; background: #fff; }
.seg button { border: 0; background: transparent; padding: 7px 14px; border-radius: 99px; font-size: 13px; color: #6f6f6f; cursor: pointer; }
.seg button.on { background: #111; color: #fff; }
.seg-date { position: relative; display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 99px;
  font-size: 13px; color: #6f6f6f; cursor: pointer; white-space: nowrap; }
.seg-date.on { background: #111; color: #fff; }
/* the real date input covers the chip, so tapping anywhere opens the calendar */
.seg-date input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; border: 0; padding: 0; }
.seg-date input::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: 100%; height: 100%; cursor: pointer; }
.progress { height: 6px; background: #efefeb; border-radius: 3px; overflow: hidden; margin-bottom: 18px; }
.progress span { display: block; height: 100%; background: #111; border-radius: 3px; transition: width 0.25s; }

.list { list-style: none; margin: 0 0 14px; padding: 0; display: grid; gap: 10px; }
@media (min-width: 1200px) { .list { grid-template-columns: 1fr 1fr; } }
.card {
  display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; align-items: center; gap: 14px;
  background: #fff; border: 1px solid #e4e4e0; border-radius: 14px; padding: 12px 14px; cursor: pointer;
  -webkit-tap-highlight-color: transparent; user-select: none; transition: border-color 0.15s;
}
.card:hover { border-color: #b3b3af; }
.card:focus-visible { outline: 2px solid #111; outline-offset: 2px; }
.card.done { border-color: #111; }
.tap { width: 44px; height: 44px; }
.ring-bg { fill: none; stroke: #ececE8; stroke-width: 4; }
.ring { fill: none; stroke: #111; stroke-width: 4; stroke-linecap: round; transition: stroke-dasharray 0.25s; }
.card.done .ring-bg { fill: #111; }
.tick { fill: none; stroke: #fff; stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
.frac { font-size: 11px; font-weight: 700; fill: #111; }
.body { min-width: 0; }
.name { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 700; color: #111; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hicon { color: #6f6f6f; }
.meta { font-size: 13px; color: #3c3c3a; margin-top: 2px; }
.week { display: flex; gap: 4px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #e4e4e0; }
.dot.half { background: #9a9a96; }
.dot.full { background: #111; }

.panel { background: #fff; border: 1px solid #e4e4e0; border-radius: 14px; padding: 16px; }
.main-col .panel { margin-top: 4px; }
.main-col .panel + .panel { margin-top: 14px; }
.panel h3 { margin: 0 0 12px; font-size: 14px; font-weight: 700; }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.stats .v { font-size: 24px; font-weight: 700; letter-spacing: -0.02em; color: #111; }
.stats .l { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #6f6f6f; margin-top: 2px; }
.stats .s { font-size: 12px; color: #8a8a8a; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.add { display: flex; gap: 8px; flex-wrap: wrap; }
.in { font-size: 16px; padding: 10px 12px; border: 1px solid #d9d9d5; border-radius: 10px; background: #fff; min-width: 0; }
.grow { flex: 1 1 140px; }
.icon-pick { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 10px;
  border: 1px solid #d9d9d5; background: #fff; color: #111; cursor: pointer; flex: none; }
.icon-pick.small { width: 34px; height: 34px; border-radius: 8px; color: #3c3c3a; }
.icon-pick:hover { border-color: #111; }
.btn { border: 0; background: #111; color: #fff; font-weight: 700; font-size: 14px; padding: 10px 18px; border-radius: 99px; cursor: pointer; }
.btn:disabled { opacity: 0.35; cursor: default; }
.picker { display: grid; grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); gap: 6px; margin-top: 12px;
  padding: 10px; border: 1px solid #e4e4e0; border-radius: 12px; background: #fafaf8; }
.picker button { display: inline-flex; align-items: center; justify-content: center; height: 38px; border-radius: 8px;
  border: 1px solid transparent; background: transparent; color: #3c3c3a; cursor: pointer; }
.picker button:hover { background: #fff; border-color: #d9d9d5; }
.picker button.on { background: #111; color: #fff; }
.manage { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.mrow { display: flex; align-items: center; gap: 10px; font-size: 14px; color: #111; }
.mname { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 6px;
  border: 0; background: none; padding: 0; font-size: 14px; color: #111; text-align: left; cursor: pointer; }
.mname .pen { color: #b3b3af; flex: none; }
.rename { flex: 1; min-width: 0; display: flex; gap: 8px; align-items: center; }
.rename .in { flex: 1; min-width: 0; padding: 6px 10px; font-size: 16px; }
.link.save { color: #111; font-weight: 700; }
.step { display: inline-flex; align-items: center; border: 1px solid #d9d9d5; border-radius: 99px; background: #fff; flex: none; }
.step button { width: 30px; height: 30px; border: 0; background: none; font-size: 17px; cursor: pointer; color: #111; border-radius: 50%; }
.step button:disabled { color: #c8c8c4; cursor: default; }
.step span { font-size: 12px; color: #3c3c3a; min-width: 62px; text-align: center; }
.link { border: 0; background: none; color: #b00020; cursor: pointer; font-size: 13px; padding: 0; }
</style>
