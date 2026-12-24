<!-- components/LifeCloset.vue — Saw's closet (private, /admin/life?tab=closet).
     Every piece with its tag size, price, return date and flat measurements.
     Favorites are fits he loves: "Size check" compares a shop's size chart with them
     and with his body (Growth). Photos are in a private bucket, shown with links
     that expire after an hour.
     Phone: one column. Desktop: closet on the left, size check on the right. -->
<template>
  <div class="layout">
    <div class="main-col">
      <!-- Search + add -->
      <div class="bar">
        <label class="search">
          <UiIcon name="search" :size="17" />
          <input v-model="q" type="search" placeholder="Search name, brand, color…" aria-label="Search closet" />
        </label>
        <button type="button" class="btn" @click="openNew"><UiIcon name="plus" :size="17" />Add</button>
      </div>
      <div class="chips" role="tablist" aria-label="Filter">
        <button v-for="f in filters" :key="f.key" type="button" role="tab" :aria-selected="filter === f.key"
          class="chip" :class="{ on: filter === f.key }" @click="filter = f.key">
          <UiIcon v-if="f.icon" :name="f.icon" :size="14" />{{ f.label }}<em v-if="f.count">{{ f.count }}</em>
        </button>
      </div>

      <!-- Returns coming up -->
      <section v-if="returnable.length" class="panel returns">
        <h3><UiIcon name="undo-2" :size="16" />Can still return</h3>
        <ul>
          <li v-for="i in returnable" :key="i.id">
            <button type="button" class="ret-row" @click="openItem(i)">
              <span class="rn">{{ i.name }}</span>
              <span class="rd" :class="{ soon: daysLeft(i.return_by!) <= 2 }">{{ returnLabel(i.return_by!) }}</span>
            </button>
          </li>
        </ul>
      </section>

      <!-- Grid -->
      <p v-if="loading" class="muted">Loading…</p>
      <div v-else-if="shown.length" class="grid">
        <button v-for="i in shown" :key="i.id" type="button" class="card" :class="{ gone: i.status !== 'have' }" @click="openItem(i)">
          <div class="ph">
            <img v-if="cover(i)?.url" :src="cover(i)!.url" :alt="i.name" loading="lazy" :class="{ cut: isCut(cover(i)!) }" />
            <UiIcon v-else name="shirt" :size="30" />
            <span v-if="i.favorite" class="fav" aria-label="Favorite fit"><UiIcon name="star" :size="14" /></span>
            <span v-if="i.status !== 'have'" class="st">{{ cap(i.status) }}</span>
          </div>
          <div class="cn">{{ i.name }}</div>
          <div class="cs">
            <span v-if="i.size_label" class="size">{{ i.size_label }}</span>
            <span>{{ [i.brand, i.category].filter(Boolean).join(", ") }}</span>
          </div>
        </button>
      </div>
      <div v-else class="empty panel">
        <UiIcon name="shirt" :size="28" />
        <p v-if="items.length">Nothing matches.</p>
        <template v-else>
          <p><strong>Start with the pieces you love wearing.</strong></p>
          <p class="muted">Add a photo of the piece and its size tag, then measure it lying flat. Star it as a favorite fit, and Size check will compare new clothes with it.</p>
          <button type="button" class="btn" @click="openNew"><UiIcon name="plus" :size="17" />Add your first piece</button>
        </template>
      </div>
    </div>

    <!-- Size check -->
    <aside class="side-col">
      <section class="panel">
        <h3><UiIcon name="arrow-left-right" :size="16" />Size check</h3>
        <p class="muted small">Type the shop's size chart for the size you're looking at. Charts often give the full chest around: halve it for the flat number.</p>
        <select v-model="chk.category" class="in full" aria-label="Category">
          <option v-for="c in CLOSET_CATEGORIES.filter((c) => GARMENT_FIELDS[c].length)" :key="c" :value="c">{{ c }}</option>
        </select>
        <div class="mgrid">
          <label v-for="f in GARMENT_FIELDS[chk.category]" :key="f.key" class="field">
            <span>{{ f.label }}</span>
            <div class="unit-in"><input v-model="chk.values[f.key]" class="in" inputmode="decimal" /><em>cm</em></div>
          </label>
        </div>
        <template v-if="Object.keys(chkNums).length">
          <div v-if="chkRefs.length" class="cmp">
            <div v-for="r in chkRefs" :key="r.item.id" class="cmp-card">
              <div class="cmp-head">
                <span>vs <strong>{{ r.item.name }}</strong><template v-if="r.item.size_label"> ({{ r.item.size_label }})</template></span>
                <UiIcon v-if="r.item.favorite" name="star" :size="13" class="star" />
              </div>
              <ul v-if="r.diffs.length" class="dl">
                <li v-for="d in r.diffs" :key="d.key"><span>{{ d.label }}</span><span :class="tone(d.diff)">{{ diffText(d.diff) }}</span></li>
              </ul>
              <p v-else class="muted small">No measurements in common yet.</p>
            </div>
          </div>
          <p v-else class="muted small">Add a {{ chk.category.toLowerCase() }} with measurements to compare with.</p>
          <div v-if="chkBody.length" class="cmp-card">
            <div class="cmp-head"><span>Room over your body</span></div>
            <ul class="dl">
              <li v-for="b in chkBody" :key="b.key">
                <span>{{ b.label }}</span>
                <span class="dr">{{ roomText(b.room!) }}<em v-if="b.v" class="vd" :class="b.v.verdict" :title="b.v.why">{{ b.v.verdict }}</em></span>
              </li>
            </ul>
            <p v-if="chkBody.some((b) => b.v && b.v.verdict !== 'fine')" class="muted small why">
              <template v-for="b in chkBody.filter((x) => x.v && x.v.verdict !== 'fine')" :key="b.key">{{ b.label }}: wants {{ b.v!.why }}. </template>
            </p>
          </div>
          <p class="muted small">Within about 1 cm of a piece you like usually fits the same.</p>
        </template>
      </section>

      <section v-if="items.length" class="panel stats">
        <div><strong>{{ have.length }}</strong><span>pieces</span></div>
        <div><strong>{{ favorites }}</strong><span>favorite fits</span></div>
        <div><strong>{{ totalValue ? baht(totalValue) : "–" }}</strong><span>paid in total</span></div>
      </section>
    </aside>

    <!-- Item sheet -->
    <div v-if="sheet" class="overlay" role="dialog" :aria-label="sheet.id ? sheet.name : 'New piece'" @click.self="closeSheet">
      <form class="sheet" @submit.prevent="saveSheet">
        <header class="sh-head">
          <button type="button" class="icon-btn" aria-label="Close" @click="closeSheet"><UiIcon name="x" :size="20" /></button>
          <h2>{{ sheet.id ? "Edit piece" : "New piece" }}</h2>
          <button class="btn" type="submit" :disabled="saving">{{ saving ? "Saving…" : "Save" }}</button>
        </header>

        <div class="sh-body">
          <div class="sh-left">
            <!-- Photos -->
            <div class="photos">
              <div v-for="p in sheetPhotos" :key="p.key" class="pt" :class="{ working: cutKey === p.key }">
                <img :src="p.url" :alt="`${cap(p.kind)} photo`" :class="{ cut: p.cut }" />
                <div v-if="cutKey === p.key" class="pt-busy" aria-live="polite"><span class="spin" />{{ busyText || "Removing background…" }}</div>
                <button v-if="!p.cut && p.kind !== 'tag'" type="button" class="pcut" :disabled="photoBusy" aria-label="Remove background" @click="cutExisting(p)">
                  <UiIcon name="scissors" :size="14" />
                </button>
                <select class="kind" :value="p.kind" aria-label="What the photo shows" @change="(e) => setKind(p, (e.target as HTMLSelectElement).value)">
                  <option v-for="k in PHOTO_KINDS" :key="k" :value="k">{{ cap(k) }}</option>
                </select>
                <button type="button" class="pdel" aria-label="Remove photo" @click="removePhoto(p)"><UiIcon name="x" :size="14" /></button>
              </div>
              <!-- A new photo while its background is being removed -->
              <div v-if="job" class="pt working" aria-live="polite">
                <img :src="job.url" alt="New photo" />
                <div class="pt-busy">
                  <template v-if="job.status === 'cutting'">
                    <span class="spin" />
                    <span>{{ job.text }}</span>
                    <button type="button" class="pt-act" @click="skipCut">Skip</button>
                  </template>
                  <template v-else>
                    <span>Background not removed</span>
                    <span class="pt-acts">
                      <button type="button" class="pt-act" @click="runCut">Retry</button>
                      <button type="button" class="pt-act" @click="skipCut">Use as is</button>
                    </span>
                  </template>
                </div>
              </div>
              <label class="pt add" :class="{ off: !!job }">
                <UiIcon name="camera" :size="22" />
                <span>{{ sheetPhotos.length ? "Add photo" : "Add photo" }}</span>
                <small>{{ nextKind === "tag" ? "of the size tag" : nextKind === "front" ? "of the front" : "" }}</small>
                <input type="file" accept="image/*" hidden :disabled="!!job" @change="pickPhoto" />
              </label>
            </div>
            <label class="cut-toggle"><input v-model="autoCut" type="checkbox" /> Remove background from new photos <span class="muted small">(not tags)</span></label>
            <p v-if="photoBusy && !job && !cutKey" class="muted small busy">{{ busyText || "Uploading photo…" }}</p>
            <p v-if="job?.status === 'failed' && job.error" class="muted small">{{ job.error }}.</p>
            <p v-if="job?.first" class="muted small">The first time, the background remover downloads (about 40 MB), so it can take a minute.</p>

            <!-- Quick facts (edit only) -->
            <div v-if="sheet.id" class="facts">
              <div><span>Tag size</span><strong>{{ sheet.size_label || "–" }}</strong></div>
              <div><span>Paid</span><strong>{{ sheet.price != null && sheet.price !== "" ? money(Number(sheet.price), sheet.currency) : "–" }}</strong></div>
              <div><span>Return by</span><strong :class="{ soon: sheet.return_by && daysLeft(sheet.return_by) <= 2 && daysLeft(sheet.return_by) >= 0 }">{{ sheet.return_by ? returnLabel(sheet.return_by) : "–" }}</strong></div>
            </div>
          </div>

          <div class="sh-right">
            <label class="field"><span>Name</span><input v-model="sheet.name" class="in" maxlength="120" placeholder="e.g. Black linen shirt" required /></label>
            <div class="field">
              <span>Category</span>
              <div class="chips wrap">
                <button v-for="c in CLOSET_CATEGORIES" :key="c" type="button" class="chip" :class="{ on: sheet.category === c }" @click="sheet.category = c">{{ c }}</button>
              </div>
            </div>
            <div class="row2">
              <label class="field"><span>Brand</span><input v-model="sheet.brand" class="in" maxlength="80" /></label>
              <label class="field"><span>Size on tag</span><input v-model="sheet.size_label" class="in" maxlength="40" placeholder="M, 32/32, EU 42" /></label>
            </div>
            <div class="row2">
              <label class="field"><span>Color</span><input v-model="sheet.color" class="in" maxlength="40" /></label>
              <label class="field"><span>Fit</span>
                <select v-model="sheet.fit" class="in"><option value="">–</option><option v-for="f in FITS" :key="f" :value="f">{{ cap(f) }}</option></select>
              </label>
            </div>
            <div v-if="HAS_CUT.includes(sheet.category)" class="field">
              <span>Cut</span>
              <div class="chips wrap">
                <button v-for="c in CUTS" :key="c" type="button" class="chip" :class="{ on: sheet.cut === c }" :aria-pressed="sheet.cut === c"
                  @click="sheet.cut = sheet.cut === c ? '' : c">{{ cap(c) }}</button>
              </div>
            </div>
            <label class="fav-toggle">
              <input v-model="sheet.favorite" type="checkbox" />
              <UiIcon name="star" :size="16" /> Favorite fit <span class="muted small">— use it to compare new clothes</span>
            </label>

            <h4>Measurements <span class="muted small">lying flat, in cm</span></h4>
            <label class="fold"><input v-model="sheet.fold_to_fold" type="checkbox" /> Widths measured fold to fold <span class="muted small">(half the way round; lengths along the seams)</span></label>
            <p v-if="!fields.length" class="muted small">No measurements for {{ sheet.category.toLowerCase() }}.</p>
            <div v-for="f in fields" :key="f.key" class="mrow">
              <label class="field">
                <span>{{ f.label }}
                  <button type="button" class="help" :aria-label="`How to measure ${f.label}`" @click="helpKey = helpKey === f.key ? '' : f.key"><UiIcon name="circle-help" :size="14" /></button>
                </span>
                <div class="unit-in"><input v-model="sheet.m[f.key]" class="in" inputmode="decimal" /><em>cm</em></div>
              </label>
              <div class="mside">
                <span v-if="inch(sheet.m[f.key])" class="muted small">{{ inch(sheet.m[f.key]) }} in</span>
                <span v-if="roomFor(f) !== null" class="room">{{ roomText(roomFor(f)!) }}</span>
                <span v-if="sheet && verdictFor(sheet.category, f.key, roomFor(f))" class="vd" :class="verdictFor(sheet.category, f.key, roomFor(f))!.verdict"
                  :title="verdictFor(sheet.category, f.key, roomFor(f))!.why">{{ verdictFor(sheet.category, f.key, roomFor(f))!.verdict }}</span>
              </div>
              <p v-if="helpKey === f.key" class="how">{{ f.how }}</p>
            </div>
            <p v-if="fields.some((f) => f.body) && !Object.keys(body).length" class="muted small">Add your body measurements in Growth to see how much room each piece gives.</p>

            <!-- vs favorites -->
            <div v-if="sheetRefs.length" class="cmp">
              <div v-for="r in sheetRefs" :key="r.item.id" class="cmp-card">
                <div class="cmp-head"><span>vs <strong>{{ r.item.name }}</strong><template v-if="r.item.size_label"> ({{ r.item.size_label }})</template></span><UiIcon name="star" :size="13" class="star" /></div>
                <ul class="dl"><li v-for="d in r.diffs" :key="d.key"><span>{{ d.label }}</span><span :class="tone(d.diff)">{{ diffText(d.diff) }}</span></li></ul>
              </div>
            </div>

            <h4>Bought</h4>
            <div class="row2">
              <label class="field"><span>Price</span>
                <div class="unit-in"><input v-model="sheet.price" class="in" inputmode="decimal" /><em>{{ sheet.currency }}</em></div>
              </label>
              <label class="field"><span>Where</span><input v-model="sheet.bought_from" class="in" maxlength="120" placeholder="Shop or website" /></label>
            </div>
            <div class="row2">
              <label class="field"><span>Date</span><input v-model="sheet.bought_on" type="date" class="in" :max="todayStr" /></label>
              <label class="field"><span>Return by</span><input v-model="sheet.return_by" type="date" class="in" /></label>
            </div>
            <label class="field"><span>Status</span>
              <div class="seg">
                <button v-for="s in STATUSES" :key="s" type="button" :class="{ on: sheet.status === s }" @click="sheet.status = s">{{ cap(s) }}</button>
              </div>
            </label>
            <label class="field"><span>Notes</span>
              <textarea v-model="sheet.notes" class="in" rows="3" maxlength="1000" placeholder="Alterations, how it fits, care…" />
            </label>
            <button v-if="sheet.id" type="button" class="link danger" @click="removeItem"><UiIcon name="trash-2" :size="15" />Delete piece</button>
          </div>
        </div>
      </form>
    </div>
    <ClosetCropper v-if="cropFile" :file="cropFile" @cancel="cropFile = null" @done="afterCrop" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { removeBg } from "~/utils/cutout";
