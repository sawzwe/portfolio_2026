<!-- components/SkillMedia.vue — one result: a picture, or its loop while it's on screen. With less motion set, the loop waits for a tap. -->
<template>
  <span ref="el" class="sm">
    <img v-if="picture" :src="picture" :alt="alt" loading="lazy" decoding="async" />
    <video v-if="video && live" :src="video" :poster="picture ?? undefined" :aria-label="alt" muted loop autoplay playsinline disablepictureinpicture />
    <button v-else-if="video && still" type="button" class="go" :aria-label="`Play ${alt}`" @click.stop="asked = true"><LifeIcon name="play" :size="18" /></button>
    <span v-if="!picture && !video" class="none"><slot>No picture yet</slot></span>
  </span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

defineProps<{ picture?: string | null; video?: string | null; alt: string }>();
const el = ref<HTMLElement | null>(null);
const seen = ref(false), still = ref(false), asked = ref(false);
const live = computed(() => seen.value && (!still.value || asked.value));
let eye: IntersectionObserver | undefined;
onMounted(() => {
  still.value = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Only the loops he can see run, so a long sheet stays quick.
  eye = new IntersectionObserver(([e]) => { seen.value = !!e?.isIntersecting; }, { rootMargin: "80px" });
  if (el.value) eye.observe(el.value);
});
onBeforeUnmount(() => eye?.disconnect());
</script>

<style scoped>
.sm { position: relative; display: block; width: 100%; aspect-ratio: 8 / 5; border-radius: var(--sm-r, 12px); overflow: hidden; background: var(--lf-bg); }
img, video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.none { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 8px; text-align: center; font-size: 13px; line-height: 18px; color: var(--lf-sec); }
.go { position: absolute; right: 8px; bottom: 8px; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: rgba(16, 21, 18, 0.7); color: #fff; cursor: pointer; }
</style>
