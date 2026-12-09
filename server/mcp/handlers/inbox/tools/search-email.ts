import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { listInboxes, searchInbox } from "../../../../utils/gmail";

export default defineMcpTool({
  name: "search_email",
  title: "Search email",
  description: [
    "Search one or all connected Gmail inboxes with Gmail search syntax.",
    "Returns sender, subject, date, snippet and ids (no full bodies; use read_email for that).",
    'Examples: newer_than:30d "thank you for applying"; from:greenhouse.io; subject:interview after:2026/10/01.',
    "Inboxes that fail (e.g. expired access) are reported in `errors` without stopping the others.",
  ].join(" "),
  annotations: { readOnlyHint: true, openWorldHint: true },
  inputSchema: {
    query: z.string().min(1).describe("Gmail search query, same syntax as the Gmail search box."),
    inbox: z
      .string()
      .optional()
      .describe("Email address of one connected inbox. Omit to search every connected inbox."),
    maxResults: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(20)
      .describe("Max messages per inbox (1-50, default 20)."),
  },
  handler: async ({ query, inbox, maxResults }) => {
    const all = await listInboxes();
    if (all.length === 0) {
      throw createError({ statusCode: 404, message: "No inboxes connected yet. Connect one in /admin → Inboxes." });
    }
    const targets = inbox ? all.filter((a) => a.email === inbox.toLowerCase()) : all;
    if (targets.length === 0) {
      throw createError({ statusCode: 404, message: `Inbox ${inbox} is not connected. Connected: ${all.map((a) => a.email).join(", ")}` });
    }
    const results = await Promise.allSettled(targets.map((t) => searchInbox(t.email, query, maxResults)));
    const messages = results
      .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    const errors = results.flatMap((r, i) =>
      r.status === "rejected" ? [{ inbox: targets[i]!.email, error: String((r.reason as Error)?.message ?? r.reason) }] : [],
    );
    return { query, searched: targets.map((t) => t.email), count: messages.length, messages, errors };
  },
});
