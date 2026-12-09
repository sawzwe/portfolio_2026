import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { dbGetProject } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "get_project",
  title: "Get project",
  description: "Get every field of one project by its id (the URL slug).",
  annotations: { readOnlyHint: true },
  inputSchema: {
    id: z.string().describe('Project id / URL slug, e.g. "easydeal"'),
  },
  handler: async ({ id }) => {
    const project = await dbGetProject(id);
    if (!project) throw createError({ statusCode: 404, message: `No project with id "${id}".` });
    return project;
  },
});
