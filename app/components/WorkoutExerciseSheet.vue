<!-- components/WorkoutExerciseSheet.vue — one exercise: moving photos, how to do it,
     muscles, and a video link. Optional button to add it to the plan being edited. -->
<template>
  <WorkoutSheet :title="exercise.name" @close="emit('close')">
    <WorkoutPhotos :exercise="exercise" size="big" animate />
    <div class="tags">
      <span v-for="m in exercise.primary" :key="m" class="tag main">{{ m }}</span>
      <span v-for="m in exercise.secondary" :key="'s' + m" class="tag">{{ m }}</span>
      <span v-if="exercise.equipment" class="tag plain">{{ equipmentLabel }}</span>
      <span v-if="exercise.level" class="tag plain">{{ exercise.level }}</span>
      <span v-if="exercise.custom" class="tag plain">Your exercise</span>
    </div>

    <h3 class="h">How to do it</h3>
    <ol v-if="exercise.steps.length" class="steps">
      <li v-for="(s, i) in exercise.steps" :key="i">{{ s }}</li>
    </ol>
    <p v-else class="muted">No steps written for this one.</p>

    <a class="video" :href="exercise.videoUrl || videoSearchUrl(exercise.name)" target="_blank" rel="noopener">
      <UiIcon name="circle-play" :size="18" />
      {{ exercise.videoUrl ? "Watch your video" : "Find a video on YouTube" }}
      <UiIcon name="external-link" :size="14" class="ext" />
    </a>

    <button v-if="exercise.custom && canDelete" type="button" class="del" @click="askDelete">
      {{ confirming ? "Tap again to delete it from your exercises and plans" : "Delete this exercise" }}
    </button>

    <template v-if="actionLabel" #foot>
      <button type="button" class="btn big" @click="emit('action', exercise)">
        <UiIcon name="plus" :size="18" />{{ actionLabel }}
      </button>
    </template>
  </WorkoutSheet>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { videoSearchUrl, type Exercise } from "#shared/workouts";

const props = defineProps<{ exercise: Exercise; actionLabel?: string; canDelete?: boolean }>();
const emit = defineEmits<{ close: []; action: [Exercise]; delete: [Exercise] }>();

const equipmentLabel = computed(() => (props.exercise.equipment === "body only" ? "bodyweight" : props.exercise.equipment));
const confirming = ref(false);
function askDelete() {
  if (confirming.value) emit("delete", props.exercise);
  else {
    confirming.value = true;
    setTimeout(() => (confirming.value = false), 4000);
  }
}
</script>

<style scoped>
.tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0 4px; }
.tag { font-size: 12px; padding: 4px 10px; border-radius: 99px; background: var(--lf-bg); color: var(--lf-ink); text-transform: capitalize; }
.tag.main { background: var(--lf-tint); color: #fff; }
.tag.plain { background: transparent; border: 1px solid var(--lf-edge); }
.h { font-size: 13px; color: var(--lf-sec); margin: 20px 0 8px; font-weight: 700; }
.steps { margin: 0; padding-left: 20px; display: grid; gap: 8px; font-size: 15px; line-height: 1.55; color: var(--lf-ink); }
.muted { color: var(--lf-sec); font-size: 14px; }
.video { display: inline-flex; align-items: center; gap: 8px; margin-top: 18px; padding: 10px 14px; border-radius: 99px;
  border: 1px solid var(--lf-edge); color: var(--lf-ink); text-decoration: none; font-size: 14px; font-weight: 600; background: #fff; }
.video .ext { color: var(--lf-sec); }
.del { display: block; margin-top: 22px; border: 0; background: none; color: var(--lf-red); font-size: 14px; padding: 6px 0; cursor: pointer; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 12px; background: var(--lf-tint); color: #fff;
  font-size: 16px; font-weight: 700; padding: 14px 18px; cursor: pointer; }
.btn.big { width: 100%; }
</style>
