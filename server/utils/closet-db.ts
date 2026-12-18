// server/utils/closet-db.ts
// Private closet: clothes with tag size, price, return date and flat measurements.
// Tables closet_items and closet_photos are server-only (RLS on, no policies).
// Photos are in the private storage bucket "closet-photos"; the admin page gets
// signed links that expire after an hour.
import { randomUUID } from "node:crypto";
import { createError } from "h3";
import {
  CLOSET_CATEGORIES, CUTS, FITS, GARMENT_FIELDS, HAS_CUT, PHOTO_KINDS, STATUSES, diff, ease, verdict,
  type ClosetCategory, type Cut, type Fit, type ItemStatus, type PhotoKind,
} from "#shared/closet";
import { portfolioDb } from "./portfolio-db";
import { listLogs, summarize } from "./body-db";
import { today } from "./life-db";

export const CLOSET_BUCKET = "closet-photos";

export interface ClosetPhoto { id: string; item_id: string; kind: PhotoKind; path: string; width: number | null; height: number | null; created_at: string; url?: string }
export interface ClosetItem {
  id: string; name: string; category: ClosetCategory; brand: string; size_label: string; color: string;
  fit: Fit | null; cut: Cut | null; fold_to_fold: boolean; price: number | null; currency: string; bought_from: string; bought_on: string | null;
  return_by: string | null; status: ItemStatus; favorite: boolean; notes: string;
  measurements: Record<string, number>; created_at: string; updated_at: string;
  photos?: ClosetPhoto[];
}
export type ItemInput = Partial<Omit<ClosetItem, "id" | "created_at" | "updated_at" | "photos">> & { id?: string };

function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}
function bad(message: string): never {
  throw createError({ statusCode: 400, message });
}
function toItem(r: Record<string, unknown>): ClosetItem {
  return {
    ...(r as unknown as ClosetItem),
    price: r.price === null || r.price === undefined ? null : Number(r.price),
    measurements: Object.fromEntries(Object.entries((r.measurements as Record<string, unknown>) ?? {}).map(([k, v]) => [k, Number(v)])),
  };
}

/** Keep only the measurements this category has, inside their ranges. */
function cleanMeasurements(category: ClosetCategory, m: Record<string, unknown>) {
  const fields = GARMENT_FIELDS[category];
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(m ?? {})) {
    if (raw === null || raw === "" || raw === undefined) continue;
    const f = fields.find((x) => x.key === k);
    if (!f) bad(`${category} has no "${k}" measurement. It has: ${fields.map((x) => x.key).join(", ") || "none"}.`);
    const v = Number(raw);
    if (!(v >= f.min && v <= f.max)) bad(`${f.label} must be between ${f.min} and ${f.max} cm.`);
    out[k] = Math.round(v * 10) / 10;
  }
  return out;
}

// ------------------------------ items ------------------------------

