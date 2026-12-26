// server/utils/skills-db.ts
// The skill sheet. Tables skills and skill_samples are server-only (RLS on, no policies). The first pictures are files in
// public/skills; what he or Claude adds later goes to the private bucket "skill-media" and is read through
// /api/admin/skills/media/<file>, so a link never runs out.
import { randomUUID } from "node:crypto";
import { createError } from "h3";
import {
  MEDIA_MAX, MEDIA_TYPES, SKILL_GROUPS, SKILL_STATUSES, matches, slugify,
  type Skill, type SkillGroup, type SkillSample, type SkillStatus,
} from "#shared/skills";
import { portfolioDb } from "./portfolio-db";

export const SKILL_BUCKET = "skill-media";
const MEDIA_PATH = /^[0-9a-f-]{36}\.(webp|jpg|png|mp4)$/;

function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}
function bad(message: string): never {
  throw createError({ statusCode: 400, message });
}
let filled = false;
const link = (p: string | null) => (!p ? null : p.startsWith("/") ? p : `/api/admin/skills/media/${p}`);

type Row = Omit<Skill, "group" | "samples"> & { grp: SkillGroup; created_at: string; updated_at: string };
function toSkill({ grp, created_at: _c, updated_at: _u, ...r }: Row, samples: SkillSample[]): Skill {
  return { ...r, group: grp, samples };
}

/** The first rows, put in once when the sheet is empty. Two at the same time is fine: a row that's there already is skipped. */
async function fill() {
  const { default: rows } = await import("../data/skill-rows.json");
  const db = portfolioDb();
  const { data, error } = await db.from("skills").upsert(rows.map(({ samples: _, ...r }) => r), { onConflict: "slug", ignoreDuplicates: true }).select("id, slug");
  if (error) fail("Could not fill the skill sheet", error);
  const idOf = new Map((data ?? []).map((r) => [r.slug as string, r.id as string]));
  const samples = rows.flatMap((r) => (idOf.has(r.slug) ? r.samples.map((s, sort) => ({ ...s, skill_id: idOf.get(r.slug)!, sort })) : []));
  const { error: e2 } = samples.length ? await db.from("skill_samples").insert(samples) : { error: null };
  if (e2) {
    await db.from("skills").delete().in("id", [...idOf.values()]); // all or nothing, so the next visit can try again
    fail("Could not add the first pictures", e2);
  }
}

export async function listSkills(opts: { q?: string; group?: string; job?: string } = {}): Promise<Skill[]> {
  const db = portfolioDb();
  const [a, b] = await Promise.all([
    db.from("skills").select("*").order("sort", { ascending: true }),
    db.from("skill_samples").select("*").order("sort", { ascending: true }),
  ]);
  if (a.error) fail("Could not read the skill sheet", a.error);
  if (b.error) fail("Could not read the pictures", b.error);
  if (!a.data?.length && !filled) {
    filled = true; // never a second try from here, so this can't go round
    await fill().catch((e) => { filled = false; throw e; });
    return listSkills(opts);
  }
  const bySkill = new Map<string, SkillSample[]>();
  for (const { created_at: _, ...s } of (b.data ?? []) as (SkillSample & { created_at: string })[]) {
    const list = bySkill.get(s.skill_id) ?? [];
    list.push({ ...s, before: link(s.before), after: link(s.after), video: link(s.video) });
    bySkill.set(s.skill_id, list);
  }
  let out = ((a.data ?? []) as Row[]).map((r) => toSkill(r, bySkill.get(r.id) ?? []));
  if (opts.group) out = out.filter((s) => s.group.toLowerCase() === opts.group!.toLowerCase());
  if (opts.job) out = out.filter((s) => s.job.toLowerCase() === opts.job!.toLowerCase());
  if (opts.q) out = out.filter((s) => matches(s, opts.q!));
  return out;
}

