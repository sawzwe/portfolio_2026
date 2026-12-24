// composables/useWide.ts — is this a computer-sized window? The Life app then shows one dashboard instead of tabs.
import { ref } from "vue";

const QUERY = "(min-width: 900px)";
const wide = ref(false);
let watching = false;
export function useWide() {
  if (import.meta.client && !watching) {
    watching = true;
    const m = matchMedia(QUERY);
    wide.value = m.matches;
    m.addEventListener("change", () => (wide.value = m.matches));
  }
  return wide;
}
