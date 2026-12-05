import { describe, test, expect } from "bun:test";
import {
  cardKey,
  scheduleSrs,
  summarizeDeckMastery,
  buildStudyMarkdown,
  type SrsCardState,
} from "../src/lib/srs";
import { dateIso, readingSummary, type ReadingLog } from "../src/lib/reading-log";
import { searchLibraryContent, extractSnippet } from "../src/lib/search";
import { PROVIDERS, PROVIDER_IDS } from "../src/lib/providers";
import { defaultModelFor } from "../src/lib/meridian";
import { sanitizePrefs, DEFAULT_COMPANION_PRESETS } from "../src/lib/store";
import { resolveCoverImage, COVER_PRESETS } from "../src/lib/artwork";
import type {
  AnnotationRow,
  BookmarkRow,
  DocContentRow,
  DocumentRow,
  Flashcard,
} from "../src/lib/types";

describe("SM-2 spaced-repetition scheduler & Markdown study export", () => {
  const sampleCard: Flashcard = {
    front: "What is anagnorisis?",
    back: "The moment of critical discovery or recognition in a tragedy.",
  };

  test("cardKey is deterministic and case-insensitive", () => {
    const a = cardKey("doc-1", sampleCard);
    const b = cardKey("doc-1", {
      front: "  WHAT IS ANAGNORISIS? ",
      back: "the moment of critical discovery or recognition in a tragedy.",
    });
    expect(a).toBe(b);
    expect(a.startsWith("doc-1:")).toBe(true);
  });

  test("scheduleSrs progresses intervals on good/easy and resets on again", () => {
    const t0 = 1_700_000_000_000;
    const r1 = scheduleSrs(undefined, "good", t0);
    expect(r1.repetitions).toBe(1);
    expect(r1.intervalDays).toBe(1);
    expect(r1.nextReviewAt).toBeGreaterThan(t0);

    const r2 = scheduleSrs(r1, "good", t0);
    expect(r2.repetitions).toBe(2);
    expect(r2.intervalDays).toBe(6);

    const r3 = scheduleSrs(r2, "easy", t0);
    expect(r3.repetitions).toBe(3);
    expect(r3.intervalDays).toBeGreaterThan(6);
    expect(r3.easeFactor).toBeGreaterThanOrEqual(r2.easeFactor);

    const lapsed = scheduleSrs(r3, "again", t0);
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.intervalDays).toBe(1);
    expect(lapsed.easeFactor).toBeGreaterThanOrEqual(1.3);
  });

  test("summarizeDeckMastery counts due and mastered cards", () => {
    const now = 1_700_000_000_000;
    const c1: Flashcard = { front: "Q1", back: "A1" };
    const c2: Flashcard = { front: "Q2", back: "A2" };
    const masteredState: SrsCardState = {
      intervalDays: 8,
      easeFactor: 2.5,
      repetitions: 2,
      nextReviewAt: now + 8 * 86_400_000,
      lastRating: "good",
    };
    const map: Record<string, SrsCardState> = {
      [cardKey("doc-1", c1)]: masteredState,
    };
    const summary = summarizeDeckMastery("doc-1", [c1, c2], map, now);
    expect(summary.total).toBe(2);
    expect(summary.mastered).toBe(1);
    expect(summary.due).toBe(1);
    expect(summary.pct).toBe(50);
  });

  test("buildStudyMarkdown includes study artifacts and reader annotations", () => {
    const md = buildStudyMarkdown({
      doc: {
        title: "Poetics",
        author: "Aristotle",
        wordCount: 14_000,
        chapterCount: 6,
      },
      scopeLabel: "Whole book",
      study: {
        summary: "An inquiry into dramatic form and catharsis.",
        objectives: ["Distinguish tragedy from epic"],
        guide: ["Read chapters 6–11 closely"],
        themes: [{ name: "Catharsis", note: "Purging of pity and fear." }],
        characters: [{ name: "Oedipus", note: "Exemplar of tragic reversal." }],
        vocab: [{ term: "Hamartia", context: "Tragic error of judgment." }],
        cards: [sampleCard],
        quiz: [
          {
            q: "Which element is the soul of tragedy?",
            options: ["Spectacle", "Plot", "Diction"],
            answer: 1,
            why: "Aristotle ranks mythos (plot) first.",
          },
        ],
        essays: ["Compare peripeteia and anagnorisis."],
      },
      annotations: [
        {
          id: "an-1",
          documentId: "doc-1",
          userId: "u1",
          chunkIndex: 2,
          text: "Tragedy is an imitation of an action.",
          note: "Foundational definition.",
          color: "gold",
          createdAt: 1,
        },
      ],
    });
    expect(md).toContain("# Poetics");
    expect(md).toContain("## Summary");
    expect(md).toContain("## Learning Objectives");
    expect(md).toContain("## Close-Reading Guide");
    expect(md).toContain("## Themes");
    expect(md).toContain("## Cast & Figures");
    expect(md).toContain("## Vocabulary");
    expect(md).toContain("## Flashcards");
    expect(md).toContain("## Self-Check Quiz");
    expect(md).toContain("- [x] Plot");
    expect(md).toContain("## Essay Prompts");
    expect(md).toContain("## Reader Highlights & Notes");
    expect(md).toContain("Foundational definition.");
  });
});

