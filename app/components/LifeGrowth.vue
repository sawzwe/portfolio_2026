<!-- components/LifeGrowth.vue — weight, body measurements and progress photos (private).
     Phone: one column. Desktop: summary, chart and photos on the left;
     logging, height and history on the right. Photos are in a private bucket and
     shown with links that expire after an hour. -->
<template>
  <div class="layout" :class="{ half }">
    <div class="main-col">
      <!-- Summary -->
      <div class="tiles">
        <div class="tile">
          <div class="v">{{ s.weight_kg ? fmt(s.weight_kg.latest) : "–" }}<small v-if="s.weight_kg"> kg</small></div>
          <div class="l">Weight</div>
          <div v-if="s.weight_kg && s.weight_kg.firstDay !== s.weight_kg.latestDay" class="d">
            {{ sign(s.weight_kg.change) }} since {{ short(s.weight_kg.firstDay) }}
          </div>
        </div>
        <div class="tile">
          <div class="v">{{ data?.bmi ? data.bmi.value : "–" }}</div>
          <div class="l">BMI</div>
          <div class="d">{{ data?.bmi ? data.bmi.category : data?.heightCm ? "Log your weight" : "Add your height" }}</div>
        </div>
        <div class="tile">
          <div class="v">{{ s.waist_cm ? fmt(s.waist_cm.latest) : "–" }}<small v-if="s.waist_cm"> cm</small></div>
          <div class="l">Waist</div>
          <div v-if="s.waist_cm && s.waist_cm.firstDay !== s.waist_cm.latestDay" class="d">{{ sign(s.waist_cm.change) }} cm</div>
        </div>
        <div class="tile">
          <div class="v">{{ photos.length }}</div>
          <div class="l">Photos</div>
          <div v-if="photos[0]" class="d">Last {{ short(photos[0].day) }}</div>
        </div>
      </div>

      <!-- Chart -->
      <section class="panel">
        <div class="metrics" role="tablist" aria-label="Measurement">
          <button v-for="m in METRIC_LIST" :key="m.key" type="button" role="tab" :aria-selected="metric === m.key"
            :class="{ on: metric === m.key, empty: !countOf(m.key) }" @click="metric = m.key">{{ m.label }}</button>
        </div>
        <LifeLineChart v-if="data" :points="series" :label="current.label" :unit="current.unit" :today="today" />
      </section>

      <!-- Photos -->
      <section class="panel">
        <div class="ph-head">
          <h3>Progress photos</h3>
          <div class="ph-actions">
            <button type="button" class="btn" @click="camera = true"><UiIcon name="camera" :size="16" />Take photo</button>
            <label class="btn ghost-btn">
              <UiIcon name="image-up" :size="16" />Upload
              <input type="file" accept="image/*" hidden @change="upload" />
            </label>
          </div>
        </div>
        <div class="ph-bar">
          <div class="seg" role="tablist" aria-label="Pose">
            <button v-for="p in ['all', 'front', 'side', 'back']" :key="p" type="button" :class="{ on: poseFilter === p }" @click="poseFilter = p">
              {{ p === "all" ? "All" : cap(p) }}
            </button>
          </div>
          <button v-if="shown.length > 1" type="button" class="link-btn" :class="{ on: compare }" @click="toggleCompare">
            <UiIcon name="columns-2" :size="16" />{{ compare ? "Grid" : "Compare" }}
          </button>
        </div>
        <p v-if="busy" class="muted">Uploading…</p>

        <!-- compare -->
        <div v-if="compare && shown.length > 1" class="compare">
          <div v-for="(side, i) in [cmpA, cmpB]" :key="i" class="cmp-side">
            <select v-model="cmpIds[i]" class="in" :aria-label="i ? 'After' : 'Before'">
              <option v-for="p in shown" :key="p.id" :value="p.id">{{ short(p.day) }} {{ p.day.slice(2, 4) }}, {{ cap(p.pose) }}</option>
            </select>
            <div class="cmp-img">
              <img v-if="side?.url" :src="side.url" :alt="`${cap(side.pose)} photo, ${long(side.day)}`" />
              <div v-if="cmpGrid" class="cmp-grid" aria-hidden="true" />
            </div>
          </div>
          <label class="grid-toggle"><input v-model="cmpGrid" type="checkbox" /> Show grid lines</label>
        </div>

        <!-- grid -->
        <div v-else-if="shown.length" class="thumbs">
          <button v-for="p in shown" :key="p.id" type="button" class="thumb" @click="open = { ...p }">
            <img v-if="p.url" :src="p.url" :alt="`${cap(p.pose)} photo, ${long(p.day)}`" loading="lazy" />
            <span class="cap">{{ short(p.day) }}, {{ cap(p.pose) }}</span>
          </button>
        </div>
        <p v-else-if="!busy" class="muted">No photos yet. Take one with the guide so later ones line up.</p>
      </section>
    </div>

    <aside class="side-col">
      <!-- Log -->
      <section class="panel">
        <h3>Log</h3>
        <form class="log" @submit.prevent="saveLog">
          <label class="field"><span>Date</span><input v-model="form.day" type="date" class="in" :max="today" @change="fillForm" /></label>
          <label class="field big"><span>Weight</span>
            <div class="unit-in"><input v-model="form.values.weight_kg" class="in" inputmode="decimal" placeholder="0.0" /><em>kg</em></div>
          </label>
          <details class="more" :open="wide && !half">
            <summary>Measurements</summary>
            <div class="grid2">
              <label v-for="m in METRIC_LIST.filter((x) => x.key !== 'weight_kg')" :key="m.key" class="field">
                <span>{{ m.label }}</span>
                <div class="unit-in"><input v-model="form.values[m.key]" class="in" inputmode="decimal" /><em>{{ m.unit }}</em></div>
              </label>
            </div>
            <details class="how-list">
              <summary>How to measure</summary>
              <p class="muted small">Stand relaxed in thin clothes and have someone else hold the tape. Snug, not tight. Take each one twice.</p>
              <dl>
                <template v-for="m in METRIC_LIST.filter((x) => BODY_HOW[x.key])" :key="m.key">
                  <dt>{{ m.label }}</dt><dd>{{ BODY_HOW[m.key] }}</dd>
                </template>
              </dl>
            </details>
          </details>
          <input v-model="form.note" class="in" maxlength="500" placeholder="Note (optional)" aria-label="Note" />
          <button class="btn full" type="submit">Save</button>
        </form>
      </section>

      <!-- Height -->
      <section class="panel">
        <h3>Height</h3>
        <form class="row" @submit.prevent="saveHeight">
          <div class="unit-in grow"><input v-model="height" class="in" inputmode="decimal" placeholder="e.g. 172" aria-label="Height in cm" /><em>cm</em></div>
          <button class="btn" type="submit">Save</button>
        </form>
        <p class="muted small">Used for BMI. BMI is a rough guide and doesn't tell muscle from fat.</p>
      </section>

      <!-- History -->
      <section v-if="logs.length" class="panel">
        <h3>History</h3>
        <ul class="hist">
          <li v-for="l in [...logs].reverse().slice(0, 12)" :key="l.day">
            <button type="button" class="hist-row" @click="edit(l.day)">
              <span class="hd">{{ short(l.day) }}</span>
              <span class="hv">{{ summaryLine(l) }}</span>
            </button>
            <button type="button" class="x" :aria-label="`Delete ${l.day}`" @click="removeLog(l.day)"><UiIcon name="x" :size="15" /></button>
          </li>
        </ul>
      </section>
    </aside>

    <!-- Photo viewer -->
    <div v-if="open" class="viewer" role="dialog" aria-label="Photo" @click.self="open = null">
      <div class="viewer-box">
        <img :src="open.url" :alt="`${cap(open.pose)} photo, ${long(open.day)}`" />
        <div class="viewer-bar">
          <input type="date" class="in" :value="open.day" :max="today" aria-label="Photo date" @change="(e) => patchPhoto({ day: (e.target as HTMLInputElement).value })" />
          <select class="in" :value="open.pose" aria-label="Pose" @change="(e) => patchPhoto({ pose: (e.target as HTMLSelectElement).value })">
            <option v-for="p in ['front', 'side', 'back', 'other']" :key="p" :value="p">{{ cap(p) }}</option>
          </select>
          <button type="button" class="link danger" @click="removePhoto(open)"><UiIcon name="trash-2" :size="16" />Delete</button>
          <button type="button" class="btn" @click="open = null">Close</button>
        </div>
      </div>
    </div>

    <LifeCamera v-if="camera" :last-by-pose="lastByPose" :initial-pose="poseFilter === 'side' || poseFilter === 'back' ? poseFilter : 'front'"
      @capture="onCapture" @close="camera = false" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { BODY_HOW } from "#shared/closet";
