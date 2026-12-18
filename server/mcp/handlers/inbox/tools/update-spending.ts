import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { ALL_CATEGORIES, updateExpense } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "update_spending",
  title: "Fix a spending entry",
  description: "Correct one spending entry (from list_spending), e.g. after Saw says what a vague bank entry was. Only the fields you pass change.",
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    id: z.string().uuid(),
    amount: z.number().positive().optional(),
    kind: z.enum(["in", "out"]).optional(),
    category: z.enum(ALL_CATEGORIES).optional(),
    need: z.boolean().optional(),
    note: z.string().max(200).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  },
  handler: async ({ id, date, ...rest }) => updateExpense(id, { ...rest, ...(date ? { spent_on: date } : {}) }),
});
