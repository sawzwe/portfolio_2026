// GET /api/google/connect[?login_hint=email]
// Starts Google sign-in to connect a Gmail inbox (read-only). Admin only.
import { randomBytes } from "node:crypto";
import { defineEventHandler, getQuery, getRequestURL, sendRedirect, setCookie } from "h3";
import { requireAdmin } from "../../utils/admin-auth";
import { GMAIL_SCOPES, googleConfig } from "../../utils/gmail";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const { clientId } = googleConfig();
  const state = randomBytes(24).toString("hex");
  setCookie(event, "g_oauth_state", state, {
    httpOnly: true,
    secure: getRequestURL(event).protocol === "https:",
    sameSite: "lax",
    path: "/api/google",
    maxAge: 600,
  });
  const loginHint = String(getQuery(event).login_hint || "");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${getRequestURL(event).origin}/api/google/callback`,
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    // Always show consent so Google returns a refresh token, and let the user pick the account.
    prompt: "consent select_account",
    include_granted_scopes: "true",
    state,
  });
  if (loginHint) params.set("login_hint", loginHint);
  return sendRedirect(event, `https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});