import { livePhoto, useBangkokToday, useLifeTab } from "~/composables/useLifeQuery";

const METRIC_LIST = [
  { key: "weight_kg", label: "Weight", unit: "kg" },
  { key: "waist_cm", label: "Waist", unit: "cm" },
  { key: "chest_cm", label: "Chest", unit: "cm" },
  { key: "hips_cm", label: "Hips", unit: "cm" },
  { key: "arm_cm", label: "Arm", unit: "cm" },
  { key: "thigh_cm", label: "Thigh", unit: "cm" },
  { key: "neck_cm", label: "Neck", unit: "cm" },
  { key: "shoulder_cm", label: "Shoulder", unit: "cm" },
  { key: "sleeve_cm", label: "Sleeve", unit: "cm" },
  { key: "forearm_cm", label: "Forearm", unit: "cm" },
  { key: "wrist_cm", label: "Wrist", unit: "cm" },
  { key: "inseam_cm", label: "Inseam", unit: "cm" },
  { key: "outseam_cm", label: "Outseam", unit: "cm" },
  { key: "body_fat_pct", label: "Body fat", unit: "%" },
] as const;
type MetricKey = (typeof METRIC_LIST)[number]["key"];

interface Log { day: string; note: string; [k: string]: number | null | string | undefined }
interface Photo { id: string; day: string; pose: string; url?: string; urlAt?: number; created_at: string }
interface Sum { latest: number; latestDay: string; first: number; firstDay: string; change: number }
interface BodyData {
  today: string; heightCm: number | null; bmi: { value: number; category: string } | null;
  summary: Partial<Record<MetricKey, Sum>>; logs: Log[]; photos: Photo[];
}

