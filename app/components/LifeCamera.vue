<!-- components/LifeCamera.vue — full-screen camera for progress photos.
     Guide lines (head, shoulders, waist, hips, feet, centre) and an optional
     faded copy of your last photo of the same pose, so every photo lines up.
     Timer (off / 3 s / 10 s) so you can prop the phone up and step back.
     Emits "capture" with a JPEG blob (long side at most 1600 px). -->
<template>
  <div class="cam" role="dialog" aria-label="Take a progress photo">
    <div ref="stage" class="stage">
      <video ref="video" playsinline muted autoplay :class="{ mirror: facing === 'user' }" @loadedmetadata="measure" />
      <!-- Overlay sized to the visible picture, so guides and the last photo line up with it -->
      <div class="frame" :style="{ left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' }">
        <img v-if="ghost && ghostUrl" :src="ghostUrl" class="ghost" alt="" />
        <svg v-if="guides && box.w" class="guides" :viewBox="`0 0 ${box.w} ${box.h}`" aria-hidden="true">
          <line :x1="box.w / 2" y1="0" :x2="box.w / 2" :y2="box.h" />
          <ellipse :cx="box.w / 2" :cy="box.h * 0.12" :rx="box.h * 0.055" :ry="box.h * 0.072" />
          <g v-for="g in GUIDE_LINES" :key="g.label">
            <line :x1="box.w / 2 - box.h * g.half" :y1="box.h * g.y" :x2="box.w / 2 + box.h * g.half" :y2="box.h * g.y" />
            <text :x="box.w / 2 + box.h * g.half + 6" :y="box.h * g.y + 4">{{ g.label }}</text>
          </g>
        </svg>
      </div>
      <div v-if="count" class="count">{{ count }}</div>
      <p v-if="error" class="err">{{ error }}</p>
    </div>

    <div class="bar top">
      <button type="button" class="round" aria-label="Close" @click="close"><UiIcon name="x" :size="22" /></button>
      <div class="poses" role="tablist" aria-label="Pose">
        <button v-for="p in POSES" :key="p" type="button" role="tab" :aria-selected="pose === p" :class="{ on: pose === p }" @click="pose = p">
          {{ p[0]!.toUpperCase() + p.slice(1) }}
        </button>
      </div>
      <button type="button" class="round" aria-label="Switch camera" @click="flip"><UiIcon name="switch-camera" :size="22" /></button>
    </div>

    <div class="bar bottom">
      <div class="toggles">
        <button type="button" :class="{ on: guides }" @click="guides = !guides"><UiIcon name="grid-3x3" :size="16" />Guide</button>
        <button type="button" :class="{ on: ghost }" :disabled="!ghostUrl" @click="ghost = !ghost"><UiIcon name="columns-2" :size="16" />Last photo</button>
        <button type="button" @click="cycleTimer"><UiIcon name="timer" :size="16" />{{ timer ? timer + "s" : "Now" }}</button>
      </div>
      <button type="button" class="shutter" aria-label="Take photo" :disabled="!!count || !ready" @click="shoot" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch, computed } from "vue";

const POSES = ["front", "side", "back"] as const;
type Pose = (typeof POSES)[number];
const props = defineProps<{ lastByPose: Partial<Record<string, string>>; initialPose?: Pose }>();
const emit = defineEmits<{ (e: "capture", v: { blob: Blob; width: number; height: number; pose: Pose }): void; (e: "close"): void }>();

const video = ref<HTMLVideoElement | null>(null);
const stage = ref<HTMLElement | null>(null);
// Where the picture actually sits inside the stage (object-fit: contain leaves bars).
const box = ref({ x: 0, y: 0, w: 0, h: 0 });
function measure() {
  const v = video.value, st = stage.value;
  if (!v || !st || !v.videoWidth) return;
  const sw = st.clientWidth, sh = st.clientHeight, r = v.videoWidth / v.videoHeight;
  const w = Math.min(sw, sh * r), h = w / r;
  box.value = { x: (sw - w) / 2, y: (sh - h) / 2, w, h };
}
// Body landmarks as a share of the picture height (y) and half-widths (half).
const GUIDE_LINES = [
  { label: "Shoulders", y: 0.25, half: 0.13 },
  { label: "Waist", y: 0.45, half: 0.09 },
  { label: "Hips", y: 0.54, half: 0.11 },
  { label: "Feet", y: 0.95, half: 0.12 },
];
const facing = ref<"user" | "environment">("user");
const pose = ref<Pose>(props.initialPose ?? "front");
const guides = ref(true);
const ghost = ref(true);
const timer = ref(3);
const count = ref(0);
const ready = ref(false);
const error = ref("");
let stream: MediaStream | null = null;

