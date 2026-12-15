import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { CLOSET_CATEGORIES, STATUSES } from "#shared/closet";
import { latestBody, listItems } from "../../../../utils/closet-db";
import { today } from "../../../../utils/life-db";

export default defineMcpTool({
  name: "list_closet",
  title: "Closet: clothes, sizes, prices, return dates",
  description: [
    "Saw's clothes: name, category, brand, tag size, fit, price, where and when he bought it, return-by date, status, favorite (a fit he loves),",
    "notes (alterations, how it fits) and flat measurements in cm. Search with q (words in name, brand, color, notes).",
    "Use it to answer 'what size is my X', 'what can I still return', 'what did X cost'. Also returns his latest body measurements.",
  ].join(" "),
  annotations: { readOnlyHint: true },
  inputSchema: {
    q: z.string().max(100).optional(),
    category: z.enum(CLOSET_CATEGORIES).optional(),
    status: z.enum(STATUSES).optional().describe("Default: all"),
    returnable: z.boolean().optional().describe("Only items he still has with a return-by date today or later"),
  },
  handler: async ({ q, category, status, returnable }) => {
    let items = await listItems({ q, category, status });
    const t = today();
    if (returnable) items = items.filter((i) => i.status === "have" && i.return_by && i.return_by >= t);
    return {
      today: t,
      count: items.length,
      items: items.map(({ photos, created_at, ...i }) => ({ ...i, photos: photos?.length ?? 0 })),
      body: await latestBody(),
    };
  },
});
