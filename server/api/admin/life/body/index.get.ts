// Everything for the Growth tab: height, every log, summary, photos with 1-hour links.
import { defineEventHandler } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { bmi, getHeight, listLogs, listPhotos, summarize } from "../../../../utils/body-db";
import { today } from "../../../../utils/life-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const [heightCm, logs, photos] = await Promise.all([getHeight(), listLogs(), listPhotos({ signed: true })]);
  const summary = summarize(logs);
  return { today: today(), heightCm, bmi: bmi(summary.weight_kg?.latest, heightCm), summary, logs, photos };
});
