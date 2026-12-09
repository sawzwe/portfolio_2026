// GET /api/admin/applications/export.csv — download the tracker for Excel / Google Sheets.
import { defineEventHandler, setHeader } from "h3";
import { requireAdmin } from "../../../utils/admin-auth";
import { applicationsToCsv, listApplications } from "../../../utils/applications-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const csv = applicationsToCsv(await listApplications());
  const day = new Date().toISOString().slice(0, 10);
  setHeader(event, "Content-Type", "text/csv; charset=utf-8");
  setHeader(event, "Content-Disposition", `attachment; filename="job-applications-${day}.csv"`);
  setHeader(event, "Cache-Control", "no-store");
  return csv;
});