describe("Daily reading-log summary and streak computation", () => {
  test("computes today minutes, goalPct, weekMinutes, and consecutive streak", () => {
    const now = new Date("2026-06-15T14:00:00Z");
    const day = (offset: number) => {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      return dateIso(d);
    };
    const log: ReadingLog = {
      [day(0)]: 900, // 15 min today
      [day(1)]: 1200, // 20 min yesterday
      [day(2)]: 600, // 10 min 2 days ago
      [day(4)]: 1800, // gap at day(3), still within 7-day window
    };
    const s = readingSummary(30, log, now);
    expect(s.todayMinutes).toBe(15);
    expect(s.goalPct).toBe(50);
    expect(s.streakDays).toBe(3);
    expect(s.weekMinutes).toBe(75);
  });
});

describe("Cross-book search engine", () => {
  const docs: DocumentRow[] = [
    {
      id: "d1",
      userId: "u1",
      title: "The Sea Lighthouse",
      author: "Clara Vance",
      sourceType: "epub",
      byteSize: 12000,
      wordCount: 4500,
      chapterCount: 2,
      status: "ready",
      readingProgress: 40,
      lastChunkIndex: 1,
      lastReadAt: 100,
      favorite: true,
      collection: "Maritime",
      tags: ["ocean", "fog"],
      summary: "A quiet keeper watches the harbor beacon.",
      coverHue: 42,
      createdAt: 10,
      updatedAt: 20,
    },
  ];
  const contents: DocContentRow[] = [
    {
      id: "d1",
      chapters: [
        {
          id: "c0",
          index: 0,
          title: "Chapter I · Breakwater",
          startChunk: 0,
          chunks: [
            { index: 0, text: "Salt spray dusted the lantern room glass." },
            { index: 1, text: "The brass lens turned slowly across the harbor." },
          ],
        },
        {
          id: "c1",
          index: 1,
          title: "Chapter II · Low Tide",
          startChunk: 2,
          chunks: [
            {
              index: 0,
              text: "An antique astrolabe rested beside the harbor logbook.",
            },
          ],
        },
      ],
    },
  ];
  const bookmarks: BookmarkRow[] = [
    {
      id: "b1",
      documentId: "d1",
      userId: "u1",
      chunkIndex: 1,
      label: "Brass lens entry",
      note: "Mentions the astrolabe calibration",
      createdAt: 50,
    },
  ];
  const annotations: AnnotationRow[] = [
    {
      id: "a1",
      documentId: "d1",
      userId: "u1",
      chunkIndex: 2,
      text: "An antique astrolabe rested beside the harbor logbook.",
      note: "Symbol of navigation",
      color: "gold",
      createdAt: 60,
    },
  ];

  test("extracts snippets cleanly", () => {
    const sn = extractSnippet("  The   antique   astrolabe  shone brightly. ", "astrolabe", 10);
    expect(sn.toLowerCase()).toContain("astrolabe");
  });

  test("returns books, marks, and exact global chunk indices for passages", () => {
    const res = searchLibraryContent("astrolabe", docs, contents, bookmarks, annotations);
    expect(res.marks.length).toBe(2);
    expect(res.passages.length).toBe(1);
    expect(res.passages[0]?.chunkIndex).toBe(2);
    expect(res.passages[0]?.chapterTitle).toBe("Chapter II · Low Tide");

    const byTitle = searchLibraryContent("lighthouse", docs, contents, bookmarks, annotations);
    expect(byTitle.books.length).toBe(1);
    expect(byTitle.books[0]?.doc.id).toBe("d1");
  });
});

