<!-- components/AdminInboxes.vue — Settings → Integrations: connect Gmail accounts (read-only)
     for the private /mcp/inbox tools (job applications today, anything later). -->
<template>
  <div class="integrations">
    <section class="card">
      <div class="head">
        <span class="logo"><UiIcon name="mail" :size="22" /></span>
        <div>
          <h2>Gmail</h2>
          <p>
            Lets Claude search and read your email through your private connector. It's used for
            job applications today and can be used for anything else later. Access is read-only:
            nothing can be sent or deleted.
          </p>
        </div>
      </div>

      <div v-if="loading" class="muted">Loading…</div>
      <template v-else>
        <ul class="accounts">
          <li v-for="i in inboxes" :key="i.id">
            <div class="who">
              <div class="email">{{ i.email }}</div>
              <div class="meta">
                <span class="status" :class="i.status === 'ok' ? 'ok' : 'bad'">
                  {{ i.status === "ok" ? "Connected" : "Expired, reconnect" }}
                </span>
                · since {{ day(i.connected_at) }}
                <template v-if="i.last_used_at"> · last used {{ day(i.last_used_at) }}</template>
              </div>
            </div>
            <div class="actions">
              <a :href="`/api/google/connect?login_hint=${encodeURIComponent(i.email)}`">Reconnect</a>
              <button type="button" class="danger" @click="remove(i)">Remove</button>
            </div>
          </li>
        </ul>
        <p v-if="!inboxes.length" class="muted">No accounts connected yet.</p>
        <a href="/api/google/connect" class="btn"><UiIcon name="plus" :size="16" :stroke="2.2" />Connect a Gmail account</a>
      </template>
    </section>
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

<style scoped>
.integrations { max-width: 760px; }
.card { background: #fff; border: 1px solid #e4e4e0; border-radius: 16px; padding: 22px; }
.head { display: flex; gap: 16px; align-items: flex-start; margin-bottom: 18px; }
.logo { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 12px;
  background: #f0f0ec; color: #111; flex: none; }
.head h2 { margin: 2px 0 6px; font-size: 17px; font-weight: 700; }
.head p { margin: 0; font-size: 13px; line-height: 1.6; color: #6f6f6f; }
.muted { font-size: 13px; color: #8a8a8a; }
.accounts { list-style: none; margin: 0; padding: 0; border-top: 1px solid #efefeb; }
.accounts li { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 0;
  border-bottom: 1px solid #efefeb; flex-wrap: wrap; }
.who { min-width: 0; }
.email { font-size: 15px; font-weight: 600; color: #111; overflow-wrap: anywhere; }
.meta { font-size: 12px; color: #8a8a8a; margin-top: 4px; }
.status { font-weight: 700; }
.status.ok { color: #1a7f37; }
.status.bad { color: #b00020; }
.actions { display: flex; gap: 16px; font-size: 13px; }
.actions a { color: #111; text-decoration: underline; text-underline-offset: 3px; }
.actions button { border: 0; background: none; padding: 0; cursor: pointer; font-size: 13px; }
.danger { color: #b00020; }
.btn { display: inline-flex; align-items: center; gap: 8px; margin-top: 18px; background: #111; color: #fff; font-size: 13px;
  font-weight: 700; padding: 11px 18px; border-radius: 99px; text-decoration: none; }
</style>
