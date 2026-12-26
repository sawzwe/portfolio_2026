// shared/skills.ts — the skill sheet: every look, effect and tool Saw has found, with a before and after of each.
// Two tools with the same `job` do the same thing; he picks one of them (`chosen`), Claude can say which it would take (`suggested`).

export const SKILL_GROUPS = [
  "Art styles", "Effects", "Textures and light", "Terrain and maps", "3D models and worlds", "Animation and video",
  "Video editing", "Photo", "Voice and sound", "Story", "Design and UI", "Other",
] as const;
export type SkillGroup = (typeof SKILL_GROUPS)[number];
export const SKILL_STATUSES = ["tested", "not_tested", "dropped"] as const;
export type SkillStatus = (typeof SKILL_STATUSES)[number];
export const STATUS_LABEL: Record<SkillStatus, string> = { tested: "Tested", not_tested: "Not tested", dropped: "Dropped" };
/** What a result file may be, and what it's saved as. */
export const MEDIA_TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "video/mp4": "mp4" };
export const MEDIA_MAX = 4_000_000; // a request to Vercel can't be bigger than 4.5 MB

/** One before and after. `video` is a short loop of the after; its `after` picture shows until it plays. */
export interface SkillSample { id: string; skill_id: string; subject: string; before: string | null; after: string | null; video: string | null; made_with: string; note: string; sort: number }
export interface Skill {
  id: string; slug: string; name: string; group: SkillGroup; job: string;
  does: string; best_for: string; how: string; catch: string; link: string; license: string; cost: string; needs: string;
  status: SkillStatus; note: string; suggested: boolean; chosen: boolean; sort: number; samples: SkillSample[];
}

/** "Paper cutout!" → "paper-cutout", the short name he uses in a chat. */
export const slugify = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
/** What he pastes in any chat. */
export const askFor = (s: Pick<Skill, "slug">) => `Use "${s.slug}" from my skill sheet.`;

export interface SkillBlock { job: string; rivals: boolean; skills: Skill[] }
/** The rows of a group, in order, with the tools that do the same job kept together (his pick first, then Claude's, then the tested ones). */
export function blocks(skills: Skill[], all: Skill[] = skills): SkillBlock[] {
  const out: SkillBlock[] = [];
  for (const s of [...skills].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))) {
    const same = s.job ? out.find((b) => b.job === s.job) : undefined;
    if (same) same.skills.push(s);
    else out.push({ job: s.job, rivals: !!s.job && all.filter((x) => x.job === s.job && x.status !== "dropped").length > 1, skills: [s] });
  }
  const rank = (s: Skill) => (s.chosen ? 0 : s.suggested ? 1 : s.status === "tested" ? 2 : s.status === "not_tested" ? 3 : 4);
  for (const b of out) b.skills.sort((x, y) => rank(x) - rank(y));
  return out;
}
export function matches(s: Skill, q: string) {
  const hay = [s.slug, s.name, s.group, s.job, s.does, s.best_for, s.needs, s.cost, s.note].join(" ").toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}
