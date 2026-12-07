"use client";

import { useMemo, useState, useEffect } from "react";
import {
  UploadSimple,
  Books,
  ArrowRight,
  BookOpen,
  ChatCircleDots,
  ChartBar,
  PenNib,
  Clock,
  CaretRight,
  Key,
  X,
  ArrowUpRight,
  Highlighter,
  Info,
  Shuffle,
  SlidersHorizontal,
  Fire,
} from "@phosphor-icons/react";
import { useNav, usePrefs, useShallow, toast } from "../lib/store";
import { useDocuments, useActivity, useQuery, useDocContent } from "../lib/data";
import { idbLatestByComposite, getUserId } from "../lib/db";
import { CARD_QUOTES, useSessionPicks } from "../lib/quotes";
import { aiConfigured } from "../lib/ai";
import { ARTWORK } from "../lib/artwork";
import { loadReadingLog, readingSummary } from "../lib/reading-log";
import { fmtWords, timeAgo } from "../lib/utils";
import {
  Button,
  IconBtn,
  ProgressRing,
  Skeleton,
  Reveal,
  Dialog,
} from "../components/ui";
import { CoverArt, ActivityLine, LazyNumberFlow } from "../components/bits";
import { LumaSigil, OuroSigil, AnkaaSigil } from "../components/sigils";
import type { AnnotationRow, DocumentRow } from "../lib/types";

const today = () =>
  new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

function chapterOf(doc: DocumentRow, chunkCounts: number[]): number {
  let acc = 0;
  for (let i = 0; i < chunkCounts.length; i++) {
    acc += chunkCounts[i] ?? 0;
    if (doc.lastChunkIndex < acc) return i;
  }
  return Math.max(0, chunkCounts.length - 1);
}

