import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { dbDeleteProject } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "delete_project",
  title: "Delete project",
  description:
    "Permanently delete a project from the portfolio. Its uploaded images stay in storage. Always confirm with the user first.",
  annotations: { destructiveHint: true },
  inputSchema: {
    id: z.string().describe("Project id / URL slug to delete."),
  },
  handler: async ({ id }) => {
    const deleted = await dbDeleteProject(id);
    if (!deleted) throw createError({ statusCode: 404, message: `No project with id "${id}".` });
    return { deleted: id };
  },
});
