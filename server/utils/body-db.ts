// server/utils/body-db.ts
// Private "Growth" log: weight, body measurements and progress photos.
// Tables body_settings, body_logs, body_photos are server-only (RLS on, no policies).
// Photos are in the private storage bucket "body-photos"; the admin page gets
// signed links that expire after an hour.
import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { portfolioDb } from "./portfolio-db";
import { today } from "./life-db";

export const PHOTO_BUCKET = "body-photos";
export const POSES = ["front", "side", "back", "other"] as const;
export type Pose = (typeof POSES)[number];

/** Every number we track, with its unit and allowed range (matches the DB checks). */
export const METRICS = {
  weight_kg: { label: "Weight", unit: "kg", min: 20, max: 400 },
  body_fat_pct: { label: "Body fat", unit: "%", min: 2, max: 70 },
  waist_cm: { label: "Waist", unit: "cm", min: 20, max: 250 },
  chest_cm: { label: "Chest", unit: "cm", min: 20, max: 250 },
  hips_cm: { label: "Hips", unit: "cm", min: 20, max: 250 },
  arm_cm: { label: "Arm", unit: "cm", min: 10, max: 100 },
  thigh_cm: { label: "Thigh", unit: "cm", min: 10, max: 150 },
  neck_cm: { label: "Neck", unit: "cm", min: 10, max: 100 },
  shoulder_cm: { label: "Shoulder", unit: "cm", min: 20, max: 80 },
  sleeve_cm: { label: "Sleeve", unit: "cm", min: 30, max: 100 },
  forearm_cm: { label: "Forearm", unit: "cm", min: 10, max: 60 },
  wrist_cm: { label: "Wrist", unit: "cm", min: 8, max: 40 },
  inseam_cm: { label: "Inseam", unit: "cm", min: 40, max: 120 },
  outseam_cm: { label: "Outseam", unit: "cm", min: 60, max: 140 },
} as const;
export type Metric = keyof typeof METRICS;
export const METRIC_KEYS = Object.keys(METRICS) as Metric[];

export type BodyLog = { day: string; note: string } & Partial<Record<Metric, number | null>>;
export interface BodyPhoto { id: string; day: string; pose: Pose; path: string; width: number | null; height: number | null; created_at: string; url?: string }

function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
function toLog(r: Record<string, unknown>): BodyLog {
  const out: BodyLog = { day: String(r.day), note: String(r.note ?? "") };
  for (const k of METRIC_KEYS) out[k] = num(r[k]);
  return out;
}

/** BMI from kg and cm, with the WHO adult category. */
export function bmi(weightKg?: number | null, heightCm?: number | null) {
  if (!weightKg || !heightCm) return null;
  const v = Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
  const category = v < 18.5 ? "Underweight" : v < 25 ? "Healthy range" : v < 30 ? "Overweight" : "Obese";
  return { value: v, category };
}

// ------------------------------ settings ------------------------------

export async function getHeight(): Promise<number | null> {
  const { data, error } = await portfolioDb().from("body_settings").select("height_cm").eq("id", 1).maybeSingle();
  if (error) fail("Could not read height", error);
  return num(data?.height_cm);
}

