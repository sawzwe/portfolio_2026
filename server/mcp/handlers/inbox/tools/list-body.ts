import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { bmi, getHeight, listLogs, listPhotos, summarize } from "../../../../utils/body-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export default defineMcpTool({
  name: "list_body",
  title: "Weight and measurement history",
  description:
    "Saw's weight and measurements over time (oldest first), with the first and latest value and the change for each, his height and BMI, and how many progress photos he has. Photos themselves are only viewable in the admin page.",
  annotations: { readOnlyHint: true },
  inputSchema: { from: DATE.optional(), to: DATE.optional() },
  handler: async ({ from, to }) => {
    const [logs, heightCm, photos] = await Promise.all([listLogs({ from, to }), getHeight(), listPhotos()]);
    const summary = summarize(logs);
    return {
      heightCm,
      bmi: bmi(summary.weight_kg?.latest, heightCm),
      summary,
      logs,
      photos: { count: photos.length, latestDay: photos[0]?.day ?? null },
    };
  },
});