function minutesLeft(doc: DocumentRow): number {
  return Math.max(
    1,
    Math.round(((100 - doc.readingProgress) / 100) * (doc.wordCount / 230)),
  );
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function heatClass(count: number): string {
  if (count <= 0) return "bg-ink-800 border border-ink-700/70";
  if (count === 1) return "bg-gold-600/55";
  if (count === 2) return "bg-gold-500/80";
  return "bg-gold-500";
}

const WHISPER_DISMISSED_KEY = "lemniscate:whisper-dismissed";

function CompanionWhisper() {
  const go = useNav((s) => s.go);
  const [dismissed, setDismissed] = useState(true);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    setDismissed(localStorage.getItem(WHISPER_DISMISSED_KEY) === "1");
    setConnected(aiConfigured());
  }, []);

  useEffect(() => {
    const onFocus = () => setConnected(aiConfigured());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  if (connected || dismissed) return null;

  const dismiss = () => {
    localStorage.setItem(WHISPER_DISMISSED_KEY, "1");
    setDismissed(true);
  };

  return (
    <Reveal delay={0.03}>
      <div className="relative mt-6 rounded-xl border border-ink-700 bg-ink-850 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 items-start">
          <div className="flex items-center -space-x-2 shrink-0 pt-0.5">
            {[
              { c: "#9a6c20", n: "Luma", Icon: LumaSigil },
              { c: "#2f6e5e", n: "Ouro", Icon: OuroSigil },
              { c: "#b45e29", n: "Ankaa", Icon: AnkaaSigil },
            ].map(({ c, n, Icon }, i) => (
              <span
                key={n}
                className="w-8 h-8 rounded-lg border-2 border-ink-850 flex items-center justify-center text-[#fbf9f5]"
                style={{ background: c, zIndex: 3 - i }}
                aria-hidden
              >
                <Icon className="w-4 h-4" />
              </span>
            ))}
          </div>

          <div className="flex-1 min-w-0 pr-6">
            <h2 className="font-display font-medium text-lg text-mist-100 leading-snug">
              Companions are running in offline Anchor mode
            </h2>
            <p className="mt-1.5 text-sm text-mist-400 leading-relaxed max-w-2xl">
              Luma, Ouro, and Ankaa currently answer on-device using Anchor.
              Connect a free API key (OpenRouter, Gemini, Grok, or Groq) for
              streaming conversations, deep study sets, and long-form drafts.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                variant="gold"
                size="sm"
                onClick={() => go("settings", { sub: "ai" })}
              >
                <Key className="w-3.5 h-3.5" />
                Connect a provider
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Button>
              <button
                type="button"
                onClick={dismiss}
                className="text-xs font-medium text-mist-500 hover:text-mist-200 transition-colors h-8 px-2"
              >
                Dismiss
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            className="absolute top-4 right-4 w-7 h-7 rounded-lg flex items-center justify-center text-mist-500 hover:text-mist-100 hover:bg-ink-800 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </Reveal>
  );
}

function SectionHead({
  title,
  onSeeAll,
  seeAllLabel = "See all",
}: {
  title: string;
  onSeeAll: () => void;
  seeAllLabel?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-4 mb-5">
      <h2 className="font-display font-medium text-[1.4rem] sm:text-2xl text-mist-100">
        {title}
      </h2>
      <button
        type="button"
        onClick={onSeeAll}
        className="text-xs font-medium text-gold-400 hover:text-gold-300 inline-flex items-center gap-1.5 transition-colors h-9 shrink-0 whitespace-nowrap"
      >
        {seeAllLabel}
        <ArrowRight className="w-3.5 h-3.5" aria-hidden />
      </button>
    </div>
  );
}

function HeroBanner({
  name,
  connected,
  onUpload,
  onLibrary,
}: {
  name: string;
  connected: boolean;
  onUpload: () => void;
  onLibrary: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const eyebrow = name
    ? `Welcome back, ${name}`
    : "Welcome to your reading room";
  const picks = useSessionPicks(CARD_QUOTES, 1, 1);
  const quote = picks?.[0];

  return (
    <section aria-label="Welcome banner">
      <div className="panel rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Left: Crisp daylight editorial greeting */}
        <div className="p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-mist-500">
              {eyebrow} · {today()}
            </p>
            <h1 className="mt-3.5 font-display font-medium text-[2.2rem] sm:text-4xl lg:text-[2.85rem] leading-[1.08] text-mist-100 tracking-tight text-balance">
              Your quiet study,{" "}
              <span className="italic text-gold-400">on paper and ink</span>.
            </h1>
            <p className="mt-3.5 text-sm sm:text-[15px] text-mist-400 leading-relaxed max-w-lg">
              Import your books, read without noise, and keep marginalia
              grounded in the text. Every file lives privately on this device.
            </p>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button variant="gold" size="md" onClick={onUpload}>
              <UploadSimple className="w-4 h-4" />
              Import document
            </Button>
            <Button variant="outline" size="md" onClick={onLibrary}>
              <Books className="w-4 h-4" />
              Open library
            </Button>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.1em] text-mist-500 ml-1">
              <ChatCircleDots className="w-3.5 h-3.5 text-gold-500 shrink-0" />
              {connected ? "Companions online" : "Anchor offline mode"}
            </span>
          </div>
        </div>

        {/* Right: Sunlit architectural study still + archival quote card */}
        <div className="relative min-h-[15rem] lg:min-h-[18rem] bg-ink-875 border-t lg:border-t-0 lg:border-l border-ink-700 overflow-hidden">
          {!imgFailed ? (
            <img
              src={ARTWORK.morningStudy}
              alt="Sunlit library study table with linen curtains, stacked clothbound books, and morning coffee"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full"
              style={{
                background:
                  "linear-gradient(135deg, var(--color-ink-800), var(--color-ink-875))",
              }}
            />
          )}
          {quote && (
            <aside className="paper rounded-lg p-4 sm:p-5 absolute bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-[270px]">
              <p className="font-display italic text-[14px] leading-snug text-paper-ink">
                &ldquo;{quote.text}&rdquo;
              </p>
              <p className="mt-2 text-[10px] font-mono uppercase tracking-[0.14em] text-paper-ink-soft">
                {quote.source}
              </p>
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}

function GlanceTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  const numeric = Number(value);
  const isCount = value.trim() !== "" && Number.isFinite(numeric);
  return (
    <div className="bg-ink-850 hairline rounded-xl p-4 sm:p-5 min-w-0">
      <dt className="text-[11px] font-mono uppercase tracking-[0.12em] text-mist-500">
        {label}
      </dt>
      <dd className="font-display font-medium text-2xl sm:text-[1.8rem] leading-none text-mist-100 tabular-nums mt-2.5 truncate">
        {isCount ? <LazyNumberFlow value={numeric} /> : value}
      </dd>
      {sub && <dd className="text-xs text-mist-500 mt-1.5">{sub}</dd>}
    </div>
  );
}

function ContinueCard({
  doc,
  onOpen,
  onLibrary,
}: {
  doc: DocumentRow;
  onOpen: (id: string) => void;
  onLibrary: () => void;
}) {
  const content = useDocContent(doc.id);
  const chunkCounts =
    content.data?.chapters.map((c) => c.chunks.length) ??
    Array.from({ length: doc.chapterCount }, () => 0);
  const chapterTitle =
    content.data?.chapters[chapterOf(doc, chunkCounts)]?.title?.trim() ?? "";

  return (
    <article className="bg-ink-850 hairline rounded-xl p-4 sm:p-5 hover-lift">
      <div className="flex gap-4 sm:gap-5">
        <button
          type="button"
          onClick={() => onOpen(doc.id)}
          className="shrink-0 focus-visible:outline-none group/cover"
          aria-label={`Continue reading ${doc.title}`}
        >
          <CoverArt
            doc={doc}
            className="w-16 sm:w-20 h-24 sm:h-30 rounded-lg transition-transform duration-200 group-hover/cover:-translate-y-0.5"
          />
        </button>
        <div className="min-w-0 flex-1 flex flex-col">
          <h3 className="font-display font-medium text-base text-mist-100 truncate">
            {doc.title}
          </h3>
          <p className="text-xs text-mist-500 mt-0.5 truncate">
            {doc.author || doc.sourceType.toUpperCase()}
          </p>
          <p className="mt-2 text-xs text-mist-400 flex items-center gap-1.5 min-w-0 tabular-nums">
            <Clock className="w-3.5 h-3.5 shrink-0 text-gold-500" aria-hidden />
            <span className="truncate">
              Chapter {chapterOf(doc, chunkCounts) + 1} of {doc.chapterCount} ·{" "}
              {minutesLeft(doc)} min left
            </span>
          </p>
          {chapterTitle && doc.chapterCount > 1 && (
            <p
              className="text-xs text-mist-500 mt-1 truncate pl-5"
              title={chapterTitle}
            >
              {chapterTitle}
            </p>
          )}
          <div className="mt-auto pt-3">
            <div className="flex items-center gap-2.5">
              <div
                className="h-1 flex-1 rounded-full bg-ink-800 overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.round(doc.readingProgress)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${doc.title} progress`}
              >
                <div
                  className="h-full rounded-full bg-gold-500 transition-[width] duration-300 ease-out"
                  style={{ width: `${Math.min(100, doc.readingProgress)}%` }}
                />
              </div>
              <span className="text-[11px] font-mono text-mist-500 tabular-nums shrink-0">
                {Math.round(doc.readingProgress)}%
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button variant="gold" size="sm" onClick={() => onOpen(doc.id)}>
                <BookOpen className="w-3.5 h-3.5" />
                Continue reading
              </Button>
              <IconBtn label="Open in library" onClick={onLibrary}>
                <Info className="w-4 h-4" />
              </IconBtn>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function ActionRow({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-ink-800 transition-colors group disabled:opacity-40 disabled:pointer-events-none"
    >
      <span className="w-8 h-8 rounded-lg border border-ink-700 bg-ink-875 flex items-center justify-center text-gold-500 shrink-0">
        <Icon className="w-4 h-4" />
      </span>
      <span className="flex-1 text-[13px] font-medium text-mist-200 group-hover:text-mist-100 transition-colors min-w-0 truncate">
        {label}
      </span>
      <CaretRight className="w-3.5 h-3.5 text-mist-500 shrink-0" aria-hidden />
    </button>
  );
}

export default function Dashboard() {
  const { go, openDoc } = useNav(
    useShallow((s) => ({ go: s.go, openDoc: s.openDoc })),
  );
  const docsQ = useDocuments();
  const actQ = useActivity(500);
  const connected = aiConfigured();
  const { name, readingGoal, setPrefs } = usePrefs(
    useShallow((s) => ({
      name: s.prefs.profile.name.trim(),
      readingGoal: s.prefs.readingGoal,
      setPrefs: s.setPrefs,
    })),
  );
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [dailyDraft, setDailyDraft] = useState(readingGoal.dailyMinutes);
  const [weeklyDraft, setWeeklyDraft] = useState(readingGoal.weeklyBooks);
  const [logTick, setLogTick] = useState(0);

  useEffect(() => {
    const refresh = () => setLogTick((t) => t + 1);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const docs = useMemo(() => docsQ.data ?? [], [docsQ.data]);
  const ready = useMemo(() => docs.filter((d) => d.status === "ready"), [docs]);
  const current = useMemo(
    () =>
      ready
        .filter((d) => d.readingProgress > 0 && d.readingProgress < 99.5)
        .sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0)),
    [ready],
  );
  const upNext = useMemo(
    () =>
      ready
        .filter((d) => d.readingProgress === 0)
        .sort((a, b) => b.createdAt - a.createdAt),
    [ready],
  );
  const finished = useMemo(
    () => ready.filter((d) => d.readingProgress >= 99.5),
    [ready],
  );
  const totalWords = useMemo(
    () => ready.reduce((a, d) => a + d.wordCount, 0),
    [ready],
  );
  const totalChapters = useMemo(
    () => ready.reduce((a, d) => a + d.chapterCount, 0),
    [ready],
  );

  const notesQ = useQuery(
    () =>
      idbLatestByComposite<AnnotationRow>(
        "annotations",
        "by_user_ts",
        getUserId(),
        3,
      ),
    [],
    ["annotations"],
  );
  const notes = notesQ.data ?? [];

  const borrowedPicks = useSessionPicks(CARD_QUOTES, 1, 2);
  const borrowedQuote = borrowedPicks?.[0];

  const activity = useMemo(() => actQ.data ?? [], [actQ.data]);
  const dayCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of activity) {
      const k = dayKey(a.createdAt);
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [activity]);
  const streak = useMemo(() => {
    const has = (offsetDays: number) => {
      const d = new Date();
      d.setDate(d.getDate() - offsetDays);
      return (
        (dayCounts.get(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`) ??
          0) > 0
      );
    };
    if (!has(0) && !has(1)) return 0;
    let n = has(0) ? 0 : 1;
    while (has(n)) n++;
    return n;
  }, [dayCounts]);
  const daysThisYear = useMemo(() => {
    const year = new Date().getFullYear();
    const days = new Set<string>();
    for (const a of activity) {
      if (new Date(a.createdAt).getFullYear() === year)
        days.add(dayKey(a.createdAt));
    }
    return days.size;
  }, [activity]);
  const heatCells = useMemo(() => {
    const cells: number[] = [];
    for (let i = 103; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      cells.push(
        dayCounts.get(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`) ?? 0,
      );
    }
    return cells;
  }, [dayCounts]);

  const logSummary = useMemo(() => {
    void logTick;
    return readingSummary(readingGoal.dailyMinutes, loadReadingLog());
  }, [readingGoal.dailyMinutes, logTick]);

  const weeklyFinished = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86_400_000;
    return finished.filter((d) => (d.lastReadAt ?? d.createdAt) >= weekAgo).length;
  }, [finished]);

  const bestStreak = Math.max(streak, logSummary.streakDays);
  const shelf = useMemo(
    () => [...current, ...upNext, ...finished].slice(0, 6),
    [current, upNext, finished],
  );
  const randomDoc = () => ready[Math.floor(Math.random() * ready.length)];

  const openGoalEditor = () => {
    setDailyDraft(readingGoal.dailyMinutes);
    setWeeklyDraft(readingGoal.weeklyBooks);
    setGoalDialogOpen(true);
  };

  const saveGoals = () => {
    const dailyMinutes = Math.max(5, Math.min(240, Math.round(dailyDraft)));
    const weeklyBooks = Math.max(1, Math.min(14, Math.round(weeklyDraft)));
    setPrefs({ readingGoal: { dailyMinutes, weeklyBooks } });
    setGoalDialogOpen(false);
    toast("success", `Reading goals updated: ${dailyMinutes} min/day · ${weeklyBooks} book${weeklyBooks === 1 ? "" : "s"}/week.`);
  };

  if (docsQ.loading) {
    return (
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <Skeleton className="h-64 sm:h-72 rounded-xl mb-6" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-6">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
      <Reveal>
        <HeroBanner
          name={name}
          connected={connected}
          onUpload={() => go("upload")}
          onLibrary={() => go("library")}
        />
      </Reveal>

      <CompanionWhisper />

      {/* Shelf metrics ledger */}
      <Reveal delay={0.04} className="mt-7 sm:mt-8">
        <dl
          className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4"
          aria-label="Library at a glance"
        >
          <GlanceTile
            label="Documents"
            value={String(ready.length)}
            sub={`${finished.length} finished`}
          />
          <GlanceTile
            label="Words shelved"
            value={fmtWords(totalWords).replace(" words", "")}
            sub="on this device"
          />
          <GlanceTile
            label="Chapters"
            value={String(totalChapters)}
            sub="across the shelf"
          />
          <GlanceTile
            label="Reading streak"
            value={String(bestStreak)}
            sub={bestStreak === 1 ? "day in a row" : "days in a row"}
          />
        </dl>
      </Reveal>

      {/* Continue reading */}
      <Reveal delay={0.05} className="mt-10 sm:mt-12">
        <section aria-label="Continue reading">
          <SectionHead title="Continue reading" onSeeAll={() => go("library")} />
          {current.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
              {current.slice(0, 4).map((d) => (
                <ContinueCard
                  key={d.id}
                  doc={d}
                  onOpen={openDoc}
                  onLibrary={() => go("library")}
                />
              ))}
            </div>
          ) : (
            <div className="bg-ink-850 hairline rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-8">
              <div className="min-w-0 flex-1">
                <p className="font-display italic text-xl sm:text-2xl text-mist-100">
                  {ready.length > 0
                    ? "Everything on the shelf is finished."
                    : "Nothing open yet"}
                </p>
                <p className="text-sm text-mist-400 mt-1.5 leading-relaxed">
                  {ready.length > 0
                    ? "Pick a title from your library below and settle in."
                    : "Import a document and it will wait for you here, mid-sentence."}
                </p>
              </div>
              {ready.length > 0 ? (
                <Button
                  variant="outline"
                  onClick={() => go("library")}
                  className="shrink-0"
                >
                  <Books className="w-4 h-4" />
                  Browse library
                </Button>
              ) : (
                <Button
                  variant="gold"
                  onClick={() => go("upload")}
                  className="shrink-0"
                >
                  <UploadSimple className="w-4 h-4" />
                  Import document
                </Button>
              )}
            </div>
          )}
        </section>
      </Reveal>

      {/* Library shelf preview */}
      <Reveal delay={0.05} className="mt-10 sm:mt-12">
        <section aria-label="Your library">
          <SectionHead title="Your library" onSeeAll={() => go("library")} />
          {shelf.length === 0 ? (
            <div className="bg-ink-850 hairline rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 sm:gap-8">
              <p className="font-display italic text-lg sm:text-xl text-mist-200 text-center sm:text-left flex-1 leading-relaxed">
                The first book is the quietest guest. Add a PDF, EPUB, or
                Markdown file and your shelf builds itself from there.
              </p>
              <button
                type="button"
                onClick={() => go("upload")}
                className="shrink-0 w-36 aspect-[2/3] rounded-lg border border-dashed border-ink-600 hover:border-gold-500 transition-colors flex flex-col items-center justify-center gap-2.5 text-mist-500 hover:text-gold-400"
                aria-label="Add a document"
              >
                <UploadSimple className="w-5 h-5" aria-hidden />
                <span className="text-xs text-center px-3 leading-snug">
                  Add PDF or EPUB
                </span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 sm:gap-5">
              {shelf.slice(0, 5).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => openDoc(d.id)}
                  className="group text-left focus-visible:outline-none"
                  aria-label={`Open ${d.title}`}
                >
                  <div className="relative transition-transform duration-200 group-hover:-translate-y-1">
                    <CoverArt
                      doc={d}
                      className="w-full aspect-[2/3] rounded-lg"
                    />
                  </div>
                  <p className="mt-2.5 text-xs font-medium text-mist-100 leading-snug line-clamp-1 group-hover:text-gold-400 transition-colors">
                    {d.title}
                  </p>
                  <p className="text-[11px] font-mono text-mist-500 mt-0.5 line-clamp-1 tabular-nums">
                    {Math.round(d.readingProgress)}% ·{" "}
                    {d.sourceType.toUpperCase()}
                  </p>
                </button>
              ))}
              <button
                type="button"
                onClick={() => go("upload")}
                className="rounded-lg border border-dashed border-ink-600 hover:border-gold-500 transition-colors aspect-[2/3] flex flex-col items-center justify-center gap-2 text-mist-500 hover:text-gold-400"
                aria-label="Add a document"
              >
                <UploadSimple className="w-5 h-5" aria-hidden />
                <span className="text-xs text-center px-3 leading-snug">
                  Add document
                </span>
              </button>
            </div>
          )}
        </section>
      </Reveal>

      {/* Activity, Reading goals, Quick actions */}
      <Reveal delay={0.05} className="mt-10 sm:mt-12">
        <section aria-label="Activity, goals and quick actions">
          <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-3">
            {/* Activity heatmap */}
            <div className="bg-ink-850 hairline rounded-xl p-5">
              <h3 className="font-display font-medium text-lg text-mist-100">
                Reading activity
              </h3>
              {activity.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-10">
                  <div className="w-11 h-11 rounded-xl border border-ink-700 bg-ink-875 flex items-center justify-center text-mist-500 mb-3">
                    <ChartBar className="w-5 h-5" />
                  </div>
                  <p className="text-sm text-mist-300">No activity yet.</p>
                  <p className="text-xs text-mist-500 mt-1">
                    Your reading days will gather here.
                  </p>
                </div>
              ) : (
                <>
                  <div
                    className="mt-4 flex gap-1 overflow-x-auto pb-1"
                    role="img"
                    aria-label={`Reading activity over the last ${heatCells.length} days, ${daysThisYear} active days this year`}
                  >
                    {Array.from({ length: 13 }, (_, col) => (
                      <div key={col} className="flex flex-col gap-1">
                        {heatCells
                          .slice(col * 8, col * 8 + 8)
                          .map((count, row) => (
                            <span
                              key={row}
                              className={`w-3 h-3 rounded-[2px] ${heatClass(count)}`}
                            />
                          ))}
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-mist-500 tabular-nums">
                    {daysThisYear > 0
                      ? `${daysThisYear} ${daysThisYear === 1 ? "day" : "days"} read this year`
                      : "Your reading days will gather here."}
                  </p>
                  <div className="mt-4 pt-4 border-t border-ink-700">
                    <div className="space-y-0.5">
                      {activity.slice(0, 3).map((a) => (
                        <ActivityLine
                          key={a.id}
                          row={a}
                          onOpen={openDoc}
                          dense
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Reading goals ring */}
            <div className="bg-ink-850 hairline rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-medium text-lg text-mist-100">
                  Reading goals
                </h3>
                <button
                  type="button"
                  onClick={openGoalEditor}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-gold-400 hover:text-gold-300 transition-colors px-2 py-1 rounded-md hover:bg-ink-800"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>
              <div className="flex-1 flex items-center justify-center py-5">
                <ProgressRing
                  value={logSummary.goalPct}
                  size={136}
                  stroke={9}
                  tone={logSummary.goalPct >= 100 ? "ok" : "gold"}
                  label={
                    <div className="text-center">
                      <span className="font-display font-medium text-[1.55rem] leading-none text-mist-100 tabular-nums block">
                        {logSummary.todayMinutes}
                        <span className="text-xs font-mono text-mist-500">
                          /{readingGoal.dailyMinutes}m
                        </span>
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-mist-500 mt-1 block">
                        Today
                      </span>
                    </div>
                  }
                />
              </div>
              <div className="space-y-1.5 text-center">
                <p className="text-xs text-mist-300 tabular-nums flex items-center justify-center gap-1.5">
                  <Fire className="w-3.5 h-3.5 text-gold-500 shrink-0" />
                  <span>
                    {bestStreak} {bestStreak === 1 ? "day" : "days"} streak ·{" "}
                    {logSummary.weekMinutes}m this week
                  </span>
                </p>
                <p className="text-xs text-mist-500 tabular-nums">
                  {weeklyFinished}/{readingGoal.weeklyBooks} weekly{" "}
                  {readingGoal.weeklyBooks === 1 ? "book" : "books"} ·{" "}
                  {finished.length}/{ready.length} shelf finished
                </p>
              </div>
            </div>

            {/* Quick actions */}
            <div className="bg-ink-850 hairline rounded-xl p-5 flex flex-col">
              <h3 className="font-display font-medium text-lg text-mist-100">
                Quick actions
              </h3>
              <div className="mt-3 -mx-2 flex-1">
                <ActionRow
                  icon={UploadSimple}
                  label="Import a document"
                  onClick={() => go("upload")}
                />
                <ActionRow
                  icon={Shuffle}
                  label={
                    ready.length > 0 ? "Open a random book" : "No books yet"
                  }
                  disabled={ready.length === 0}
                  onClick={() => {
                    const pick = randomDoc();
                    if (pick) openDoc(pick.id);
                  }}
                />
                <ActionRow
                  icon={ChartBar}
                  label="View reading insights"
                  onClick={() => go("analytics")}
                />
                <ActionRow
                  icon={PenNib}
                  label="Open writing desk"
                  onClick={() => go("create")}
                />
              </div>
              <div className="mt-4 pt-4 border-t border-ink-700 flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg border border-ink-700 bg-ink-875 flex items-center justify-center text-gold-500 shrink-0">
                  <ChatCircleDots className="w-4 h-4" />
                </span>
                <p className="text-xs text-mist-500 leading-relaxed flex-1 min-w-0">
                  {connected
                    ? "Live provider connected for companions."
                    : "Running on-device Anchor engine."}
                </p>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => go("settings", { sub: "ai" })}
                  className="shrink-0"
                >
                  {connected ? "Manage" : "Set up"}
                </Button>
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      {/* Notes & marginalia */}
      <Reveal delay={0.05} className="mt-10 sm:mt-12">
        <section aria-label="Notes and marginalia">
          <SectionHead
            title="Notes & marginalia"
            onSeeAll={() => go("history")}
          />
          {notesQ.loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-xl" />
              ))}
            </div>
          ) : notes.length === 0 ? (
            <div className="bg-ink-850 hairline rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-10">
              <figure className="min-w-0 flex-1">
                {borrowedQuote ? (
                  <>
                    <blockquote className="font-display italic text-lg sm:text-xl leading-snug text-mist-100">
                      &ldquo;{borrowedQuote.text}&rdquo;
                    </blockquote>
                    <figcaption className="mt-3 text-[11px] font-mono tracking-[0.14em] uppercase text-mist-500">
                      Borrowed from {borrowedQuote.source}
                    </figcaption>
                  </>
                ) : (
                  <span className="block h-14" aria-hidden />
                )}
              </figure>
              <div className="shrink-0 lg:w-64 border-t lg:border-t-0 lg:border-l border-ink-700 pt-5 lg:pt-0 lg:pl-8">
                <p className="font-display italic text-lg text-mist-100">
                  Your marginalia lives here
                </p>
                <p className="text-sm text-mist-400 mt-1.5 leading-relaxed">
                  Highlight a passage in the reader and attach a note to collect
                  your thoughts here.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => go("library")}
                  className="mt-4"
                >
                  <Books className="w-4 h-4" />
                  Open library
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {notes.map((n, i) => {
                const docTitle =
                  docs.find((d) => d.id === n.documentId)?.title ?? "A document";
                const text = (n.note || n.text).trim();
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => n.documentId && openDoc(n.documentId)}
                    className="bg-ink-850 hairline rounded-xl p-5 text-left hover-lift focus-visible:outline-none flex flex-col"
                    aria-label={`Open note: ${text.slice(0, 60)}`}
                  >
                    <Highlighter
                      className="w-4 h-4 text-gold-500 shrink-0"
                      aria-hidden
                    />
                    <p
                      className={`mt-3 font-display italic text-[15px] leading-relaxed line-clamp-4 ${
                        i === 0
                          ? "bg-highlight text-highlight-ink rounded px-2 py-1 -mx-2"
                          : "text-mist-100"
                      }`}
                    >
                      {text}
                    </p>
                    <p className="mt-auto pt-4 text-[11px] font-mono text-mist-500 flex items-baseline gap-2 min-w-0">
                      <span className="truncate">{docTitle}</span>
                      <span className="shrink-0">· {timeAgo(n.createdAt)}</span>
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </Reveal>

      {/* Reading goals dialog */}
      <Dialog
        open={goalDialogOpen}
        onClose={() => setGoalDialogOpen(false)}
        title="Reading goals"
      >
        <div className="space-y-5">
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <label
                htmlFor="goal-daily-minutes"
                className="text-xs font-medium text-mist-200"
              >
                Daily reading target
              </label>
              <span className="text-sm font-mono text-gold-400 tabular-nums">
                {dailyDraft} min / day
              </span>
            </div>
            <input
              id="goal-daily-minutes"
              type="range"
              min={5}
              max={180}
              step={5}
              value={dailyDraft}
              onChange={(e) => setDailyDraft(Number(e.target.value))}
              className="w-full accent-gold-500 cursor-pointer"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {[15, 30, 45, 60, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDailyDraft(m)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-mono tabular-nums transition-colors ${
                    dailyDraft === m
                      ? "border-gold-500 bg-gold-500/12 text-gold-300"
                      : "border-ink-700 bg-ink-875 text-mist-400 hover:text-mist-100"
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-2">
              <label
                htmlFor="goal-weekly-books"
                className="text-xs font-medium text-mist-200"
              >
                Weekly books target
              </label>
              <span className="text-sm font-mono text-gold-400 tabular-nums">
                {weeklyDraft} {weeklyDraft === 1 ? "book" : "books"} / week
              </span>
            </div>
            <input
              id="goal-weekly-books"
              type="range"
              min={1}
              max={10}
              step={1}
              value={weeklyDraft}
              onChange={(e) => setWeeklyDraft(Number(e.target.value))}
              className="w-full accent-gold-500 cursor-pointer"
            />
          </div>

          <p className="text-xs text-mist-500 leading-relaxed">
            Active time in the reader is tallied automatically on this device
            every 15 seconds while the tab is open.
          </p>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="ghost" onClick={() => setGoalDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="gold" onClick={saveGoals}>
              Save goals
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
