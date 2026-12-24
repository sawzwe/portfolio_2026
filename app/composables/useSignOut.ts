// composables/useSignOut.ts — signing out from any admin page, without losing entries that are still on this device.
/** Send the spending entries the server hasn't got yet. Loads that code only when it's needed. */
export function useSendOutbox() {
  const nuxtApp = useNuxtApp();
  return () => import("~/composables/useSpending").then((m) => nuxtApp.runWithContext(() => m.sendOutbox()));
}

export function useSignOut() {
  const nuxtApp = useNuxtApp();
  const supabase = useSupabaseClient();
  const { $lifeStore } = nuxtApp;
  const sendOutbox = useSendOutbox();
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let leaving = false;

  async function sendThenLeave() {
    // Entries the server hasn't got yet: one more try, then his choice.
    const { outbox } = $lifeStore;
    await outbox.open();
    if ((await outbox.peek()).length) {
      await Promise.race([sendOutbox().catch(() => {}), wait(4000)]);
      const n = (await outbox.peek()).length;
      if (n && !confirm(n === 1 ? "1 entry hasn't been saved yet. Sign out and lose it?" : `${n} entries haven't been saved yet. Sign out and lose them?`)) return;
      await outbox.change(() => []);
    }
    // The saved Life pages go first, so they're gone even if the auth server can't be reached.
    await $lifeStore.wipe();
    await Promise.race([supabase.auth.signOut().catch(() => {}), wait(4000)]);
    $lifeStore.forget();
    await $lifeStore.wipe(); // anything loaded in between
    await nuxtApp.runWithContext(() => navigateTo("/admin/login"));
  }
  return async function signOut() {
    if (leaving) return;
    leaving = true;
    try { await sendThenLeave(); } finally { leaving = false; }
  };
}
