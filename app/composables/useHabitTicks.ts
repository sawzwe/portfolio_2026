// composables/useHabitTicks.ts — saving habit ticks, from Today and from the Habits page.
// One save at a time per habit and day; quick taps after it go as one, with the last value.
// Kept outside the components, so switching tabs doesn't lose one.
import type { useLifeTab } from "./useLifeQuery";

/** eveningOnly: the one tick so far was the evening's (shared/today.ts). */
export interface Tick { count: number; eveningOnly?: boolean }
type Send = ReturnType<typeof useLifeTab>["send"];

const URL = "/api/admin/life/habits/log";
const same = (a: Tick, b: Tick) => a.count === b.count && !!a.eveningOnly === !!b.eveningOnly;
const saving = new Map<string, { habitId: string; day: string; saved: Tick; sending: Tick; want: Tick }>();

let listening = false;
/** Leaving the page or closing the app: taps still waiting for the save before them go out now. */
function sendWaiting() {
  for (const t of saving.values()) {
    if (same(t.want, t.sending)) continue;
    t.sending = t.want;
    void fetch(URL, {
      method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ habitId: t.habitId, day: t.day, ...t.want }),
    }).catch(() => {});
  }
}

/** Save what's already on screen. If it fails, `undo` gets what the server has, and the error is thrown. */
export async function saveTick(habitId: string, day: string, before: Tick, next: Tick, send: Send, undo: (was: Tick) => void) {
  if (!listening) { listening = true; window.addEventListener("pagehide", sendWaiting); }
  if (navigator.vibrate) navigator.vibrate(10);
  const key = `${habitId} ${day}`;
  const busy = saving.get(key);
  if (busy) { busy.want = next; return; }
  const t = { habitId, day, saved: before, sending: before, want: next };
  saving.set(key, t);
  try {
    while (!same(t.want, t.saved)) {
      const now = t.want;
      t.sending = now;
      await send(URL, { method: "POST", body: { habitId, day, ...now }, keepalive: true });
      t.saved = now;
    }
  } catch (e) {
    undo(t.saved);
    throw e;
  } finally {
    saving.delete(key);
  }
}
