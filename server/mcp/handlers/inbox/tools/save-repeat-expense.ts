import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { EXPENSE_CATEGORIES, listRecurring, saveRecurring } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "save_repeat_expense",
  title: "Add or change a repeat expense",
  description: [
    "A cost Saw pays every month (rent, phone plan, subscriptions). It is added to spending automatically once a month on its day (1-28).",
    "Pass id to change one, or active=false to stop it. Confirm the amount and day with Saw first.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    id: z.string().uuid().optional(),
    amount: z.number().positive().optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    need: z.boolean().optional(),
    note: z.string().max(200).optional(),
    dayOfMonth: z.number().int().min(1).max(28).optional(),
    active: z.boolean().optional(),
  },
  handler: async (a) => ({ saved: await saveRecurring(a), all: await listRecurring() }),
});
