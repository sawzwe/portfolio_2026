import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { SKILL_GROUPS, SKILL_STATUSES } from "#shared/skills";
import { saveSkill } from "../../../../utils/skills-db";

export default defineMcpTool({
  name: "save_skill",
  title: "Add or change a row in the skill sheet",
  description: [
    "Add a style, effect, texture or tool Saw wants to keep, or change the one with this slug. Fields left out stay as they were.",
    "Check list_skills first: a tool that does the same thing as another gets the same job, so he can compare them. Look up licence and cost at the source.",
    "Set suggested = true on the one you would use for a job and say why in note. Only he chooses, in the app. Add pictures with add_skill_result.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    slug: z.string().max(80).optional().describe("The short name. Leave out for a new row: it's made from the name."),
    name: z.string().min(1).max(80).optional(),
    group: z.enum(SKILL_GROUPS).optional().describe("Needed for a new row."),
    job: z.string().max(60).optional().describe('What it does, in the same words as the others that do it, e.g. "Remove background".'),
    does: z.string().max(300).optional().describe("What changes, in one plain sentence."),
    bestFor: z.string().max(200).optional(),
    how: z.string().max(2000).optional().describe("For Claude: how to get this result."),
    catch: z.string().max(400).optional().describe("The main limit."),
    link: z.string().max(300).optional(),
    license: z.string().max(100).optional(),
    cost: z.string().max(60).optional().describe('e.g. "Free" or "Paid, 39 USD".'),
    needs: z.string().max(120).optional().describe('What has to be installed, e.g. "Mac app".'),
    status: z.enum(SKILL_STATUSES).optional(),
    note: z.string().max(500).optional().describe("What was found when it was tried, or why it's suggested."),
    suggested: z.boolean().optional(),
  },
  handler: async (a) => saveSkill(a),
});
