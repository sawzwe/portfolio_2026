// plugins/vue-query.client.ts — the saved copy behind the Life and closet pages (/admin/life, /admin/closet, /admin/skills), on this device.
// Keeps one record in IndexedDB, and wipes it when he signs out or someone else signs in.
// Beside it, in a database of its own, is the outbox: entries the server hasn't confirmed yet, kept per
// email. Only a send that worked or a deliberate sign-out empties it (composables/useSpending.ts sends it).
// The cache itself (Vue Query) is made in composables/useLifeQuery.ts on the first Life page,
// so the public site never downloads it and never opens IndexedDB.
import { stringFromBase64URL } from "@supabase/ssr";
import { createStore, del, get, set } from "idb-keyval";
import { shallowRef } from "vue";
import type { NewEntry } from "#shared/spending";

/** An entry on its way to the server, as it should end up. */
export interface Unsent {
  entry: NewEntry;
  /** When it was added; its created_at until the server gives one. */
  at: string;
  /** Its date the first time it was sent. From then on the server may have it, even if no answer came. */
  sent?: string;
  /** Deleted after it was sent. */
  removed?: boolean;
  /** Why the server refused it. */
  problem?: string;
}

const KEY = "saved";
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export default defineNuxtPlugin({
  name: "life-store",
  // Before the Supabase plugin (-20), which holds the whole page back while it asks the
  // auth server about the session. See `prefill`.
  order: -25,
  setup(nuxtApp) {
    const session = useSupabaseSession();
    const user = useSupabaseUser();
    const { url, cookiePrefix } = useRuntimeConfig().public.supabase as { url: string; cookiePrefix: string };
    const db = createStore("life", "saved");
    const onLife = () => /^\/admin\/(life|closet|skills)\/?$/.test(location.pathname);

    // ---------- who is signed in ----------

    const claimsOf = (token: string) => JSON.parse(stringFromBase64URL(token.split(".")[1]!)) as { email?: string };
    const emailOf = (token?: string) => {
      try { return token ? String(claimsOf(token).email ?? "").toLowerCase() : ""; } catch { return ""; }
    };
    const cookies = () =>
      document.cookie.split("; ").map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)] as const);
    const cookieName = () => cookiePrefix || `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
    /** The session Supabase keeps in the cookie, whole or in numbered pieces. Null when signed out. */
    function cookieSession() {
      try {
        const jar = new Map(cookies());
        const name = cookieName();
        let raw = jar.get(name) ?? "";
        if (!raw) for (let i = 0; jar.has(`${name}.${i}`); i++) raw += jar.get(`${name}.${i}`);
        const s = JSON.parse(stringFromBase64URL(decodeURIComponent(raw).replace(/^base64-/, "")));
        return s?.access_token && s?.refresh_token ? s : null;
      } catch {
        return null;
      }
    }
    /**
     * Life pages only: start from the session in the cookie, so the saved copy doesn't wait for the
     * auth server. The check still runs right behind it, and every API call is checked on the server.
     */
    function prefill() {
      const s = cookieSession();
      if (!s) return;
      if (!session.value) session.value = s;
      if (!user.value) user.value = claimsOf(s.access_token) as never;
    }

    // ---------- the saved copy ----------

    let saved: Promise<string | undefined> | null = null;
    /** Whose data is in memory, so a different sign-in is noticed. */
    let owner = "";
    const wipers = new Set<() => void>();

    // ---------- the outbox ----------

    const box = createStore("life-outbox", "unsent");
    const list = shallowRef<Unsent[]>([]);
    let boxOf = ""; // whose it is: the key of the record
    let opened: Promise<void> | null = null;
    let writing = 0;
    let channel: BroadcastChannel | null = null;
    let otherTab = () => {};
    /** One step on the stored list. Undefined when this browser can't store anything, or not in time. */
    function stored(change?: (l: Unsent[]) => Unsent[]) {
      const key = boxOf;
      const step = new Promise<Unsent[]>((done, fail) => {
        box(change ? "readwrite" : "readonly", (s) => {
          let out: Unsent[] = [];
          const r = s.get(key);
          r.onsuccess = () => {
            out = r.result ?? [];
            if (!change) return;
            out = change(out);
            if (out.length) s.put(out, key);
            else s.delete(key);
          };
          s.transaction.oncomplete = () => done(out);
          s.transaction.onabort = () => fail(s.transaction.error);
        }).catch(fail);
      });
      return Promise.race([step, wait(1000).then(() => undefined)]).catch(() => undefined);
    }
    const outbox = {
      /** What this tab shows. */
      list,
      /** Read the stored list of whoever is signed in. */
      open() {
        const email = store.email();
        if (email !== boxOf) { boxOf = email; list.value = []; opened = null; }
        if (!email) return Promise.resolve();
        if (!channel && "BroadcastChannel" in window) {
          channel = new BroadcastChannel("life-outbox");
          channel.onmessage = () => otherTab();
        }
        return (opened ??= outbox.sync());
      },
      /** The stored list, with what other tabs did to it. */
      peek: async () => (boxOf && (await stored())) || list.value,
      async sync() {
        const key = boxOf;
        const now = await outbox.peek();
        if (!writing && key === boxOf) list.value = now;
      },
      /** Change it: on screen at once, resolved when it's stored. Runs on both lists, so `fn` must only depend on its input. */
      async change(fn: (l: Unsent[]) => Unsent[]): Promise<Unsent[]> {
        const key = boxOf;
        list.value = fn(list.value);
        if (!key) return list.value;
        writing++;
        const now = await stored(fn);
        writing--;
        if (key !== boxOf) return [];
        if (now && !writing) list.value = now;
        if (now) channel?.postMessage("changed");
        return now ?? list.value;
      },
      onOtherTab: (fn: () => void) => void (otherTab = fn),
      /** Months other than the one it was sent for can't tell whether the server's money left includes it. */
      blurs: (month: string) => list.value.some((i) => i.sent && !i.problem && !i.sent.startsWith(month)),
    };
    const store = {
      outbox,
      email: () => emailOf((session.value as { access_token?: string } | null)?.access_token),
      read: () => (saved ??= (async () => get<string>(KEY, db))().catch(() => undefined)),
      write: async (text: string) => set(KEY, text, db),
      own: (email: string) => void (owner = email),
      async remove() {
        saved = null;
        await Promise.race([(async () => del(KEY, db))().catch(() => {}), wait(1500)]);
      },
      /** Runs when everything must go; the in-memory cache empties itself here. */
      onWipe: (fn: () => void) => void wipers.add(fn),
      /** Empty the memory and the saved copy. The stored outbox stays, for the same person to sign in again. */
      async wipe() {
        for (const fn of [...wipers]) fn();
        wipers.clear();
        owner = boxOf = "";
        opened = null;
        list.value = [];
        await store.remove();
      },
      /** Drop the sign-in from this browser, even when the auth server couldn't be told. */
      forget() {
        for (const [name] of cookies()) {
          if (name === cookieName() || name.startsWith(cookieName() + ".")) document.cookie = `${name}=; path=/; max-age=0`;
        }
        session.value = null;
        user.value = null;
      },
      /** The server says this isn't his session: wipe, then go to the sign-in page. */
      async leave() {
        await store.wipe();
        if (onLife()) await nuxtApp.runWithContext(() => navigateTo("/admin/login"));
      },
    };

    if (onLife()) {
      prefill();
      if (session.value) void store.read(), void outbox.open();
      else void store.wipe();
    }
    // A failed connection makes Supabase report "no session" while the cookie is still there. Only a
    // real sign-out removes the cookie.
    watch([session, user], () => { if (onLife()) prefill(); }, { flush: "sync" });

    nuxtApp.hook("app:created", () => {
      const client = useSupabaseClient();
      client.auth.onAuthStateChange((event, s) => {
        if (!s) {
          if (event === "SIGNED_OUT" || (onLife() && !cookieSession())) setTimeout(() => void store.leave());
        } else if (owner && emailOf(s.access_token) !== owner) {
          void store.wipe().then(() => { if (onLife()) location.reload(); });
        }
      });
    });
    return { provide: { lifeStore: store } };
  },
});
