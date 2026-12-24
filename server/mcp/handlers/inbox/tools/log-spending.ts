import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { summarize } from "#shared/spending";
import { ALL_CATEGORIES, addExpenses, listExpenses, today } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "log_spending",
  title: "Log money in or out",
  description: [
    "Save money Saw spent (kind 'out', the default) or money he received (kind 'in': salary, freelance, from his dad, someone paid him back, a refund, a gift). Amounts are in Thai baht unless he says otherwise.",
    "Out: pick the closest spending category; paying back a loan or lending money is Loans, money for family is Family, business costs are Business. Mark need=true for necessities (food, rent, bills, transport, health, loan repayments) and need=false for wants.",
    "In: use Salary, Freelance, From family (his dad etc.), Paid back, Business income, Refund, Gift or Other income.",
    "Don't log moves between his own accounts.",
    "Set counted=true when he forgot to log it before he told you his balance today, so it isn't taken off that number again.",
    "Returns the saved entries, `today` (baht spent today, business left out), thisMonth and his money left.",
    "Use a short note in his words, e.g. 'chicken'. Don't invent amounts; ask if one is missing.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    items: z
      .array(
        z.object({
          kind: z.enum(["in", "out"]).default("out").describe("out = spent or sent, in = received"),
          amount: z.number().positive(),
          category: z.enum(ALL_CATEGORIES),
          need: z.boolean().default(true).describe("true = need, false = want (money out only)"),
          note: z.string().max(200).default(""),
          date: DATE.optional().describe("YYYY-MM-DD, default today (Bangkok)."),
          currency: z.string().length(3).default("THB"),
          counted: z.boolean().optional().describe("true = it was already in the balance he gave today. Only matters for entries on the day of the last balance check."),
        }),
      )
      .min(1)
      .max(30),
  },
  handler: async ({ items }) => {
    const saved = await addExpenses(
      items.map((i) => ({ kind: i.kind, amount: i.amount, category: i.category, need: i.need, note: i.note, spent_on: i.date, currency: i.currency, counted: i.counted })),
    );
    const t = today(), month = await listExpenses();
    const { today: spentToday } = summarize(t.slice(0, 7), month.expenses, { budget: null, today: t });
    return { saved, today: spentToday, thisMonth: month.overview, balance: month.balance.expected };
  },
});
