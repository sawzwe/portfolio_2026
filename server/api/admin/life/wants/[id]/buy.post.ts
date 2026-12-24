// Buy a want with points, or take it back with { undo: true }.
import { createError, defineEventHandler, getRouterParam, readBody } from "h3";
import { z } from "zod";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { buyWant, returnWant } from "../../../../../utils/today-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = z.string().uuid().safeParse(getRouterParam(event, "id"));
  if (!id.success) throw createError({ statusCode: 400, message: "Bad id." });
  const body = (await readBody(event).catch(() => null)) as { undo?: boolean } | null;
  return body?.undo ? returnWant(id.data) : buyWant(id.data);
});
