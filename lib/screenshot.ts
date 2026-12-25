// Payment screenshots are stored as base64 data URLs. SERVER ONLY.

// SVG is left out on purpose: served from our own origin, its scripts would run.
const SERVABLE_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "image/heic", "image/heif"]);

function parse(dataUrl: string | null | undefined) {
  const match = dataUrl?.slice(0, 60).match(/^data:([^;,]+);base64,/);
  return dataUrl && match && SERVABLE_TYPES.has(match[1]) ? { type: match[1], data: dataUrl.slice(match[0].length) } : null;
}

export function isScreenshot(v: unknown): v is string {
  return typeof v === "string" && parse(v) !== null;
}

/** The image as a response, or null if there isn't a servable one. */
export function screenshotResponse(dataUrl: string | null | undefined): Response | null {
  const img = parse(dataUrl);
  return img && new Response(Buffer.from(img.data, "base64"), {
    headers: { "Content-Type": img.type, "Cache-Control": "private, max-age=86400" },
  });
}
