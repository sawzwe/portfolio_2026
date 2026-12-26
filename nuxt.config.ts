// nuxt.config.ts
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { defineEventHandler, setHeader } from "h3";

export default defineNuxtConfig({
  devtools: { enabled: true },
  // Build SSR output for Vercel serverless functions.
  nitro: {
    preset: "vercel",
  },
  // The Life pages open from a copy saved on the device, which the server can't see.
  // Only these: /admin and the public pages are still rendered on the server.
  routeRules: { "/admin/life": { ssr: false }, "/admin/closet": { ssr: false }, "/admin/skills": { ssr: false } },
  // The green screen with Buddy until the Life app has started (app/spa-loading-template.html).
  spaLoadingTemplate: true,
  modules: [
    "@nuxtjs/tailwindcss",
    "@nuxtjs/supabase",
    "@tresjs/nuxt",
    "@nuxtjs/mcp-toolkit",
  ],
  // MCP server at /mcp so an AI client (Claude, or any MCP client) can manage
  // the portfolio content. Tools live in server/mcp/tools; the endpoint is
  // guarded by server/middleware/mcp-auth.ts (Bearer NUXT_MCP_SECRET).
  mcp: {
    name: "sawzwe-portfolio",
    version: "1.0.0",
    instructions: [
      "Tools for managing Saw Zwe Wai Yan's portfolio site content (projects, career timeline, site profile).",
      "Projects are keyed by a URL slug id and shown at /projects/<id>.",
      "Write in plain English with no inflated language, and describe contributions accurately.",
      "Read the current data before changing it, and confirm with the user before creating or deleting anything.",
    ].join(" "),
  },
  // Dev only: serves the sawmill reference image for the "O" overlay
  // (SawmillDevOverlay.vue). Not part of the build, so references/ never ships.
  devServerHandlers: [
    {
      route: "/__sawmill/master.png",
      handler: defineEventHandler(async (event) => {
        setHeader(event, "content-type", "image/png");
        return readFile(fileURLToPath(new URL("./references/master.png", import.meta.url)));
      }),
    },
  ],
  css: ["~/assets/css/main.css"],
  tailwindcss: {
    cssPath: "~/assets/css/main.css",
  },
  supabase: {
    // Row types are hand-written in app/types/database.ts, not generated, so
    // skip the module's generated-types lookup (and its startup warning).
    types: false,
    // Only the admin area requires auth. The public portfolio stays open.
    redirectOptions: {
      login: "/admin/login",
      callback: "/admin/confirm",
      include: ["/admin(/*)?"],
      // Signed-out pages inside /admin: sign in, and the password reset flow.
      exclude: ["/admin/login", "/admin/forgot", "/admin/reset"],
      cookieRedirect: false,
    },
  },
  runtimeConfig: {
    // Shared secret for the MCP endpoint. Set NUXT_MCP_SECRET; empty = /mcp is off.
    mcpSecret: "",
    // --- Private inbox tools (/mcp/inbox + /admin Inboxes & Applications) ---
    // Separate secret for /mcp/inbox. Empty = /mcp/inbox is off.
    mcpInboxSecret: "",
    // Comma-separated emails allowed to use the private admin APIs.
    adminEmails: "",
    // Google OAuth client (Web application) for connecting Gmail, read-only.
    googleClientId: "",
    googleClientSecret: "",
    // 64 hex chars; encrypts stored Google refresh tokens.
    tokenEncryptionKey: "",
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || "http://localhost:3000",
    },
  },
  app: {
    pageTransition: { name: "page", mode: "out-in" },
    head: {
      htmlAttrs: { lang: "en" },
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
      ],
    },
  },
});
