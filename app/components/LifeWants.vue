<!-- components/LifeWants.vue — the Goals tab for now: points to spend and the things to spend them on.
     A want opens up when he has the points and this month's budget and his accounts have room for it. -->
<template>
  <div class="lf wide">
    <div v-if="loading" class="wait" aria-busy="true" aria-label="Loading" />
    <div v-else-if="data" class="cols">
      <section class="lf-card head">
        <span class="lf-sec">Points to spend</span>
        <strong>{{ num(toSpend) }}</strong>
        <span class="lf-sec">{{ roomText }}</span>
      </section>

      <div class="list">
      <div class="lf-h first"><h2>Wants</h2></div>
      <ul class="lf-group">
        <li v-if="!wants.length" class="empty">Things you'd like to buy or do. 1 point pays for ฿1.</li>
        <LifeRow v-for="w in wants" :key="w.id" :title="w.name" :sub="wantText(stateOf(w))" :right="wantPrice(w)" :share="toSpend / w.price" @open="show(w)" />
        <LifeRow title="Add a want" plus @open="edit(null)" />
      </ul>

      <template v-if="bought.length">
        <div class="lf-h"><h2>Bought</h2></div>
        <ul class="lf-group"><LifeRow v-for="w in bought" :key="w.id" :title="w.name" :sub="dayLabel(w.bought_on!, today)" :right="wantPrice(w)" @open="show(w)" /></ul>
      </template>
      </div>
    </div>

    <!-- One want -->
    <UiSheet :open="sheet === 'want'" :title="picked?.name ?? ''" @close="sheet = ''">
      <div v-if="picked" class="lf-sheet">
        <template v-if="picked.bought_on">
          <p class="lf-sec">Bought {{ dayLabel(picked.bought_on, today).toLowerCase() }} for {{ num(picked.points_spent ?? 0) }} points.{{ picked.costs_money ? " Taking it back also removes it from Money." : "" }}</p>
          <button type="button" class="lf-btn soft" :disabled="busy" @click="pay(true)">{{ busy ? "Taking it back" : "Take it back" }}</button>
        </template>
        <template v-else>
          <p class="cost">{{ num(picked.price) }} points</p>
          <p class="lf-sec">{{ longText(picked) }}</p>
          <button type="button" class="lf-btn" :disabled="busy || !stateOf(picked).ok" @click="pay(false)">{{ busy ? "Buying" : "Buy it" }}</button>
          <button type="button" class="lf-btn soft" :disabled="busy" @click="edit(picked)">Change</button>
        </template>
      </div>
    </UiSheet>

    <!-- Add or change -->
    <UiSheet :open="sheet === 'edit'" :title="editing ? 'Change want' : 'Add a want'" @close="sheet = ''">
      <form class="lf-sheet" @submit.prevent="save">
        <label class="lf-field">What<input v-model="form.name" data-autofocus maxlength="80" autocomplete="off" placeholder="Running shoes" /></label>
        <div class="lf-seg" role="group" aria-label="How it's paid">
          <button type="button" :aria-pressed="form.money" @click="form.money = true">Costs money</button>
          <button type="button" :aria-pressed="!form.money" @click="form.money = false">Only points</button>
        </div>
        <label class="lf-field">{{ form.money ? "Price in baht" : "Points" }}<input v-model="form.price" inputmode="numeric" autocomplete="off" enterkeyhint="done" :placeholder="form.money ? '1,500' : '200'" /></label>
        <p class="lf-sec">{{ form.money ? "It takes the same number of points, and buying it adds it to Money." : "For treats like a free evening of games." }}</p>
        <button type="submit" class="lf-btn" :disabled="!form.name.trim() || !price">{{ editing ? "Save" : "Add" }}</button>
        <button v-if="editing" type="button" class="lf-btn quiet" @click="remove">Delete</button>
      </form>
    </UiSheet>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useToday } from "~/composables/useToday";
import { baht, dayLabel } from "#shared/spending";
import { wantPrice, wantText, wantsToShow } from "~/utils/wants";
import { wantState, type Want } from "#shared/today";

const emit = defineEmits<{ error: [string]; message: [string] }>();
const { today, data, loading, toSpend, saveWant, removeWant, buy } = useToday((m) => emit("error", m));

const num = (n: number) => Math.max(0, n).toLocaleString("en-US");
const stateOf = (w: Want) => wantState(w, toSpend.value, data.value!.room);
const wants = computed(() => wantsToShow(data.value?.wants ?? [], stateOf));
const bought = computed(() => (data.value?.wants ?? []).filter((w) => w.bought_on).sort((a, b) => (a.bought_on! < b.bought_on! ? 1 : -1)));

const roomText = computed(() => {
  const b = data.value!.room.budget;
  if (b === null) return "1 point pays for ฿1";
  return b > 0 ? `${baht(b)} left in this month's budget` : `Locked: ${baht(-b)} over budget this month`;
});
function longText(w: Want) {
  const s = stateOf(w);
  if (s.ok) return w.costs_money ? `You have the points. Buying it adds ${baht(w.price)} to Money.` : "You have the points.";
  return {
    points: `You have ${num(toSpend.value)}. ${num(s.short)} to go.`,
    budget: `You have the points, but this month's budget is ${baht(s.short)} short.`,
    money: `You have the points, but your accounts are ${baht(s.short)} short.`,
  }[s.why];
}

// ---------- sheets ----------
const sheet = ref<"" | "want" | "edit">("");
const pickedId = ref("");
const picked = computed(() => data.value?.wants.find((w) => w.id === pickedId.value) ?? null);
const editing = ref<Want | null>(null);
const busy = ref(false);
const form = reactive({ name: "", price: "", money: true });
const price = computed(() => {
  const n = Math.ceil(Number(form.price.replace(/[,\s฿]/g, "")));
  return n >= 1 && n <= 1_000_000 ? n : 0;
});
function show(w: Want) {
  pickedId.value = w.id;
  sheet.value = "want";
}
function edit(w: Want | null) {
  editing.value = w;
  Object.assign(form, { name: w?.name ?? "", price: w ? String(w.price) : "", money: w?.costs_money ?? true });
  sheet.value = "edit";
}
function save() {
  if (!form.name.trim() || !price.value) return;
  sheet.value = "";
  void saveWant({ id: editing.value?.id, name: form.name.trim(), price: price.value, costsMoney: form.money });
}
function remove() {
  sheet.value = "";
  if (editing.value) void removeWant(editing.value.id);
}
async function pay(undo: boolean) {
  const w = picked.value;
  if (!w || busy.value) return;
  busy.value = true;
  const ok = await buy(w.id, undo);
  busy.value = false;
  sheet.value = "";
  if (ok) emit("message", undo ? "Points are back" : w.costs_money ? `Bought. ${baht(w.price)} added to Money` : "Enjoy it");
}
</script>

<style scoped>
.head { display: grid; gap: 4px; }
@media (min-width: 900px) {
  .wide { max-width: none; }
  .cols { display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 20px; align-items: start; }
  .first { display: none; }
}
.head strong { font-size: 48px; line-height: 56px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.empty { padding: 20px; font-size: 15px; line-height: 20px; color: var(--lf-sec); border-bottom: 1px solid var(--lf-line); }
.cost { font-size: 28px; line-height: 34px; font-weight: 700; }
.wait { height: 312px; border-radius: var(--lf-r, 24px); background: var(--lf-track); }
</style>
