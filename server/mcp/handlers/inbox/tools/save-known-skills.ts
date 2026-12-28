import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { saveKnownSkills } from "../../../../utils/goals-db";

export default defineMcpTool({
  name: "save_known_skills",
  title: "Set the skills he already has",
  description: "Replace the short list of skills Saw already has, shown on the Goals page. Read list_goals first and pass the whole list. This is not the skill sheet of art styles and tools (save_skill).",
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: { skills: z.array(z.string().min(1).max(40)).max(30) },
  handler: async (a) => saveKnownSkills(a.skills),
});
