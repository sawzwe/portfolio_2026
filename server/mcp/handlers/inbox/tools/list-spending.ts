import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { ALL_CATEGORIES, listExpenses } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "list_spending",
  title: "List spending",
  description:
    "Saw's spending between two dates (default: this month so far), newest first. `overview` and `budget` always cover the whole month the range ends in, all categories, whatever dates or category you ask for; expenses, count, totals, daily and toCheck follow the dates and category. For a month, start answers from `overview`: spending (his personal spending incl. loans and family: needs/wants, categories, per day), pace (last 7 days vs earlier, where the month ends at that pace), budget (what's left = not spent, daily target, days under/over), otherMoneyOut (business costs, kept out of spending), moneyIn, moneyOut (everything that left) and net. `balance` is his money left: the running balance from his last bank check. Also: raw totals, baht per day, and toCheck: big entries with vague notes and big days to ask him about.",
  annotations: { readOnlyHint: true },
  inputSchema: {
    from: DATE.optional(),
    to: DATE.optional(),
    category: z.enum(ALL_CATEGORIES).optional(),
  },
  handler: async (range) => listExpenses(range),
});
