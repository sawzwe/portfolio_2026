import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { EXPENSE_CATEGORIES, listExpenses } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "list_spending",
  title: "List spending",
  description:
    "Saw's spending between two dates (default: this month so far), newest first. Start answers from `overview`: spending (everyday money only: needs/wants, categories, per day), pace (last 7 days vs earlier, where the month ends at that pace), budget (what's left = not spent, daily target, days under/over) and otherMoneyOut (business, money abroad, loans, family), which is money out but not spending: never add it to the spending number. Also: raw totals, baht per day, and toCheck: big entries with vague notes and big days to ask him about.",
  annotations: { readOnlyHint: true },
  inputSchema: {
    from: DATE.optional(),
    to: DATE.optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
  },
  handler: async (range) => listExpenses(range),
});
