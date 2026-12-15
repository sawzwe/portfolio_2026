<!-- pages/projects/[id].vue
     Top: title, summary, links (live demo / code) and the facts on the left; the demo
     video (or the cover image) on the right, so it's seen without scrolling. On a phone
     the video comes right after the links. Then what it does, then every screenshot at
     its real shape. -->
<template>
  <div v-if="proj" class="proj-page min-h-screen box-border">
    <div class="proj-wrap">
      <!-- Top -->
      <section class="top" :class="{ 'has-media': !!(video || proj.heroImage) }">
        <div class="intro">
          <div class="kicker">{{ proj.cats.join(" / ") }} · {{ proj.year }}</div>
          <h1 class="title">{{ proj.title }}</h1>
          <p class="desc">{{ proj.desc }}</p>

          <div v-if="proj.links?.length" class="links">
            <a
              v-for="l in proj.links"
              :key="l.url"
              :href="l.url"
              target="_blank"
              rel="noopener noreferrer"
              class="proj-link"
              :class="{ primary: linkIcon(l) === 'rocket' }"
            >
              <UiIcon :name="linkIcon(l)" :size="17" :stroke="2" />
              <span>{{ l.label }}</span>
            </a>
          </div>

          <dl class="facts">
            <div><dt>Role</dt><dd>{{ proj.role }}</dd></div>
            <div><dt>Year</dt><dd>{{ proj.year }}</dd></div>
            <div class="wide"><dt>Stack</dt><dd>{{ proj.stack }}</dd></div>
          </dl>
        </div>

        <div v-if="video || proj.heroImage" class="media">
          <div v-if="video" class="video-frame">
            <iframe
              v-if="video.kind === 'iframe'"
              :src="video.src"
              :title="`${proj.title} demo video`"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerpolicy="strict-origin-when-cross-origin"
              allowfullscreen
            />
            <video v-else :src="video.src" controls playsinline preload="metadata" />
          </div>
          <button v-else type="button" class="shot" aria-label="Open the cover image" @click="openShot(0)">
            <img :src="proj.heroImage!" :alt="`${proj.title} — cover`" />
          </button>
          <div v-if="video" class="media-caption">Demo video<template v-if="video.kind === 'iframe'"> · {{ video.provider === "youtube" ? "YouTube" : "Vimeo" }}</template></div>
        </div>
      </section>

      <!-- The problem, then what it does: one column, same width and type as the summary -->
      <section v-if="proj.problem || proj.points.length" class="block about">
        <div v-if="proj.problem" class="about-row">
          <h2 class="label">The problem</h2>
          <p class="body">{{ proj.problem }}</p>
        </div>
        <div v-if="proj.points.length" class="about-row">
          <h2 class="label">{{ proj.problem ? "What it does" : "Highlights" }}</h2>
          <ul class="body list">
            <li v-for="(pt, i) in proj.points" :key="i">{{ pt }}</li>
          </ul>
        </div>
      </section>

      <!-- Screenshots: cover first (when the video took the top), then the rest, uncropped -->
      <section v-if="shots.length" class="block">
        <h2 class="label">Screenshots <span class="count">{{ shots.length }}</span></h2>
        <div class="shots">
          <button
            v-for="(src, i) in shots"
            :key="src"
            type="button"
            class="shot"
            :class="{ first: i === 0 && shots.length % 2 === 1 }"
            :aria-label="`Open screenshot ${i + 1} of ${shots.length}`"
            @click="openShot(i)"
          >
            <img :src="src" :alt="`${proj.title} — screenshot ${i + 1}`" loading="lazy" />
          </button>
        </div>
      </section>
      <section v-else-if="!video && !proj.heroImage" class="block">
        <div class="placeholder" :style="{ background: proj.tint }">
          <span>{{ proj.ph }} — screenshots coming</span>
        </div>
      </section>

      <!-- Lightbox -->
      <Teleport to="body">
        <Transition name="lb">
          <div v-if="lbIndex !== null" class="lb" role="dialog" aria-modal="true" :aria-label="`Screenshot ${lbIndex + 1} of ${lbList.length}`" @click.self="closeShot">
            <button type="button" class="lb-close" aria-label="Close" @click="closeShot">
              <UiIcon name="x" :size="22" :stroke="2" />
            </button>
            <button v-if="lbList.length > 1" type="button" class="lb-nav prev" aria-label="Previous screenshot" @click="stepShot(-1)">
              <UiIcon name="chevron-left" :size="24" :stroke="2" />
            </button>
            <img :key="lbList[lbIndex]" :src="lbList[lbIndex]" :alt="`${proj.title} — screenshot ${lbIndex + 1}`" class="lb-img"
              @touchstart.passive="onTouchStart" @touchend="onTouchEnd" />
            <button v-if="lbList.length > 1" type="button" class="lb-nav next" aria-label="Next screenshot" @click="stepShot(1)">
              <UiIcon name="chevron-right" :size="24" :stroke="2" />
            </button>
            <div v-if="lbList.length > 1" class="lb-count">{{ lbIndex + 1 }} / {{ lbList.length }}</div>
          </div>
        </Transition>
      </Teleport>

      <!-- Footer nav -->
      <div class="foot">
        <NuxtLink to="/projects">← All projects</NuxtLink>
        <NuxtLink v-if="next" :to="`/projects/${next.id}`">Next: {{ next.title }} →</NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, createError } from "#imports";