export async function listItems(opts: { signed?: boolean; category?: string; q?: string; status?: string } = {}) {
  const db = portfolioDb();
  let q = db.from("closet_items").select("*").order("favorite", { ascending: false }).order("updated_at", { ascending: false });
  if (opts.category) q = q.eq("category", opts.category);
  if (opts.status) q = q.eq("status", opts.status);
  const { data, error } = await q;
  if (error) fail("Could not read closet", error);
  let items = (data ?? []).map(toItem);
  if (opts.q) {
    const words = opts.q.toLowerCase().split(/\s+/).filter(Boolean);
    items = items.filter((i) => {
      const hay = [i.name, i.brand, i.color, i.category, i.size_label, i.notes, i.bought_from, i.cut ?? ""].join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }
  if (!items.length) return items;
  const { data: ph, error: e2 } = await db.from("closet_photos").select("*").order("created_at", { ascending: true });
  if (e2) fail("Could not read closet photos", e2);
  const photos = (ph ?? []) as ClosetPhoto[];
  if (opts.signed && photos.length) {
    const { data: signed, error: e3 } = await db.storage.from(CLOSET_BUCKET).createSignedUrls(photos.map((p) => p.path), 3600);
    if (e3) fail("Could not sign photo links", e3);
    const byPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
    for (const p of photos) p.url = byPath.get(p.path) ?? undefined;
  }
  const order = (k: PhotoKind) => PHOTO_KINDS.indexOf(k);
  for (const i of items) i.photos = photos.filter((p) => p.item_id === i.id).sort((a, b) => order(a.kind) - order(b.kind));
  return items;
}

export async function getItem(id: string) {
  const { data, error } = await portfolioDb().from("closet_items").select("*").eq("id", id).maybeSingle();
  if (error) fail("Could not read item", error);
  if (!data) throw createError({ statusCode: 404, message: "Item not found." });
  return toItem(data);
}

/** Create an item (no id) or change one (id). Fields left out stay as they were. */
export async function saveItem(input: ItemInput) {
  const cur = input.id ? await getItem(input.id) : null;
  const category = (input.category ?? cur?.category) as ClosetCategory | undefined;
  if (!category || !(CLOSET_CATEGORIES as readonly string[]).includes(category)) bad(`Category must be one of: ${CLOSET_CATEGORIES.join(", ")}.`);
  const name = (input.name ?? cur?.name ?? "").trim();
  if (!name) bad("Give it a name, like \"Black linen shirt\".");
  if (input.fit && !(FITS as readonly string[]).includes(input.fit)) bad(`Fit must be one of: ${FITS.join(", ")}.`);
  if (input.cut && !(CUTS as readonly string[]).includes(input.cut)) bad(`Cut must be one of: ${CUTS.join(", ")}.`);
  if (input.cut && !HAS_CUT.includes(category)) bad(`Only ${HAS_CUT.join(", ").toLowerCase()} have a cut.`);
  if (input.status && !(STATUSES as readonly string[]).includes(input.status)) bad(`Status must be one of: ${STATUSES.join(", ")}.`);
  for (const k of ["bought_on", "return_by"] as const) {
    const v = input[k];
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) bad(`${k} must be YYYY-MM-DD.`);
  }
  if (input.bought_on && input.bought_on > today()) bad("The bought date can't be in the future.");
  if (input.price != null && !(input.price >= 0)) bad("Price can't be negative.");

  // Changing category drops measurements the new category doesn't have.
  let measurements = cur?.measurements ?? {};
  if (input.measurements !== undefined) measurements = cleanMeasurements(category, input.measurements);
  else if (cur && category !== cur.category) {
    const keys = new Set(GARMENT_FIELDS[category].map((f) => f.key));
    measurements = Object.fromEntries(Object.entries(measurements).filter(([k]) => keys.has(k)));
  }

  const row: Record<string, unknown> = { name, category, measurements, updated_at: new Date().toISOString() };
  const text = ["brand", "size_label", "color", "bought_from", "notes"] as const;
  for (const k of text) if (input[k] !== undefined) row[k] = String(input[k] ?? "").trim();
  for (const k of ["fit", "cut", "fold_to_fold", "price", "bought_on", "return_by", "status", "favorite", "currency"] as const) {
    if (input[k] !== undefined) row[k] = input[k] === "" ? null : input[k];
  }
  if (row.currency) row.currency = String(row.currency).toUpperCase();
  // A cut only makes sense for legs: moving a piece to another category drops it.
  if (!HAS_CUT.includes(category) && (cur?.cut || row.cut)) row.cut = null;

  const db = portfolioDb();
  const res = cur
    ? await db.from("closet_items").update(row).eq("id", cur.id).select("*").single()
    : await db.from("closet_items").insert(row).select("*").single();
  if (res.error) fail("Could not save item", res.error);
  return toItem(res.data);
}

export async function deleteItem(id: string) {
  const db = portfolioDb();
  await getItem(id);
  const { data: ph, error } = await db.from("closet_photos").select("path").eq("item_id", id);
  if (error) fail("Could not read photos", error);
  if (ph?.length) {
    const { error: e2 } = await db.storage.from(CLOSET_BUCKET).remove(ph.map((p) => p.path));
    if (e2) fail("Could not delete photo files", e2);
  }
  const { error: e3 } = await db.from("closet_items").delete().eq("id", id);
  if (e3) fail("Could not delete item", e3);
  return { deleted: id };
}

// ------------------------------ photos ------------------------------

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" };

export async function addClosetPhoto(input: { itemId: string; kind?: PhotoKind; bytes: Buffer; contentType: string; width?: number; height?: number }) {
  const ext = TYPES[input.contentType];
  if (!ext) throw createError({ statusCode: 415, message: "Photos must be JPEG, WebP or PNG." });
  if (!input.bytes.length) bad("Empty photo.");
  if (input.bytes.length > 5 * 1024 * 1024) throw createError({ statusCode: 413, message: "Photo is over 5 MB." });
  await getItem(input.itemId);
  const db = portfolioDb();
  const path = `${input.itemId}/${randomUUID()}.${ext}`;
  const { error: up } = await db.storage.from(CLOSET_BUCKET).upload(path, input.bytes, { contentType: input.contentType, upsert: false });
  if (up) fail("Could not upload photo", up);
  const { data, error } = await db
    .from("closet_photos")
    .insert({ item_id: input.itemId, kind: input.kind ?? "front", path, width: input.width ?? null, height: input.height ?? null })
    .select("*")
    .single();
  if (error) {
    await db.storage.from(CLOSET_BUCKET).remove([path]);
    fail("Could not save photo", error);
  }
  return data as ClosetPhoto;
}

export async function updateClosetPhoto(id: string, kind: PhotoKind) {
  const { data, error } = await portfolioDb().from("closet_photos").update({ kind }).eq("id", id).select("*").maybeSingle();
  if (error) fail("Could not update photo", error);
  if (!data) throw createError({ statusCode: 404, message: "Photo not found." });
  return data as ClosetPhoto;
}

export async function deleteClosetPhoto(id: string) {
  const db = portfolioDb();
  const { data, error } = await db.from("closet_photos").select("path").eq("id", id).maybeSingle();
  if (error) fail("Could not read photo", error);
  if (!data) throw createError({ statusCode: 404, message: "Photo not found." });
  const { error: e2 } = await db.storage.from(CLOSET_BUCKET).remove([data.path]);
  if (e2) fail("Could not delete photo file", e2);
  const { error: e3 } = await db.from("closet_photos").delete().eq("id", id);
  if (e3) fail("Could not delete photo", e3);
  return { deleted: id };
}

// ------------------------------ comparing ------------------------------

/** Latest value of every body measurement (Growth), for comparing with clothes. */
export async function latestBody() {
  const s = summarize(await listLogs());
  return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v!.latest])) as Record<string, number>;
}

/**
 * Compare a size-chart (or a new piece) with the favorite pieces in the same category,
 * and with the body. Differences are new minus favorite, in cm.
 */
export async function compareSize(category: ClosetCategory, measurements: Record<string, number>) {
  const fields = GARMENT_FIELDS[category];
  const m = cleanMeasurements(category, measurements);
  const [items, body] = await Promise.all([listItems({ category, status: "have" }), latestBody()]);
  const refs = items.filter((i) => i.favorite);
  return {
    category,
    measurements: m,
    vsFavorites: (refs.length ? refs : items).slice(0, 5).map((i) => ({
      id: i.id, name: i.name, size: i.size_label, favorite: i.favorite, diffs: diff(fields, i.measurements, m),
    })),
    vsBody: fields
      .filter((f) => f.body && m[f.key] != null && body[f.body] != null)
      .map((f) => {
        const room = ease(f, m[f.key], body[f.body!]);
        return { key: f.key, label: f.label, garment: m[f.key]!, body: body[f.body!]!, room, ...(verdict(category, f.key, room) ?? {}) };
      }),
    note: "Differences within 2 cm count as about the same (hand measuring is good to ±1–2 cm). verdict: tight/fine/loose against the room this category needs (why).",
  };
}
