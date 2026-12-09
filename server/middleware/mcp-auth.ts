// server/middleware/mcp-auth.ts
// Guards every MCP endpoint. Each one has its own secret, sent as
//   Authorization: Bearer <secret>
//   /mcp        portfolio content   NUXT_MCP_SECRET
//   /mcp/inbox  Gmail + job tracker NUXT_MCP_INBOX_SECRET (private, separate on purpose)
// If an endpoint's secret is not set, that endpoint is switched off (404).
import { createHash, timingSafeEqual } from "node:crypto";
import { createError, defineEventHandler, getHeader, getRequestURL, setHeader } from "h3";

function sameSecret(a: string, b: string): boolean {
  // Hash first so both buffers are the same length and the compare is constant-time.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export default defineEventHandler((event) => {
  const path = getRequestURL(event).pathname.replace(/\/+$/, "");
  if (path !== "/mcp" && !path.startsWith("/mcp/")) return;

  const config = useRuntimeConfig(event);
  const isInbox = path === "/mcp/inbox" || path.startsWith("/mcp/inbox/");
  const secret = String((isInbox ? config.mcpInboxSecret : config.mcpSecret) || "");
  if (!secret) {
    throw createError({ statusCode: 404, statusMessage: "Not Found" });
  }

  const header = getHeader(event, "authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token || !sameSecret(token, secret)) {
    setHeader(event, "WWW-Authenticate", 'Bearer realm="portfolio-mcp"');
    throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
  }
});