async function rowOf(where: { id?: string; slug?: string }): Promise<Row | null> {
  const q = portfolioDb().from("skills").select("*");
  const { data, error } = await (where.id ? q.eq("id", where.id) : q.eq("slug", where.slug!)).maybeSingle();
  if (error) fail("Could not read the skill", error);
  return data as Row | null;
}

/** Make this the one he uses for its job, or take that back. */
export async function chooseSkill(id: string, chosen: boolean) {
  const row = await rowOf({ id });
  if (!row) throw createError({ statusCode: 404, message: "That row isn't in the sheet any more." });
  if (chosen && !row.job) bad("This one has no other tool to choose between.");
  if (chosen && row.status === "dropped") bad("This one is marked as dropped.");
  const db = portfolioDb();
  const now = new Date().toISOString();
  if (chosen) {
    // One per job, and the database holds to that, so the old choice goes first.
    const { error } = await db.from("skills").update({ chosen: false, updated_at: now }).eq("job", row.job).eq("chosen", true);
    if (error) fail("Could not save your choice", error);
  }
  const { error } = await db.from("skills").update({ chosen, updated_at: now }).eq("id", id);
  if (error) fail("Could not save your choice", error);
  return { id, job: row.job, chosen };
}

export interface SkillInput {
  slug?: string; name?: string; group?: string; job?: string; does?: string; bestFor?: string; how?: string; catch?: string;
  link?: string; license?: string; cost?: string; needs?: string; status?: SkillStatus; note?: string; suggested?: boolean;
}
/** Add a row, or change the one with this slug. Fields left out stay as they were. */
export async function saveSkill(input: SkillInput) {
  const slug = slugify(input.slug || input.name || "");
  if (!slug) bad("It needs a name.");
  const cur = await rowOf({ slug });
  if (!cur && !input.name) bad(`There is no "${slug}" in the sheet. Give a name and a group to add it.`);
  const group = SKILL_GROUPS.find((g) => g.toLowerCase() === (input.group ?? cur?.grp ?? "").toLowerCase());
  if (!group) bad(`The group must be one of: ${SKILL_GROUPS.join(", ")}.`);
  if (input.status && !SKILL_STATUSES.includes(input.status)) bad(`Status must be one of: ${SKILL_STATUSES.join(", ")}.`);
  if (input.link && !/^https?:\/\//.test(input.link)) bad("The link must start with https://.");
  const fields: Record<string, unknown> = { grp: group };
  const copy = { name: input.name, job: input.job, does: input.does, best_for: input.bestFor, how: input.how, catch: input.catch, link: input.link,
    license: input.license, cost: input.cost, needs: input.needs, status: input.status, note: input.note, suggested: input.suggested };
  for (const [k, v] of Object.entries(copy)) if (v !== undefined) fields[k] = typeof v === "string" ? v.trim() : v;
  // His choice was made for the old job, and a dropped tool can't be the one he uses.
  if (cur?.chosen && ((input.job !== undefined && input.job.trim() !== cur.job) || input.status === "dropped")) fields.chosen = false;
  const db = portfolioDb();
  const { data, error } = cur
    ? await db.from("skills").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", cur.id).select("*").single()
    : await db.from("skills").insert({ status: "not_tested", ...fields, slug }).select("*").single();
  if (error) fail("Could not save the row", error);
  const saved = data as Row;
  // Claude backs one tool per job.
  if (input.suggested && saved.job) {
    const { error: e2 } = await db.from("skills").update({ suggested: false }).eq("job", saved.job).eq("suggested", true).neq("id", saved.id);
    if (e2) fail("Could not move the suggestion", e2);
  }
  return { created: !cur, id: saved.id, slug: saved.slug, name: saved.name, group: saved.grp, job: saved.job };
}

// ------------------------------ pictures ------------------------------

/** The file's own first bytes decide what it is, not what it's called. */
function sniff(b: Buffer): string | null {
  if (b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return "image/png";
  if (b.length > 12 && b.toString("latin1", 4, 8) === "ftyp") return "video/mp4";
  return null;
}
async function upload(bytes: Buffer): Promise<{ path: string; type: string }> {
  if (bytes.length > MEDIA_MAX) bad("That file is over 4 MB. Make it smaller first.");
  const type = sniff(bytes);
  if (!type) bad("Use a WebP, JPG or PNG picture, or an MP4 video.");
  const path = `${randomUUID()}.${MEDIA_TYPES[type]}`;
  const { error } = await portfolioDb().storage.from(SKILL_BUCKET).upload(path, bytes, { contentType: type });
  if (error) fail("Could not save the file", error);
  return { path, type };
}
const drop = (paths: (string | null | undefined)[]) => {
  const own = paths.filter((p): p is string => !!p && MEDIA_PATH.test(p));
  return own.length ? portfolioDb().storage.from(SKILL_BUCKET).remove(own) : null;
};

export interface SampleInput { subject: string; madeWith?: string; note?: string; before?: Buffer; after?: Buffer; video?: Buffer }
/** Add a before and after to a row, or change the one it already has for this subject. */
export async function addSample(where: { id?: string; slug?: string }, s: SampleInput) {
  const row = await rowOf(where);
  if (!row) throw createError({ statusCode: 404, message: `There is no "${where.slug ?? where.id}" in the sheet.` });
  const subject = s.subject.trim().slice(0, 60);
  if (!subject) bad("Say what it was tried on, like \"Overlord map\".");
  const db = portfolioDb();
  const { data, error } = await db.from("skill_samples").select("*").eq("skill_id", row.id);
  if (error) fail("Could not read the pictures", error);
  const all = (data ?? []) as SkillSample[];
  const cur = all.find((x) => x.subject.toLowerCase() === subject.toLowerCase());
  if (!s.before && !s.after && !s.video && !cur) bad("Add at least the after picture.");
  const fields: Partial<SkillSample> = {};
  const sent: string[] = [];
  try {
    for (const k of ["before", "after", "video"] as const) {
      const bytes = s[k];
      if (!bytes) continue;
      const up = await upload(bytes);
      sent.push(up.path);
      const isVideo = up.type === "video/mp4";
      if (k === "before" && isVideo) bad("The before has to be a picture.");
      if (k === "video" && !isVideo) bad("The loop has to be an MP4.");
      fields[k === "after" && isVideo ? "video" : k] = up.path;
    }
    if (!cur && !fields.after && !fields.video) bad("Add at least the after picture.");
    if (s.madeWith !== undefined) fields.made_with = s.madeWith.trim().slice(0, 200);
    if (s.note !== undefined) fields.note = s.note.trim().slice(0, 500);
    const { error: e2 } = cur
      ? await db.from("skill_samples").update(fields).eq("id", cur.id)
      : await db.from("skill_samples").insert({ ...fields, skill_id: row.id, subject, sort: Math.max(-1, ...all.map((x) => x.sort)) + 1 });
    if (e2) fail("Could not save the pictures", e2);
  } catch (e) {
    await drop(sent);
    throw e;
  }
  if (cur) await drop((["before", "after", "video"] as const).filter((k) => fields[k]).map((k) => cur[k]));
  if (row.status === "not_tested") await db.from("skills").update({ status: "tested", updated_at: new Date().toISOString() }).eq("id", row.id);
  return { slug: row.slug, subject, replaced: !!cur };
}

export async function deleteSample(id: string) {
  const { data, error } = await portfolioDb().from("skill_samples").delete().eq("id", id).select("*").maybeSingle();
  if (error) fail("Could not delete the pictures", error);
  if (data) await drop([data.before, data.after, data.video]);
  return { ok: true };
}

/** A link to one file in the bucket, good for an hour. */
export async function mediaLink(path: string) {
  if (!MEDIA_PATH.test(path)) throw createError({ statusCode: 404, message: "Not found" });
  const { data, error } = await portfolioDb().storage.from(SKILL_BUCKET).createSignedUrl(path, 3600);
  if (error || !data) throw createError({ statusCode: 404, message: "Not found" });
  return data.signedUrl;
}
