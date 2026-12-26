import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { addSample } from "../../../../utils/skills-db";

// Files come as text (base64), one call each: an argument read from a file can hold 64 KB.
const FILE = z.string().max(90_000).optional();
const decode = (s?: string) => (s ? Buffer.from(s.replace(/^data:[^,]*,/, ""), "base64") : undefined);

export default defineMcpTool({
  name: "add_skill_result",
  title: "Add a before and after to the skill sheet",
  description: [
    "Save a real result for a row after trying it, so Saw can see it. One result per subject; the same subject again replaces its files.",
    "Send one file per call as base64 in content, 45 KB at most: a WebP or JPG about 960x600, or a short silent MP4 loop. Send after first, then before, then video.",
    "Before and after must show the same thing from the same angle, with only this skill changed. This marks the row as tested.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    slug: z.string().max(80),
    subject: z.string().min(1).max(60).describe('What it was tried on, e.g. "Overlord map".'),
    part: z.enum(["before", "after", "video"]),
    content: FILE.describe("The file as base64."),
    madeWith: z.string().max(200).optional().describe('e.g. "three.js, own shader".'),
    note: z.string().max(500).optional(),
  },
  handler: async ({ slug, subject, part, content, madeWith, note }) => addSample({ slug: slug.toLowerCase() }, { subject, madeWith, note, [part]: decode(content) }),
});
