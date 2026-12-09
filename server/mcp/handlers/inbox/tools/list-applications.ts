import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { APPLICATION_STATUSES, listApplications } from "../../../../utils/applications-db";

export default defineMcpTool({
  name: "list_applications",
  title: "List job applications",
  description: "List tracked job applications, newest activity first. Optionally filter by status, inbox or a company/role search.",
  annotations: { readOnlyHint: true },
  inputSchema: {
    status: z.enum(APPLICATION_STATUSES).optional(),
    inbox: z.string().optional().describe("Only applications from this inbox."),
    search: z.string().optional().describe("Text to match in company or role."),
  },
  handler: async (filter) => {
    const rows = await listApplications(filter);
    const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length]));
    return { total: rows.length, byStatus, applications: rows };
  },
});
