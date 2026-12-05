/**
 * Spaced-repetition (SM-2) flashcard scheduling & Markdown study-sheet export.
 *
 * All SRS state persists under `lemniscate:srs:v1` (automatically swept by
 * `clearAppStorageKeys()` during full-device erasure).
 */
import type { AnnotationRow, DocumentRow, Flashcard, StudyData } from "./types";

export type SrsRating = "again" | "hard" | "good" | "easy";

export interface SrsCardState {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: number;
  lastRating: SrsRating;
}

const SRS_KEY = "lemniscate:srs:v1";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Deterministic FNV-1a card hash so review history follows a card across sessions. */
export function cardKey(docId: string, card: Flashcard): string {
  const src = `${card.front.trim().toLowerCase()}|${card.back.trim().toLowerCase()}`;
  let h = 2166136261;
  for (let i = 0; i < src.length; i++) {
    h ^= src.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${docId}:${(h >>> 0).toString(36)}`;
}

/** Pure SM-2 scheduling step. */
export function scheduleSrs(
  prev: SrsCardState | undefined,
  rating: SrsRating,
  now = Date.now(),
): SrsCardState {
  const quality =
    rating === "again" ? 1 : rating === "hard" ? 3 : rating === "good" ? 4 : 5;
  let ease = prev?.easeFactor ?? 2.5;
  let reps = prev?.repetitions ?? 0;
  let interval = prev?.intervalDays ?? 0;

  if (quality < 3) {
    reps = 0;
    interval = 1;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 6;
    else interval = Math.max(1, Math.round(interval * ease));
    if (rating === "hard") interval = Math.max(1, Math.round(interval * 0.8));
    if (rating === "easy") interval = Math.max(2, Math.round(interval * 1.3));
    reps += 1;
  }

  ease = Math.max(
    1.3,
    Number((ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)),
  );

  return {
    intervalDays: interval,
    easeFactor: ease,
    repetitions: reps,
    nextReviewAt: now + interval * DAY_MS,
    lastRating: rating,
  };
}

export function loadSrsMap(): Record<string, SrsCardState> {
  try {
    const raw = localStorage.getItem(SRS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, SrsCardState>;
  } catch {
    return {};
  }
}

export function saveSrsRating(
  docId: string,
  card: Flashcard,
  rating: SrsRating,
  now = Date.now(),
): Record<string, SrsCardState> {
  const map = loadSrsMap();
  const key = cardKey(docId, card);
  map[key] = scheduleSrs(map[key], rating, now);
  try {
    localStorage.setItem(SRS_KEY, JSON.stringify(map));
  } catch {
    /* storage full */
  }
  return map;
}

export function summarizeDeckMastery(
  docId: string,
  cards: Flashcard[],
  map: Record<string, SrsCardState>,
  now = Date.now(),
): { total: number; due: number; mastered: number; pct: number } {
  const total = cards.length;
  if (total === 0) return { total: 0, due: 0, mastered: 0, pct: 0 };
  let due = 0;
  let mastered = 0;
  for (const c of cards) {
    const st = map[cardKey(docId, c)];
    if (!st || st.nextReviewAt <= now) due++;
    if (st && st.repetitions >= 2 && st.intervalDays >= 6) mastered++;
  }
  return { total, due, mastered, pct: Math.round((mastered / total) * 100) };
}

/** Build a clean Markdown study sheet from Ouro study artifacts + Reader annotations. */
export function buildStudyMarkdown(opts: {
  doc: Pick<DocumentRow, "title" | "author" | "wordCount" | "chapterCount">;
  scopeLabel: string;
  study?: Partial<StudyData>;
  annotations?: AnnotationRow[];
}): string {
  const lines: string[] = [];
  const { doc, scopeLabel, study, annotations } = opts;
  lines.push(`# ${doc.title}`);
  lines.push(
    `> ${doc.author || "Unknown author"} · Scope: ${scopeLabel} · Exported ${new Date().toISOString().slice(0, 10)}`,
  );
  lines.push("");

  if (study?.summary) {
    lines.push("## Summary", "", study.summary.trim(), "");
  }
  if (study?.objectives?.length) {
    lines.push("## Learning Objectives", "");
    for (const o of study.objectives) lines.push(`- ${o}`);
    lines.push("");
  }
  if (study?.guide?.length) {
    lines.push("## Close-Reading Guide", "");
    study.guide.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
    lines.push("");
  }
  if (study?.themes?.length) {
    lines.push("## Themes", "");
    for (const t of study.themes) lines.push(`- **${t.name}** — ${t.note}`);
    lines.push("");
  }
  if (study?.characters?.length) {
    lines.push("## Cast & Figures", "");
    for (const c of study.characters) lines.push(`- **${c.name}** — ${c.note}`);
    lines.push("");
  }
  if (study?.vocab?.length) {
    lines.push("## Vocabulary", "");
    for (const v of study.vocab) lines.push(`- **${v.term}**: ${v.context}`);
    lines.push("");
  }
  if (study?.cards?.length) {
    lines.push("## Flashcards", "");
    study.cards.forEach((c, i) => {
      lines.push(`### Card ${i + 1}: ${c.front}`, "", c.back, "");
    });
  }
  if (study?.quiz?.length) {
    lines.push("## Self-Check Quiz", "");
    study.quiz.forEach((q, i) => {
      lines.push(`${i + 1}. **${q.q}**`);
      q.options.forEach((opt, oi) => {
        const mark = oi === q.answer ? "[x]" : "[ ]";
        lines.push(`   - ${mark} ${opt}`);
      });
      if (q.why) lines.push(`   *Explanation:* ${q.why}`);
      lines.push("");
    });
  }
  if (study?.essays?.length) {
    lines.push("## Essay Prompts", "");
    study.essays.forEach((e, i) => lines.push(`${i + 1}. ${e}`));
    lines.push("");
  }
  if (annotations?.length) {
    lines.push("## Reader Highlights & Notes", "");
    for (const a of annotations) {
      lines.push(`> “${a.text.trim()}”`);
      if (a.note.trim()) lines.push(`> — *Note:* ${a.note.trim()}`);
      lines.push("");
    }
  }
  return lines.join("\n").trim() + "\n";
}
