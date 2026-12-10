import { z } from "zod";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { bmi, getHeight, listLogs, saveLog, summarize } from "../../../../utils/body-db";
import { today } from "../../../../utils/life-db";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const n = (min: number, max: number, what: string) => z.number().min(min).max(max).nullable().optional().describe(what);

export default defineMcpTool({
  name: "log_body",
  title: "Log weight and measurements",
  description: [
    "Save Saw's weight and/or body measurements for a day (default today, Bangkok).",
    "Only pass what he gave you; other fields keep their value. Pass null to clear a field.",
    "Weight in kg and lengths in cm: convert if he uses lb or inches, and say you did.",
  ].join(" "),
  annotations: { destructiveHint: false, idempotentHint: true },
  inputSchema: {
    date: DATE.optional(),
    weightKg: n(20, 400, "kg"),
    bodyFatPct: n(2, 70, "%"),
    waistCm: n(20, 250, "cm, at the navel"),
    chestCm: n(20, 250, "cm"),
    hipsCm: n(20, 250, "cm"),
    armCm: n(10, 100, "cm, flexed upper arm"),
    thighCm: n(10, 150, "cm"),
    neckCm: n(10, 100, "cm"),
    note: z.string().max(500).optional(),
  },
  handler: async (a) => {
    const saved = await saveLog(a.date || today(), {
      weight_kg: a.weightKg, body_fat_pct: a.bodyFatPct, waist_cm: a.waistCm, chest_cm: a.chestCm,
      hips_cm: a.hipsCm, arm_cm: a.armCm, thigh_cm: a.thighCm, neck_cm: a.neckCm, note: a.note,
    });
    const summary = summarize(await listLogs());
    return { saved, summary, bmi: bmi(summary.weight_kg?.latest, await getHeight()) };
  },
});
