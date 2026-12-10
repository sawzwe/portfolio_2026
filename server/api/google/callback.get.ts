// GET /api/google/callback — Google redirects here after sign-in.
// Exchanges the code for a refresh token, encrypts it and stores the inbox.
import { defineEventHandler, deleteCookie, getCookie, getQuery, getRequestURL, sendRedirect } from "h3";
import { requireAdmin } from "../../utils/admin-auth";
import { googleConfig, saveInbox } from "../../utils/gmail";

const back = (params: Record<string, string>) => `/admin?${new URLSearchParams({ tab: "Integrations", ...params })}`;

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const q = getQuery(event);
  const expected = getCookie(event, "g_oauth_state");
  deleteCookie(event, "g_oauth_state", { path: "/api/google" });

  if (q.error) return sendRedirect(event, back({ inbox_error: `Google said: ${q.error}` }));
  if (!q.code || !q.state || !expected || q.state !== expected) {
    return sendRedirect(event, back({ inbox_error: "Sign-in expired or was tampered with. Try again." }));
  }

  const { clientId, clientSecret } = googleConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: String(q.code),
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: `${getRequestURL(event).origin}/api/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const tok = (await res.json().catch(() => ({}))) as {
    refresh_token?: string;
    id_token?: string;
    scope?: string;
    error_description?: string;
    error?: string;
  };
  if (!res.ok) {
    return sendRedirect(event, back({ inbox_error: `Token exchange failed: ${tok.error_description || tok.error || res.status}` }));
  }
  if (!tok.scope?.includes("gmail.readonly")) {
    return sendRedirect(event, back({ inbox_error: "Gmail access wasn't granted. Tick the Gmail box on Google's consent screen." }));
  }
  if (!tok.refresh_token) {
    return sendRedirect(event, back({ inbox_error: "Google sent no refresh token. Remove the app at myaccount.google.com/permissions and connect again." }));
  }
  // The id_token came straight from Google's token endpoint over TLS, so reading its payload is safe.
  let email = "";
  try {
    const payload = JSON.parse(Buffer.from(String(tok.id_token).split(".")[1]!, "base64url").toString("utf8"));
    if (payload.email_verified !== false) email = String(payload.email || "");
  } catch {}
  if (!email) return sendRedirect(event, back({ inbox_error: "Couldn't read the account's email address." }));

  await saveInbox(email, tok.refresh_token, tok.scope);
  return sendRedirect(event, back({ connected: email }));
});