import { livePhoto, useBangkokToday, useLifeTab } from "~/composables/useLifeQuery";
import {
  CLOSET_CATEGORIES, CUTS, FITS, GARMENT_FIELDS, HAS_CUT, PHOTO_KINDS, SAME_CM, STATUSES, diff, ease, verdict,
  type ClosetCategory, type GarmentField,
} from "#shared/closet";

interface Photo { id: string; kind: string; path: string; url?: string; urlAt?: number }
interface Item {
  id: string; name: string; category: ClosetCategory; brand: string; size_label: string; color: string; fit: string | null;
  cut: string | null; fold_to_fold: boolean;
  price: number | null; currency: string; bought_from: string; bought_on: string | null; return_by: string | null;
  status: string; favorite: boolean; notes: string; measurements: Record<string, number>; photos?: Photo[]; updated_at: string;
}
interface Sheet {
  id?: string; name: string; category: ClosetCategory; brand: string; size_label: string; color: string; fit: string;
  cut: string; fold_to_fold: boolean;
  price: string | number | null; currency: string; bought_from: string; bought_on: string; return_by: string;
  status: string; favorite: boolean; notes: string; m: Record<string, string>; photos: Photo[];
}
interface SheetPhoto { key: string; kind: string; url: string; id?: string; blob?: Blob; w?: number; h?: number; cut?: boolean }