import type { Project } from "~/types/site";
import { toEmbed } from "~/utils/embed";

const route = useRoute();
const id = route.params.id as string;

const { data: allData } = await useProjects();
const all = computed(() => allData.value ?? []);

const proj = computed(() => all.value.find((p) => p.id === id));

if (import.meta.server && all.value.length && !proj.value) {
  throw createError({
    statusCode: 404,
    statusMessage: "Project not found",
    fatal: true,
  });
}

const video = computed(() => toEmbed(proj.value?.videoUrl));
// GitHub links get the GitHub mark, live apps a rocket, anything else an arrow.
function linkIcon(l: { label: string; url: string }) {
  if (/(^|\.)github\.com$/i.test(new URL(l.url, "https://x").hostname)) return "github";
  if (/demo|live|app|site|try/i.test(l.label)) return "rocket";
  return "external-link";
}
// Every screenshot: the cover too when the video took the top slot.
const shots = computed(() => {
  const p = proj.value;
  if (!p) return [];
  const list = [...(p.detailImages ?? [])];
  if (p.heroImage && video.value && !list.includes(p.heroImage)) list.unshift(p.heroImage);
  return list;
});

// Lightbox: screenshots open over the page instead of in a new tab.
const lbIndex = ref<number | null>(null);
const lbList = computed(() => (shots.value.length ? shots.value : proj.value?.heroImage ? [proj.value.heroImage] : []));
function openShot(i: number) {
  lbIndex.value = i;
}
function closeShot() {
  lbIndex.value = null;
}
function stepShot(d: number) {
  if (lbIndex.value === null || !lbList.value.length) return;
  lbIndex.value = (lbIndex.value + d + lbList.value.length) % lbList.value.length;
}
function onKey(e: KeyboardEvent) {
  if (lbIndex.value === null) return;
  if (e.key === "Escape") closeShot();
  else if (e.key === "ArrowRight") stepShot(1);
  else if (e.key === "ArrowLeft") stepShot(-1);
}
let touchX = 0;
function onTouchStart(e: TouchEvent) {
  touchX = e.touches[0]?.clientX ?? 0;
}
function onTouchEnd(e: TouchEvent) {
  const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX;
  if (Math.abs(dx) > 50) stepShot(dx < 0 ? 1 : -1);
}
watch(lbIndex, (v) => {
  if (!import.meta.client) return;
  document.documentElement.style.overflow = v === null ? "" : "hidden";
  if (v === null) window.removeEventListener("keydown", onKey);
  else window.addEventListener("keydown", onKey);
});
onBeforeUnmount(() => {
  if (!import.meta.client) return;
  window.removeEventListener("keydown", onKey);
  document.documentElement.style.overflow = "";
});

const next = computed<Project | undefined>(() => {
  if (!proj.value || !all.value.length) return undefined;
  const idx = all.value.findIndex((p) => p.id === proj.value!.id);
  return all.value[(idx + 1) % all.value.length];
});

useHead(() => ({
  title: `${proj.value?.title ?? "Project"} — Saw Zwe Wai Yan`,
  meta: [{ name: "description", content: proj.value?.desc ?? "" }],
}));
</script>

<style scoped>
.proj-page { padding: 128px 44px 72px; }
.proj-wrap { max-width: 1240px; margin: 0 auto; }
@media (max-width: 700px) { .proj-page { padding: 104px 20px 56px; } }

