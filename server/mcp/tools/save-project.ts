import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import type { Project } from "~/types/site";
import { dbGetProject, dbSaveProject } from "../../utils/portfolio-db";
import { toEmbed } from "~/utils/embed";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default defineMcpTool({
  name: "save_project",
  title: "Create or update project",
  description: [
    "Create a new project or update an existing one, matched by id.",
    "When updating, only the fields you pass change; everything else is kept.",
    "When creating, title is required and the other fields get sensible defaults.",
    "Images: upload them first (upload_image_from_url, or the admin panel) and pass the returned public URLs.",
    "Ask the user to confirm the final text before saving a new project.",
  ].join(" "),
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    id: z
      .string()
      .regex(SLUG, "lowercase letters, numbers and single hyphens only")
      .describe('URL slug, e.g. "performance-review". Becomes /projects/<id>.'),
    title: z.string().min(1).optional().describe("Project name shown on the card and page."),
    year: z.string().optional().describe('Year label, e.g. "2026".'),
    cats: z.array(z.string()).optional().describe('Category chips, e.g. ["Full-stack", "Product"].'),
    group: z
      .enum(["dev", "data", "seo"])
      .optional()
      .describe("Filter group on the projects page: dev, data or seo."),
    role: z.string().optional().describe('Your role, e.g. "Product Engineer".'),
    stack: z.string().optional().describe('Tech stack, separated by " · ".'),
    desc: z.string().optional().describe("One or two sentence summary of what it is and what you did."),
    problem: z.string().max(240).optional().describe("One sentence: the problem it solves. Shown above the features."),
    points: z
      .array(z.string())
      .optional()
      .describe('Features, one line each. Start with a short title and a colon to bold it, e.g. "Calibration: managers sign off across teams." Plain English, no hype.'),
    heroImage: z.string().url().nullable().optional().describe("Public URL of the main image, or null to remove it."),
    detailImages: z.array(z.string().url()).optional().describe("Public URLs of extra screenshots, in order (all are shown)."),
    videoUrl: z
      .string()
      .url()
      .nullable()
      .optional()
      .describe("YouTube (unlisted works), Vimeo or direct .mp4 link, played on the project page. null removes it."),
    links: z
      .array(z.object({ label: z.string().min(1).max(40), url: z.string().url() }))
      .max(6)
      .optional()
      .describe('Buttons on the project page, e.g. [{"label":"Live app","url":"https://..."},{"label":"Code","url":"https://github.com/..."}]. Replaces the list.'),
    sortOrder: z.number().int().optional().describe("Lower numbers show first."),
    tint: z.string().optional().describe('Card background colour behind the image, e.g. "#eef0ea".'),
    ph: z.string().optional().describe("Placeholder caption shown when there is no image."),
    w: z.number().int().min(200).max(600).optional().describe("Gallery card width in px (default 360)."),
    h: z.number().int().min(200).max(600).optional().describe("Gallery card height in px (default 320)."),
    off: z.number().int().min(-80).max(80).optional().describe("Vertical offset in px for the staggered gallery."),
  },
  handler: async (input) => {
    if (input.videoUrl && !toEmbed(input.videoUrl)) {
      throw createError({ statusCode: 400, message: "videoUrl must be a YouTube, Vimeo or direct .mp4/.webm/.mov link." });
    }
    const existing = await dbGetProject(input.id);
    if (!existing && !input.title) {
      throw createError({ statusCode: 400, message: "title is required when creating a new project." });
    }
    const defined = Object.fromEntries(
      Object.entries(input).filter(([, v]) => v !== undefined),
    ) as Partial<Project>;

    const base: Project = existing ?? {
      id: input.id,
      title: "",
      year: String(new Date().getFullYear()),
      cats: [],
      group: "dev",
      role: "",
      stack: "",
      tint: "#f0f0ec",
      ph: `${input.id} — cover`,
      w: 360,
      h: 320,
      off: 0,
      desc: "",
      problem: "",
      points: [],
      heroImage: null,
      detailImages: [],
      videoUrl: null,
      links: [],
      sortOrder: 0,
    };
    const saved = await dbSaveProject({ ...base, ...defined });
    return {
      action: existing ? "updated" : "created",
      url: `/projects/${saved.id}`,
      project: saved,
    };
  },
});
