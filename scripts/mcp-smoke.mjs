// scripts/mcp-smoke.mjs
// Read-only smoke test for the MCP endpoint. Changes nothing in the database.
//   node scripts/mcp-smoke.mjs                       -> tests http://localhost:3000/mcp
//   node scripts/mcp-smoke.mjs https://your.site/mcp -> tests a deployed site
import { readFileSync } from "node:fs";

const url = process.argv[2] || "http://localhost:3000/mcp";
let secret = process.env.NUXT_MCP_SECRET || "";
if (!secret) {
  try {
    const line = readFileSync(".env", "utf8").split("\n").find((l) => l.startsWith("NUXT_MCP_SECRET"));
    secret = (line?.split("=").slice(1).join("=") || "").trim().replace(/^"|"$/g, "");
  } catch {}
}
if (!secret) {
  console.error("✗ NUXT_MCP_SECRET not found in env or .env");
  process.exit(1);
}

async function rpc(method, params, token = secret) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const text = await res.text();
  if (!res.ok) return { status: res.status, text };
  // Responses may come back as plain JSON or as a server-sent event stream.
  const json = text.trim().startsWith("{")
    ? JSON.parse(text)
    : JSON.parse(text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).join(""));
  return { status: res.status, json };
}

function toolText(r) {
  const c = r.json?.result;
  return { error: !!c?.isError, text: c?.content?.[0]?.text ?? JSON.stringify(r) };
}

let failed = 0;
const ok = (label) => console.log(`✓ ${label}`);
const bad = (label, detail) => { failed++; console.log(`✗ ${label}\n    ${detail}`); };

console.log(`Testing ${url}\n`);

const wrong = await rpc("tools/list", {}, "wrong-secret");
wrong.status === 401 ? ok("wrong secret is refused (401)") : bad("wrong secret should be 401", `got ${wrong.status}`);

const init = await rpc("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "smoke-test", version: "1" },
});
if (init.json?.result?.serverInfo) {
  ok(`connected to "${init.json.result.serverInfo.name}"`);
} else {
  bad("initialize failed", `HTTP ${init.status}: ${(init.text || JSON.stringify(init.json)).slice(0, 200)}`);
  if (init.status === 404) {
    console.log("\n/mcp does not exist on this site. Either this build doesn't include the MCP");
    console.log("server yet (not deployed), or NUXT_MCP_SECRET isn't set where the site runs.");
  }
  process.exit(1);
}

const tools = await rpc("tools/list", {});
const names = tools.json?.result?.tools?.map((t) => t.name) ?? [];
names.length ? ok(`${names.length} tools: ${names.join(", ")}`) : bad("tools/list failed", tools.text);

for (const name of ["list_projects", "list_timeline", "get_site"]) {
  const r = toolText(await rpc("tools/call", { name, arguments: {} }));
  if (r.error) { bad(`${name} returned an error`, r.text); continue; }
  const data = JSON.parse(r.text);
  const summary = Array.isArray(data) ? `${data.length} rows` : `name = "${data.name ?? "?"}"`;
  ok(`${name}: ${summary}`);
  if (name === "list_projects") console.log("    " + data.map((p) => p.id).join(", "));
}

console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed. Read-only test, nothing was changed.");
process.exit(failed ? 1 : 0);
