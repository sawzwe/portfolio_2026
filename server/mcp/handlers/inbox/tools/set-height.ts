import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { setHeight } from "../../../../utils/body-db";

export default defineMcpTool({
  name: "set_height",
  title: "Set height",
  description: "Save Saw's height in cm (used for BMI). Convert from feet/inches if needed.",
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: { heightCm: z.number().min(100).max(250) },
  handler: async ({ heightCm }) => setHeight(heightCm),
});
