import { describe, expect, test } from "bun:test";
import {
  BOOK_READER_PREFS_KEY,
  clearBookReaderOverride,
  getBookReaderOverride,
  hasAnyOverride,
  resolveEffectiveReaderSettings,
  sanitizeBookReaderOverride,
  saveBookReaderOverride,
} from "../src/lib/book-reader-prefs";
import {
  buildParagraphSegments,
  findBookMatches,
  findRangesInText,
  stepMatchIndex,
} from "../src/lib/in-book-search";
import { searchLibraryContent } from "../src/lib/search";
import {
  formatStoryHtml,
  formatStoryMarkdown,
  storySlug,
} from "../src/lib/story-export";
import { defaultReader } from "../src/lib/store";
import type { AnnotationRow, BookmarkRow, Chapter, DocumentRow } from "../src/lib/types";

function withMockStorage(fn: () => void) {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;

  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: { localStorage: Storage } }).window = {
    localStorage: mockLocalStorage,
  };
  try {
    fn();
  } finally {
    (globalThis as { window?: unknown }).window = prevWin;
  }
}

describe("per-book reader preferences memory", () => {
  test("sanitizes invalid ranges/enums and normalizes legacy accents", () => {
    const clean = sanitizeBookReaderOverride({
      theme: "sepia",
      fontFamily: "garamond",
      fontSize: 99,
      lineHeight: 0.4,
      letterSpacing: -5,
      width: 120,
      contrast: "bogus",
      accent: "gold",
    });

    expect(clean.theme).toBe("sepia");
    expect(clean.fontFamily).toBe("garamond");
    expect(clean.fontSize).toBe(26);
    expect(clean.lineHeight).toBe(1.3);
    expect(clean.letterSpacing).toBe(0);
    expect(clean.width).toBe(92);
    expect(clean.contrast).toBeUndefined();
    expect(clean.accent).toBe("parchment");
  });

  test("saves, resolves, and clears per-book overrides cleanly without mutating globals", () => {
    withMockStorage(() => {
      expect(BOOK_READER_PREFS_KEY.startsWith("lemniscate:")).toBe(true);
      expect(getBookReaderOverride("doc-1")).toBeNull();

      saveBookReaderOverride("doc-1", {
        theme: "dark",
        fontFamily: "spectral",
        fontSize: 20,
      });

      const saved = getBookReaderOverride("doc-1");
      expect(hasAnyOverride(saved)).toBe(true);

      const effective = resolveEffectiveReaderSettings(defaultReader, saved);
      expect(effective.theme).toBe("dark");
      expect(effective.fontFamily).toBe("spectral");
      expect(effective.fontSize).toBe(20);
      expect(effective.lineHeight).toBe(defaultReader.lineHeight);
      expect(defaultReader.theme).toBe("light");

      clearBookReaderOverride("doc-1");
      expect(getBookReaderOverride("doc-1")).toBeNull();
    });
  });
});

describe("in-book search with multi-match inline highlight merging", () => {
  const chapters: Chapter[] = [
    {
      id: "ch-1",
      title: "Morning Lamp",
      startChunk: 0,
      chunks: [
        {
          id: "c-0",
          kind: "p",
          text: "The lamp kept its post; another lamp stood by the cedar stair.",
        },
        {
          id: "c-1",
          kind: "p",
          text: "Rain quieted the stone garden beyond the brass latch.",
        },
      ],
    },
    {
      id: "ch-2",
      title: "Evening Study",
      startChunk: 2,
      chunks: [
        {
          id: "c-2",
          kind: "p",
          text: "She lowered the Lamp flame and opened the ledger.",
        },
      ],
    },
  ];

  test("finds every occurrence across paragraphs and chapters case-insensitively", () => {
    expect(findRangesInText("Lamp and lamp", "lamp").length).toBe(2);
    expect(findRangesInText("Lamp", "l").length).toBe(0);

    const matches = findBookMatches(chapters, "lamp");
    expect(matches.length).toBe(3);
    expect(matches[0]).toMatchObject({ index: 0, gi: 0, occurrence: 0, chapterIndex: 0 });
    expect(matches[1]).toMatchObject({ index: 1, gi: 0, occurrence: 1, chapterIndex: 0 });
    expect(matches[2]).toMatchObject({ index: 2, gi: 2, occurrence: 0, chapterIndex: 1 });

    expect(stepMatchIndex(0, 3, 1)).toBe(1);
    expect(stepMatchIndex(2, 3, 1)).toBe(0);
    expect(stepMatchIndex(0, 3, -1)).toBe(2);
    expect(stepMatchIndex(0, 0, 1)).toBe(-1);
  });

  test("merges annotation spans and search matches without losing or duplicating text", () => {
    const text = "The lamp kept its post; another lamp stood.";
    const anns: AnnotationRow[] = [
      {
        id: "ann-1",
        userId: "u1",
        documentId: "d1",
        chunkIndex: 0,
        start: 0,
        end: 13,
        text: "The lamp kept",
        note: "Key image",
        color: "gold",
        createdAt: 1,
      },
    ];
    const segs = buildParagraphSegments(text, anns, "lamp", 1);
    expect(segs.map((s) => s.text).join("")).toBe(text);

    const hit0 = segs.find((s) => s.searchHit && s.start === 4);
    const hit1 = segs.find((s) => s.searchHit && s.start === 32);
    expect(hit0?.ann?.id).toBe("ann-1");
    expect(hit0?.searchActive).toBe(false);
    expect(hit1?.searchActive).toBe(true);
  });
});