const ghostUrl = computed(() => props.lastByPose[pose.value]);

async function start() {
  stop();
  ready.value = false;
  error.value = "";
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing.value, width: { ideal: 1920 }, height: { ideal: 1920 } },
      audio: false,
    });
    if (video.value) {
      video.value.srcObject = stream;
      await video.value.play().catch(() => {});
      measure();
      ready.value = true;
    }
  } catch {
    error.value = "Camera not available. Allow camera access, or close this and use Upload.";
  }
}
function stop() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
function flip() {
  facing.value = facing.value === "user" ? "environment" : "user";
}
watch(facing, start);
function cycleTimer() {
  timer.value = timer.value === 0 ? 3 : timer.value === 3 ? 10 : 0;
}

async function shoot() {
  for (let i = timer.value; i > 0; i--) {
    count.value = i;
    await new Promise((r) => setTimeout(r, 1000));
  }
  count.value = 0;
  const v = video.value;
  if (!v || !v.videoWidth) return;
  const scale = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
  const w = Math.round(v.videoWidth * scale), h = Math.round(v.videoHeight * scale);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  if (facing.value === "user") { ctx.translate(w, 0); ctx.scale(-1, 1); } // save what you saw (mirrored selfie)
  ctx.drawImage(v, 0, 0, w, h);
  c.toBlob((blob) => blob && emit("capture", { blob, width: w, height: h, pose: pose.value }), "image/jpeg", 0.85);
}

function close() {
  stop();
  emit("close");
}
onMounted(() => {
  start();
  window.addEventListener("resize", measure);
});
onBeforeUnmount(() => {
  stop();
  window.removeEventListener("resize", measure);
});
</script>

<style scoped>
.cam { position: fixed; inset: 0; z-index: 100; background: #000; color: #fff; display: flex; flex-direction: column; }
.stage { position: relative; flex: 1; overflow: hidden; display: flex; align-items: center; justify-content: center; }
video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.mirror { transform: scaleX(-1); }
.frame { position: absolute; pointer-events: none; }
.ghost { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.3; }
.guides { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.guides line, .guides ellipse { stroke: rgba(255, 255, 255, 0.8); stroke-width: 1.5; stroke-dasharray: 6 5; fill: none; }
.guides text { fill: rgba(255, 255, 255, 0.9); font-size: 12px; font-family: Inter, sans-serif; }
.count { position: absolute; font-size: 120px; font-weight: 700; text-shadow: 0 2px 20px rgba(0, 0, 0, 0.5); }
.err { position: absolute; max-width: 300px; text-align: center; font-size: 14px; line-height: 1.5; color: #fff; padding: 0 20px; }
.bar { position: absolute; left: 0; right: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; }
.top { top: 0; padding-top: calc(env(safe-area-inset-top) + 12px); background: linear-gradient(rgba(0, 0, 0, 0.55), transparent); }
.bottom { bottom: 0; flex-direction: column; padding-bottom: calc(env(safe-area-inset-bottom) + 18px); background: linear-gradient(transparent, rgba(0, 0, 0, 0.6)); }
.round { width: 42px; height: 42px; border-radius: 50%; border: 0; background: rgba(255, 255, 255, 0.16); color: #fff;
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.poses { display: inline-flex; gap: 2px; padding: 3px; border-radius: 99px; background: rgba(255, 255, 255, 0.16); }
.poses button { border: 0; background: transparent; color: #fff; font-size: 13px; padding: 7px 14px; border-radius: 99px; cursor: pointer; }
.poses button.on { background: #fff; color: #111; font-weight: 600; }
.toggles { display: flex; gap: 8px; }
.toggles button { display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 99px; padding: 8px 12px; font-size: 12px;
  background: rgba(255, 255, 255, 0.16); color: #fff; cursor: pointer; }
.toggles button.on { background: #fff; color: #111; }
.toggles button:disabled { opacity: 0.4; cursor: default; }
.shutter { width: 74px; height: 74px; border-radius: 50%; border: 5px solid #fff; background: rgba(255, 255, 255, 0.25); cursor: pointer; }
.shutter:active { background: #fff; }
.shutter:disabled { opacity: 0.4; }
</style>
