import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { APPLICATION_STATUSES, saveApplication } from "../../../../utils/applications-db";
import { threadLink } from "../../../../utils/gmail";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "save_application",
  title: "Save job application",
  description: [
    "Create or update one job application in the tracker.",
    "Matches an existing row by id, or by company + role + inbox (case-insensitive), so syncing twice does not duplicate.",
    "When updating, only the fields you pass change. Only move status forward unless an email clearly says otherwise.",
  ].join(" "),
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    id: z.string().uuid().optional().describe("Existing application id, to update it directly."),
    company: z.string().min(1).optional().describe("Company name as written in the emails. Required for a new row."),
    role: z.string().optional().describe("Job title, or empty if the emails don't say."),
    inbox: z.string().optional().describe("Inbox email the application was made from."),
    status: z.enum(APPLICATION_STATUSES).optional(),
    appliedAt: DATE.optional().describe("Date applied (first confirmation email), YYYY-MM-DD."),
    lastUpdateAt: DATE.optional().describe("Date of the latest email about it, YYYY-MM-DD."),
    threadId: z.string().optional().describe("Gmail thread id of the latest email."),
    location: z.string().optional(),
    source: z.string().optional().describe("Where it came from: LinkedIn, JobsDB, company site, referral..."),
    notes: z.string().optional().describe("Short plain-English note, e.g. 'Take-home due 12 Dec'."),
  },
  handler: async (a) => {
    const inbox = a.inbox?.toLowerCase();
    return saveApplication({
      id: a.id,
      company: a.company?.trim(),
      role: a.role?.trim() ?? (a.id ? undefined : ""),
      inbox_email: inbox ?? (a.id ? undefined : ""),
      status: a.status,
      applied_at: a.appliedAt,
      last_update_at: a.lastUpdateAt,
      thread_id: a.threadId,
      thread_url: a.threadId && inbox ? threadLink(inbox, a.threadId) : undefined,
      location: a.location,
      source: a.source,
      notes: a.notes,
    });
  },
});
