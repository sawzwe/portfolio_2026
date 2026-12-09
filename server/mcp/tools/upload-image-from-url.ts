import { z } from "zod";
import { createError } from "h3";
import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server";
import { dbUploadImage } from "../../utils/portfolio-db";

const MAX_BYTES = 10 * 1024 * 1024;
const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export default defineMcpTool({
  name: "upload_image_from_url",
  title: "Upload image from URL",
  description:
    "Download an image from a public http(s) URL and store it in the project's image folder. Returns the public URL to use in save_project. Max 10 MB; png, jpg, webp, gif or avif.",
  annotations: { destructiveHint: false, openWorldHint: true },
  inputSchema: {
    projectId: z.string().describe("Project id / URL slug the image belongs to."),
    url: z.string().url().describe("Public image URL (http or https)."),
  },
  handler: async ({ projectId, url }) => {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw createError({ statusCode: 400, message: "Only http and https URLs are allowed." });
    }
    const res = await fetch(parsed, { redirect: "follow" });
    if (!res.ok) throw createError({ statusCode: 400, message: `Download failed: HTTP ${res.status}.` });
    const type = (res.headers.get("content-type") || "").split(";")[0]!.trim().toLowerCase();
    const ext = EXT[type];
    if (!ext) throw createError({ statusCode: 400, message: `Not a supported image type (${type || "unknown"}).` });
    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > MAX_BYTES) throw createError({ statusCode: 400, message: "Image is larger than 10 MB." });
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > MAX_BYTES) throw createError({ statusCode: 400, message: "Image is larger than 10 MB." });
    const publicUrl = await dbUploadImage(projectId, bytes, type, ext);
    return { url: publicUrl, bytes: bytes.byteLength, contentType: type };
  },
});
