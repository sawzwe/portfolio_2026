import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { listRecurring } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "list_repeat_expenses",
  title: "List repeat expenses",
  description: "Saw's monthly repeat expenses (rent, phone, subscriptions) and the day each is added.",
  annotations: { readOnlyHint: true },
  inputSchema: {},
  handler: async () => ({ recurring: await listRecurring() }),
});
