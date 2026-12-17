<!-- pages/admin/life.vue — Saw's private life log: habits, spending, growth (body), workout plans and closet.
     Behind the admin sign-in (supabase redirect) and the admin email check on
     every API call. Uses the shared admin navigation (AdminShell). -->
<template>
  <AdminShell :active="ACTIVE[tab]" :kicker="dateLabel" narrow>
    <p v-if="banner" class="banner ok">{{ banner }}</p>
    <p v-if="errorMsg" class="banner err" @click="errorMsg = ''">{{ errorMsg }}</p>
    <LifeHabits v-if="tab === 'habits'" @error="fail" />
    <LifeSpending v-else-if="tab === 'spending'" @error="fail" @message="flash" />
    <LifeGrowth v-else-if="tab === 'growth'" @error="fail" @message="flash" />
    <LifeWorkout v-else-if="tab === 'workout'" @error="fail" @message="flash" />
    <LifeCloset v-else @error="fail" @message="flash" />
  </AdminShell>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

definePageMeta({ layout: false });
useHead({ title: "Life" });

const route = useRoute();
const ACTIVE: Record<string, string> = { habits: "Habits", spending: "Spending", growth: "Growth", workout: "Workout", closet: "Closet" };
const tab = computed(() => (Object.hasOwn(ACTIVE, String(route.query.tab)) ? String(route.query.tab) : "habits"));

const dateLabel = computed(() =>
  new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Bangkok" }),
);

const banner = ref("");
const errorMsg = ref("");
function flash(m: string) {
  banner.value = m;
  errorMsg.value = "";
  setTimeout(() => (banner.value = ""), 2200);
}
function fail(m: string) {
  errorMsg.value = m;
}
</script>

<style scoped>
.banner { font-size: 13px; margin: 0 0 14px; padding: 10px 12px; border-radius: 10px; }
.banner.ok { color: #1a7f37; background: #eef7f0; }
.banner.err { color: #b00020; background: #fdf0f2; cursor: pointer; }
</style>
