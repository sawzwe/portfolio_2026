import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { ALL_CATEGORIES, importExpenses } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "import_spending",
  title: "Import bank statement entries",
  description: [
    "Add money in and out read from a bank statement: withdrawals and payments as kind 'out', deposits as kind 'in' (money from his dad or family: From family). Each item needs a sourceRef that is unique per transaction",
    "(e.g. bay:<last 4 of account>:<date>T<time>:<amount>), so importing the same statement again adds nothing.",
    "Leave out transfers between Saw's own accounts, and a payment together with its refund when the money came straight back. Never put account numbers in notes.",
    "Afterwards ask Saw what his banks and wallets add up to now and call check_balance with it: rows from the day of the last check may already be in that number, and would be taken off twice.",
  ].join(" "),
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    items: z
      .array(
        z.object({
          sourceRef: z.string().min(5).max(120),
          date: DATE,
          kind: z.enum(["in", "out"]).default("out"),
          amount: z.number().positive(),
          category: z.enum(ALL_CATEGORIES),
          need: z.boolean().default(true),
          note: z.string().max(200).default(""),
          currency: z.string().length(3).default("THB"),
        }),
      )
      .min(1)
      .max(200),
  },
  handler: async ({ items }) => {
    const r = await importExpenses(
      items.map((i) => ({ kind: i.kind, source_ref: i.sourceRef, spent_on: i.date, amount: i.amount, category: i.category, need: i.need, note: i.note, currency: i.currency, source: "bank" as const })),
    );
    return { added: r.added, skipped: r.skipped };
  },
});
