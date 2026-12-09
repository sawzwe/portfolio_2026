// server/utils/portfolio-db.ts
// Server-only Supabase access for the MCP tools. Uses the secret key, so it
// bypasses RLS: only ever call this behind the MCP auth guard
// (server/middleware/mcp-auth.ts).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createError } from "h3";
import type { Project, TimelineEntry, SiteData } from "~/types/site";
import type { ProjectRow, TimelineRow, SiteRow } from "~/types/database";
import { rowToProject, projectToRow, rowToTimeline, rowToSite } from "~/types/database";

export const IMAGE_BUCKET = "project-images";

let client: SupabaseClient | null = null;

export function portfolioDb(): SupabaseClient {
  if (client) return client;
  const config = useRuntimeConfig();
  const url = config.public.supabase?.url as string | undefined;
  const key = (config.supabase?.secretKey || config.supabase?.serviceKey) as string | undefined;
  if (!url || !key) {
    throw createError({
      statusCode: 500,
      message: "Server is missing SUPABASE_URL or SUPABASE_SECRET_KEY.",
    });
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

function fail(what: string, error: { message: string }): never {
  throw createError({ statusCode: 500, message: `${what}: ${error.message}` });
}

// ---------- projects ----------
export async function dbListProjects(): Promise<Project[]> {
  const { data, error } = await portfolioDb()
    .from("projects")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("year", { ascending: false });
  if (error) fail("Could not list projects", error);
  return (data as ProjectRow[]).map(rowToProject);
}

export async function dbGetProject(id: string): Promise<Project | null> {
  const { data, error } = await portfolioDb().from("projects").select("*").eq("id", id).maybeSingle();
  if (error) fail("Could not read project", error);
  return data ? rowToProject(data as ProjectRow) : null;
}

export async function dbSaveProject(p: Project): Promise<Project> {
  const { data, error } = await portfolioDb()
    .from("projects")
    .upsert(projectToRow(p))
    .select("*")
    .single();
  if (error) fail("Could not save project", error);
  return rowToProject(data as ProjectRow);
}

export async function dbDeleteProject(id: string): Promise<boolean> {
  const { data, error } = await portfolioDb().from("projects").delete().eq("id", id).select("id");
  if (error) fail("Could not delete project", error);
  return (data?.length ?? 0) > 0;
}

// ---------- timeline ----------
export async function dbListTimeline(): Promise<TimelineEntry[]> {
  const { data, error } = await portfolioDb()
    .from("timeline")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) fail("Could not list timeline", error);
  return (data as TimelineRow[]).map(rowToTimeline);
}

export async function dbSaveTimeline(t: TimelineEntry): Promise<TimelineEntry> {
  const row: Record<string, unknown> = {
    year: t.year,
    title: t.title,
    org: t.org,
    text: t.text,
    dot: t.dot,
    sort_order: t.sortOrder ?? 0,
  };
  if (t.id) row.id = t.id;
  const { data, error } = await portfolioDb().from("timeline").upsert(row).select("*").single();
  if (error) fail("Could not save timeline entry", error);
  return rowToTimeline(data as TimelineRow);
}

export async function dbGetTimeline(id: string): Promise<TimelineEntry | null> {
  const { data, error } = await portfolioDb().from("timeline").select("*").eq("id", id).maybeSingle();
  if (error) fail("Could not read timeline entry", error);
  return data ? rowToTimeline(data as TimelineRow) : null;
}

export async function dbDeleteTimeline(id: string): Promise<boolean> {
  const { data, error } = await portfolioDb().from("timeline").delete().eq("id", id).select("id");
  if (error) fail("Could not delete timeline entry", error);
  return (data?.length ?? 0) > 0;
}

// ---------- site ----------
export async function dbGetSite(): Promise<SiteData | null> {
  const { data, error } = await portfolioDb().from("site").select("*").eq("id", 1).maybeSingle();
  if (error) fail("Could not read site settings", error);
  return data ? rowToSite(data as SiteRow) : null;
}

export async function dbSaveSite(s: SiteData): Promise<SiteData> {
  const { data, error } = await portfolioDb()
    .from("site")
    .upsert({
      id: 1,
      name: s.name,
      role: s.role,
      location: s.location,
      availability: s.availability,
      education: s.education,
      intro: s.intro,
      focus: s.focus,
      email: s.socials.email,
      linkedin: s.socials.linkedin,
      cv: s.socials.cv,
    })
    .select("*")
    .single();
  if (error) fail("Could not save site settings", error);
  return rowToSite(data as SiteRow);
}

// ---------- images ----------
export async function dbListImages(projectId: string) {
  const db = portfolioDb();
  const { data, error } = await db.storage
    .from(IMAGE_BUCKET)
    .list(projectId, { limit: 200, sortBy: { column: "created_at", order: "asc" } });
  if (error) fail("Could not list images", error);
  return (data ?? [])
    .filter((f) => f.name && !f.name.startsWith("."))
    .map((f) => ({
      name: f.name,
      url: db.storage.from(IMAGE_BUCKET).getPublicUrl(`${projectId}/${f.name}`).data.publicUrl,
      createdAt: f.created_at,
      bytes: (f.metadata as { size?: number } | null)?.size ?? null,
    }));
}

export async function dbUploadImage(
  projectId: string,
  bytes: Uint8Array,
  contentType: string,
  ext: string,
): Promise<string> {
  const db = portfolioDb();
  const path = `${projectId}/${Date.now()}.${ext}`;
  const { error } = await db.storage
    .from(IMAGE_BUCKET)
    .upload(path, bytes, { contentType, upsert: false, cacheControl: "3600" });
  if (error) fail("Could not upload image", error);
  return db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}
