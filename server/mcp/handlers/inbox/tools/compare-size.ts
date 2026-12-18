import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { CLOSET_CATEGORIES } from "#shared/closet";
import { compareSize } from "../../../../utils/closet-db";

export default defineMcpTool({
  name: "compare_size",
  title: "Compare a size chart with his clothes",
  description: [
    "Before Saw buys something: give the category and the shop's flat measurements in cm for the size he's looking at",
    "(same keys as save_closet_item). Returns the difference from each favorite piece in that category (new minus his piece)",
    "and the room it gives over his body (flat fields doubled) with a tight/fine/loose verdict per field.",
    "Differences within 2 cm count as about the same (his hand measuring is ±1–2 cm): say 'about the same', not '1.5 cm wider'.",
    "Tell him plainly, e.g. 'chest 4 cm wider, 3 cm shorter than your Uniqlo tee; chest gives 9 cm room, fine'. For trousers compare length too.",
    "Size charts often list the full chest around: halve it first if so.",
  ].join(" "),
  annotations: { readOnlyHint: true },
  inputSchema: {
    category: z.enum(CLOSET_CATEGORIES),
    measurements: z.record(z.string(), z.number()),
  },
  handler: async ({ category, measurements }) => compareSize(category, measurements),
});
