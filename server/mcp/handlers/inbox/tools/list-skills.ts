import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { SKILL_GROUPS } from "#shared/skills";
import { listSkills } from "../../../../utils/skills-db";

export default defineMcpTool({
  name: "list_skills",
  title: "Read the skill sheet",
  description: [
    "Saw's sheet of art styles, effects, textures and tools, each with a before and after he has looked at. Call it when he says \"use X from my skill sheet\",",
    "or before choosing a look or a tool for a video, model, map or photo. `how` says how to get the result.",
    "When several rows share a job, use the one with chosen = true. Without one, suggested = true is only Claude's own suggestion.",
    "With no filter it lists every row in short; give slug, q, group or job for the details.",
  ].join(" "),
  annotations: { readOnlyHint: true },
  inputSchema: {
    slug: z.string().max(80).optional().describe('The short name, e.g. "paper-cutout".'),
    q: z.string().max(80).optional().describe("Words to look for."),
    group: z.enum(SKILL_GROUPS).optional(),
    job: z.string().max(80).optional().describe('What it has to do, e.g. "Remove background".'),
  },
  handler: async ({ slug, q, group, job }) => {
    const rows = (await listSkills({ q, group, job })).filter((s) => !slug || s.slug === slug.toLowerCase());
    if (!slug && !q && !group && !job) {
      return { count: rows.length, skills: rows.map((s) => ({ slug: s.slug, group: s.group, job: s.job || undefined, does: s.does, status: s.status, chosen: s.chosen || undefined, suggested: s.suggested || undefined })) };
    }
    return {
      count: rows.length,
      skills: rows.map(({ id: _i, sort: _s, samples, ...s }) => ({ ...s, triedOn: samples.map((x) => ({ subject: x.subject, madeWith: x.made_with || undefined, note: x.note || undefined, moving: !!x.video || undefined })) })),
    };
  },
});
