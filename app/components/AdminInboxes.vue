<!-- components/AdminInboxes.vue — connect Gmail inboxes (read-only) for the private /mcp/inbox tools -->
<template>
  <div style="max-width: 760px">
    <p class="text-[13px]" style="color: #6f6f6f; line-height: 1.6; margin: 0 0 20px">
      Connected inboxes can be searched and read by Claude through the private
      <code>/mcp/inbox</code> connector. Access is read-only: nothing can be sent or deleted.
      While the Google app is in Testing, Google ends access after 7 days; when an inbox shows
      <strong>expired</strong>, press Reconnect.
    </p>

    <div v-if="loading" class="text-[13px]" style="color: #b3b3af">Loading…</div>

    <div v-else>
      <div
        v-for="i in inboxes"
        :key="i.id"
        class="flex items-center justify-between"
        style="padding: 16px 0; border-bottom: 1px solid #e4e4e0; gap: 16px"
      >
        <div>
          <div class="text-[15px] font-bold">{{ i.email }}</div>
          <div class="text-[12px]" style="color: #8a8a8a; margin-top: 4px">
            <span :style="{ color: i.status === 'ok' ? '#1a7f37' : '#b00020', fontWeight: 700 }">
              {{ i.status === "ok" ? "Connected" : "Expired" }}
            </span>
            · since {{ day(i.connected_at) }}
            <template v-if="i.last_used_at"> · last used {{ day(i.last_used_at) }}</template>
          </div>
        </div>
        <div class="flex" style="gap: 14px">
          <a
            :href="`/api/google/connect?login_hint=${encodeURIComponent(i.email)}`"
            class="text-[12px] tracking-[0.1em] uppercase"
            >Reconnect</a
          >
          <button
            type="button"
            class="text-[12px] tracking-[0.1em] uppercase bg-transparent border-0 cursor-pointer p-0"
            style="color: #b00020"
            @click="remove(i)"
          >
            Remove
          </button>
        </div>
      </div>
      <p v-if="!inboxes.length" class="text-[13px]" style="color: #8a8a8a">No inboxes connected yet.</p>

      <a
        href="/api/google/connect"
        class="inline-block text-[12px] font-bold tracking-[0.1em] uppercase"
        style="background: #111; color: #fff; padding: 12px 22px; border-radius: 99px; margin-top: 24px"
        >+ Connect a Gmail inbox</a
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";

interface Inbox {
  id: string;
  email: string;
  status: "ok" | "expired";
  connected_at: string;
  last_used_at: string | null;
}

const emit = defineEmits<{ (e: "message", text: string): void; (e: "error", text: string): void }>();
const inboxes = ref<Inbox[]>([]);
const loading = ref(true);

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

async function load() {
  loading.value = true;
  try {
    inboxes.value = await $fetch<Inbox[]>("/api/admin/inboxes");
  } catch (e) {
    emit("error", errText(e));
  } finally {
    loading.value = false;
  }
}

async function remove(i: Inbox) {
  if (!confirm(`Disconnect ${i.email}? Claude will no longer be able to read it. Google access is revoked too.`)) return;
  try {
    await $fetch(`/api/admin/inboxes/${i.id}`, { method: "DELETE" });
    emit("message", `${i.email} disconnected.`);
    await load();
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
