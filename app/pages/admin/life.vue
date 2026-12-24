<!-- pages/admin/life.vue — Saw's private life log: habits, spending, growth (body), workout plans and closet.
     Behind the admin sign-in (supabase redirect) and the admin email check on
     every API call. Uses the shared admin navigation (AdminShell). -->
<template>
  <AdminShell :active="ACTIVE[tab]" :kicker="dateLabel" narrow>
    <p v-if="banner && !errorMsg" class="banner ok" role="status">{{ banner }}</p>
    <button v-if="errorMsg" type="button" class="banner err" role="alert" @click="errorMsg = ''">{{ errorMsg }}</button>
    <LifeHabits v-if="tab === 'habits'" @error="fail" />
    <LifeSpending v-else-if="tab === 'spending'" @error="fail" @message="flash" />
    <LifeGrowth v-else-if="tab === 'growth'" @error="fail" @message="flash" />
    <LifeWorkout v-else-if="tab === 'workout'" @error="fail" @message="flash" />
    <LifeCloset v-else @error="fail" @message="flash" />
  </AdminShell>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useBangkokToday } from "~/composables/useLifeQuery";

definePageMeta({ layout: false });
useHead({ title: "Life" });

const route = useRoute();
const ACTIVE: Record<string, string> = { habits: "Habits", spending: "Spending", growth: "Growth", workout: "Workout", closet: "Closet" };
const tab = computed(() => (Object.hasOwn(ACTIVE, String(route.query.tab)) ? String(route.query.tab) : "habits"));

const today = useBangkokToday(); // follows midnight while the app stays open
const dateLabel = computed(() =>
  new Date(today.value + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
);

const banner = ref("");
const errorMsg = ref("");
// Over the page, near the top, so it's seen wherever he has scrolled to. A tap closes an error early.
let bannerTimer: ReturnType<typeof setTimeout> | undefined;
let errorTimer: ReturnType<typeof setTimeout> | undefined;
function flash(m: string) {
  banner.value = m;
  errorMsg.value = "";
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => (banner.value = ""), 2200);
}
function fail(m: string) {
  errorMsg.value = m;
  clearTimeout(errorTimer);
  errorTimer = setTimeout(() => (errorMsg.value = ""), 10_000);
}
</script>

<style scoped>
.banner { position: fixed; z-index: 100; top: calc(env(safe-area-inset-top) + 12px); left: 50%; transform: translateX(-50%); width: max-content;
  max-width: min(440px, calc(100vw - 32px)); box-sizing: border-box; margin: 0; padding: 12px 16px; border: 1px solid; border-radius: 12px;
  font: inherit; font-size: 14px; line-height: 1.4; text-align: left; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12); }
.banner.ok { color: #1a7f37; background: #eef7f0; border-color: #cfe6d5; }
.banner.err { color: #b00020; background: #fdf0f2; border-color: #f3cfd5; cursor: pointer; }
</style>
