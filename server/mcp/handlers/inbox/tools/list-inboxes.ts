import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { listInboxes } from "../../../../utils/gmail";

export default defineMcpTool({
  name: "list_inboxes",
  title: "List connected inboxes",
  description:
    "List the Gmail inboxes connected in the portfolio admin, with status. 'expired' means Google access lapsed and Saw must reconnect it in /admin → Settings → Integrations.",
  annotations: { readOnlyHint: true },
  handler: async () => {
    const rows = await listInboxes();
    return rows.map((r) => ({
      email: r.email,
      status: r.status,
      lastError: r.last_error,
      connectedAt: r.connected_at,
      lastUsedAt: r.last_used_at,
    }));
  },
});
