// server/utils/gmail.ts
// Read-only Gmail access for every connected inbox. Plain fetch, no SDK.
// Tokens are only ever handled here, on the server.
import { createError } from "h3";
import { portfolioDb } from "./portfolio-db";
import { decryptToken, encryptToken } from "./token-crypto";

export const GMAIL_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.readonly",
];
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

export interface InboxRow {
  id: string;
  email: string;
  status: "ok" | "expired";
  last_error: string | null;
  scope: string;
  connected_at: string;
  last_used_at: string | null;
}

export function googleConfig() {
  const c = useRuntimeConfig();
  const clientId = String(c.googleClientId || "");
  const clientSecret = String(c.googleClientSecret || "");
  if (!clientId || !clientSecret) {
    throw createError({
      statusCode: 500,
      message: "Set NUXT_GOOGLE_CLIENT_ID and NUXT_GOOGLE_CLIENT_SECRET on the server.",
    });
  }
  return { clientId, clientSecret };
}

// ---------- accounts ----------
export async function listInboxes(): Promise<InboxRow[]> {
  const { data, error } = await portfolioDb()
    .from("gmail_accounts")
    .select("id,email,status,last_error,scope,connected_at,last_used_at")
    .order("connected_at", { ascending: true });
  if (error) throw createError({ statusCode: 500, message: `Could not list inboxes: ${error.message}` });
  // Map explicitly so a token column can never leak out of this function.
  return (data ?? []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    email: String(r.email),
    status: r.status === "expired" ? "expired" : "ok",
    last_error: (r.last_error as string | null) ?? null,
    scope: String(r.scope ?? ""),
    connected_at: String(r.connected_at),
    last_used_at: (r.last_used_at as string | null) ?? null,
  }));
}

export async function saveInbox(email: string, refreshToken: string, scope: string) {
  const { error } = await portfolioDb()
    .from("gmail_accounts")
    .upsert(
      {
        email: email.toLowerCase(),
        refresh_token_enc: encryptToken(refreshToken),
        scope,
        status: "ok",
        last_error: null,
        connected_at: new Date().toISOString(),
      },
      { onConflict: "email" },
    );
  if (error) throw createError({ statusCode: 500, message: `Could not save inbox: ${error.message}` });
  tokenCache.delete(email.toLowerCase());
}

export async function removeInbox(id: string): Promise<string | null> {
  const db = portfolioDb();
  const { data } = await db.from("gmail_accounts").select("email,refresh_token_enc").eq("id", id).maybeSingle();
  if (!data) return null;
  // Best effort: tell Google to revoke the token too.
  try {
    const token = decryptToken(data.refresh_token_enc as string);
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" });
  } catch {}
  const { error } = await db.from("gmail_accounts").delete().eq("id", id);
  if (error) throw createError({ statusCode: 500, message: `Could not remove inbox: ${error.message}` });
  tokenCache.delete(String(data.email));
  return String(data.email);
}

// ---------- access tokens ----------
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

async function markInbox(email: string, patch: Record<string, unknown>) {
  await portfolioDb().from("gmail_accounts").update(patch).eq("email", email);
}

async function accessToken(email: string): Promise<string> {
  const cached = tokenCache.get(email);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;

  const { data, error } = await portfolioDb()
    .from("gmail_accounts")
    .select("refresh_token_enc")
    .eq("email", email)
    .maybeSingle();
  if (error) throw createError({ statusCode: 500, message: error.message });
  if (!data) throw createError({ statusCode: 404, message: `Inbox ${email} is not connected.` });

  const { clientId, clientSecret } = googleConfig();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: decryptToken(data.refresh_token_enc as string),
      grant_type: "refresh_token",
    }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !body.access_token) {
    const reason = body.error_description || body.error || `HTTP ${res.status}`;
    if (body.error === "invalid_grant") {
      await markInbox(email, { status: "expired", last_error: reason });
      throw createError({
        statusCode: 401,
        message: `Google access for ${email} has expired. Reconnect it in /admin → Settings → Integrations.`,
      });
    }
    throw createError({ statusCode: 502, message: `Google token refresh failed for ${email}: ${reason}` });
  }
  tokenCache.set(email, { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 });
  await markInbox(email, { status: "ok", last_error: null, last_used_at: new Date().toISOString() });
  return body.access_token;
}

async function gmailGet<T>(email: string, path: string, params: Record<string, string | string[]> = {}): Promise<T> {
  const url = new URL(GMAIL_API + path);
  for (const [k, v] of Object.entries(params)) {
    for (const one of Array.isArray(v) ? v : [v]) url.searchParams.append(k, one);
  }
  const res = await fetch(url, { headers: { Authorization: `Bearer ${await accessToken(email)}` } });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw createError({ statusCode: res.status, message: `Gmail API error for ${email}: ${text.slice(0, 300)}` });
  }
  return (await res.json()) as T;
}

// ---------- reading mail ----------
interface GmailHeader { name: string; value: string }
interface GmailPart {
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { data?: string; size?: number; attachmentId?: string };
  parts?: GmailPart[];
}
interface GmailMessage {
  id: string;
  threadId: string;
  snippet?: string;
  internalDate?: string;
  labelIds?: string[];
  payload?: GmailPart;
}

function header(m: GmailMessage, name: string): string {
  return m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

export function threadLink(inbox: string, threadId: string) {
  return `https://mail.google.com/mail/?authuser=${encodeURIComponent(inbox)}#all/${threadId}`;
}

function summary(inbox: string, m: GmailMessage) {
  return {
    inbox,
    id: m.id,
    threadId: m.threadId,
    date: m.internalDate ? new Date(Number(m.internalDate)).toISOString() : header(m, "Date"),
    from: header(m, "From"),
    to: header(m, "To"),
    subject: header(m, "Subject"),
    snippet: m.snippet ?? "",
    link: threadLink(inbox, m.threadId),
  };
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]!);
      }
    }),
  );
  return out;
}

export async function searchInbox(email: string, query: string, maxResults: number) {
  const list = await gmailGet<{ messages?: { id: string }[]; resultSizeEstimate?: number }>(email, "/messages", {
    q: query,
    maxResults: String(maxResults),
  });
  const ids = (list.messages ?? []).map((m) => m.id);
  const messages = await mapLimit(ids, 8, (id) =>
    gmailGet<GmailMessage>(email, `/messages/${id}`, {
      format: "metadata",
      metadataHeaders: ["From", "To", "Subject", "Date"],
    }),
  );
  return messages.map((m) => summary(email, m));
}

function decodeB64Url(data: string): string {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

function collect(part: GmailPart | undefined, acc: { plain: string[]; html: string[]; files: string[] }) {
  if (!part) return acc;
  if (part.filename) acc.files.push(part.filename);
  else if (part.body?.data && part.mimeType === "text/plain") acc.plain.push(decodeB64Url(part.body.data));
  else if (part.body?.data && part.mimeType === "text/html") acc.html.push(decodeB64Url(part.body.data));
  for (const p of part.parts ?? []) collect(p, acc);
  return acc;
}

export async function readMessage(email: string, id: string, maxChars: number) {
  const m = await gmailGet<GmailMessage>(email, `/messages/${id}`, { format: "full" });
  const parts = collect(m.payload, { plain: [], html: [], files: [] });
  let body = parts.plain.join("\n").trim() || htmlToText(parts.html.join("\n"));
  const truncated = body.length > maxChars;
  if (truncated) body = body.slice(0, maxChars);
  return { ...summary(email, m), attachments: parts.files, body, truncated };
}
