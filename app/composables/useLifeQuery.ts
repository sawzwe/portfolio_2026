// composables/useLifeQuery.ts — one cache for everything on the Life pages.
// A page shows the saved copy at once. Opening the app or coming back to it always refreshes behind
// that copy, because Claude or another device may have changed things; tab switches reuse it for a minute.
// Rules that keep it honest:
// - An answer from the server is thrown away and asked for again if anything was saved while it was
//   on its way, so a slow refresh can't undo a tap.
// - The copy on the device is marked "check again" while a save is running.
// - It is wiped on sign-out, on a 401/403 and when another email signs in (plugins/vue-query.client.ts).
import { effectScope, ref, watch, computed, type Ref } from "vue";
import { QueryClient, focusManager, useQuery } from "@tanstack/vue-query";
import { persistQueryClientRestore, persistQueryClientSave, type PersistedClient } from "@tanstack/query-persist-client-core";
import { bangkokDay } from "#shared/spending";

/** Change this when the shape of any Life API answer changes: older saved copies are then ignored. */
const BUSTER = "life-5";
const MAX_AGE = 30 * 86_400_000;

const URLS = {
  today: () => "/api/admin/life/today",
  habits: () => "/api/admin/life/habits?days=371", // a year back, so the heatmap can fill a wide screen
  spending: (month?: string) => `/api/admin/life/spending?month=${month}`,
  growth: () => "/api/admin/life/body",
  workout: () => "/api/admin/life/workouts",
  closet: () => "/api/admin/life/closet",
  skills: () => "/api/admin/skills",
  goals: () => "/api/admin/life/goals",
};
export type LifeRoot = keyof typeof URLS;
/** Saving on one page changes what these others show. */
const ALSO: Partial<Record<LifeRoot, LifeRoot[]>> = {
  today: ["habits", "goals"], habits: ["today"], workout: ["today"], growth: ["today", "goals"], spending: ["today"], goals: ["today"], closet: ["goals"],
};
export type LifeKey = [LifeRoot, ...string[]];
type SendOptions = { method: "POST" | "PATCH" | "DELETE"; body?: unknown; query?: Record<string, unknown>; headers?: Record<string, string>; timeout?: number; keepalive?: boolean };

// ---------- errors ----------

/** An error whose message can be shown as it is. `status` is 0 when the server never answered. */
export class LifeError extends Error {
  constructor(message: string, readonly status = 0) { super(message); }
}
function toLifeError(e: unknown): LifeError {
  if (e instanceof LifeError) return e;
  const x = e as { data?: { message?: string }; statusCode?: number; status?: number; message?: string };
  const status = x?.statusCode ?? x?.status ?? 0;
  if (!status) return new LifeError("Can't reach the server. Check your connection and try again.");
  return new LifeError(x.data?.message || x.message || "Something went wrong.", status);
}

// ---------- today ----------

const today = ref("");
/** Today's date in Bangkok. Changes by itself at midnight and when the app comes back to the front. */
export function useBangkokToday(): Readonly<Ref<string>> {
  if (!today.value && import.meta.client) {
    const check = () => { const d = bangkokDay(); if (d !== today.value) today.value = d; };
    for (const e of ["visibilitychange", "focus", "pageshow"]) window.addEventListener(e, check);
    setInterval(check, 20_000);
  }
  // Checked on every use too: the timer sleeps with the app.
  if (today.value !== bangkokDay()) today.value = bangkokDay();
  return today;
}

// ---------- photo links ----------
// The server's photo links last an hour. A link is reused for 14 minutes so a refresh doesn't make
// every picture load again, and pages with photos refresh every 40, so none gets past 54.

export interface PhotoLink { id: string; url?: string; urlAt?: number }
const REUSE = 14 * 60_000, REFRESH_PHOTOS = 40 * 60_000, LIFETIME = 55 * 60_000;
function stampLinks(next: PhotoLink[], prev: PhotoLink[]) {
  const old = new Map(prev.map((p) => [p.id, p]));
  for (const p of next) {
    if (!p.url) continue;
    const was = old.get(p.id);
    const keep = was?.url && Date.now() - (was.urlAt ?? 0) < REUSE;
    p.url = keep ? was.url : p.url;
    p.urlAt = keep ? was.urlAt : Date.now();
  }
}
/** The photo without its link once that has run out, so an old saved copy never shows a broken picture. */
export const livePhoto = <P extends PhotoLink>(p: P): P => (p.url && Date.now() - (p.urlAt ?? 0) > LIFETIME ? { ...p, url: undefined } : p);

type WithPhotos = { photos?: PhotoLink[]; items?: { photos?: PhotoLink[] }[] };
const photosIn = (root: LifeRoot, d: unknown): PhotoLink[] => {
  const x = d as WithPhotos | undefined;
  return root === "growth" ? x?.photos ?? [] : root === "closet" ? (x?.items ?? []).flatMap((i) => i.photos ?? []) : [];
};

// ---------- the cache ----------

export type LifeCache = ReturnType<typeof makeCache>;
let cache: LifeCache | null = null;
/** The one cache, made the first time a Life page needs it. */
export const useLifeCache = () => (cache ??= makeCache());

