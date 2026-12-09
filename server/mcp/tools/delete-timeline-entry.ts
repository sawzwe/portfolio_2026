import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { dbDeleteTimeline } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "delete_timeline_entry",
  title: "Delete timeline entry",
  description: "Permanently delete a career timeline entry. Always confirm with the user first.",
  annotations: { destructiveHint: true },
  inputSchema: {
    id: z.string().uuid().describe("Timeline entry id."),
  },
  handler: async ({ id }) => {
    const deleted = await dbDeleteTimeline(id);
    if (!deleted) throw createError({ statusCode: 404, message: `No timeline entry with id "${id}".` });
    return { deleted: id };
  },
});
