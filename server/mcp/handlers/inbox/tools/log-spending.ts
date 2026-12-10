import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { EXPENSE_CATEGORIES, addExpenses, listExpenses, today } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "log_spending",
  title: "Log spending",
  description: [
    "Save one or more things Saw spent money on. Amounts are in Thai baht unless he says otherwise.",
    "Pick the closest category, and mark need=true for necessities (food, rent, bills, transport, health) and need=false for wants.",
    "Use a short note in his words, e.g. 'chicken'. Don't invent amounts; ask if one is missing.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    items: z
      .array(
        z.object({
          amount: z.number().positive(),
          category: z.enum(EXPENSE_CATEGORIES),
          need: z.boolean().describe("true = need, false = want"),
          note: z.string().max(200).default(""),
          date: DATE.optional().describe("YYYY-MM-DD, default today (Bangkok)."),
          currency: z.string().length(3).default("THB"),
        }),
      )
      .min(1)
      .max(30),
  },
  handler: async ({ items }) => {
    const saved = await addExpenses(
      items.map((i) => ({ amount: i.amount, category: i.category, need: i.need, note: i.note, spent_on: i.date, currency: i.currency })),
    );
    const t = today();
    const todayTotals = (await listExpenses({ from: t, to: t })).totals;
    const monthTotals = (await listExpenses({})).totals;
    return { saved, today: todayTotals, thisMonth: monthTotals };
  },
});
