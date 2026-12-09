import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import type { TimelineEntry } from "~/types/site";
import { dbGetTimeline, dbSaveTimeline } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "save_timeline_entry",
  title: "Create or update timeline entry",
  description:
    "Create a career timeline entry (omit id) or update one (pass its id; only the fields you pass change).",
  annotations: { destructiveHint: false },
  inputSchema: {
    id: z.string().uuid().optional().describe("Existing entry id. Omit to create a new entry."),
    year: z.string().optional().describe('Label on the plank, e.g. "2024", "now", "2020–24".'),
    title: z.string().optional().describe("Role or milestone."),
    org: z.string().optional().describe('Company, school or "Project".'),
    text: z.string().optional().describe("One-line detail."),
    dot: z.string().optional().describe('Dot colour, e.g. "#111".'),
    sortOrder: z.number().int().optional().describe("Chronological order, oldest = lowest."),
  },
  handler: async (input) => {
    let base: TimelineEntry = { year: "", title: "", org: "", text: "", dot: "#111", sortOrder: 0 };
    if (input.id) {
      const existing = await dbGetTimeline(input.id);
      if (!existing) throw createError({ statusCode: 404, message: `No timeline entry with id "${input.id}".` });
      base = existing;
    } else if (!input.title) {
      throw createError({ statusCode: 400, message: "title is required when creating an entry." });
    }
    const defined = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    return dbSaveTimeline({ ...base, ...defined } as TimelineEntry);
  },
});
