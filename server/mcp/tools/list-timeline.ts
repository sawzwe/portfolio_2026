import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { dbListTimeline } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "list_timeline",
  title: "List career timeline",
  description:
    "List the career timeline entries (About page and the sawmill hero), oldest first by sortOrder.",
  annotations: { readOnlyHint: true },
  handler: async () => dbListTimeline(),
});
