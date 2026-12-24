import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { setSpendingSettings } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "set_spending_budget",
  title: "Set monthly budget",
  description: [
    "Set Saw's monthly spending budget in baht (null removes it), and the 'check this' thresholds:",
    "bigItem = single entries at or above this get flagged, bigDay = days at or above this get flagged.",
    "The budget leaves out business costs and money in. Loans, family and transfers abroad count.",
  ].join(" "),
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    monthlyBudget: z.number().positive().nullable().optional(),
    bigItem: z.number().positive().optional(),
    bigDay: z.number().positive().optional(),
  },
  handler: async (a) => setSpendingSettings(a),
});
