export const MAX_BOOK_PAYLOAD_BYTES = 12 * 1024 * 1024;
export const MAX_BOOK_PATCH_BYTES = 2 * 1024 * 1024;
export const MAX_STORY_PAYLOAD_BYTES = 1 * 1024 * 1024;
export const MAX_MARK_PAYLOAD_BYTES = 128 * 1024;
export const MAX_READING_LOG_BYTES = 8 * 1024;
export const MAX_DELETE_PAYLOAD_BYTES = 8 * 1024;

export type BoundedJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

/**
 * Reads and parses a JSON request body while strictly enforcing a maximum
 * UTF-8 byte budget. Handles both explicit `Content-Length` headers and
 * chunked/streaming bodies so oversized payloads fail fast with HTTP 413.
 */
export async function readBoundedJson(
  req: Request,
  maxBytes: number,
): Promise<BoundedJsonResult> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: "Request payload too large" };
    }
  }

  let rawText = "";

  if (req.body && typeof req.body.getReader === "function") {
    const reader = req.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: false });
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return { ok: false, status: 413, error: "Request payload too large" };
        }
        rawText += decoder.decode(value, { stream: true });
      }
      rawText += decoder.decode();
    } catch {
      return { ok: false, status: 400, error: "Unable to read request body" };
    }
  } else {
    try {
      const buf = await req.arrayBuffer();
      if (buf.byteLength > maxBytes) {
        return { ok: false, status: 413, error: "Request payload too large" };
      }
      rawText = new TextDecoder("utf-8").decode(buf);
    } catch {
      return { ok: false, status: 400, error: "Unable to read request body" };
    }
  }

  if (!rawText.trim()) {
    return { ok: false, status: 400, error: "Empty request body" };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) as unknown };
  } catch {
    return { ok: false, status: 400, error: "Malformed JSON payload" };
  }
}
