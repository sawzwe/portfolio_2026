// server/utils/admin-auth.ts
// Server-side admin check for private API routes (inbox + job tracker).
// Being signed in is not enough: the email must be in NUXT_ADMIN_EMAILS.
import type { H3Event } from "h3";
import { createError } from "h3";
import { serverSupabaseUser } from "#supabase/server";

export function adminEmails(): string[] {
  return String(useRuntimeConfig().adminEmails || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export async function requireAdmin(event: H3Event): Promise<string> {
  const allow = adminEmails();
  if (allow.length === 0) {
    throw createError({ statusCode: 403, message: "Set NUXT_ADMIN_EMAILS on the server first." });
  }
  let email = "";
  try {
    const claims = (await serverSupabaseUser(event)) as { email?: string } | null;
    email = String(claims?.email || "").toLowerCase();
  } catch {
    email = "";
  }
  if (!email) throw createError({ statusCode: 401, message: "Sign in to the admin first." });
  if (!allow.includes(email)) throw createError({ statusCode: 403, message: "This account is not an admin." });
  return email;
}
