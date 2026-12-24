<!-- components/LifeHabits.vue — the history of every habit, a week at a time, and adding or changing them (/admin/life?tab=habits).
     A square is a day: tap it to tick that day. A day picked on the year grid brings up its week. -->
<template>
  <div class="hb">
    <div class="bar">
      <div class="week">
        <button type="button" class="round" aria-label="Earlier" @click="end = shiftDay(end, -7)"><UiIcon name="chevron-left" /></button>
        <span>{{ range }}</span>
        <button type="button" class="round" aria-label="Later" :disabled="end >= today" @click="end = later(end)"><UiIcon name="chevron-right" /></button>
      </div>
      <button type="button" class="lf-btn add" @click="edit(null)"><UiIcon name="plus" :size="18" />Add a habit</button>
    </div>

    <section class="card">
      <div v-if="loading" class="wait" aria-busy="true" aria-label="Loading" />
      <p v-else-if="!habits.length" class="none">No habits yet. Add one here, or ask Claude to.</p>
      <HabitRows v-else :habits="habits" :days="days" :today="today" @tick="tick" @edit="edit" />
    </section>

    <section v-if="habits.length" class="card">
      <h2>Every day</h2>
      <LifeHeatmap :habits="habits" :today="today" :selected="end" @select="(d) => (end = later(d, 3))" />
    </section>

    <UiSheet :open="sheet" :title="editing ? 'Change habit' : 'Add a habit'" @close="sheet = false">
      <form class="lf-sheet" @submit.prevent="save">
        <label class="lf-field">Name<input v-model="form.name" data-autofocus maxlength="60" autocomplete="off" placeholder="Sunscreen" /></label>
        <div class="two">
          <div class="lf-field">Times a day
            <div class="step" role="group" aria-label="Times a day">
              <button type="button" aria-label="Fewer" :disabled="form.target <= 1" @click="form.target--">−</button><b>{{ form.target }}</b>
              <button type="button" aria-label="More" :disabled="form.target >= 10" @click="form.target++">+</button>
            </div>
          </div>
          <label class="lf-field">Points each time<input v-model="form.points" inputmode="numeric" autocomplete="off" /></label>
        </div>
        <div class="lf-field">On these days
          <div class="wd" role="group" aria-label="Days">
            <button v-for="(w, i) in WEEKDAYS" :key="w" type="button" :aria-pressed="form.weekdays.includes(i + 1)" :aria-label="w" @click="flip(i + 1)">{{ w[0] }}</button>
          </div>
        </div>
        <div class="lf-field">Icon
          <div class="icons" role="group" aria-label="Icon">
            <button v-for="ic in HABIT_ICONS" :key="ic" type="button" :aria-pressed="form.icon === ic" :aria-label="ic" @click="form.icon = ic"><UiIcon :name="ic" :size="20" /></button>
          </div>
        </div>
        <button type="submit" class="lf-btn" :disabled="saving || !form.name.trim() || !form.weekdays.length || points === null">{{ saving ? "Saving" : editing ? "Save" : "Add" }}</button>
        <button v-if="editing" type="button" class="lf-btn quiet" :disabled="saving" @click="archive">Archive</button>
      </form>
    </UiSheet>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useHabits, type HabitDays } from "~/composables/useHabits";
import { shortDay } from "~/composables/useBody";
import { HABIT_ICONS } from "~/utils/icons";
import { shiftDay } from "#shared/spending";
import { WEEKDAYS } from "#shared/workouts";

const emit = defineEmits<{ error: [string]; message: [string] }>();
const { today, habits, loading, tick, send, refresh } = useHabits((m) => emit("error", m));

// ---------- the week on screen ----------
/** Its last day. */
const end = ref(today.value);
watch(today, (now, was) => { if (end.value === was) end.value = now; });
const later = (d: string, n = 7) => { const x = shiftDay(d, n); return x > today.value ? today.value : x; };
const days = computed(() => Array.from({ length: 7 }, (_, i) => shiftDay(end.value, i - 6)));
const range = computed(() => (end.value === today.value ? "Last 7 days" : `${shortDay(days.value[0]!)} to ${shortDay(end.value)}`));

