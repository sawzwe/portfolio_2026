<!-- components/ClosetCropper.vue — crop a closet photo before it's uploaded.
     A 3:4 frame (portrait, like the closet cards): drag to move, pinch / scroll / slider to
     zoom. "Whole photo" skips cropping (handy for size tags). Emits a JPEG at most 1600 px tall. -->
<template>
  <Teleport to="body">
    <div class="cr-back" role="dialog" aria-modal="true" aria-label="Crop photo" @click.self="emit('cancel')">
      <div class="cr">
        <header class="cr-head">
          <button type="button" class="cr-x" aria-label="Cancel" @click="emit('cancel')"><UiIcon name="x" :size="20" /></button>
          <h2>Crop photo</h2>
          <button type="button" class="cr-whole" @click="useWhole">Whole photo</button>
        </header>

        <div ref="frame" class="cr-frame" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel.prevent="wheel">
          <img v-if="url" ref="img" :src="url" alt="" draggable="false" :style="imgStyle" @load="onLoad" />
          <div class="cr-grid" aria-hidden="true"><i /><i /><i /><i /></div>
        </div>

        <div class="cr-zoom">
          <UiIcon name="minus" :size="16" />
          <input :value="zoom" type="range" min="1" max="4" step="0.01" aria-label="Zoom"
            @input="zoomAt(Number(($event.target as HTMLInputElement).value), box.w / 2, box.h / 2)" />
          <UiIcon name="plus" :size="16" />
        </div>
        <p class="cr-hint">Drag to move · pinch or slide to zoom</p>

        <footer class="cr-foot">
          <button type="button" class="cr-ghost" @click="reset">Reset</button>
          <button type="button" class="cr-btn" :disabled="!ready || working" @click="done">{{ working ? "Cropping…" : "Use photo" }}</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

const props = defineProps<{ file: File }>();
const emit = defineEmits<{ cancel: []; done: [{ blob: Blob; w: number; h: number }] }>();

const MAX_OUT = 1600; // px on the long side

const url = ref("");
const frame = ref<HTMLDivElement | null>(null);
const img = ref<HTMLImageElement | null>(null);
const ready = ref(false);
const working = ref(false);
const nat = { w: 1, h: 1 };
const box = ref({ w: 300, h: 400 });
const zoom = ref(1);
const pos = ref({ x: 0, y: 0 }); // image top-left inside the frame, css px

// Scale that makes the image just cover the frame, times the zoom.
const base = computed(() => Math.max(box.value.w / nat.w, box.value.h / nat.h));
const scale = computed(() => base.value * zoom.value);
const imgStyle = computed(() => ({
  width: `${nat.w * scale.value}px`,
  height: `${nat.h * scale.value}px`,
  transform: `translate(${pos.value.x}px, ${pos.value.y}px)`,
}));

function measure() {
  const r = frame.value?.getBoundingClientRect();
  if (r) box.value = { w: r.width, h: r.height };
}
function clamp() {
  const w = nat.w * scale.value, h = nat.h * scale.value;
  pos.value = {
    x: Math.min(0, Math.max(box.value.w - w, pos.value.x)),
    y: Math.min(0, Math.max(box.value.h - h, pos.value.y)),
  };
}
function reset() {
  zoom.value = 1;
  pos.value = { x: (box.value.w - nat.w * base.value) / 2, y: (box.value.h - nat.h * base.value) / 2 };
  clamp();
}
function onLoad() {
  if (!img.value) return;
  nat.w = img.value.naturalWidth || 1;
  nat.h = img.value.naturalHeight || 1;
  measure();
  reset();
  ready.value = true;
}

/** Zoom keeping the point (cx, cy) in the frame still. */
function zoomAt(next: number, cx: number, cy: number) {
  const z = Math.min(4, Math.max(1, next));
  const k = (base.value * z) / scale.value;
  pos.value = { x: cx - (cx - pos.value.x) * k, y: cy - (cy - pos.value.y) * k };
  zoom.value = z;
  clamp();
}

// Drag with one pointer, pinch with two.
const pointers = new Map<number, { x: number; y: number }>();
let pinch: { d: number; z: number } | null = null;
function local(e: PointerEvent) {
  const r = frame.value!.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function down(e: PointerEvent) {
  frame.value?.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, local(e));
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), z: zoom.value };
  }
}
function move(e: PointerEvent) {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const p = local(e);
  pointers.set(e.pointerId, p);
  if (pointers.size === 2 && pinch) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    zoomAt(pinch.z * (d / pinch.d), (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
  } else if (pointers.size === 1) {
    pos.value = { x: pos.value.x + p.x - prev.x, y: pos.value.y + p.y - prev.y };
    clamp();
  }
}
function up(e: PointerEvent) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
}
function wheel(e: WheelEvent) {
  const r = frame.value!.getBoundingClientRect();
  zoomAt(zoom.value * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top);
}

