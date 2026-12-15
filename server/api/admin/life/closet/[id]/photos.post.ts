// Upload one photo of an item. The body is the image itself (the page shrinks it first);
// kind and size come in the query string.
import { createError, defineEventHandler, getHeader, getQuery, getRouterParam, readRawBody } from "h3";
import { PHOTO_KINDS, type PhotoKind } from "#shared/closet";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { addClosetPhoto } from "../../../../../utils/closet-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const itemId = getRouterParam(event, "id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) throw createError({ statusCode: 400, message: "Bad id" });
  const q = getQuery(event);
  const bytes = await readRawBody(event, false);
  if (!bytes) throw createError({ statusCode: 400, message: "No photo received." });
  const kind = (PHOTO_KINDS as readonly string[]).includes(String(q.kind)) ? (q.kind as PhotoKind) : "front";
  const contentType = (getHeader(event, "content-type") || "").split(";")[0]!.trim();
  return addClosetPhoto({ itemId, kind, bytes: Buffer.from(bytes), contentType, width: Number(q.w) || undefined, height: Number(q.h) || undefined });
});
