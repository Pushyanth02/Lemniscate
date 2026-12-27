/**
 * Per-book typography & reader theme memory.
 *
 * Persisted locally under a single namespaced key so each book can remember
 * its own theme, typeface, size, spacing, measure, contrast, and accent
 * without altering global defaults or requiring remote schema migrations.
 * Falls back cleanly to global reader preferences when no override is saved.
 */

import { isAccentId, normalizeAccentId } from "./accents";
import type { ReaderFontId, ReaderSettings } from "./types";

export const BOOK_READER_PREFS_KEY = "lemniscate:book-reader-prefs:v1";

/** Subset of ReaderSettings allowed as per-book overrides. */
export type BookReaderOverride = Partial<
  Pick<
    ReaderSettings,
    | "theme"
    | "fontFamily"
    | "fontSize"
    | "lineHeight"
    | "letterSpacing"
    | "width"
    | "contrast"
    | "accent"
  >
>;

export type BookReaderPrefsMap = Record<string, BookReaderOverride>;

const VALID_THEMES = new Set<ReaderSettings["theme"]>([
  "light",
  "dark",
  "sepia",
]);

const VALID_CONTRASTS = new Set<ReaderSettings["contrast"]>(["normal", "high"]);

const VALID_FONTS = new Set<ReaderFontId>([
  "literata",
  "garamond",
  "spectral",
  "sourceserif",
  "georgia",
  "bookerly",
  "baskerville",
  "palatino",
]);

const MAX_BOOKS = 200;

function clampNum(v: unknown, min: number, max: number): number | undefined {
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  return Math.min(max, Math.max(min, v));
}

export function sanitizeBookReaderOverride(raw: unknown): BookReaderOverride {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: BookReaderOverride = {};

  if (typeof src.theme === "string" && VALID_THEMES.has(src.theme as ReaderSettings["theme"])) {
    out.theme = src.theme as ReaderSettings["theme"];
  }
  if (
    typeof src.fontFamily === "string" &&
    VALID_FONTS.has(src.fontFamily as ReaderFontId)
  ) {
    out.fontFamily = src.fontFamily as ReaderFontId;
  }
  const fontSize = clampNum(src.fontSize, 14, 26);
  if (fontSize !== undefined) out.fontSize = Math.round(fontSize);

  const lineHeight = clampNum(src.lineHeight, 1.3, 2.2);
  if (lineHeight !== undefined) out.lineHeight = Math.round(lineHeight * 100) / 100;

  const letterSpacing = clampNum(src.letterSpacing, 0, 25);
  if (letterSpacing !== undefined) out.letterSpacing = Math.round(letterSpacing);

  const width = clampNum(src.width, 48, 92);
  if (width !== undefined) out.width = Math.round(width);

  if (
    typeof src.contrast === "string" &&
    VALID_CONTRASTS.has(src.contrast as ReaderSettings["contrast"])
  ) {
    out.contrast = src.contrast as ReaderSettings["contrast"];
  }
  if (typeof src.accent === "string") {
    out.accent = isAccentId(src.accent)
      ? src.accent
      : normalizeAccentId(src.accent);
  }
  return out;
}

export function hasAnyOverride(override?: BookReaderOverride | null): boolean {
  return Boolean(override && Object.keys(override).length > 0);
}

/** Merge a book's saved override on top of global ReaderSettings. */
export function resolveEffectiveReaderSettings(
  globalSettings: ReaderSettings,
  override?: BookReaderOverride | null,
): ReaderSettings {
  if (!override) return globalSettings;
  const clean = sanitizeBookReaderOverride(override);
  return {
    ...globalSettings,
    ...clean,
  };
}

/** Extract only the overridable per-book keys from a ReaderSettings patch. */
export function pickBookOverridePatch(
  patch: Partial<ReaderSettings>,
): BookReaderOverride {
  const candidate: Record<string, unknown> = {};
  for (const key of [
    "theme",
    "fontFamily",
    "fontSize",
    "lineHeight",
    "letterSpacing",
    "width",
    "contrast",
    "accent",
  ] as const) {
    if (key in patch) candidate[key] = patch[key];
  }
  return sanitizeBookReaderOverride(candidate);
}

export function readBookReaderPrefsMap(): BookReaderPrefsMap {
  if (typeof window === "undefined" || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(BOOK_READER_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: BookReaderPrefsMap = {};
    for (const [docId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!docId || docId.length > 160) continue;
      if (docId === "__proto__" || docId === "constructor" || docId === "prototype") {
        continue;
      }
      const clean = sanitizeBookReaderOverride(value);
      if (hasAnyOverride(clean)) out[docId] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

function writeBookReaderPrefsMap(map: BookReaderPrefsMap): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const entries = Object.entries(map);
    const trimmed =
      entries.length > MAX_BOOKS
        ? Object.fromEntries(entries.slice(entries.length - MAX_BOOKS))
        : map;
    window.localStorage.setItem(BOOK_READER_PREFS_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore storage quota failures */
  }
}

export function getBookReaderOverride(docId: string | null): BookReaderOverride | null {
  if (!docId) return null;
  const map = readBookReaderPrefsMap();
  const entry = map[docId];
  return entry && hasAnyOverride(entry) ? entry : null;
}

export function saveBookReaderOverride(
  docId: string,
  patch: Partial<ReaderSettings>,
): BookReaderOverride {
  const map = readBookReaderPrefsMap();
  const current = map[docId] ?? {};
  const next = sanitizeBookReaderOverride({
    ...current,
    ...pickBookOverridePatch(patch),
  });
  if (hasAnyOverride(next)) {
    map[docId] = next;
  } else {
    delete map[docId];
  }
  writeBookReaderPrefsMap(map);
  return next;
}

export function clearBookReaderOverride(docId: string): void {
  const map = readBookReaderPrefsMap();
  if (!(docId in map)) return;
  delete map[docId];
  writeBookReaderPrefsMap(map);
}