async function render(sx: number, sy: number, sw: number, sh: number) {
  const bmp = await createImageBitmap(props.file);
  // The <img> and the bitmap can differ in size (EXIF rotation): map by ratio.
  const kx = bmp.width / nat.w, ky = bmp.height / nat.h;
  const s = Math.min(1, MAX_OUT / Math.max(sw * kx, sh * ky));
  const w = Math.max(1, Math.round(sw * kx * s)), h = Math.max(1, Math.round(sh * ky * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, sx * kx, sy * ky, sw * kx, sh * ky, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
  if (!blob) throw new Error("Could not crop that photo.");
  return { blob, w, h };
}
async function done() {
  working.value = true;
  try {
    const s = scale.value;
    emit("done", await render(-pos.value.x / s, -pos.value.y / s, box.value.w / s, box.value.h / s));
  } finally {
    working.value = false;
  }
}
async function useWhole() {
  working.value = true;
  try {
    emit("done", await render(0, 0, nat.w, nat.h));
  } finally {
    working.value = false;
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") emit("cancel");
}
onMounted(() => {
  url.value = URL.createObjectURL(props.file);
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", measure);
});
onBeforeUnmount(() => {
  URL.revokeObjectURL(url.value);
  window.removeEventListener("keydown", onKey);
  window.removeEventListener("resize", measure);
});
</script>

<style scoped>
.cr-back { position: fixed; inset: 0; z-index: 80; background: rgba(17, 17, 17, 0.6); display: flex; align-items: center; justify-content: center; }
.cr { background: #111; color: #fff; width: 100%; height: 100dvh; display: flex; flex-direction: column; }
@media (min-width: 760px) { .cr { width: 460px; height: auto; max-height: 92vh; border-radius: 18px; overflow: hidden; } }
.cr-head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; padding-top: max(12px, env(safe-area-inset-top)); }
.cr-head h2 { flex: 1; margin: 0; font-size: 16px; }
.cr-x { width: 38px; height: 38px; border-radius: 50%; border: 0; background: #2a2a2a; color: #fff; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.cr-whole { border: 1px solid #444; background: transparent; color: #fff; border-radius: 99px; padding: 8px 12px; font-size: 13px; cursor: pointer; }
.cr-frame { position: relative; overflow: hidden; margin: 8px auto 0; width: min(88vw, 400px, calc((100dvh - 240px) * 0.75)); aspect-ratio: 3 / 4;
  border-radius: 12px; background: #222; touch-action: none; cursor: grab; user-select: none; }
.cr-frame:active { cursor: grabbing; }
.cr-frame img { position: absolute; left: 0; top: 0; max-width: none; transform-origin: 0 0; pointer-events: none; }
.cr-grid { position: absolute; inset: 0; pointer-events: none; border: 2px solid rgba(255, 255, 255, 0.9); border-radius: 12px; }
.cr-grid i { position: absolute; background: rgba(255, 255, 255, 0.35); }
.cr-grid i:nth-child(1) { left: 33.33%; top: 0; bottom: 0; width: 1px; }
.cr-grid i:nth-child(2) { left: 66.66%; top: 0; bottom: 0; width: 1px; }
.cr-grid i:nth-child(3) { top: 33.33%; left: 0; right: 0; height: 1px; }
.cr-grid i:nth-child(4) { top: 66.66%; left: 0; right: 0; height: 1px; }
.cr-zoom { display: flex; align-items: center; gap: 10px; width: min(88vw, 400px); margin: 16px auto 0; color: #bbb; }
.cr-zoom input { flex: 1; accent-color: #fff; }
.cr-hint { text-align: center; color: #999; font-size: 12px; margin: 6px 0 0; }
.cr-foot { display: flex; gap: 10px; padding: 16px; padding-bottom: max(16px, env(safe-area-inset-bottom)); margin-top: auto; }
.cr-ghost { border: 1px solid #444; background: transparent; color: #fff; border-radius: 12px; padding: 13px 18px; font-size: 15px; cursor: pointer; }
.cr-btn { flex: 1; border: 0; background: #fff; color: #111; border-radius: 12px; padding: 13px 18px; font-size: 15px; font-weight: 700; cursor: pointer; }
.cr-btn:disabled { opacity: 0.5; }
</style>