const emit = defineEmits<{ (e: "error", text: string): void; (e: "message", text: string): void }>();

const { data, loading, send, refresh } = useLifeTab<{ items: Item[]; body: Record<string, number>; today: string }>("closet", (m) => emit("error", m));
const items = computed<Item[]>(() => (data.value?.items ?? []).map((i) => ({ ...i, photos: i.photos?.map(livePhoto) })));
const body = computed<Record<string, number>>(() => data.value?.body ?? {});
const todayStr = useBangkokToday();
const q = ref("");
const filter = ref("all");
const sheet = ref<Sheet | null>(null);
const pending = ref<SheetPhoto[]>([]);
const saving = ref(false);
const photoBusy = ref(false);
const helpKey = ref("");
const busyText = ref("");
// Remembered on this device only.
const autoCut = ref(true);
try { autoCut.value = localStorage.getItem("closet-autocut") !== "0"; } catch { /* storage off */ }
watch(autoCut, (v) => { try { localStorage.setItem("closet-autocut", v ? "1" : "0"); } catch { /* storage off */ } });
const chk = reactive<{ category: ClosetCategory; values: Record<string, string> }>({ category: "T-shirt", values: {} });

const have = computed(() => items.value.filter((i) => i.status === "have"));
const favorites = computed(() => have.value.filter((i) => i.favorite).length);
const totalValue = computed(() => items.value.filter((i) => i.currency === "THB" && i.price).reduce((s, i) => s + (i.price ?? 0), 0));
const returnable = computed(() =>
  have.value.filter((i) => i.return_by && i.return_by >= todayStr.value).sort((a, b) => (a.return_by! < b.return_by! ? -1 : 1)),
);
const filters = computed(() => {
  const cats = CLOSET_CATEGORIES.filter((c) => items.value.some((i) => i.category === c));
  return [
    { key: "all", label: "All", icon: "", count: have.value.length },
    { key: "fav", label: "Favorites", icon: "star", count: favorites.value },
    ...(returnable.value.length ? [{ key: "ret", label: "Can return", icon: "undo-2", count: returnable.value.length }] : []),
    ...cats.map((c) => ({ key: c, label: c, icon: "", count: 0 })),
    ...(items.value.some((i) => i.status !== "have") ? [{ key: "gone", label: "Returned / sold", icon: "", count: 0 }] : []),
  ];
});
const shown = computed(() => {
  const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
  return items.value.filter((i) => {
    if (filter.value === "gone" ? i.status === "have" : i.status !== "have") return false;
    if (filter.value === "fav" && !i.favorite) return false;
    if (filter.value === "ret" && !returnable.value.includes(i)) return false;
    if ((CLOSET_CATEGORIES as readonly string[]).includes(filter.value) && i.category !== filter.value) return false;
    const hay = [i.name, i.brand, i.color, i.category, i.size_label, i.notes].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
});

// ---------- size check ----------
const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return String(v ?? "").trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
};
const nums = (m: Record<string, string>) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [k, num(v)]).filter(([, v]) => v !== null)) as Record<string, number>;
const chkNums = computed(() => nums(chk.values));
function refsFor(category: ClosetCategory, m: Record<string, number>, skipId?: string, onlyFav = false) {
  const pool = have.value.filter((i) => i.category === category && i.id !== skipId && Object.keys(i.measurements).length);
  const favs = pool.filter((i) => i.favorite);
  return (favs.length || onlyFav ? favs : pool).slice(0, 4).map((item) => ({ item, diffs: diff(GARMENT_FIELDS[category], item.measurements, m) }));
}
const chkRefs = computed(() => refsFor(chk.category, chkNums.value));
const chkBody = computed(() =>
  GARMENT_FIELDS[chk.category]
    .map((f) => {
      const room = f.body ? ease(f, chkNums.value[f.key], body.value[f.body]) : null;
      return { key: f.key, label: f.label, room, v: verdict(chk.category, f.key, room) };
    })
    .filter((b) => b.room !== null),
);
watch(() => chk.category, () => (chk.values = {}));