export async function setHeight(cm: number) {
  const { error } = await portfolioDb()
    .from("body_settings")
    .upsert({ id: 1, height_cm: Math.round(cm * 10) / 10, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) fail("Could not save height", error);
  return { heightCm: cm };
}

// ------------------------------ logs ------------------------------

export async function listLogs(range: { from?: string; to?: string } = {}) {
  let q = portfolioDb().from("body_logs").select("*").order("day", { ascending: true });
  if (range.from) q = q.gte("day", range.from);
  if (range.to) q = q.lte("day", range.to);
  const { data, error } = await q;
  if (error) fail("Could not read body log", error);
  return (data ?? []).map(toLog);
}

/**
 * Save numbers for one day. Fields you leave out stay as they were; pass null to clear one.
 * A day with nothing left in it is removed.
 */
export async function saveLog(day: string, patch: Partial<Record<Metric, number | null>> & { note?: string }) {
  if (day > today()) throw createError({ statusCode: 400, message: "Can't log a day in the future." });
  const db = portfolioDb();
  const { data: cur, error: e1 } = await db.from("body_logs").select("*").eq("day", day).maybeSingle();
  if (e1) fail("Could not read body log", e1);
  const row: Record<string, unknown> = { ...(cur ?? {}), day, updated_at: new Date().toISOString() };
  for (const k of METRIC_KEYS) {
    const v = patch[k];
    if (v === undefined) continue;
    if (v !== null) {
      const m = METRICS[k];
      if (!(v >= m.min && v <= m.max)) throw createError({ statusCode: 400, message: `${m.label} must be between ${m.min} and ${m.max} ${m.unit}.` });
    }
    row[k] = v === null ? null : Math.round(v * 100) / 100;
  }
  if (patch.note !== undefined) row.note = patch.note.trim();
  const empty = METRIC_KEYS.every((k) => row[k] === null || row[k] === undefined) && !row.note;
  if (empty) {
    const { error } = await db.from("body_logs").delete().eq("day", day);
    if (error) fail("Could not clear body log", error);
    return { day, removed: true };
  }
  const { data, error } = await db.from("body_logs").upsert(row, { onConflict: "day" }).select("*").single();
  if (error) fail("Could not save body log", error);
  return toLog(data);
}

export async function deleteLog(day: string) {
  const { error } = await portfolioDb().from("body_logs").delete().eq("day", day);
  if (error) fail("Could not delete body log", error);
  return { deleted: day };
}

/** Latest value of each metric, the first one, and the change between them. */
export function summarize(logs: BodyLog[]) {
  const out: Partial<Record<Metric, { latest: number; latestDay: string; first: number; firstDay: string; change: number }>> = {};
  for (const k of METRIC_KEYS) {
    const pts = logs.filter((l) => l[k] !== null && l[k] !== undefined);
    if (!pts.length) continue;
    const a = pts[0]!, b = pts[pts.length - 1]!;
    out[k] = { latest: b[k]!, latestDay: b.day, first: a[k]!, firstDay: a.day, change: Math.round((b[k]! - a[k]!) * 100) / 100 };
  }
  return out;
}

// ------------------------------ photos ------------------------------

export async function listPhotos(opts: { signed?: boolean } = {}) {
  const db = portfolioDb();
  const { data, error } = await db.from("body_photos").select("*").order("day", { ascending: false }).order("created_at", { ascending: false });
  if (error) fail("Could not list photos", error);
  const photos = (data ?? []) as BodyPhoto[];
  if (opts.signed && photos.length) {
    const { data: signed, error: e2 } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(photos.map((p) => p.path), 3600);
    if (e2) fail("Could not sign photo links", e2);
    const byPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
    for (const p of photos) p.url = byPath.get(p.path) ?? undefined;
  }
  return photos;
}

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" };

export async function addPhoto(input: { day?: string; pose?: Pose; bytes: Buffer; contentType: string; width?: number; height?: number }) {
  const ext = TYPES[input.contentType];
  if (!ext) throw createError({ statusCode: 415, message: "Photos must be JPEG, WebP or PNG." });
  if (!input.bytes.length) throw createError({ statusCode: 400, message: "Empty photo." });
  if (input.bytes.length > 5 * 1024 * 1024) throw createError({ statusCode: 413, message: "Photo is over 5 MB." });
  const day = input.day || today();
  if (day > today()) throw createError({ statusCode: 400, message: "Can't add a photo for a future day." });
  const db = portfolioDb();
  const path = `${day}/${randomUUID()}.${ext}`;
  const { error: up } = await db.storage.from(PHOTO_BUCKET).upload(path, input.bytes, { contentType: input.contentType, upsert: false });
  if (up) fail("Could not upload photo", up);
  const { data, error } = await db
    .from("body_photos")
    .insert({ day, pose: input.pose ?? "front", path, width: input.width ?? null, height: input.height ?? null })
    .select("*")
    .single();
  if (error) {
    await db.storage.from(PHOTO_BUCKET).remove([path]);
    fail("Could not save photo", error);
  }
  return data as BodyPhoto;
}

export async function updatePhoto(id: string, patch: { day?: string; pose?: Pose }) {
  const { data, error } = await portfolioDb().from("body_photos").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) fail("Could not update photo", error);
  if (!data) throw createError({ statusCode: 404, message: "Photo not found." });
  return data as BodyPhoto;
}

export async function deletePhoto(id: string) {
  const db = portfolioDb();
  const { data, error } = await db.from("body_photos").select("path").eq("id", id).maybeSingle();
  if (error) fail("Could not read photo", error);
  if (!data) throw createError({ statusCode: 404, message: "Photo not found." });
  const { error: e2 } = await db.storage.from(PHOTO_BUCKET).remove([data.path]);
  if (e2) fail("Could not delete photo file", e2);
  const { error: e3 } = await db.from("body_photos").delete().eq("id", id);
  if (e3) fail("Could not delete photo", e3);
  return { deleted: id };
}
