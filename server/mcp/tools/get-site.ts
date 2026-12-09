import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { dbGetSite } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "get_site",
  title: "Get site settings",
  description: "Read the site-wide profile: name, role, location, availability, education, intro, focus and links.",
  annotations: { readOnlyHint: true },
  handler: async () => (await dbGetSite()) ?? { message: "No site settings saved yet." },
});
