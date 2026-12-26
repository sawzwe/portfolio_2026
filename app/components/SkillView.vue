<!-- components/SkillView.vue — one row of the sheet, big: the slider, what it does, how to ask for it, and adding his own result. -->
<template>
  <UiSheet :open="!!skill" :title="skill?.name ?? ''" wide @close="emit('close')">
    <div v-if="skill" class="sv">
      <div class="pics">
        <SkillSlider v-if="sample?.before && (sample.after || sample.video)" :key="sample.id" :name="skill.name" :before="sample.before" :after="sample.after" :video="sample.video" />
        <SkillMedia v-else class="solo" :picture="sample?.after" :video="sample?.video" :alt="skill.name">Not tested yet, so there's nothing to show.</SkillMedia>
        <div v-if="skill.samples.length > 1" class="on" role="group" aria-label="Tried on">
          <button v-for="s in skill.samples" :key="s.id" type="button" class="chip" :aria-pressed="s === sample" @click="viewing = s.id">{{ s.subject }}</button>
        </div>
        <p v-if="sample && (sample.made_with || sample.note)" class="quiet">{{ [sample.made_with && `Made with ${sample.made_with}.`, sample.note].filter(Boolean).join(" ") }}</p>
      </div>

      <div class="facts">
        <p class="does">{{ skill.does }}</p>
        <div class="acts">
          <button type="button" class="lf-btn" @click="copy"><UiIcon :name="copied ? 'check' : 'copy'" :size="18" />{{ copied ? "Copied" : "Copy for Claude" }}</button>
          <button v-if="rivals" type="button" class="lf-btn soft" :aria-pressed="skill.chosen" @click="emit('choose', skill)">{{ skill.chosen ? "Your pick" : "Use this one" }}</button>
        </div>
        <p class="ask">{{ askFor(skill) }}</p>
        <dl>
          <template v-for="[k, v] in facts" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></template>
          <template v-if="skill.link"><dt>Link</dt><dd><a :href="skill.link" target="_blank" rel="noopener">{{ skill.link.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") }}</a></dd></template>
        </dl>
        <details v-if="skill.how"><summary>How Claude makes it</summary><p>{{ skill.how }}</p></details>
        <details class="own">
          <summary>Add my own result</summary>
          <form @submit.prevent="save">
            <label class="lf-field">What it's tried on<input v-model="subject" maxlength="60" placeholder="Overlord map" required /></label>
            <label class="file"><span>Before</span><input type="file" accept="image/*" @change="(e) => take('before', e)" /></label>
            <label class="file"><span>After</span><input type="file" accept="image/*,video/mp4" required @change="(e) => take('after', e)" /></label>
            <button class="lf-btn" :disabled="busy || !files.after || !subject.trim()">{{ busy ? "Saving" : "Save result" }}</button>
          </form>
        </details>
        <button v-if="sample && !sample.after?.startsWith('/skills/') && !sample.video?.startsWith('/skills/')" type="button" class="lf-btn quiet" @click="remove">{{ sure ? "Tap again to delete it" : `Delete the result on ${sample.subject}` }}</button>
      </div>
    </div>
  </UiSheet>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { MEDIA_MAX, STATUS_LABEL, askFor, type Skill } from "#shared/skills";

const props = defineProps<{ skill: Skill | null; rivals: boolean; send: <R>(url: string, o: { method: "POST" | "DELETE"; body?: unknown; timeout?: number }) => Promise<R> }>();
const emit = defineEmits<{ close: []; choose: [s: Skill]; saved: [message: string]; error: [message: string] }>();

const viewing = ref("");
const sample = computed(() => props.skill?.samples.find((s) => s.id === viewing.value) ?? props.skill?.samples[0]);
const facts = computed(() => {
  const s = props.skill!;
  return ([["Best for", s.best_for], ["Watch out", s.catch], ["Does the job of", s.job], ["Needs", s.needs], ["Cost", s.cost], ["License", s.license],
    ["Status", STATUS_LABEL[s.status] + (s.note ? `. ${s.note}` : "")]] as const).filter(([, v]) => v);
});

const copied = ref(false);
async function copy() {
  try {
    await navigator.clipboard.writeText(askFor(props.skill!));
    copied.value = true;
    setTimeout(() => (copied.value = false), 1800);
  } catch { emit("error", "Couldn't copy. Select the line below and copy it by hand."); }
}

// ---------- his own before and after ----------
const subject = ref(""), busy = ref(false), sure = ref(false);
const files = ref<{ before?: File; after?: File }>({});
watch(() => props.skill?.id, () => { viewing.value = ""; subject.value = ""; files.value = {}; sure.value = false; });
watch(viewing, () => { sure.value = false; });
const take = (k: "before" | "after", e: Event) => { files.value = { ...files.value, [k]: (e.target as HTMLInputElement).files?.[0] }; };
/** Pictures are made at most 1600 wide, which also turns an iPhone photo into a kind the server takes. */
async function small(f: File): Promise<Blob> {
  if (f.type === "video/mp4") return f;
  const img = await createImageBitmap(f, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/jpeg", 0.88));
}
async function save() {
  const s = props.skill;
  if (!s || busy.value || !files.value.after) return;
  busy.value = true;
  try {
    const form = new FormData();
    form.append("subject", subject.value.trim());
    let size = 0;
    for (const k of ["before", "after"] as const) {
      const f = files.value[k];
      if (!f) continue;
      const b = await small(f).catch(() => { throw new Error(`Couldn't read the ${k} file. Use a picture${k === "after" ? " or an MP4" : ""}.`); });
      size += b.size;
      form.append(k, b, k);
    }
    if (size > MEDIA_MAX) throw new Error("Those files are over 4 MB together. Use a shorter video or smaller pictures.");
    await props.send(`/api/admin/skills/${s.id}/samples`, { method: "POST", body: form, timeout: 60_000 });
    subject.value = "";
    files.value = {};
    emit("saved", "Result saved");
  } catch (e) { emit("error", (e as Error).message); } finally { busy.value = false; }
}
async function remove() {
  if (!sure.value) { sure.value = true; return; }
  try {
    await props.send(`/api/admin/skills/samples/${sample.value!.id}`, { method: "DELETE" });
    viewing.value = "";
    emit("saved", "Result deleted");
  } catch (e) { emit("error", (e as Error).message); } finally { sure.value = false; }
}
</script>

<style scoped>
.sv { display: grid; gap: 20px; font-size: 17px; line-height: 22px; }
.sv button, .sv input { font: inherit; }
@media (min-width: 900px) { .sv { grid-template-columns: minmax(0, 1.85fr) minmax(300px, 1fr); gap: 28px; padding: 6px 8px 8px; } }
.pics { display: grid; gap: 14px; align-content: start; }
.solo { --sm-r: 18px; }
p { margin: 0; }
.quiet { font-size: 15px; line-height: 20px; color: var(--lf-sec); }
.on { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { min-height: 44px; padding: 0 18px; border: 0; border-radius: 22px; background: var(--lf-bg); color: var(--lf-ink); font-size: 15px !important; cursor: pointer; }
.chip[aria-pressed="true"] { background: var(--lf-soft); color: var(--lf-tint); font-weight: 600 !important; }
.facts { display: grid; gap: 14px; align-content: start; min-width: 0; }
.does { font-size: 20px; line-height: 27px; font-weight: 600; }
.acts { display: flex; gap: 10px; }
.acts .lf-btn { font-size: 15px; font-weight: 600; min-height: 48px; padding: 0 14px; }
.ask { padding: 12px 16px; border-radius: 14px; background: var(--lf-bg); font-size: 15px; line-height: 20px; user-select: all; -webkit-user-select: all; }
dl { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 10px 12px; margin: 4px 0; font-size: 15px; line-height: 20px; }
dt { color: var(--lf-sec); }
dd { margin: 0; overflow-wrap: anywhere; }
a { color: var(--lf-tint); text-decoration: underline; text-underline-offset: 2px; }
details { border-top: 1px solid var(--lf-line); padding-top: 4px; font-size: 15px; line-height: 21px; }
details p { padding-bottom: 8px; white-space: pre-line; color: var(--lf-sec); }
summary { display: flex; align-items: center; min-height: 44px; font-weight: 600; cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary::after { content: ""; width: 7px; height: 7px; margin: -4px 4px 0 auto; border: solid var(--lf-ring); border-width: 0 2px 2px 0; transform: rotate(45deg); }
details[open] summary::after { margin-top: 4px; transform: rotate(225deg); }
form { display: grid; gap: 12px; padding-bottom: 8px; }
.file { display: flex; align-items: center; gap: 12px; min-height: 44px; font-size: 15px; color: var(--lf-sec); }
.file span { flex: none; width: 52px; }
.file input { min-width: 0; flex: 1; font-size: 15px !important; }
form .lf-btn { font-size: 17px; }
</style>