describe("global search across highlights, notes, and colors", () => {
  const doc: DocumentRow = {
    id: "d1",
    userId: "u1",
    title: "Collected Essays",
    author: "A. Reader",
    sourceType: "markdown",
    mimeType: "text/markdown",
    byteSize: 200,
    status: "ready",
    error: null,
    warnings: [],
    summary: null,
    language: "en",
    coverGradient: "linear-gradient(135deg,#f4eee1,#b08a4e)",
    chapterCount: 1,
    wordCount: 50,
    charCount: 300,
    createdAt: 1,
    updatedAt: 1,
    lastReadAt: null,
    readingProgress: 0,
    lastChunkIndex: 0,
    favorite: false,
    tags: [],
    collection: null,
  };

  const bookmarks: BookmarkRow[] = [
    {
      id: "bm-1",
      userId: "u1",
      documentId: "d1",
      chunkIndex: 0,
      label: "Opening passage",
      note: "Revisit before seminar",
      createdAt: 1,
    },
  ];

  const annotations: AnnotationRow[] = [
    {
      id: "an-1",
      userId: "u1",
      documentId: "d1",
      chunkIndex: 0,
      start: 0,
      end: 10,
      text: "Quiet desk",
      note: "Metaphor for solitude",
      color: "ouro",
      createdAt: 1,
    },
  ];

  test("matches annotations by note, color keyword, and kind keyword", () => {
    expect(
      searchLibraryContent("solitude", [doc], [], bookmarks, annotations).marks[0]
        ?.id,
    ).toBe("an:an-1");
    expect(
      searchLibraryContent("ouro", [doc], [], bookmarks, annotations).marks[0]
        ?.id,
    ).toBe("an:an-1");
    expect(
      searchLibraryContent("highlight", [doc], [], bookmarks, annotations)
        .marks[0]?.id,
    ).toBe("an:an-1");
    expect(
      searchLibraryContent("bookmark", [doc], [], bookmarks, annotations)
        .marks[0]?.id,
    ).toBe("bm:bm-1");
  });
});

describe("Writing Desk Markdown and printable HTML export", () => {
  test("produces clean Markdown and XSS-safe HTML with slugged filenames", () => {
    const story = {
      title: 'A <script>alert(1)</script> Draft: Chapter IV',
      mode: "continue" as const,
      body: "## Morning\n\nHe opened the <b>letter</b> quietly.\n\nSecond paragraph.",
      createdAt: Date.UTC(2026, 11, 26),
    };

    expect(storySlug("The Lantern's Edge!")).toBe("the-lantern-s-edge");

    const md = formatStoryMarkdown(story);
    expect(md).toContain("# A <script>alert(1)</script> Draft: Chapter IV");
    expect(md).toContain("## Morning");
    expect(md).toContain("Second paragraph.");

    const html = formatStoryHtml(story);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>letter</b>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("<h2>Morning</h2>");
    expect(html).toContain("<p>Second paragraph.</p>");
    expect(html).toContain("@media print");
  });
});
