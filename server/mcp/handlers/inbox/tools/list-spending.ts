import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { EXPENSE_CATEGORIES, listExpenses } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "list_spending",
  title: "List spending",
  description:
    "Saw's spending between two dates (default: this month so far), newest first: totals (overall, needs vs wants, everyday = without transfers abroad and loans, per category), baht per day, his monthly budget and what's left, and toCheck: big entries with vague notes and big days to ask him about.",
  annotations: { readOnlyHint: true },
  inputSchema: {
    from: DATE.optional(),
    to: DATE.optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
  },
  handler: async (range) => listExpenses(range),
});
