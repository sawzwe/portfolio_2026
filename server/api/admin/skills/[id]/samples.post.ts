// His own before and after for a row: a form with subject, before and after (a picture, or an MP4 for the after).
import { createError, defineEventHandler, getRouterParam, readMultipartFormData } from "h3";
import { z } from "zod";
import { requireAdmin } from "../../../../utils/admin-auth";
import { addSample } from "../../../../utils/skills-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = z.string().uuid().safeParse(getRouterParam(event, "id"));
  if (!id.success) throw createError({ statusCode: 400, message: "Bad id" });
  const parts = (await readMultipartFormData(event)) ?? [];
  const file = (n: string) => { const p = parts.find((x) => x.name === n); return p?.data.length ? p.data : undefined; };
  return addSample({ id: id.data }, { subject: file("subject")?.toString("utf8") ?? "", madeWith: file("madeWith")?.toString("utf8"), before: file("before"), after: file("after") });
});
