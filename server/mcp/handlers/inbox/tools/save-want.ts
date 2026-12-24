import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { saveWant } from "../../../../utils/today-db";

export default defineMcpTool({
  name: "save_want",
  title: "Add or change a want",
  description: [
    "Add something Saw wants to spend his points on, or change one that isn't bought yet. 1 point = 1 baht, so the price is also the points it takes.",
    "Ask for the price if he didn't say. Buying is only done by him in the app.",
  ].join(" "),
  annotations: { destructiveHint: false },
  inputSchema: {
    id: z.string().uuid().optional().describe("Leave out to add a new want."),
    name: z.string().min(1).max(80).optional(),
    price: z.number().min(1).max(1_000_000).optional().describe("Baht, or points for a treat that costs no money."),
    costsMoney: z.boolean().optional().describe("false for a treat that is only paid in points, e.g. a day of gaming (default true)."),
  },
  handler: async (a) => saveWant(a),
});
