import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { balanceNow, checkBalance } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "check_balance",
  title: "Money left: check against the bank",
  description: [
    "Saw's money left. With no amount: the app's running balance (last bank check + money in - money out since).",
    "With amount: record what his banks and wallets add up to now (he tells you the total, or each account and you add them up),",
    "compare it with the app (gap = bank minus app; within the tolerance, about 500 baht, counts as matching), and count from it from now on.",
    "If the gap is bigger, help him find what's missing: list_spending since the last check, and ask about spends or money in he didn't log.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    amount: z.number().optional().describe("Total of all his banks and wallets right now, in baht."),
    note: z.string().max(200).optional().describe("e.g. 'Krungsri 5829 2,100 + 4654 900'"),
  },
  handler: async ({ amount, note }) => (amount === undefined ? balanceNow() : checkBalance({ amount, note })),
});
