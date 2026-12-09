import { defineEventHandler, getQuery } from "h3";
import { requireAdmin } from "../../../utils/admin-auth";
import { listApplications } from "../../../utils/applications-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const q = getQuery(event);
  return listApplications({
    status: q.status ? String(q.status) : undefined,
    search: q.search ? String(q.search) : undefined,
  });
});
