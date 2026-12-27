/**
 * Pure cross-book search across library metadata, bookmarks, annotations,
 * and full chapter passages. Used by the Command Palette (⌘K / Ctrl+K).
 */

import type {
  AnnotationRow,
  BookmarkRow,
  DocContentRow,
  DocumentRow,
} from "./types";

export interface BookMatch {
  doc: DocumentRow;
  score: number;
}

export interface MarkMatch {
  id: string;
  kind: "bookmark" | "annotation";
  docId: string;
  docTitle: string;
  chunkIndex: number;
  label: string;
  excerpt: string;
  score: number;
}

export interface PassageMatch {
  id: string;
  docId: string;
  docTitle: string;
  chapterTitle: string;
  chunkIndex: number;
  snippet: string;
}

export interface CrossBookResults {
  books: BookMatch[];
  marks: MarkMatch[];
  passages: PassageMatch[];
}

export function extractSnippet(
  text: string,
  needleLower: string,
  radius = 68,
): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const idx = clean.toLowerCase().indexOf(needleLower);
  if (idx < 0) return clean.slice(0, radius * 2);
  const start = Math.max(0, idx - radius);
  const end = Math.min(clean.length, idx + needleLower.length + radius);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < clean.length ? "…" : "";
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

export function searchLibraryContent(
  query: string,
  docs: DocumentRow[],
  contents: DocContentRow[],
  bookmarks: BookmarkRow[],
  annotations: AnnotationRow[],
  limits = { books: 6, marks: 10, passages: 8, perBookPassages: 2 },
): CrossBookResults {
  const needle = query.trim().toLowerCase();
  const docById = new Map<string, DocumentRow>();
  for (const d of docs) docById.set(d.id, d);

  if (!needle) {
    return {
      books: docs.slice(0, limits.books).map((doc) => ({ doc, score: 1 })),
      marks: [],
      passages: [],
    };
  }

  // 1. Metadata match across books
  const books: BookMatch[] = docs
    .map((doc) => {
      let score = 0;
      const t = doc.title.toLowerCase();
      const a = doc.author.toLowerCase();
      if (t === needle) score += 8;
      else if (t.startsWith(needle)) score += 6;
      else if (t.includes(needle)) score += 4;
      if (a.includes(needle)) score += 2.5;
      if (doc.tags.some((tag) => tag.toLowerCase().includes(needle))) score += 1.5;
      if (doc.collection?.toLowerCase().includes(needle)) score += 1.5;
      if (doc.summary?.toLowerCase().includes(needle)) score += 1;
      return { doc, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limits.books);

  // 2. Bookmarks & annotations match (text, note, book title, color, or kind)
  const marks: MarkMatch[] = [];
  for (const b of bookmarks) {
    const doc = docById.get(b.documentId);
    if (!doc) continue;
    const labelHit = b.label.toLowerCase().includes(needle);
    const noteHit = b.note.toLowerCase().includes(needle);
    const metaHit =
      doc.title.toLowerCase().includes(needle) ||
      (needle.length >= 3 && "bookmark".includes(needle));
    if (!labelHit && !noteHit && !metaHit) continue;
    marks.push({
      id: `bm:${b.id}`,
      kind: "bookmark",
      docId: doc.id,
      docTitle: doc.title,
      chunkIndex: b.chunkIndex,
      label: b.label || "Bookmark",
      excerpt: noteHit
        ? extractSnippet(b.note, needle, 54)
        : labelHit
          ? extractSnippet(b.label, needle, 54)
          : extractSnippet(b.note || b.label || "Bookmark", needle, 54),
      score: labelHit ? 3 : noteHit ? 2.5 : 1.5,
    });
  }
  for (const an of annotations) {
    const doc = docById.get(an.documentId);
    if (!doc) continue;
    const textHit = an.text.toLowerCase().includes(needle);
    const noteHit = an.note.toLowerCase().includes(needle);
    const colorHit = an.color.toLowerCase() === needle;
    const metaHit =
      doc.title.toLowerCase().includes(needle) ||
      (needle.length >= 3 && "highlight".includes(needle)) ||
      (needle.length >= 3 && Boolean(an.note) && "note".includes(needle));
    if (!textHit && !noteHit && !colorHit && !metaHit) continue;
    marks.push({
      id: `an:${an.id}`,
      kind: "annotation",
      docId: doc.id,
      docTitle: doc.title,
      chunkIndex: an.chunkIndex,
      label: an.note ? an.note.slice(0, 72) : "Highlight",
      excerpt: textHit
        ? extractSnippet(an.text, needle, 54)
        : noteHit
          ? extractSnippet(an.note, needle, 54)
          : extractSnippet(an.text || an.note, needle, 54),
      score: noteHit ? 3.5 : textHit ? 2.8 : 1.8,
    });
  }
  marks.sort((a, b) => b.score - a.score);

  // 3. Full-text chapter passage search (require >= 2 chars so typing 1 char stays instant)
  const passages: PassageMatch[] = [];
  if (needle.length >= 2) {
    for (const content of contents) {
      if (passages.length >= limits.passages) break;
      const doc = docById.get(content.id);
      if (!doc) continue;
      let docHits = 0;
      for (const ch of content.chapters) {
        if (docHits >= limits.perBookPassages || passages.length >= limits.passages) {
          break;
        }
        for (let i = 0; i < ch.chunks.length; i++) {
          const chunk = ch.chunks[i];
          if (!chunk) continue;
          if (chunk.text.toLowerCase().includes(needle)) {
            const globalChunkIndex = ch.startChunk + i;
            passages.push({
              id: `p:${doc.id}:${globalChunkIndex}`,
              docId: doc.id,
              docTitle: doc.title,
              chapterTitle: ch.title,
              chunkIndex: globalChunkIndex,
              snippet: extractSnippet(chunk.text, needle, 64),
            });
            docHits++;
            if (
              docHits >= limits.perBookPassages ||
              passages.length >= limits.passages
            ) {
              break;
            }
          }
        }
      }
    }
  }

  return {
    books,
    marks: marks.slice(0, limits.marks),
    passages,
  };
}
