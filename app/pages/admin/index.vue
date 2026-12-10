<!-- pages/admin/index.vue -->
<template>
  <AdminShell :active="tab">
    <p v-if="banner" style="color: #1a7f37; font-size: 13px; margin: 0 0 20px">
      {{ banner }}
    </p>
    <p v-if="errorMsg" style="color: #b00020; font-size: 13px; margin: 0 0 20px">
      {{ errorMsg }}
    </p>

    <!-- PROJECTS TAB -->
    <div v-show="tab === 'Projects'">
      <div class="flex justify-between items-center" style="margin-bottom: 20px">
        <div class="text-[13px]" style="color: #6f6f6f">
          {{ projects.length }} projects
        </div>
        <button
          type="button"
          class="text-[12px] font-bold tracking-[0.1em] uppercase"
          style="
            background: #111;
            color: #fff;
            padding: 10px 18px;
            border-radius: 99px;
            border: 0;
            cursor: pointer;
          "
          @click="newProject"
        >
          + New project
        </button>
      </div>

      <AdminProjectEditor
        v-for="(p, i) in projects"
        :key="p.id + '-' + i"
        :project="p"
        @save="onSaveProject"
        @delete="onDeleteProject"
      />
    </div>

    <!-- TIMELINE TAB -->
    <div v-show="tab === 'Timeline'">
      <div class="flex justify-between items-center" style="margin-bottom: 20px">
        <div class="text-[13px]" style="color: #6f6f6f">
          {{ timeline.length }} entries
        </div>
        <button
          type="button"
          class="text-[12px] font-bold tracking-[0.1em] uppercase"
          style="
            background: #111;
            color: #fff;
            padding: 10px 18px;
            border-radius: 99px;
            border: 0;
            cursor: pointer;
          "
          @click="newTimeline"
        >
          + New entry
        </button>
      </div>

      <AdminTimelineEditor
        v-for="(t, i) in timeline"
        :key="(t.id ?? 'new') + '-' + i"
        :entry="t"
        @save="onSaveTimeline"
        @delete="onDeleteTimeline"
      />
    </div>

    <!-- SITE TAB -->
    <div v-show="tab === 'Site'">
      <AdminSiteEditor v-if="site" :site="site" @save="onSaveSite" />
    </div>

    <!-- SETTINGS → INTEGRATIONS (private: Gmail connections for /mcp/inbox) -->
    <div v-if="tab === 'Integrations'">
      <AdminInboxes @message="flash" @error="(m) => (errorMsg = m)" />
    </div>

    <!-- APPLICATIONS TAB (job tracker, filled by Claude via /mcp/inbox) -->
    <div v-if="tab === 'Applications'">
      <AdminApplications @message="flash" @error="(m) => (errorMsg = m)" />
    </div>
  </AdminShell>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import type { Project, TimelineEntry, SiteData } from "~/types/site";
import { rowToSite, type SiteRow } from "~/types/database";

// This page is protected by @nuxtjs/supabase redirect middleware.
definePageMeta({ layout: false });

const supabase = useSupabaseClient();
const router = useRouter();
const admin = useAdmin();

const tabs = ["Projects", "Timeline", "Site", "Integrations", "Applications"] as const;
type Tab = (typeof tabs)[number];
const route = useRoute();
// The tab lives in the URL (?tab=Projects), so the sidebar links and the back button work.
const tab = computed<Tab>(() => {
  let q = String(route.query.tab || "");
  if (q === "Inboxes") q = "Integrations"; // old links
  return (tabs as readonly string[]).includes(q) ? (q as Tab) : "Projects";
});

const projects = ref<Project[]>([]);
const timeline = ref<TimelineEntry[]>([]);
const site = ref<SiteData | null>(null);

const banner = ref("");
const errorMsg = ref("");

function flash(msg: string) {
  banner.value = msg;
  errorMsg.value = "";
  setTimeout(() => (banner.value = ""), 2500);
}
function fail(e: unknown) {
  errorMsg.value = e instanceof Error ? e.message : String(e);
}

async function loadAll() {
  try {
    projects.value = await admin.listProjects();
    timeline.value = await admin.listTimeline();
    const { data } = await supabase
      .from("site")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    site.value = data
      ? rowToSite(data as unknown as SiteRow)
      : {
          name: "",
          role: "",
          location: "",
          availability: "",
          education: "",
          intro: "",
          focus: "",
          socials: { email: "", linkedin: "", cv: "" },
        };
  } catch (e) {
    fail(e);
  }
}

onMounted(() => {
  loadAll();
  // Messages from the Google connect flow (/api/google/callback).
  if (route.query.connected) flash(`Connected ${route.query.connected}.`);
  if (route.query.inbox_error) errorMsg.value = String(route.query.inbox_error);
  if (route.query.connected || route.query.inbox_error) {
    router.replace({ query: { tab: route.query.tab } });
  }
});

// ---- Projects ----
function newProject() {
  projects.value.unshift({
    id: "new-" + Date.now(),
    title: "Untitled",
    year: new Date().getFullYear().toString(),
    cats: [],
    group: "dev",
    role: "",
    stack: "",
    tint: "#f0f0ec",
    ph: "",
    w: 360,
    h: 320,
    off: 0,
    desc: "",
    points: [],
    heroImage: null,
    detailImages: [],
    sortOrder: projects.value.length,
  });
}
async function onSaveProject(p: Project) {
  try {
    await admin.saveProject(p);
    flash("Project saved.");
    await loadAll();
  } catch (e) {
    fail(e);
  }
}
async function onDeleteProject(id: string) {
  try {
    if (!id.startsWith("new-")) await admin.deleteProject(id);
    projects.value = projects.value.filter((p) => p.id !== id);
    flash("Project deleted.");
  } catch (e) {
    fail(e);
  }
}

// ---- Timeline ----
function newTimeline() {
  timeline.value.push({
    year: new Date().getFullYear().toString(),
    title: "",
    org: "",
    text: "",
    dot: "#111",
    sortOrder: timeline.value.length,
  });
}
async function onSaveTimeline(t: TimelineEntry) {
  try {
    await admin.saveTimeline(t);
    flash("Timeline saved.");
    await loadAll();
  } catch (e) {
    fail(e);
  }
}
async function onDeleteTimeline(t: TimelineEntry) {
  try {
    if (t.id) await admin.deleteTimeline(t.id);
    timeline.value = timeline.value.filter((x) => x !== t);
    flash("Entry deleted.");
  } catch (e) {
    fail(e);
  }
}

// ---- Site ----
async function onSaveSite(s: SiteData) {
  try {
    await admin.saveSite(s);
    flash("Site settings saved.");
  } catch (e) {
    fail(e);
  }
}

useHead({ title: "Admin" });
</script>