/** Beside the workouts on a computer, so in one column. */
defineProps<{ half?: boolean }>();
const emit = defineEmits<{ (e: "error", t: string): void; (e: "message", t: string): void }>();
const { data, send, refresh, alsoRefresh } = useLifeTab<BodyData>("growth", (m) => emit("error", m));
const today = useBangkokToday();
const metric = ref<MetricKey>("weight_kg");
const form = reactive({ day: "", values: {} as Record<string, string>, note: "" });
const height = ref("");
const poseFilter = ref("all");
const compare = ref(false);
const cmpGrid = ref(true);
const cmpIds = ref<string[]>(["", ""]);
const open = ref<Photo | null>(null);
const camera = ref(false);
const busy = ref(false);
const wide = ref(false);

const s = computed(() => data.value?.summary ?? {});
const logs = computed(() => data.value?.logs ?? []);
// Newest first.
const photos = computed(() =>
  (data.value?.photos ?? []).map(livePhoto).sort((a, b) => (a.day === b.day ? (a.created_at < b.created_at ? 1 : -1) : a.day < b.day ? 1 : -1)),
);
const current = computed(() => METRIC_LIST.find((m) => m.key === metric.value)!);
const series = computed(() =>
  logs.value.filter((l) => typeof l[metric.value] === "number").map((l) => ({ day: l.day, value: l[metric.value] as number })),
);
const countOf = (k: string) => logs.value.filter((l) => typeof l[k] === "number").length;
const shown = computed(() => (poseFilter.value === "all" ? photos.value : photos.value.filter((p) => p.pose === poseFilter.value)));
const lastByPose = computed(() => {
  const out: Record<string, string> = {};
  for (const p of photos.value) if (!out[p.pose] && p.url) out[p.pose] = p.url;
  return out;
});
const cmpA = computed(() => photos.value.find((p) => p.id === cmpIds.value[0]));
const cmpB = computed(() => photos.value.find((p) => p.id === cmpIds.value[1]));

