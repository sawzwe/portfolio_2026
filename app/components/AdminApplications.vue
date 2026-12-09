<!-- components/AdminApplications.vue — job application tracker (filled by Claude via /mcp/inbox) -->
<template>
  <div>
    <AdminApplicationsDashboard v-if="!loading && rows.length" :rows="rows" />

    <div class="flex justify-between items-center flex-wrap" style="gap: 16px; margin-bottom: 20px">
      <div class="flex items-center flex-wrap" style="gap: 8px">
        <button
          v-for="s in filters"
          :key="s.value"
          type="button"
          class="text-[12px] cursor-pointer"
          :style="{
            padding: '6px 12px',
            borderRadius: '99px',
            border: '1px solid ' + (status === s.value ? '#111' : '#d9d9d5'),
            background: status === s.value ? '#111' : 'transparent',
            color: status === s.value ? '#fff' : '#3c3c3a',
          }"
          @click="status = s.value"
        >
          {{ s.label }} <span style="opacity: 0.6">{{ count(s.value) }}</span>
        </button>
      </div>
      <div class="flex items-center" style="gap: 12px">
        <input
          v-model="search"
          type="search"
          placeholder="Search company or role"
          class="text-[13px]"
          style="padding: 8px 12px; border: 1px solid #d9d9d5; border-radius: 6px; width: 220px"
        />
        <a
          href="/api/admin/applications/export.csv"
          class="text-[12px] font-bold tracking-[0.1em] uppercase"
          style="background: #111; color: #fff; padding: 10px 18px; border-radius: 99px"
          >Export for Excel</a
        >
      </div>
    </div>

    <div v-if="loading" class="text-[13px]" style="color: #b3b3af">Loading…</div>
    <p v-else-if="!rows.length" class="text-[13px]" style="color: #8a8a8a; line-height: 1.6">
      No applications yet. Connect your inboxes, then ask Claude (with the private inbox connector on):
      <em>"Sync my job applications from all my inboxes."</em>
    </p>

    <div v-else style="overflow-x: auto">
      <table class="w-full text-[13px]" style="border-collapse: collapse; min-width: 900px">
        <thead>
          <tr class="text-left text-[11px] tracking-[0.12em] uppercase" style="color: #8a8a8a">
            <th v-for="h in heads" :key="h" style="padding: 10px 8px; border-bottom: 1px solid #e4e4e0">{{ h }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in visible" :key="a.id" style="border-bottom: 1px solid #efefeb; vertical-align: top">
            <td style="padding: 10px 8px; font-weight: 700">{{ a.company }}</td>
            <td style="padding: 10px 8px">{{ a.role || "—" }}</td>
            <td style="padding: 10px 8px">
              <select
                :value="a.status"
                class="text-[12px]"
                style="padding: 4px 6px; border: 1px solid #d9d9d5; border-radius: 4px"
                :style="{ color: statusColor(a.status) }"
                @change="update(a, { status: ($event.target as HTMLSelectElement).value })"
              >
                <option v-for="s in STATUSES" :key="s" :value="s">{{ label(s) }}</option>
              </select>
            </td>
            <td style="padding: 10px 8px; white-space: nowrap">{{ a.applied_at || "—" }}</td>
            <td style="padding: 10px 8px; white-space: nowrap">{{ a.last_update_at || "—" }}</td>
            <td style="padding: 10px 8px; color: #6f6f6f">{{ a.inbox_email }}</td>
            <td style="padding: 10px 8px; color: #6f6f6f; max-width: 260px">{{ a.notes }}</td>
            <td style="padding: 10px 8px; white-space: nowrap">
              <a v-if="a.thread_url" :href="a.thread_url" target="_blank" rel="noopener">Email ↗</a>
              <button
                type="button"
                class="bg-transparent border-0 cursor-pointer p-0"
                style="color: #b00020; margin-left: 12px"
                @click="remove(a)"
              >
                ✕
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from "vue";

const STATUSES = ["applied", "screening", "interview", "offer", "rejected", "withdrawn", "no_response"] as const;
type Status = (typeof STATUSES)[number];
interface Application {
  id: string;
  company: string;
  role: string;
  inbox_email: string;
  applied_at: string | null;
  last_update_at: string | null;
  status: Status;
  thread_url: string | null;
  notes: string;
}

const emit = defineEmits<{ (e: "message", text: string): void; (e: "error", text: string): void }>();
const rows = ref<Application[]>([]);
const loading = ref(true);
const status = ref<"" | Status>("");
const search = ref("");

const heads = ["Company", "Role", "Status", "Applied", "Last update", "Inbox", "Notes", ""];
const label = (s: string) => (s === "no_response" ? "No response" : s[0]!.toUpperCase() + s.slice(1));
const filters = computed(() => [{ value: "" as const, label: "All" }, ...STATUSES.map((s) => ({ value: s, label: label(s) }))]);
const count = (s: "" | Status) => (s ? rows.value.filter((r) => r.status === s).length : rows.value.length);
const statusColor = (s: Status) =>
  ({ offer: "#1a7f37", interview: "#1d4ed8", screening: "#1d4ed8", rejected: "#b00020" })[s as string] ?? "#3c3c3a";

const visible = computed(() => {
  const q = search.value.trim().toLowerCase();
  return rows.value.filter(
    (r) =>
      (!status.value || r.status === status.value) &&
      (!q || r.company.toLowerCase().includes(q) || r.role.toLowerCase().includes(q)),
  );
});

async function load() {
  loading.value = true;
  try {
    rows.value = await $fetch<Application[]>("/api/admin/applications");
  } catch (e) {
    emit("error", errText(e));
  } finally {
    loading.value = false;
  }
}

async function update(a: Application, patch: Partial<Application>) {
  try {
    const saved = await $fetch<Application>(`/api/admin/applications/${a.id}`, { method: "PATCH", body: patch });
    Object.assign(a, saved);
    emit("message", `${a.company} updated.`);
  } catch (e) {
    emit("error", errText(e));
  }
}

async function remove(a: Application) {
  if (!confirm(`Remove ${a.company}${a.role ? " — " + a.role : ""} from the tracker?`)) return;
  try {
    await $fetch(`/api/admin/applications/${a.id}`, { method: "DELETE" });
    rows.value = rows.value.filter((r) => r.id !== a.id);
    emit("message", `${a.company} removed.`);
  } catch (e) {
    emit("error", errText(e));
  }
}

function errText(e: unknown) {
  const d = (e as { data?: { message?: string } })?.data;
  return d?.message || (e instanceof Error ? e.message : String(e));
}

onMounted(load);
</script>