function makeCache() {
  const { $lifeStore: store } = useNuxtApp();
  const supabase = useSupabaseClient();
  const email = store.email();
  const ready = ref(false);
  let dead = false;

  // ---- talking to the server ----
  /** Ask the auth server itself. A failed or slow answer doesn't count as signed out. */
  async function signedOut(): Promise<boolean> {
    const { data, error } = await supabase.auth.getUser().catch(() => ({ data: null, error: { status: 0, name: "" } }));
    if (data?.user) return false;
    return error?.name === "AuthSessionMissingError" || (!!error?.status && error.status >= 400 && error.status < 500 && error.status !== 429);
  }

  async function api<T>(url: string, opts?: SendOptions): Promise<T> {
    // If the sign-in needs renewing, the browser does it once, here. Otherwise the server would
    // renew it again for every request.
    await supabase.auth.getSession().catch(() => {});
    for (let attempt = 0; ; attempt++) {
      if (dead) throw new LifeError("Signed out.", 401);
      try {
        return await $fetch<T>(url as string, { retry: 0, ...opts } as never); // retries are the cache's job
      } catch (e) {
        const err = toLifeError(e);
        // The server also says 401 when it can't reach the auth server for a moment.
        if (err.status === 401 && !attempt) { await new Promise((r) => setTimeout(r, 700)); continue; }
        if (err.status === 401 && !dead && !(await signedOut())) {
          throw new LifeError("Couldn't check your sign-in just now, so this didn't go through. Try again in a moment.");
        }
        if ((err.status === 401 || err.status === 403) && !dead) await store.leave();
        throw err;
      }
    }
  }

  // ---- saves and refreshes, kept in order ----

  const gates = new Map<string, { running: number; version: number; waiting: (() => void)[] }>();
  function gate(root: string) {
    let g = gates.get(root);
    if (!g) gates.set(root, (g = { running: 0, version: 0, waiting: [] }));
    return g;
  }
  /** Send a change. Never queued: offline it fails at once. */
  async function send<T = unknown>(root: LifeRoot, url: string, opts: SendOptions): Promise<T> {
    if (!navigator.onLine) throw new LifeError("You're offline, so this wasn't saved. Try again when you're back online.");
    const g = gate(root);
    g.running++;
    g.version++;
    saveSoon();
    try {
      return await api<T>(url, opts);
    } finally {
      g.running--;
      g.version++;
      if (!g.running) g.waiting.splice(0).forEach((go) => go());
      for (const other of ALSO[root] ?? []) also(other);
      saveSoon();
    }
  }
  /** Out of date because of a save elsewhere: asked again now if it's on screen, or else on its next visit. */
  function also(root: LifeRoot) {
    gate(root).version++;
    void client.invalidateQueries({ queryKey: [root] }, { cancelRefetch: false });
  }
  async function load(key: LifeKey) {
    const [root, arg] = key;
    const g = gate(root);
    for (;;) {
      while (g.running) await new Promise<void>((go) => g.waiting.push(go));
      // Better the last copy than money left with an entry in it twice; it's asked again in a moment.
      if (root === "spending" && store.outbox.blurs(arg!) && client.getQueryData(key)) {
        throw new LifeError("Some entries are still being saved.");
      }
      const version = g.version;
      const answer = await api<unknown>(URLS[root](arg));
      if (dead) throw new LifeError("Signed out.", 401);
      if (g.version !== version) continue;
      stampLinks(photosIn(root, answer), photosIn(root, client.getQueryData(key)));
      return answer;
    }
  }

  const client = new QueryClient({
    defaultOptions: {
      queries: {
        queryFn: ({ queryKey }) => load(queryKey as unknown as LifeKey),
        staleTime: 60_000,
        gcTime: Infinity, // 30 days overflows the browser's timer and empties the cache at once
        refetchOnWindowFocus: (q) => (Date.now() - q.state.dataUpdatedAt > 5_000 ? "always" : false), // several events come at once
        refetchOnReconnect: true,
        retry: (n, e) => n < 2 && !dead && !((e as LifeError).status >= 400 && (e as LifeError).status < 500),
      },
    },
  });
  // Coming back to the front. The iPhone home-screen app doesn't always send all three.
  focusManager.setEventListener((onFocus) => {
    const go = () => onFocus();
    const events = ["visibilitychange", "focus", "pageshow"];
    for (const e of events) window.addEventListener(e, go);
    return () => { for (const e of events) window.removeEventListener(e, go); };
  });
  client.mount();

  // ---- the copy on this device ----

  const persister = {
    async restoreClient() {
      const text = await store.read();
      const copy = text ? (JSON.parse(text) as PersistedClient & { email?: string }) : undefined;
      if (copy && copy.email !== email) { await store.remove(); return undefined; }
      return copy;
    },
    async persistClient(c: PersistedClient) {
      const queries = c.clientState.queries.map((q) => ({
        ...q,
        state: {
          ...q.state,
          // A refresh that failed still leaves good data behind.
          status: "success" as const, error: null, fetchFailureCount: 0, fetchFailureReason: null, fetchStatus: "idle" as const,
          isInvalidated: q.state.isInvalidated || gate(String(q.queryKey[0])).running > 0,
        },
      }));
      await store.write(JSON.stringify({ email, ...c, clientState: { mutations: [], queries } }));
    },
    removeClient: () => store.remove(),
  };
  let queued = false, writing = false;
  /** Write the latest state. Changes in one go are written once; one write at a time. */
  function saveSoon() {
    if (queued || dead || !email) return;
    queued = true;
    queueMicrotask(async () => {
      if (writing) return; // the running write picks it up when it's done
      writing = true;
      while (queued && !dead) {
        queued = false;
        await persistQueryClientSave({
          queryClient: client, persister, buster: BUSTER,
          dehydrateOptions: {
            shouldDehydrateMutation: () => false,
            shouldDehydrateQuery: (q) =>
              String(q.queryKey[0]) in URLS && q.state.data !== undefined && Date.now() - q.state.dataUpdatedAt < MAX_AGE,
          },
        }).catch(() => {}); // no storage (private mode, full disk): carry on without
      }
      writing = false;
    });
  }

  const scope = effectScope(true);
  scope.run(() => {
    // A new day: everything that says "today" needs a fresh look.
    watch(useBangkokToday(), () => void client.invalidateQueries({}, { cancelRefetch: false }));
  });
  const unsubscribe = client.getQueryCache().subscribe((e) => {
    if (e.type === "updated" && ["success", "error", "invalidate", "setState"].includes(e.action.type)) saveSoon();
  });

  store.own(email);
  store.onWipe(() => {
    dead = true;
    ready.value = false;
    unsubscribe();
    scope.stop();
    client.clear();
    client.unmount();
    if (cache === self) cache = null;
  });

  // Nothing is fetched until the saved copy is in, or has failed, or has taken too long.
  const restore = email
    ? persistQueryClientRestore({ queryClient: client, persister, maxAge: MAX_AGE, buster: BUSTER })
    : Promise.resolve();
  const restored = Promise.race([restore, new Promise((r) => setTimeout(r, 1000))])
    .catch(() => {})
    .then(async () => {
      if (dead) return;
      // However new the saved copy is, something may have changed since: show it, but ask again.
      await client.invalidateQueries({ refetchType: "none" });
      if (!dead) ready.value = true;
    });

  const self = {
    client,
    ready,
    restored,
    send,
    /** Something was saved by a component that talks to the server itself. */
    touch(root: LifeRoot) { gate(root).version++; },
    also,
    /** Change what's in the cache without making it count as freshly loaded. */
    set<T>(key: LifeKey, change: (d: T) => T) {
      const was = client.getQueryState(key);
      if (was?.data === undefined) return;
      client.setQueryData<T>(key, (d) => (d === undefined ? d : change(d as T)), { updatedAt: was.dataUpdatedAt });
      if (was.isInvalidated) void client.invalidateQueries({ queryKey: key, exact: true, refetchType: "none" });
    },
    /** Fetch again behind the page. One already on its way is reused: `load` repeats it if it's out of date. */
    refreshSoon(root: LifeRoot, which: "active" | "all" = "active") {
      return client.invalidateQueries({ queryKey: [root], refetchType: which }, { cancelRefetch: false });
    },
  };
  return self;
}