// ---------- sheet ----------
const fields = computed<GarmentField[]>(() => (sheet.value ? GARMENT_FIELDS[sheet.value.category] : []));
const sheetNums = computed(() => (sheet.value ? nums(sheet.value.m) : {}));
const sheetRefs = computed(() =>
  sheet.value && Object.keys(sheetNums.value).length
    ? refsFor(sheet.value.category, sheetNums.value, sheet.value.id, true).filter((r) => r.diffs.length)
    : [],
);
const sheetPhotos = computed<SheetPhoto[]>(() => [
  ...(sheet.value?.photos ?? []).map((p) => ({ key: p.id, id: p.id, kind: p.kind, url: p.url ?? "", cut: isCut(p) })),
  ...pending.value,
]);
const nextKind = computed(() => {
  const kinds = sheetPhotos.value.map((p) => p.kind);
  return !kinds.includes("front") ? "front" : !kinds.includes("tag") ? "tag" : "back";
});
const verdictFor = (c: ClosetCategory, key: string, room: number | null) => verdict(c, key, room);
function roomFor(f: GarmentField) {
  return f.body ? ease(f, sheetNums.value[f.key], body.value[f.body]) : null;
}

function blank(): Sheet {
  return {
    name: "", category: (CLOSET_CATEGORIES as readonly string[]).includes(filter.value) ? (filter.value as ClosetCategory) : "T-shirt",
    brand: "", size_label: "", color: "", fit: "", cut: "", fold_to_fold: true, price: "", currency: "THB", bought_from: "", bought_on: "", return_by: "",
    status: "have", favorite: false, notes: "", m: {}, photos: [],
  };
}
const copyPhotos = (i: Item): Photo[] => (i.photos ?? []).map((p) => ({ ...p }));
let asOpened = "";
// A piece opened from the saved copy, and the real one arrives: show that, unless he has started typing.
watch(items, () => {
  const s = sheet.value;
  const now = s?.id ? items.value.find((i) => i.id === s.id) : undefined;
  if (!s || !now || saving.value) return;
  if (JSON.stringify(s) === asOpened && !pending.value.length && !job.value) {
    const help = helpKey.value;
    openItem(now);
    helpKey.value = help;
  } else for (const p of s.photos) p.url ??= now.photos?.find((x) => x.id === p.id)?.url;
});
function openNew() {
  pending.value = [];
  helpKey.value = "";
  sheet.value = blank();
}
function openItem(i: Item) {
  pending.value = [];
  helpKey.value = "";
  sheet.value = {
    id: i.id, name: i.name, category: i.category, brand: i.brand, size_label: i.size_label, color: i.color, fit: i.fit ?? "",
    cut: i.cut ?? "", fold_to_fold: i.fold_to_fold ?? true,
    price: i.price ?? "", currency: i.currency, bought_from: i.bought_from, bought_on: i.bought_on ?? "", return_by: i.return_by ?? "",
    status: i.status, favorite: i.favorite, notes: i.notes,
    m: Object.fromEntries(Object.entries(i.measurements).map(([k, v]) => [k, String(v)])), photos: copyPhotos(i),
  };
  asOpened = JSON.stringify(sheet.value);
}
function closeSheet() {
  if (job.value) { job.value.skipped = true; URL.revokeObjectURL(job.value.url); job.value = null; }
  for (const p of pending.value) URL.revokeObjectURL(p.url);
  pending.value = [];
  sheet.value = null;
}

