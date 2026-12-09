import { createError, defineEventHandler, getRouterParam, readBody } from "h3";
import { requireAdmin } from "../../../utils/admin-auth";
import { APPLICATION_STATUSES, saveApplication, type ApplicationInput } from "../../../utils/applications-db";

const EDITABLE = ["status", "notes", "role", "company", "location", "source", "applied_at", "last_update_at"] as const;

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const body = (await readBody(event)) as Record<string, unknown>;
  const patch: ApplicationInput = { id: String(getRouterParam(event, "id")) };
  for (const k of EDITABLE) if (k in body) (patch as Record<string, unknown>)[k] = body[k];
  if (patch.status && !APPLICATION_STATUSES.includes(patch.status)) {
    throw createError({ statusCode: 400, message: `Unknown status "${patch.status}".` });
  }
  return (await saveApplication(patch)).application;
});