.top { display: grid; gap: 40px; align-items: start; }
/* Phone and tablet: the video comes straight after the links, before the facts. */
@media (max-width: 1023px) {
  .top { gap: 0; }
  .intro { display: contents; }
  .kicker, .title, .desc, .links { order: 1; }
  .media { order: 2; margin-top: 28px; }
  .facts { order: 3; }
}
@media (min-width: 1024px) {
  .top.has-media { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 56px; }
}
.kicker { font-size: 12px; letter-spacing: .22em; text-transform: uppercase; color: #6f6f6f; margin-bottom: 18px; }
.title { margin: 0; font-weight: 700; font-size: clamp(40px, 5vw, 76px); line-height: 1.02; letter-spacing: -.03em; }
.desc { font-size: 17px; line-height: 1.7; color: #3c3c3a; margin: 24px 0 0; max-width: 620px; }

.links { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 26px; }
.proj-link { display: inline-flex; align-items: center; gap: 9px; padding: 11px 18px; border: 1.5px solid #111; border-radius: 99px;
  font-size: 14px; font-weight: 700; color: #111; background: #fff; transition: background .15s, color .15s, transform .15s; }
.proj-link:hover { background: #111; color: #fff; transform: translateY(-1px); }
.proj-link.primary { background: #111; color: #fff; }
.proj-link.primary:hover { background: #ff7a2f; border-color: #ff7a2f; }

.facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 24px; margin: 32px 0 0; padding-top: 24px; border-top: 1px solid #e4e4e0; }
.facts .wide { grid-column: 1 / -1; }
.facts dt { font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: #6f6f6f; margin-bottom: 8px; }
.facts dd { margin: 0; font-size: 15px; font-weight: 600; line-height: 1.5; }

.media { min-width: 0; }
@media (min-width: 1024px) { .media { position: sticky; top: 100px; } }
.video-frame { position: relative; width: 100%; aspect-ratio: 16 / 9; background: #111; border-radius: 14px; overflow: hidden;
  box-shadow: 0 18px 50px -20px rgba(17, 17, 17, .45); }
.video-frame iframe, .video-frame video { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.media-caption { margin-top: 10px; font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: #8a8a8a; }

.block { margin-top: 80px; }
.label { margin: 0 0 18px; font-size: 12px; letter-spacing: .22em; text-transform: uppercase; color: #6f6f6f; font-weight: 600; display: flex; gap: 10px; align-items: baseline; }
.label .count { color: #b3b3af; }
.about { display: grid; gap: 40px; max-width: 680px; }
.about-row .label { margin-bottom: 12px; }
.body { margin: 0; font-size: 17px; line-height: 1.7; color: #3c3c3a; }
.list { padding: 0; list-style: none; border-bottom: 1px solid #e9e9e5; }
.list li { padding: 14px 0; border-top: 1px solid #e9e9e5; line-height: 1.6; }

.shots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px; }
@media (max-width: 760px) { .shots { grid-template-columns: minmax(0, 1fr); gap: 18px; } }
.shot { display: block; width: 100%; padding: 0; cursor: zoom-in; border-radius: 14px; overflow: hidden; border: 1px solid #e4e4e0; background: #f3f3f0; box-shadow: 0 10px 30px -18px rgba(17,17,17,.35); }
.shot.first { grid-column: 1 / -1; }
.shot img { display: block; width: 100%; height: auto; transition: transform .35s; }
.shot:hover img { transform: scale(1.012); }
.placeholder { height: 360px; border-radius: 14px; display: flex; align-items: center; justify-content: center; }
.placeholder span { font-family: ui-monospace, monospace; font-size: 11px; color: #a3a39e; }

.foot { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; margin-top: 80px; border-top: 1px solid #e4e4e0; padding-top: 28px; }
.foot a { font-size: 13px; letter-spacing: .14em; text-transform: uppercase; font-weight: 700; }

/* Lightbox (teleported to body, so these need :global) */
:global(.lb) { position: fixed; inset: 0; z-index: 200; background: rgba(12, 12, 12, 0.92); display: flex; align-items: center; justify-content: center; padding: 64px 72px; }
:global(.lb-img) { max-width: 100%; max-height: 100%; border-radius: 10px; box-shadow: 0 30px 80px -20px rgba(0,0,0,.6); background: #fff; user-select: none; }
:global(.lb-close), :global(.lb-nav) { position: absolute; display: flex; align-items: center; justify-content: center; width: 46px; height: 46px; border-radius: 50%;
  border: 0; background: rgba(255,255,255,.12); color: #fff; cursor: pointer; transition: background .15s; }
:global(.lb-close:hover), :global(.lb-nav:hover) { background: rgba(255,255,255,.24); }
:global(.lb-close) { top: 16px; right: 16px; }
:global(.lb-nav.prev) { left: 16px; top: 50%; transform: translateY(-50%); }
:global(.lb-nav.next) { right: 16px; top: 50%; transform: translateY(-50%); }
:global(.lb-count) { position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); color: rgba(255,255,255,.7); font-size: 12px; letter-spacing: .18em; }
@media (max-width: 700px) {
  :global(.lb) { padding: 64px 12px; }
  :global(.lb-nav) { top: auto !important; bottom: 12px; transform: none !important; }
}
:global(.lb-enter-active), :global(.lb-leave-active) { transition: opacity .2s; }
:global(.lb-enter-from), :global(.lb-leave-to) { opacity: 0; }
</style>
