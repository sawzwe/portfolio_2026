// composables/useToast.ts — one short message at the top of a Life or closet page. An error stays longer than a "Saved".
import { ref } from "vue";

export function useToast() {
  const note = ref<{ text: string; bad: boolean } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  function say(text: string, bad = false) {
    note.value = { text, bad };
    clearTimeout(timer);
    timer = setTimeout(() => (note.value = null), bad ? 10_000 : 2200);
  }
  return { note, say };
}