async function saveSheet() {
  const s = sheet.value;
  if (!s || saving.value) return;
  const keys = new Set(fields.value.map((f) => f.key));
  const measurements: Record<string, number> = {};
  for (const [k, v] of Object.entries(s.m)) {
    if (!keys.has(k) || String(v).trim() === "") continue;
    const n = num(v);
    if (n === null) return emit("error", `${fields.value.find((f) => f.key === k)?.label}: type a number in cm.`);
    measurements[k] = n;
  }
  const price = String(s.price ?? "").trim() === "" ? null : num(s.price);
  if (String(s.price ?? "").trim() !== "" && price === null) return emit("error", "Price must be a number.");
  saving.value = true;
  try {
    const all = {
      name: s.name.trim(), category: s.category, brand: s.brand, size_label: s.size_label, color: s.color,
      fit: s.fit || null, cut: HAS_CUT.includes(s.category) ? s.cut || null : null, fold_to_fold: s.fold_to_fold, price, currency: s.currency, bought_from: s.bought_from, bought_on: s.bought_on || null,
      return_by: s.return_by || null, status: s.status, favorite: s.favorite, notes: s.notes, measurements,
    };
    // Changing a piece sends only what he changed, so a newer value saved elsewhere isn't put back.
    // A new category changes which fields apply, so then everything goes.
    const was = s.id ? (JSON.parse(asOpened) as Record<string, unknown>) : null;
    const now = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    const same = (k: string) => { const f = k === "measurements" ? "m" : k; return JSON.stringify(now[f]) === JSON.stringify(was?.[f]); };
    const body = was && was.category === s.category ? Object.fromEntries(Object.entries(all).filter(([k]) => !same(k))) : all;
    const saved = await send<Item>("/api/admin/life/closet", { method: "POST", body: { id: s.id, ...body } });
    for (const p of pending.value) await sendPhoto(saved.id, p);
    emit("message", s.id ? "Saved." : `Added ${saved.name}.`);
    closeSheet();
    await refresh();
  } catch (e) {
    emit("error", errText(e));
  } finally {
    saving.value = false;
  }
}

async function removeItem() {
  const s = sheet.value;
  if (!s?.id || !confirm(`Delete "${s.name}" and its photos? This can't be undone.`)) return;
  try {
    await send(`/api/admin/life/closet/${s.id}`, { method: "DELETE" });
    emit("message", "Deleted.");
    closeSheet();
    await refresh();
  } catch (e) {
    emit("error", errText(e));
  }
}

// ---------- photos ----------
// Pick → crop (3:4) → remove the background (optional, with progress, retry and skip) → upload.
const cropFile = ref<File | null>(null);
const cropKind = ref("front");
interface CutJob { url: string; kind: string; img: { blob: Blob; w: number; h: number }; status: "cutting" | "failed"; text: string; error?: string; first: boolean; skipped?: boolean }
const job = ref<CutJob | null>(null);
const cutKey = ref("");

