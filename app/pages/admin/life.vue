<!-- pages/admin/life.vue — Saw's private life app. Behind the admin sign-in (supabase redirect) and the admin email
     check on every API call.
     On a phone: four tabs, Today, Money, Body and Goals, with workouts, measurements and the habits history under them.
     On a computer: one dashboard, and each of its cards opens a full page. -->
<template>
  <LifeShell app="life" :title="wide && tab === 'today' ? weekday : page.title" :sub="wide && tab === 'today' ? date : ''" :back="tab === 'today' ? undefined : '/admin/life'">
    <template #phone-top><LifeTop :title="page.title || weekday" :back="page.back" :points="tab === 'goals'" app="life" /></template>
    <template v-if="tab === 'goals'" #actions><PointsPill /></template>
    <p v-if="note" class="lf-toast" :class="{ bad: note.bad }" :role="note.bad ? 'alert' : 'status'" @click="note = null">{{ note.text }}</p>
    <component :is="(wide && page.wide) || page.view" :key="tab" @error="(m: string) => say(m, true)" @message="(m: string) => say(m)" />
    <template #phone-bottom><LifeTabs :active="page.back ?? tab" /></template>
  </LifeShell>
</template>

<script setup lang="ts">
import { computed, watch, type Component } from "vue";
import { LifeBody, LifeBodyWide, LifeDashboard, LifeGrowth, LifeHabits, LifeSpending, LifeToday, LifeWants, LifeWorkout, LazyLifeGoals } from "#components";
import { useBangkokToday } from "~/composables/useLifeQuery";
import { useToast } from "~/composables/useToast";
import { useWide } from "~/composables/useWide";

definePageMeta({ layout: false });
useHead({ title: "Life" });

/** `back`: the phone tab a page belongs to. `wide`: what a computer shows instead. */
interface Page { title: string; view: Component; wide?: Component; back?: "today" | "body" | "goals" }
const PAGES: Record<string, Page> = {
  today: { title: "", view: LifeToday, wide: LifeDashboard },
  spending: { title: "Money", view: LifeSpending },
  body: { title: "Body", view: LifeBody, wide: LifeBodyWide },
  goals: { title: "Goals", view: LazyLifeGoals },
  wants: { title: "Wants", view: LifeWants, back: "goals" },
  habits: { title: "Habits", view: LifeHabits, back: "today" },
  workout: { title: "Workouts", view: LifeWorkout, wide: LifeBodyWide, back: "body" },
  growth: { title: "Measurements", view: LifeGrowth, wide: LifeBodyWide, back: "body" },
};
const wide = useWide();
const route = useRoute();
const tab = computed(() => (Object.hasOwn(PAGES, String(route.query.tab)) ? String(route.query.tab) : "today"));
const page = computed(() => {
  const p = PAGES[tab.value]!;
  return wide.value && p.back === "body" ? { ...p, title: "Body" } : p;
});
// The closet used to be a tab here.
if (route.query.tab === "closet") await navigateTo("/admin/closet", { replace: true });

const today = useBangkokToday(); // follows midnight while the app stays open
const label = (o: Intl.DateTimeFormatOptions) => new Date(today.value + "T00:00:00Z").toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const weekday = computed(() => label({ weekday: "long" }));
const date = computed(() => label({ day: "numeric", month: "long", year: "numeric" }));

const { note, say } = useToast();
watch(tab, () => window.scrollTo(0, 0), { flush: "post" }); // a new page starts at the top
</script>