function toggleCompare() {
  compare.value = !compare.value;
  if (compare.value) {
    const list = shown.value; // newest first
    cmpIds.value = [list[list.length - 1]!.id, list[0]!.id];
  }
}

const fmt = (v: number) => (Math.round(v * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "±") + fmt(Math.abs(v));
const cap = (p: string) => p[0]!.toUpperCase() + p.slice(1);
const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const long = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function summaryLine(l: Log) {
  const parts = METRIC_LIST.filter((m) => typeof l[m.key] === "number").map((m) => `${m.label} ${fmt(l[m.key] as number)}${m.unit === "%" ? "%" : " " + m.unit}`);
  return parts.join(", ") || l.note;
}

// What the form was filled with. A box he hasn't typed in follows new data; one he has is left alone.
let filled = { values: {} as Record<string, string>, note: "", height: "" };
function logged(day: string) {
  const l = logs.value.find((x) => x.day === day);
  const values: Record<string, string> = {};
  for (const m of METRIC_LIST) values[m.key] = typeof l?.[m.key] === "number" ? String(l[m.key]) : "";
  return { values, note: l?.note ?? "" };
}
function fillForm() {
  const now = logged(form.day);
  form.values = { ...now.values };
  form.note = now.note;
  filled = { ...filled, ...now };
}
function followData() {
  const now = { ...logged(form.day), height: data.value?.heightCm ? String(data.value.heightCm) : "" };
  for (const m of METRIC_LIST) if ((form.values[m.key] ?? "") === (filled.values[m.key] ?? "")) form.values[m.key] = now.values[m.key]!;
  if (form.note === filled.note) form.note = now.note;
  if (height.value === filled.height) height.value = now.height;
  filled = now;
}
function edit(day: string) {
  form.day = day;
  fillForm();
  if (!wide.value) window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
}

const pickMetric = () => {
  if (!countOf(metric.value)) metric.value = (METRIC_LIST.find((m) => countOf(m.key))?.key ?? "weight_kg") as MetricKey;
};
form.day = today.value;
watch(data, (d, before) => {
  if (!d) return;
  followData();
  if (!before) pickMetric();
}, { immediate: true });
// Past midnight with today's date in the form and nothing typed: move to the new day.
watch(today, (now, before) => {
  if (form.day !== before || form.note !== filled.note || METRIC_LIST.some((m) => (form.values[m.key] ?? "") !== (filled.values[m.key] ?? ""))) return;
  form.day = now;
  fillForm();
});

async function load() {
  await refresh();
  pickMetric();
}

async function saveLog() {
  const values: Record<string, number | null> = {};
  for (const m of METRIC_LIST) {
    const raw = (form.values[m.key] ?? "").trim().replace(",", ".");
    values[m.key] = raw === "" ? null : Number(raw);
    if (raw !== "" && !Number.isFinite(values[m.key])) return emit("error", `${m.label} isn't a number.`);
  }
  try {
    await send("/api/admin/life/body/log", { method: "POST", body: { day: form.day, values, note: form.note } });
    emit("message", `Saved ${long(form.day)}.`);
    filled = { ...filled, values: { ...form.values }, note: form.note };
    alsoRefresh("closet"); // it compares clothes with these
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}
async function removeLog(day: string) {
  if (!confirm(`Delete everything logged on ${long(day)}?`)) return;
  try {
    await send(`/api/admin/life/body/log/${day}`, { method: "DELETE" });
    alsoRefresh("closet");
    await load();
    if (form.day === day) fillForm();
  } catch (e) {
    emit("error", errText(e));
  }
}
async function saveHeight() {
  const v = Number(height.value.replace(",", "."));
  try {
    await send("/api/admin/life/body/settings", { method: "POST", body: { heightCm: v } });
    emit("message", "Height saved.");
    filled = { ...filled, height: height.value };
    alsoRefresh("closet");
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}

// ---------- photos ----------
async function sendPhoto(blob: Blob, w: number, h: number, pose: string) {
  busy.value = true;
  try {
    await send("/api/admin/life/body/photos", {
      method: "POST", body: blob, headers: { "content-type": "image/jpeg" },
      query: { day: today.value, pose, w, h },
    });
    emit("message", "Photo saved.");
    await load();
  } catch (e) {
    emit("error", errText(e));
  } finally {
    busy.value = false;
  }
}
async function onCapture(v: { blob: Blob; width: number; height: number; pose: string }) {
  camera.value = false;
  poseFilter.value = v.pose;
  await sendPhoto(v.blob, v.width, v.height, v.pose);
}
// Shrink to at most 1600 px on the long side before uploading (phone photos are 3-5 MB).
async function upload(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
    if (!blob) throw new Error("Could not read that image.");
    await sendPhoto(blob, w, h, poseFilter.value === "all" ? "front" : poseFilter.value);
  } catch (err) {
    emit("error", errText(err));
  }
}
async function patchPhoto(patch: { day?: string; pose?: string }) {
  if (!open.value) return;
  try {
    await send(`/api/admin/life/body/photos/${open.value.id}`, { method: "PATCH", body: patch });
    if (open.value) Object.assign(open.value, patch);
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}
async function removePhoto(p: Photo) {
  if (!confirm(`Delete this photo from ${long(p.day)}? This can't be undone.`)) return;
  try {
    await send(`/api/admin/life/body/photos/${p.id}`, { method: "DELETE" });
    open.value = null;
    await load();
  } catch (e) {
    emit("error", errText(e));
  }
}

function errText(e: unknown) {
  const d = (e as { data?: { message?: string } })?.data;
  return d?.message || (e instanceof Error ? e.message : String(e));
}

let mq: MediaQueryList | null = null;
const onMq = () => (wide.value = !!mq?.matches);
onMounted(() => {
  mq = window.matchMedia("(min-width: 1000px)");
  onMq();
  mq.addEventListener("change", onMq);
});
onBeforeUnmount(() => mq?.removeEventListener("change", onMq));
</script>

<style scoped>
.muted { color: var(--lf-sec); font-size: 13px; }
.small { font-size: 12px; margin: 10px 0 0; line-height: 1.5; }
.layout { display: grid; gap: 20px; }
.main-col, .side-col { display: grid; gap: 20px; align-content: start; min-width: 0; }
@media (min-width: 1000px) {
  .layout { grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
}
.panel { background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; min-width: 0; }
.panel h3 { margin: 0 0 12px; font-size: 17px; line-height: 22px; font-weight: 600; }

.tiles { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
@media (min-width: 700px) { .tiles { grid-template-columns: repeat(4, 1fr); } }
.tile { background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; min-width: 0; }
.tile .v { font-size: 26px; font-weight: 700; letter-spacing: -0.02em; color: var(--lf-ink); }
.tile .v small { font-size: 14px; font-weight: 600; color: var(--lf-sec); }
.tile .l { margin-top: 4px; font-size: 13px; color: var(--lf-sec); }
.tile .d { margin-top: 4px; font-size: 13px; color: var(--lf-sec); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.metrics { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; margin-bottom: 14px; }
.metrics::-webkit-scrollbar { display: none; }
.how-list { margin-top: 12px; font-size: 13px; }
.how-list summary { cursor: pointer; color: var(--lf-sec); }
.how-list dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 12px; margin: 8px 0 0; }
.how-list dt { font-weight: 700; color: var(--lf-ink); font-size: 12px; }
.how-list dd { margin: 0; color: var(--lf-ink); font-size: 12px; line-height: 1.45; }
@media (min-width: 1000px) { .metrics { flex-wrap: wrap; } }
.metrics button { flex: none; border: 1px solid var(--lf-edge); background: #fff; color: var(--lf-ink); border-radius: 99px; padding: 6px 12px; font-size: 13px; cursor: pointer; }
.metrics button.empty { color: var(--lf-sec); }
.metrics button.on { background: var(--lf-tint); border-color: var(--lf-tint); color: #fff; }

.ph-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.ph-head h3 { margin: 0; }
.ph-actions { display: flex; gap: 8px; }
.ph-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
.seg { display: inline-flex; border: 1px solid var(--lf-edge); border-radius: 99px; padding: 2px; background: #fff; }
.seg button { border: 0; background: transparent; padding: 6px 12px; border-radius: 99px; font-size: 13px; color: var(--lf-sec); cursor: pointer; }
.seg button.on { background: var(--lf-tint); color: #fff; }
.link-btn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--lf-edge); background: #fff; border-radius: 99px; padding: 6px 12px; font-size: 13px; cursor: pointer; color: var(--lf-ink); }
.link-btn.on { border-color: var(--lf-tint); color: var(--lf-ink); }
.thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
.thumb { position: relative; padding: 0; border: 0; border-radius: 10px; overflow: hidden; aspect-ratio: 3 / 4; background: var(--lf-bg); cursor: pointer; }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.thumb .cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 14px 8px 6px; font-size: 11px; color: #fff; text-align: left;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.6)); }
.compare { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.cmp-side { display: grid; gap: 8px; min-width: 0; }
.cmp-img { position: relative; aspect-ratio: 3 / 4; border-radius: 10px; overflow: hidden; background: var(--lf-bg); }
.cmp-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cmp-grid { position: absolute; inset: 0; pointer-events: none;
  background-image: linear-gradient(rgba(255, 255, 255, 0.55) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.35) 1px, transparent 1px);
  background-size: 100% 10%, 25% 100%; }
.grid-toggle { grid-column: 1 / -1; font-size: 13px; color: var(--lf-ink); display: flex; align-items: center; gap: 8px; }

.log { display: grid; gap: 12px; }
.field { display: grid; gap: 4px; font-size: 12px; color: var(--lf-sec); min-width: 0; }
.field.big .in { font-size: 22px; font-weight: 700; }
.unit-in { position: relative; display: flex; align-items: center; }
.unit-in .in { width: 100%; padding-right: 40px; }
.unit-in em { position: absolute; right: 12px; font-style: normal; font-size: 13px; color: var(--lf-sec); pointer-events: none; }
.more summary { cursor: pointer; font-size: 13px; color: var(--lf-ink); font-weight: 600; margin-bottom: 10px; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.in { font-size: 16px; height: 48px; padding: 0 12px; border: 1px solid var(--lf-edge); border-radius: 12px; background: #fff; min-width: 0; box-sizing: border-box; }
.row { display: flex; gap: 8px; }
.grow { flex: 1; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 0; background: var(--lf-tint); color: #fff; font-weight: 600;
  font-size: 15px; min-height: 44px; padding: 0 18px; border-radius: 99px; cursor: pointer; }
.btn.full { width: 100%; min-height: 50px; font-size: 17px; }
.ghost-btn { background: #fff; color: var(--lf-ink); border: 1px solid var(--lf-edge); }
.hist { list-style: none; margin: 0; padding: 0; display: grid; }
.hist li { display: flex; align-items: center; gap: 6px; border-top: 1px solid var(--lf-line); }
.hist li:first-child { border-top: 0; }
.hist-row { flex: 1; min-width: 0; display: grid; grid-template-columns: 54px minmax(0, 1fr); gap: 8px; text-align: left; border: 0; background: none;
  padding: 9px 0; cursor: pointer; font-size: 13px; }
.hd { font-weight: 700; color: var(--lf-ink); }
.hv { color: var(--lf-sec); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.x { border: 0; background: none; color: var(--lf-sec); cursor: pointer; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; }

.viewer { position: fixed; inset: 0; z-index: 90; background: rgba(0, 0, 0, 0.85); display: flex; align-items: center; justify-content: center; padding: 16px; }
.viewer-box { max-width: min(560px, 100%); width: 100%; display: grid; gap: 10px; }
.viewer-box img { width: 100%; max-height: 70vh; object-fit: contain; border-radius: 12px; background: #000; }
.viewer-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; background: #fff; border-radius: 12px; padding: 10px; }
.link { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; cursor: pointer; font-size: 13px; }
.danger { color: var(--lf-red); }
.viewer-bar .btn { margin-left: auto; }
.half.layout { grid-template-columns: minmax(0, 1fr); }
.half .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (min-width: 1160px) { .half .tiles { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; } .half .tile { padding: 20px 16px; } }
</style>
