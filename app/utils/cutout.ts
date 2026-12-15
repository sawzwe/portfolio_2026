// app/utils/cutout.ts — remove a photo's background in the browser (free, nothing is uploaded
// for it). Uses @imgly/background-removal (AGPL-3.0); its model (~40 MB) downloads from IMG.LY's
// CDN the first time and is cached by the browser after that.
export type CutoutProgress = (text: string) => void;

/** Returns a PNG with a transparent background, at most `maxSide` px on the long side. */
export async function removeBg(input: Blob, onProgress?: CutoutProgress, maxSide = 1200): Promise<{ blob: Blob; w: number; h: number }> {
  const { removeBackground } = await import("@imgly/background-removal");
  let out: Blob;
  try {
    out = await removeBackground(input, {
      model: "isnet_quint8",
      output: { format: "image/png" },
      progress: (key: string, current: number, total: number) => {
        if (!onProgress) return;
        if (key.startsWith("fetch") && total > 0) onProgress(`Getting the background remover… ${Math.round((100 * current) / total)}%`);
        else if (key.startsWith("compute")) onProgress("Removing background…");
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(/fetch|network|load/i.test(msg) ? "couldn't download the background remover. Check your connection and try again." : msg);
  }
  // Trim the empty edges and keep it small enough to upload (5 MB limit).
  const bmp = await createImageBitmap(out);
  const c = document.createElement("canvas");
  c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) {
    if (data[(y * c.width + x) * 4 + 3]! > 16) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error("Couldn't find the clothes in that photo. Try a plainer background.");
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const scale = Math.min(1, maxSide / Math.max(cw, ch));
  const w = Math.round(cw * scale), h = Math.round(ch * scale);
  const o = document.createElement("canvas");
  o.width = w; o.height = h;
  o.getContext("2d")!.drawImage(c, x0, y0, cw, ch, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => o.toBlob(r, "image/png"));
  if (!blob) throw new Error("Could not save the cut-out.");
  return { blob, w, h };
}
