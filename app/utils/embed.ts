// app/utils/embed.ts — turn a pasted video link into something the project page can play.
// YouTube (watch, youtu.be, shorts, embed; unlisted works) and Vimeo become privacy-friendly
// iframes; a direct .mp4/.webm/.mov link plays in a <video> tag. Anything else returns null.
export type VideoEmbed = { kind: "iframe"; src: string; provider: "youtube" | "vimeo" } | { kind: "file"; src: string };

export function toEmbed(raw?: string | null): VideoEmbed | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let yt: string | null = null;
  if (host === "youtu.be") yt = u.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    if (u.pathname === "/watch") yt = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
      yt = m?.[1] ?? null;
    }
  }
  if (yt && /^[\w-]{6,20}$/.test(yt)) {
    const t = Number.parseInt(u.searchParams.get("t") ?? u.searchParams.get("start") ?? "", 10);
    const q = new URLSearchParams({ rel: "0", modestbranding: "1", playsinline: "1" });
    if (t > 0) q.set("start", String(t));
    return { kind: "iframe", provider: "youtube", src: `https://www.youtube-nocookie.com/embed/${yt}?${q}` };
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = u.pathname.match(/(\d{6,})/)?.[1];
    if (id) return { kind: "iframe", provider: "vimeo", src: `https://player.vimeo.com/video/${id}?dnt=1` };
  }
  if (/\.(mp4|webm|mov)$/i.test(u.pathname)) return { kind: "file", src: u.toString() };
  return null;
}