function pickPhoto(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || !sheet.value || job.value) return;
  cropKind.value = nextKind.value;
  cropFile.value = file;
}
async function afterCrop(img: { blob: Blob; w: number; h: number }) {
  cropFile.value = null;
  const kind = cropKind.value;
  if (autoCut.value && kind !== "tag") {
    let first = true;
    try { first = localStorage.getItem("closet-cut-ready") !== "1"; } catch { /* storage off */ }
    job.value = { url: URL.createObjectURL(img.blob), kind, img, status: "cutting", text: "Removing background…", first };
    await runCut();
  } else await addPhoto(img, kind, false);
}
async function runCut() {
  const j = job.value;
  if (!j) return;
  j.status = "cutting";
  j.error = undefined;
  j.text = "Removing background…";
  try {
    const out = await removeBg(j.img.blob, (t) => { if (job.value === j) j.text = t; });
    if (job.value !== j || j.skipped) return; // skipped while it was working
    try { localStorage.setItem("closet-cut-ready", "1"); } catch { /* storage off */ }
    job.value = null;
    URL.revokeObjectURL(j.url);
    await addPhoto(out, j.kind, true);
  } catch (err) {
    if (job.value !== j || j.skipped) return;
    j.status = "failed";
    const msg = errText(err).replace(/\.$/, "");
    j.error = msg.charAt(0).toUpperCase() + msg.slice(1);
  }
}
/** Keep the photo with its background (while it's working, or after it failed). */
async function skipCut() {
  const j = job.value;
  if (!j) return;
  j.skipped = true;
  job.value = null;
  URL.revokeObjectURL(j.url);
  await addPhoto(j.img, j.kind, false);
}
async function addPhoto(img: { blob: Blob; w: number; h: number }, kind: string, cut: boolean) {
  if (!sheet.value) return;
  photoBusy.value = true;
  try {
    const { blob, w, h } = img;
    const p: SheetPhoto = { key: "new-" + Math.random().toString(36).slice(2), kind, url: URL.createObjectURL(blob), blob, w, h, cut };
    if (sheet.value.id) {
      const saved = await sendPhoto(sheet.value.id, p);
      URL.revokeObjectURL(p.url);
      await refresh();
      const fresh = items.value.find((i) => i.id === sheet.value?.id);
      if (fresh && sheet.value) sheet.value.photos = copyPhotos(fresh);
      else if (sheet.value) sheet.value.photos.push(saved);
    } else pending.value.push(p);
  } catch (err) {
    emit("error", errText(err));
  } finally {
    photoBusy.value = false;
    busyText.value = "";
  }
}
async function sendPhoto(itemId: string, p: SheetPhoto) {
  return send<Photo>(`/api/admin/life/closet/${itemId}/photos`, {
    method: "POST", body: p.blob, headers: { "content-type": p.blob?.type || "image/jpeg" }, query: { kind: p.kind, w: p.w, h: p.h },
  });
}
// Cut out a photo that's already saved: upload the cut-out, then delete the original.
async function cutExisting(p: SheetPhoto) {
  if (photoBusy.value || job.value) return;
  photoBusy.value = true;
  cutKey.value = p.key;
  busyText.value = "Removing background…";
  try {
    if (!p.id) {
      if (!p.blob) return;
      const img = await removeBg(p.blob, (t) => (busyText.value = t));
      URL.revokeObjectURL(p.url);
      Object.assign(p, img, { url: URL.createObjectURL(img.blob), cut: true });
      pending.value = [...pending.value];
      return;
    }
    const itemId = sheet.value?.id;
    if (!itemId) return;
    const src = await (await fetch(p.url)).blob();
    const img = await removeBg(src, (t) => (busyText.value = t));
    await sendPhoto(itemId, { key: "cut", kind: p.kind, url: "", ...img, cut: true });
    await send(`/api/admin/life/closet/photos/${p.id}`, { method: "DELETE" });
    await refresh();
    const fresh = items.value.find((i) => i.id === itemId);
    if (fresh && sheet.value?.id === itemId) sheet.value.photos = copyPhotos(fresh);
  } catch (err) {
    emit("error", `Couldn't remove the background: ${errText(err)}`);
  } finally {
    photoBusy.value = false;
    cutKey.value = "";
    busyText.value = "";
  }
}
async function setKind(p: SheetPhoto, kind: string) {
  if (!p.id) {
    p.kind = kind;
    pending.value = [...pending.value];
    return;
  }
  try {
    await send(`/api/admin/life/closet/photos/${p.id}`, { method: "PATCH", body: { kind } });
    const ph = sheet.value?.photos.find((x) => x.id === p.id);
    if (ph) ph.kind = kind;
    await refresh();
  } catch (e) {
    emit("error", errText(e));
  }
}
async function removePhoto(p: SheetPhoto) {
  if (!p.id) {
    URL.revokeObjectURL(p.url);
    pending.value = pending.value.filter((x) => x.key !== p.key);
    return;
  }
  if (!confirm("Delete this photo?")) return;
  try {
    await send(`/api/admin/life/closet/photos/${p.id}`, { method: "DELETE" });
    if (sheet.value) sheet.value.photos = sheet.value.photos.filter((x) => x.id !== p.id);
    await refresh();
  } catch (e) {
    emit("error", errText(e));
  }
}

// ---------- load + format ----------
const cover = (i: Item) => i.photos?.find((p) => p.kind === "front") ?? i.photos?.[0];
const isCut = (p: Photo) => p.path?.endsWith(".png");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const baht = (n: number) => "฿" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
const money = (n: number, cur: string) => (cur === "THB" ? baht(n) : `${n.toLocaleString("en-US")} ${cur}`);
const inch = (v: string | undefined) => {
  const n = num(v);
  return n ? (Math.round((n / 2.54) * 10) / 10).toString() : "";
};
function daysLeft(d: string) {
  return Math.round((Date.parse(d + "T00:00:00Z") - Date.parse(todayStr.value + "T00:00:00Z")) / 86400000);
}
function returnLabel(d: string) {
  const n = daysLeft(d);
  const date = new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  if (n < 0) return `${date} (passed)`;
  return n === 0 ? `${date}, today` : n === 1 ? `${date}, tomorrow` : `${date}, ${n} days`;
}
// Hand measuring is good to ±1–2 cm, so anything within SAME_CM reads as the same.
const diffText = (d: number) => (Math.abs(d) <= SAME_CM ? (Math.abs(d) < 0.05 ? "same" : `about the same (${d > 0 ? "+" : "−"}${Math.abs(d)})`) : `${d > 0 ? "+" : "−"}${Math.abs(d)} cm`);
const tone = (d: number) => (Math.abs(d) <= SAME_CM ? "same" : Math.abs(d) <= SAME_CM + 2 ? "near" : "far");
const roomText = (r: number) => (r >= 0 ? `+${r} cm room` : `${Math.abs(r)} cm smaller than you`);
function errText(e: unknown) {
  const d = (e as { data?: { message?: string } })?.data;
  return d?.message || (e instanceof Error ? e.message : String(e));
}
</script>

