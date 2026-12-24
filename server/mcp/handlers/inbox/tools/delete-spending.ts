import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { deleteExpense } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "delete_spending",
  title: "Delete a spending entry",
  description: "Remove one spending entry, e.g. a duplicate or a mistake. A repeat expense's entry stays away for that month only. Confirm with Saw first.",
  annotations: { destructiveHint: true },
  inputSchema: { id: z.string().uuid() },
  handler: async ({ id }) => deleteExpense(id),
});