// ---------- for the pages ----------

/** One answer from the server, by key. Never shows another key's data while loading. */
export function useLifeQuery<T>(key: () => LifeKey) {
  const { client, ready } = useLifeCache();
  const root = key()[0];
  const q = useQuery<T, LifeError>({
    queryKey: computed(key),
    enabled: ready,
    shallow: true,
    refetchInterval: root === "growth" || root === "closet" ? REFRESH_PHOTOS : false,
  }, client);
  return q;
}

/** A Life tab with one main load (Today, Habits, Growth, Workout, Closet). `onError` gets a message to show. */
export function useLifeTab<T>(root: LifeRoot, onError: (message: string) => void) {
  const cache = useLifeCache();
  const key: LifeKey = [root];
  const q = useLifeQuery<T>(() => key);
  // With something on screen, a refresh that couldn't connect isn't worth a red box: it tries again.
  watch(q.error, (e) => { if (e && e.status !== 401 && (e.status || q.data.value === undefined)) onError(e.message); });
  return {
    data: q.data as Readonly<Ref<T | undefined>>,
    /** Nothing to show yet. */
    loading: computed(() => q.data.value === undefined && !q.error.value),
    set: (change: (d: T) => T) => cache.set<T>(key, change),
    send: <R = unknown>(url: string, opts: SendOptions) => cache.send<R>(root, url, opts),
    touch: () => cache.touch(root),
    /** Load again after a change and wait for it. Resolves even if it fails; the page says so. */
    async refresh() {
      await cache.refreshSoon(root, "all");
      const e = cache.client.getQueryState(key)?.error as LifeError | null | undefined;
      if (e && !e.status) onError(e.message);
    },
    /** Another tab shows this too (a workout ticks a habit): bring its copy up to date. */
    alsoRefresh: (other: LifeRoot) => cache.also(other),
  };
}
