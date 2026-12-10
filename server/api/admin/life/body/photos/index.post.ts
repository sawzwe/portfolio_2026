// Upload one progress photo. The body is the image itself (the page shrinks it first);
// day, pose and size come in the query string.
import { createError, defineEventHandler, getHeader, getQuery, readRawBody } from "h3";
import { requireAdmin } from "../../../../../utils/admin-auth";
import { POSES, addPhoto, type Pose } from "../../../../../utils/body-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const q = getQuery(event);
  const bytes = await readRawBody(event, false);
  if (!bytes) throw createError({ statusCode: 400, message: "No photo received." });
  const day = typeof q.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.day) ? q.day : undefined;
  const pose = (POSES as readonly string[]).includes(String(q.pose)) ? (q.pose as Pose) : "front";
  const contentType = (getHeader(event, "content-type") || "").split(";")[0]!.trim();
  return addPhoto({
    day, pose, bytes: Buffer.from(bytes), contentType,
    width: Number(q.w) || undefined, height: Number(q.h) || undefined,
  });
});
