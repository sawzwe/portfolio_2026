import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { dbListImages } from "../../utils/portfolio-db";

export default defineMcpTool({
  name: "list_project_images",
  title: "List uploaded images",
  description:
    "List images already uploaded to storage for a project (e.g. screenshots the user uploaded in the admin panel), with their public URLs. Use those URLs in save_project.",
  annotations: { readOnlyHint: true },
  inputSchema: {
    projectId: z.string().describe("Project id / URL slug (images live in a folder with this name)."),
  },
  handler: async ({ projectId }) => dbListImages(projectId),
});
