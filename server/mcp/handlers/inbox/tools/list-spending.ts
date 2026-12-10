import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { EXPENSE_CATEGORIES, listExpenses } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "list_spending",
  title: "List spending",
  description:
    "Saw's spending between two dates (default: this month so far), newest first, with totals overall, for needs vs wants, and per category.",
  annotations: { readOnlyHint: true },
  inputSchema: {
    from: DATE.optional(),
    to: DATE.optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
  },
  handler: async (range) => listExpenses(range),
});
