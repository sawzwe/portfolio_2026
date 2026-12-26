// A picture or loop from the private bucket. Sends the browser on to a link that lasts an hour, and to the same one for most of that hour.
import { defineEventHandler, getRouterParam, sendRedirect, setHeader } from "h3";
import { requireAdmin } from "../../../../utils/admin-auth";
import { mediaLink } from "../../../../utils/skills-db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const url = await mediaLink(getRouterParam(event, "file") ?? "");
  setHeader(event, "Cache-Control", "private, max-age=3000");
  return sendRedirect(event, url, 302);
});
