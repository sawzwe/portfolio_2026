import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import type { SiteData } from "~/types/site";
import { dbGetSite, dbSaveSite } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "update_site",
  title: "Update site settings",
  description: "Update the site-wide profile. Only the fields you pass change.",
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    name: z.string().optional(),
    role: z.string().optional().describe("Headline role, e.g. \"Product Engineer\"."),
    location: z.string().optional(),
    availability: z.string().optional(),
    education: z.string().optional(),
    intro: z.string().optional().describe("Intro paragraph on the home page."),
    focus: z.string().optional(),
    email: z.string().optional(),
    linkedin: z.string().optional(),
    cv: z.string().optional().describe("CV link."),
  },
  handler: async ({ email, linkedin, cv, ...rest }) => {
    const current: SiteData = (await dbGetSite()) ?? {
      name: "", role: "", location: "", availability: "", education: "", intro: "", focus: "",
      socials: { email: "", linkedin: "", cv: "" },
    };
    const defined = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    return dbSaveSite({
      ...current,
      ...defined,
      socials: {
        email: email ?? current.socials.email,
        linkedin: linkedin ?? current.socials.linkedin,
        cv: cv ?? current.socials.cv,
      },
    });
  },
});