describe("Upgraded 6-provider model catalogs & Meridian defaults", () => {
  test("every provider has a non-empty free catalog and bot defaults", () => {
    for (const id of PROVIDER_IDS) {
      const p = PROVIDERS[id];
      expect(p.knownFreeModels.length).toBeGreaterThanOrEqual(3);
      expect(p.defaultModel.length).toBeGreaterThan(0);
      expect(p.defaultModelsByBot?.luma).toBeTruthy();
      expect(p.defaultModelsByBot?.ouro).toBeTruthy();
      expect(p.defaultModelsByBot?.ankaa).toBeTruthy();
    }
  });

  test("Gemini catalog ships Gemini 4 & 3.1 models and bot-specific routing", () => {
    expect(PROVIDERS.gemini.knownFreeModels).toContain("gemini-4-hydrogen");
    expect(PROVIDERS.gemini.knownFreeModels).toContain("gemini-4-neon");
    expect(PROVIDERS.gemini.knownFreeModels).toContain("gemini-4-carbon");
    expect(PROVIDERS.gemini.knownFreeModels).toContain("gemini-3.1-flash-lite");
    expect(defaultModelFor("gemini", "luma")).toBe("gemini-4-hydrogen");
    expect(defaultModelFor("gemini", "ouro")).toBe("gemini-4-neon");
    expect(defaultModelFor("gemini", "ankaa")).toBe("gemini-4-carbon");
  });

  test("xAI ships Grok 4.7 and 4.20", () => {
    expect(PROVIDERS.xai.knownFreeModels).toContain("grok-4.7");
    expect(PROVIDERS.xai.knownFreeModels).toContain("grok-4.20-non-reasoning");
  });
});

describe("Prefs sanitization & cover preset validation", () => {
  test("clamps reading goals, deduplicates collections, and validates presets", () => {
    const p = sanitizePrefs({
      readingGoal: { dailyMinutes: 9999, weeklyBooks: -5 },
      collections: ["  Classics ", "Classics", "", "Philosophy"],
      companionPresets: [
        {
          id: "custom-1",
          bot: "luma",
          name: "  Socratic  ",
          systemPrompt: "Ask probing questions.",
          temperature: 99,
        },
        // Invalid bot should be dropped
        {
          id: "bad-1",
          bot: "unknown",
          name: "Bad",
          systemPrompt: "nope",
          temperature: 0.5,
        },
      ],
      activePresetByBot: {
        luma: "custom-1",
        ouro: "nonexistent-id",
      },
    });
    expect(p.readingGoal.dailyMinutes).toBe(360);
    expect(p.readingGoal.weeklyBooks).toBe(1);
    expect(p.collections).toEqual(["Classics", "Philosophy"]);
    expect(p.companionPresets.length).toBe(1);
    expect(p.companionPresets[0]?.temperature).toBe(1.4);
    expect(p.activePresetByBot.luma).toBe("custom-1");
    expect(p.activePresetByBot.ouro).toBeUndefined();
    expect(DEFAULT_COMPANION_PRESETS.length).toBeGreaterThanOrEqual(4);
  });

  test("resolveCoverImage accepts presets and safe data URLs, rejects arbitrary URLs", () => {
    expect(COVER_PRESETS.length).toBe(6);
    expect(resolveCoverImage("preset:bookplate")).toBeTruthy();
    expect(resolveCoverImage("data:image/jpeg;base64,/9j/4AAQ")).toBe(
      "data:image/jpeg;base64,/9j/4AAQ",
    );
    expect(resolveCoverImage("javascript:alert(1)")).toBeNull();
    expect(resolveCoverImage("https://evil.example/track.png")).toBeNull();
    expect(resolveCoverImage(null)).toBeNull();
  });
});