// ---------- adding and changing ----------
const sheet = ref(false);
const saving = ref(false);
const editing = ref<HabitDays | null>(null);
const ALL = [1, 2, 3, 4, 5, 6, 7];
const form = reactive({ name: "", icon: "check" as string, target: 1, points: "2", weekdays: [...ALL] });
const points = computed(() => (/^\d{1,3}$/.test(form.points.trim()) && Number(form.points) <= 100 ? Number(form.points) : null));
function edit(h: HabitDays | null) {
  editing.value = h;
  Object.assign(form, { name: h?.name ?? "", icon: h?.icon || "check", target: h?.target_per_day ?? 1, points: String(h?.points ?? 2), weekdays: h?.weekdays.length ? [...h.weekdays] : [...ALL] });
  sheet.value = true;
}
function flip(d: number) {
  form.weekdays = form.weekdays.includes(d) ? form.weekdays.filter((x) => x !== d) : [...form.weekdays, d].sort();
}
async function post(body: Record<string, unknown>, said: string) {
  saving.value = true;
  try {
    await send("/api/admin/life/habits", { method: "POST", body: { ...(editing.value ? { id: editing.value.id } : {}), ...body } });
    sheet.value = false;
    emit("message", said);
    await refresh();
  } catch (e) {
    sheet.value = false;
    emit("error", (e as Error).message);
  } finally {
    saving.value = false;
  }
}
const save = () => post({
  name: form.name.trim(), icon: form.icon, targetPerDay: form.target, points: points.value,
  weekdays: form.weekdays.length === 7 ? [] : form.weekdays, // every day
}, editing.value ? "Saved" : "Habit added");
function archive() {
  if (confirm(`Archive "${editing.value!.name}"? Its history is kept.`)) void post({ active: false }, "Archived");
}
</script>

<style scoped>
.hb { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; color: var(--lf-ink); }
.bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.week { display: flex; align-items: center; margin-left: -12px; font-size: 17px; font-weight: 600; white-space: nowrap; }
.round { display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--lf-ink); cursor: pointer; }
.round:disabled { opacity: 0.25; cursor: default; }
.add { width: auto; min-height: 44px; padding: 0 18px 0 14px; font-size: 15px; font-family: inherit; }
.card { background: var(--lf-card); border-radius: var(--lf-r, 24px); padding: 6px 20px; min-width: 0; }
.card + .card { padding: 20px; }
h2 { margin: 0 0 16px; font-size: 17px; line-height: 22px; font-weight: 600; }
.none { margin: 14px 0; color: var(--lf-sec); }
.wait { height: 300px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.step { display: flex; align-items: center; justify-content: space-between; height: 50px; border-radius: 14px; background: var(--lf-bg); color: var(--lf-ink); font-size: 17px; }
.step button { width: 48px; height: 50px; border: 0; background: none; font-size: 22px; color: var(--lf-tint); cursor: pointer; }
.step button:disabled { color: var(--lf-ring); cursor: default; }
.wd { display: flex; justify-content: space-between; gap: 6px; }
.wd button { flex: 1; height: 44px; border: 0; border-radius: 12px; background: var(--lf-bg); color: var(--lf-sec); font-size: 15px; cursor: pointer; }
.icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); gap: 6px; }
.icons button { display: flex; align-items: center; justify-content: center; height: 44px; padding: 0; border: 0; border-radius: 12px; background: var(--lf-bg); color: var(--lf-sec); cursor: pointer; }
[aria-pressed="true"] { background: var(--lf-soft) !important; color: var(--lf-tint) !important; font-weight: 600; }
@media (min-width: 900px) { .hb { gap: 20px; } .card { border-radius: var(--lf-r, 24px); padding: 12px 24px; } .card + .card { padding: 24px; } }
</style>
