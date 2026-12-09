// server/middleware/mcp-auth.ts
// Guards the MCP endpoint (/mcp). The tools write to the database with the
// Supabase secret key, so every request must carry
//   Authorization: Bearer <NUXT_MCP_SECRET>
// If NUXT_MCP_SECRET is not set, the endpoint is switched off (404).
import { createHash, timingSafeEqual } from "node:crypto";
import { createError, defineEventHandler, getHeader, getRequestURL, setHeader } from "h3";

function sameSecret(a: string, b: string): boolean {
  // Hash first so both buffers are the same length and the compare is constant-time.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export default defineEventHandler((event) => {
  const path = getRequestURL(event).pathname;
  if (path !== "/mcp" && !path.startsWith("/mcp/")) return;

  const secret = String(useRuntimeConfig(event).mcpSecret || "");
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
