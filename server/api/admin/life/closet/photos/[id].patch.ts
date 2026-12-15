// Change what a photo shows (front, back, tag, worn, other).
import { createError, defineEventHandler, getRouterParam, readBody } from "h3";
import { PHOTO_KINDS, type PhotoKind } from "#shared/closet";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { updateClosetPhoto } from "../../../../../utils/closet-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = getRouterParam(event, "id") ?? "";
  const { kind } = (await readBody(event)) ?? {};
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(PHOTO_KINDS as readonly string[]).includes(kind)) throw createError({ statusCode: 400, message: "Bad request" });
  return updateClosetPhoto(id, kind as PhotoKind);
});
