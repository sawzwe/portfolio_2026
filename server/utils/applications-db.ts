// server/utils/applications-db.ts
// Job application tracker (table job_applications, server-only).
import { createError } from "h3";
import { portfolioDb } from "./portfolio-db";

export const APPLICATION_STATUSES = [
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
  "no_response",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface Application {
  id: string;
  company: string;
  role: string;
  inbox_email: string;
  applied_at: string | null;
  status: ApplicationStatus;
  last_update_at: string | null;
  thread_id: string | null;
  thread_url: string | null;
  location: string;
  source: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export type ApplicationInput = Partial<Omit<Application, "id" | "created_at" | "updated_at">> & {
  id?: string;
};

function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}

// Escape % and _ so ilike is an exact, case-insensitive match.
const exact = (s: string) => s.replace(/[\\%_]/g, (c) => "\\" + c);

export async function listApplications(filter: { status?: string; inbox?: string; search?: string } = {}) {
  let q = portfolioDb()
    .from("job_applications")
    .select("*")
    .order("last_update_at", { ascending: false, nullsFirst: false })
    .order("applied_at", { ascending: false, nullsFirst: false });
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.inbox) q = q.ilike("inbox_email", exact(filter.inbox));
  if (filter.search) {
    const s = `%${exact(filter.search)}%`;
    q = q.or(`company.ilike.${s},role.ilike.${s}`);
  }
  const { data, error } = await q;
  if (error) fail("Could not list applications", error);
  return (data ?? []) as Application[];
}

export async function getApplication(id: string) {
  const { data, error } = await portfolioDb().from("job_applications").select("*").eq("id", id).maybeSingle();
  if (error) fail("Could not read application", error);
  return (data as Application) ?? null;
}

/** Create or update. Matches an existing row by id, or by company + role + inbox (case-insensitive). */
export async function saveApplication(input: ApplicationInput) {
  const db = portfolioDb();
  let existing: Application | null = null;
  if (input.id) {
    existing = await getApplication(input.id);
    if (!existing) throw createError({ statusCode: 404, message: `No application with id ${input.id}.` });
  } else if (input.company) {
    const { data, error } = await db
      .from("job_applications")
      .select("*")
      .ilike("company", exact(input.company))
      .ilike("role", exact(input.role ?? ""))
      .ilike("inbox_email", exact(input.inbox_email ?? ""))
      .maybeSingle();
    if (error) fail("Could not look up application", error);
    existing = (data as Application) ?? null;
  }

  const patch = Object.fromEntries(
    Object.entries(input).filter(([k, v]) => v !== undefined && k !== "id"),
  ) as Record<string, unknown>;

  if (existing) {
    // Matched by company + role + inbox: keep the row's original spelling of those.
    if (!input.id) {
      delete patch.company;
      delete patch.role;
      delete patch.inbox_email;
    }
    const { data, error } = await db.from("job_applications").update(patch).eq("id", existing.id).select("*").single();
    if (error) fail("Could not update application", error);
    return { action: "updated" as const, application: data as Application };
  }
  if (!input.company) throw createError({ statusCode: 400, message: "company is required for a new application." });
  const { data, error } = await db.from("job_applications").insert(patch).select("*").single();
  if (error) fail("Could not create application", error);
  return { action: "created" as const, application: data as Application };
}

export async function deleteApplication(id: string) {
  const { data, error } = await portfolioDb().from("job_applications").delete().eq("id", id).select("id");
  if (error) fail("Could not delete application", error);
  return (data?.length ?? 0) > 0;
}

export function applicationsToCsv(rows: Application[]): string {
  const cols: [string, (a: Application) => string][] = [
    ["Company", (a) => a.company],
    ["Role", (a) => a.role],
    ["Status", (a) => a.status.replace("_", " ")],
    ["Applied", (a) => a.applied_at ?? ""],
    ["Last update", (a) => a.last_update_at ?? ""],
    ["Inbox", (a) => a.inbox_email],
    ["Location", (a) => a.location],
    ["Source", (a) => a.source],
    ["Email thread", (a) => a.thread_url ?? ""],
    ["Notes", (a) => a.notes],
  ];
  const cell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [cols.map(([h]) => h).join(","), ...rows.map((r) => cols.map(([, f]) => cell(f(r))).join(","))];
  // BOM so Excel opens UTF-8 (Thai, emoji) correctly.
  return "﻿" + lines.join("\r\n") + "\r\n";
}