<style scoped>
.muted { color: var(--lf-sec); font-size: 13px; }
.small { font-size: 12px; }
.layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
.main-col, .side-col { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; align-content: start; min-width: 0; }
@media (min-width: 1000px) {
  .layout { grid-template-columns: minmax(0, 1fr) 360px; gap: 20px; align-items: start; }
  .side-col { position: sticky; top: 24px; }
}
.panel { background: #fff; border-radius: var(--lf-r, 24px); padding: 20px; min-width: 0; }
.panel h3 { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 17px; line-height: 22px; font-weight: 600; }

.bar { display: flex; gap: 8px; }
.search { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; border: 1px solid var(--lf-edge); border-radius: 99px; padding: 0 14px; background: #fff; color: var(--lf-sec); }
.search input { flex: 1; border: 0; outline: none; font-size: 16px; padding: 10px 0; background: transparent; min-width: 0; color: var(--lf-ink); }
.btn { display: inline-flex; align-items: center; gap: 6px; border: 0; background: var(--lf-tint); color: #fff; font-weight: 600; font-size: 15px; min-height: 44px; padding: 0 18px; border-radius: 99px; cursor: pointer; white-space: nowrap; }
.btn:disabled { opacity: 0.4; cursor: default; }
.chips { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
.chips::-webkit-scrollbar { display: none; }
.chips.wrap { flex-wrap: wrap; overflow: visible; }
.chip { flex: none; display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--lf-edge); background: #fff; color: var(--lf-ink); border-radius: 99px; padding: 6px 12px; font-size: 13px; cursor: pointer; }
.chip em { font-style: normal; font-size: 11px; color: var(--lf-sec); }
.chip.on { background: var(--lf-tint); border-color: var(--lf-tint); color: #fff; }
.chip.on em { color: var(--lf-mid); }

.returns { border-color: #f3c7a8; background: #fffaf6; }
.returns ul { list-style: none; margin: 0; padding: 0; }
.ret-row { width: 100%; display: flex; justify-content: space-between; gap: 10px; border: 0; background: none; padding: 8px 0; border-top: 1px solid #f3e3d6; font-size: 14px; cursor: pointer; text-align: left; color: var(--lf-ink); }
.returns li:first-child .ret-row { border-top: 0; }
.rn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rd { color: var(--lf-sec); white-space: nowrap; font-size: 13px; }
.rd.soon, .soon { color: #c2410c; font-weight: 700; }

.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
@media (min-width: 600px) { .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1200px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.card { display: grid; gap: 6px; border: 0; background: none; padding: 0; text-align: left; cursor: pointer; min-width: 0; }
.card.gone { opacity: 0.5; }
.ph { position: relative; aspect-ratio: 4 / 5; border-radius: 14px; background: var(--lf-bg); border: 1px solid var(--lf-line); overflow: hidden; display: flex; align-items: center; justify-content: center; color: var(--lf-sec); }
.ph img { width: 100%; height: 100%; object-fit: cover; }
.ph img.cut, .pt img.cut { object-fit: contain; padding: 8%; box-sizing: border-box; }
.fav { position: absolute; top: 8px; right: 8px; width: 26px; height: 26px; border-radius: 50%; background: #fff; color: #ff7a2f; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 3px rgba(0,0,0,.12); }
.fav :deep(path), .star :deep(path), .fav-toggle :deep(path) { fill: currentColor; }
.st { position: absolute; left: 8px; bottom: 8px; background: var(--lf-tint); color: #fff; font-size: 11px; padding: 3px 8px; border-radius: 99px; }
.cn { font-size: 14px; font-weight: 600; color: var(--lf-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cs { display: flex; gap: 6px; align-items: center; font-size: 12px; color: var(--lf-sec); min-width: 0; }
.cs span:last-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.size { flex: none; background: var(--lf-tint); color: #fff; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 6px; }
.empty { display: grid; justify-items: center; text-align: center; gap: 6px; padding: 32px 20px; color: var(--lf-sec); }
.empty p { margin: 0; max-width: 380px; line-height: 1.5; color: var(--lf-ink); }

.in { font-size: 16px; min-height: 48px; padding: 10px 12px; border: 1px solid var(--lf-edge); border-radius: 12px; background: #fff; min-width: 0; width: 100%; box-sizing: border-box; color: var(--lf-ink); font-family: inherit; }
.full { width: 100%; }
textarea.in { resize: vertical; }
.field { display: grid; gap: 6px; font-size: 12px; color: var(--lf-sec); min-width: 0; }
.field > span { display: flex; align-items: center; gap: 4px; }
.unit-in { position: relative; display: flex; align-items: center; }
.unit-in .in { padding-right: 44px; }
.unit-in em { position: absolute; right: 12px; font-style: normal; font-size: 13px; color: var(--lf-sec); pointer-events: none; }
.mgrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 12px 0; }
.cmp { display: grid; gap: 10px; margin-top: 4px; }
.cmp-card { border: 1px solid var(--lf-line); border-radius: 12px; padding: 12px; background: var(--lf-bg); margin-top: 10px; }
.cmp .cmp-card { margin-top: 0; }
.cmp-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; color: var(--lf-ink); margin-bottom: 6px; }
.star { color: #ff7a2f; }
.dl { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.dl li { display: flex; justify-content: space-between; font-size: 13px; color: var(--lf-ink); }
.dl li span:last-child { font-weight: 700; color: var(--lf-ink); }
.dl .same { color: var(--lf-tint) !important; }
.dl .near { color: var(--lf-ink) !important; }
.dl .far { color: #c2410c !important; }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; }
.stats div { display: grid; gap: 2px; }
.stats strong { font-size: 18px; color: var(--lf-ink); }
.stats span { font-size: 11px; color: var(--lf-sec); }

/* sheet */
.overlay { position: fixed; inset: 0; z-index: 60; background: rgba(17, 17, 17, 0.45); display: flex; align-items: flex-end; justify-content: center; }
.sheet { background: var(--lf-bg); width: 100%; height: 100%; display: flex; flex-direction: column; }
@media (min-width: 760px) {
  .overlay { align-items: center; padding: 24px; }
  .sheet { max-width: 980px; height: auto; max-height: calc(100vh - 48px); border-radius: 18px; overflow: hidden; }
}
.sh-head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--lf-line); background: #fff; padding-top: max(12px, env(safe-area-inset-top)); }
.sh-head h2 { flex: 1; margin: 0; font-size: 16px; font-weight: 700; }
.icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--lf-edge); background: #fff; cursor: pointer; color: var(--lf-ink); }
.sh-body { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; padding-bottom: max(24px, env(safe-area-inset-bottom)); }
@media (min-width: 760px) { .sh-body { grid-template-columns: 300px minmax(0, 1fr); align-items: start; } .sh-left { position: sticky; top: 0; } }
.sh-left, .sh-right { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; }
.sh-right h4 { margin: 8px 0 0; font-size: 14px; display: flex; gap: 8px; align-items: baseline; }
.photos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
@media (min-width: 760px) { .photos { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.pt { position: relative; aspect-ratio: 4 / 5; border-radius: 12px; overflow: hidden; background: var(--lf-bg); border: 1px solid var(--lf-line); }
.pt img { width: 100%; height: 100%; object-fit: cover; }
.kind { position: absolute; left: 6px; bottom: 6px; font-size: 11px; border: 0; border-radius: 99px; padding: 3px 6px; background: rgba(255,255,255,.92); }
.pdel { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; border-radius: 50%; border: 0; background: rgba(17,17,17,.6); color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.pcut { position: absolute; top: 6px; left: 6px; width: 24px; height: 24px; border-radius: 50%; border: 0; background: rgba(255,255,255,.92); color: var(--lf-ink); display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,.15); }
.pcut:disabled { opacity: .4; }
.cut-toggle { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--lf-ink); cursor: pointer; flex-wrap: wrap; }
.busy { color: #c2410c; }
.pt.add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; cursor: pointer; color: var(--lf-sec); font-size: 12px; border-style: dashed; background: #fff; text-align: center; padding: 6px; }
.pt.add small { color: var(--lf-sec); font-size: 11px; }
.facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.facts div { background: #fff; border-radius: var(--lf-r, 24px); padding: 10px; display: grid; gap: 2px; min-width: 0; }
.facts span { font-size: 13px; color: var(--lf-sec); letter-spacing: .06em; }
.facts strong { font-size: 14px; color: var(--lf-ink); line-height: 1.3; overflow-wrap: anywhere; }
.row2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.fav-toggle { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--lf-ink); cursor: pointer; }
.fav-toggle :deep(svg) { color: #ff7a2f; }
.mrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: end; }
.mside { display: grid; justify-items: end; gap: 2px; padding-bottom: 10px; min-width: 96px; }
.room { font-size: 12px; font-weight: 700; color: var(--lf-ink); }
.vd { font-style: normal; font-size: 13px; font-weight: 700; padding: 2px 7px; border-radius: 99px; margin-left: 6px; }
.vd.fine { background: var(--lf-soft); color: var(--lf-tint); }
.vd.tight { background: #fdf0f0; color: var(--lf-red); }
.vd.loose { background: #fff4e5; color: #b45309; }
.dr { display: inline-flex; align-items: center; }
.why { margin-top: 6px; }
.fold { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--lf-ink); margin: -4px 0 8px; flex-wrap: wrap; }
.pt.working img { opacity: 0.35; filter: grayscale(0.4); }
.pt-busy { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 8px;
  text-align: center; font-size: 12px; font-weight: 600; color: var(--lf-ink); }
.pt-acts { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
.pt-act { border: 1px solid var(--lf-edge); background: #fff; color: var(--lf-ink); border-radius: 99px; padding: 5px 10px; font-size: 12px; font-weight: 700; cursor: pointer; }
.pt.add.off { opacity: 0.4; pointer-events: none; }
.spin { width: 22px; height: 22px; border-radius: 50%; border: 2.5px solid var(--lf-edge); border-top-color: var(--lf-tint); animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.how { grid-column: 1 / -1; margin: 0; font-size: 12px; line-height: 1.5; color: var(--lf-ink); background: var(--lf-bg); border-radius: 10px; padding: 8px 10px; }
.help { border: 0; background: none; padding: 0; color: var(--lf-sec); cursor: pointer; display: inline-flex; }
.seg { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--lf-edge); border-radius: 99px; padding: 2px; background: #fff; width: fit-content; }
.seg button { border: 0; background: transparent; padding: 7px 12px; border-radius: 99px; font-size: 13px; color: var(--lf-sec); cursor: pointer; }
.seg button.on { background: var(--lf-tint); color: #fff; }
.link { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; cursor: pointer; font-size: 13px; padding: 0; width: fit-content; }
.danger { color: var(--lf-red); }
</style>
