/**
 * Pure in-book search & inline highlight range builder.
 *
 * Supports multiple matches inside a single paragraph, prev/next stepping,
 * and safe non-overlapping segmentation alongside existing user annotations.
 */

import type { AnnotationRow, Chapter } from "./types";

export interface BookSearchMatch {
  /** Global match index across the entire book (0..total-1). */
  index: number;
  /** Global chunk index (matches data-gi in Reader). */
  gi: number;
  /** Zero-based occurrence index within this specific paragraph. */
  occurrence: number;
  /** Character start offset inside chunk text. */
  start: number;
  /** Character end offset inside chunk text. */
  end: number;
  /** Chapter index (0-based). */
  chapterIndex: number;
  /** Chapter title. */
  chapter: string;
  /** Concise snippet centered around this match. */
  snippet: string;
}

export interface TextRange {
  start: number;
  end: number;
}

export function findRangesInText(
  text: string,
  query: string,
  maxPerChunk = 30,
): TextRange[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2 || !text) return [];
  const lower = text.toLowerCase();
  const out: TextRange[] = [];
  let from = 0;
  while (out.length < maxPerChunk) {
    const idx = lower.indexOf(needle, from);
    if (idx === -1) break;
    out.push({ start: idx, end: idx + needle.length });
    from = idx + Math.max(1, needle.length);
  }
  return out;
}

export function findBookMatches(
  chapters: Chapter[],
  query: string,
  maxMatches = 250,
): BookSearchMatch[] {
  const needle = query.trim();
  if (needle.length < 2) return [];
  const out: BookSearchMatch[] = [];

  for (let chapterIndex = 0; chapterIndex < chapters.length; chapterIndex++) {
    const ch = chapters[chapterIndex]!;
    for (let i = 0; i < ch.chunks.length; i++) {
      if (out.length >= maxMatches) return out;
      const chunk = ch.chunks[i];
      if (!chunk?.text) continue;
      const ranges = findRangesInText(chunk.text, needle);
      for (let occ = 0; occ < ranges.length; occ++) {
        if (out.length >= maxMatches) return out;
        const r = ranges[occ]!;
        const sStart = Math.max(0, r.start - 36);
        const sEnd = Math.min(chunk.text.length, r.end + 56);
        const prefix = sStart > 0 ? "…" : "";
        const suffix = sEnd < chunk.text.length ? "…" : "";
        out.push({
          index: out.length,
          gi: ch.startChunk + i,
          occurrence: occ,
          start: r.start,
          end: r.end,
          chapterIndex,
          chapter: ch.title,
          snippet: `${prefix}${chunk.text.slice(sStart, sEnd).trim()}${suffix}`,
        });
      }
    }
  }
  return out;
}

export function stepMatchIndex(
  current: number,
  total: number,
  delta: 1 | -1,
): number {
  if (total <= 0) return -1;
  if (current < 0 || current >= total) return delta === 1 ? 0 : total - 1;
  return (current + delta + total) % total;
}

export interface RenderedSegment {
  start: number;
  end: number;
  text: string;
  ann?: AnnotationRow;
  searchHit?: boolean;
  searchActive?: boolean;
}

/**
 * Partition a paragraph's text into flat, non-overlapping spans carrying both
 * user annotations and live in-book search hits.
 */
export function buildParagraphSegments(
  text: string,
  anns: AnnotationRow[],
  searchQuery: string,
  activeOccurrence: number | null,
): RenderedSegment[] {
  const hits = findRangesInText(text, searchQuery);
  if (anns.length === 0 && hits.length === 0) {
    return [{ start: 0, end: text.length, text }];
  }

  const cuts = new Set<number>([0, text.length]);
  const validAnns = anns.filter((a) => a.end > a.start && a.start >= 0 && a.end <= text.length);
  for (const a of validAnns) {
    cuts.add(a.start);
    cuts.add(a.end);
  }
  for (const h of hits) {
    cuts.add(h.start);
    cuts.add(h.end);
  }

  const points = [...cuts].sort((a, b) => a - b);
  const out: RenderedSegment[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i]!;
    const end = points[i + 1]!;
    if (end <= start) continue;

    // First non-overlapping annotation covering this slice
    const ann = validAnns.find((a) => a.start <= start && a.end >= end);
    const hitIdx = hits.findIndex((h) => h.start <= start && h.end >= end);
    const searchHit = hitIdx !== -1;
    const searchActive =
      activeOccurrence !== null && hitIdx === activeOccurrence;

    out.push({
      start,
      end,
      text: text.slice(start, end),
      ann,
      searchHit,
      searchActive,
    });
  }

  return out;
}
