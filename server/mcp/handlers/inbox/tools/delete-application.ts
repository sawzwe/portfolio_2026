import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { deleteApplication } from "../../../../utils/applications-db";

export default defineMcpTool({
  name: "delete_application",
  title: "Delete job application",
  description: "Permanently remove one application from the tracker (e.g. a duplicate). Confirm with Saw first.",
  annotations: { destructiveHint: true },
  inputSchema: { id: z.string().uuid() },
  handler: async ({ id }) => {
    if (!(await deleteApplication(id))) throw createError({ statusCode: 404, message: "Application not found." });
    return { deleted: id };
  },
});
