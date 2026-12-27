import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  MagnifyingGlass,
  Sliders,
  List,
  ChatText,
  Bookmark,
  MapTrifold,
  CaretLeft,
  CaretRight,
  Crosshair,
  ArrowLeft,
  Keyboard,
  SpeakerHigh,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  X,
  Sparkle,
  Translate,
  Scales,
  TextAa,
} from "@phosphor-icons/react";
import { useNav, usePrefs, useShallow, toast } from "../lib/store";
import {
  useDoc,
  useDocContent,
  useAnnotations,
  withContent,
  updateProgress,
  addBookmark,
  addAnnotation,
} from "../lib/data";
import { globalChunkCount, chapterAtChunk } from "../lib/engine";
import { accentColor } from "../lib/accents";
import {
  clearBookReaderOverride,
  getBookReaderOverride,
  hasAnyOverride,
  resolveEffectiveReaderSettings,
  saveBookReaderOverride,
  type BookReaderOverride,
} from "../lib/book-reader-prefs";
import {
  buildParagraphSegments,
  findBookMatches,
  stepMatchIndex,
  type BookSearchMatch,
} from "../lib/in-book-search";
import { addReadingSeconds } from "../lib/reading-log";
import type {
  AnnotationColor,
  AnnotationRow,
  Chapter,
  ReaderSettings,
} from "../lib/types";
import { clamp, cx } from "../lib/utils";
import {
  IconBtn,
  Button,
  Input,
  Textarea,
  Dialog,
  Skeleton,
} from "../components/ui";
import {
  CompanionDrawer,
  ScenesView,
  ReaderSettingsSheet,
  ChapterIndexSheet,
  type CompanionTab,
} from "./ReaderPanels";
import { DocSearchBar } from "./reader-panels/doc-search-bar";

/* Solid swatch colors for the annotation picker (dark chrome context). */
const SWATCH: Record<AnnotationColor, string> = {
  gold: "#d4a853",
  ouro: "#569383",
  ankaa: "#d5854f",
  ok: "#6cbb81",
};

/* Mark backgrounds per reader theme. In the paper theme the gold
   annotation renders the marginalia yellow itself (--r-mark); other
   hues tint it. Dark and sepia keep translucent companion tints. */
function markBackground(color: AnnotationColor, theme: string): string {
  if (theme === "light")
    return color === "gold"
      ? "var(--r-mark)"
      : `color-mix(in srgb, var(--r-mark) 72%, ${SWATCH[color]})`;
  const tints: Record<AnnotationColor, string> = {
    gold: "rgb(212 168 83 / 0.30)",
    ouro: "rgb(86 147 131 / 0.30)",
    ankaa: "rgb(213 133 79 / 0.30)",
    ok: "rgb(108 187 129 / 0.30)",
  };
  return tints[color];
}

export default function Reader() {
  const { docId, sub, pendingChunk, consumePendingChunk, go } = useNav(
    useShallow((s) => ({
      docId: s.docId,
      sub: s.sub,
      pendingChunk: s.pendingChunk,
      consumePendingChunk: s.consumePendingChunk,
      go: s.go,
    })),
  );
  const docQ = useDoc(docId);
  const doc = docQ.data;
  const contentQ = useDocContent(docId);
  const content = contentQ.data;
  const annotations = useAnnotations(docId);
  const { prefs: globalReader, setReader } = usePrefs(
    useShallow((s) => ({ prefs: s.prefs.reader, setReader: s.setReader })),
  );
  const [bookOverride, setBookOverride] = useState<BookReaderOverride | null>(
    null,
  );
  const [rememberForBook, setRememberForBook] = useState(false);

  useEffect(() => {
    const saved = getBookReaderOverride(docId);
    setBookOverride(saved);
    setRememberForBook(hasAnyOverride(saved));
  }, [docId]);

  const rs = useMemo(
    () => resolveEffectiveReaderSettings(globalReader, bookOverride),
    [globalReader, bookOverride],
  );

  const updateReaderSettings = useCallback(
    (patch: Partial<ReaderSettings>) => {
      if (docId && rememberForBook) {
        const next = saveBookReaderOverride(docId, {
          ...rs,
          ...patch,
        });
        setBookOverride(next);
      } else {
        setReader(patch);
      }
    },
    [docId, rememberForBook, rs, setReader],
  );

  const toggleRememberForBook = useCallback(
    (next: boolean) => {
      if (!docId) return;
      setRememberForBook(next);
      if (next) {
        const saved = saveBookReaderOverride(docId, {
          theme: rs.theme,
          fontFamily: rs.fontFamily,
          fontSize: rs.fontSize,
          lineHeight: rs.lineHeight,
          letterSpacing: rs.letterSpacing,
          width: rs.width,
          contrast: rs.contrast,
          accent: rs.accent,
        });
        setBookOverride(saved);
        toast("info", "Reader settings will now be remembered for this book.");
      } else {
        clearBookReaderOverride(docId);
        setBookOverride(null);
        toast("info", "Using your global reader defaults for this book.");
      }
    },
    [docId, rs],
  );

  const resetBookOverride = useCallback(() => {
    if (!docId) return;
    clearBookReaderOverride(docId);
    setBookOverride(null);
    setRememberForBook(false);
    toast("success", "Reset this book to your global reader defaults.");
  }, [docId]);

  const isPaper = rs.theme === "light";
  const accentHex = accentColor(rs.accent);
  /* Mark backgrounds resolved per theme; stable identity so memoized
     paragraphs only re-render when the theme actually flips. */
  const markStyles = useMemo(
    () => ({
      gold: markBackground("gold", rs.theme),
      ouro: markBackground("ouro", rs.theme),
      ankaa: markBackground("ankaa", rs.theme),
      ok: markBackground("ok", rs.theme),
    }),
    [rs.theme],
  );

  const chapters = useMemo(() => content?.chapters ?? [], [content]);
  /* The joined shape reading/AI panels take (metadata + chapters). Null
     until both queries land; panels render only when doc exists, and the
     content gate above guarantees content by then. */
  const fullDoc = useMemo(
    () => (doc && content ? withContent(doc, content) : null),
    [doc, content],
  );
  const total = doc ? globalChunkCount(chapters) : 0;

  const [chunkIdx, setChunkIdx] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<CompanionTab>("luma");
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [lumaSeed, setLumaSeed] = useState<{
    question: string;
    nonce: number;
    autoSend?: boolean;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scenesMode, setScenesMode] = useState(false);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const [flashIdx, setFlashIdx] = useState<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [bmOpen, setBmOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [speechRate, setSpeechRate] = useState(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceUri, setVoiceUri] = useState("");
  const [autoScrollAudio, setAutoScrollAudio] = useState(true);
  const [sel, setSel] = useState<{
    gi: number;
    start: number;
    end: number;
    text: string;
  } | null>(null);

  const chunkRefs = useRef(new Map<number, HTMLElement>());
  const saveTimer = useRef<number | null>(null);
  const initializedDocRef = useRef<string | null>(null);
  const ticking = useRef(false);
  const scenesModeRef = useRef(false);
  /* When the reader exits scene mode to jump at a specific chunk (via the
     "View source passage" CTA), the prose paragraphs aren't mounted yet, so
     we can't scrollToChunk immediately. We stash the target gi here and
     run it from an effect once scenesMode flips to false and the article
     mounts its refs. */
  const pendingJumpRef = useRef<number | null>(null);
  useEffect(() => {
    scenesModeRef.current = scenesMode;
  }, [scenesMode]);

  const registerChunk = useCallback((gi: number, el: HTMLElement | null) => {
    if (el) chunkRefs.current.set(gi, el);
    else chunkRefs.current.delete(gi);
  }, []);
  const onChunkFocus = useCallback((gi: number) => {
    if (usePrefs.getState().prefs.reader.focusMode) setFocusIdx(gi);
  }, []);

  /* stable per-chunk annotation arrays so memoized paragraphs only
     re-render when their own inputs change */
  const annsMap = useMemo(() => {
    const m = new Map<number, AnnotationRow[]>();
    for (const a of annotations.data ?? []) {
      const arr = m.get(a.chunkIndex) ?? [];
      arr.push(a);
      m.set(a.chunkIndex, arr);
    }
    for (const arr of m.values()) arr.sort((a, b) => a.start - b.start);
    return m;
  }, [annotations.data]);

  const { chapterIndex } = chapterAtChunk(chapters, chunkIdx);
  const chapter = chapters[chapterIndex];
  const progress = total > 0 ? ((chunkIdx + 1) / total) * 100 : 0;

  const docKey = doc?.id ?? null;

  /* initialize from persisted position — keyed on stable id, never object identity.
     `doc` and `scrollToChunk` are intentionally omitted: we only want this to
     fire once per document (when docKey changes), and scroll restoration must
     not re-trigger on every background refetch that changes the doc object
     identity. */
  useEffect(() => {
    if (!doc || !docKey || initializedDocRef.current === docKey) return;
    // Flush previous book's position before switching to a newly selected doc
    const prevPos = latestPos.current;
    if (initializedDocRef.current && prevPos.docKey && prevPos.docKey !== docKey) {
      void updateProgress(
        prevPos.docKey,
        prevPos.chunkIdx,
        ((prevPos.chunkIdx + 1) / Math.max(1, prevPos.total)) * 100,
      );
      stopNarration();
    }
    initializedDocRef.current = docKey;
    setSel(null);
    setScenesMode(sub === "scenes");
    const queued = consumePendingChunk();
    const rawStart = queued !== null ? queued : doc.lastChunkIndex;
    const start = clamp(rawStart, 0, Math.max(0, total - 1));
    setChunkIdx(start);
    setFocusIdx(start);
    if (queued !== null) {
      setFlashIdx(start);
      window.setTimeout(() => setFlashIdx((cur) => (cur === start ? null : cur)), 2400);
    }
    if (sub === "luma") {
      setDrawerTab("luma");
      setDrawerOpen(true);
    }
    if (sub === "ouro") {
      setDrawerTab("ouro");
      setDrawerOpen(true);
    }
    requestAnimationFrame(() => scrollToChunk(start, "auto"));

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey, total, sub]);

  /* Log active reading time every 15s while this book is open and visible */
  useEffect(() => {
    if (!docKey) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        addReadingSeconds(15);
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [docKey]);

  /* debounced progress persistence — depends only on primitives so background
     refetches (which change the doc object identity) can't restart the timer
     into a save→refetch→save loop. */
  useEffect(() => {
    if (!docKey || initializedDocRef.current !== docKey) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void updateProgress(
        docKey,
        chunkIdx,
        ((chunkIdx + 1) / Math.max(1, total)) * 100,
      );
    }, 900);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [chunkIdx, docKey, total]);

  /* flush-on-unmount: leaving the reader inside the debounce window must not
     lose the reading position */
  const latestPos = useRef({ docKey, chunkIdx, total });
  latestPos.current = { docKey, chunkIdx, total };
  useEffect(
    () => () => {
      const { docKey: dk, chunkIdx: ci, total: t } = latestPos.current;
      if (dk && initializedDocRef.current === dk) {
        void updateProgress(dk, ci, ((ci + 1) / Math.max(1, t)) * 100);
      }
    },
    [],
  );

  const scrollToChunk = useCallback(
    (gi: number, behavior: ScrollBehavior = "smooth") => {
      const el = chunkRefs.current.get(gi);
      if (el) el.scrollIntoView({ behavior, block: "start" });
    },
    [],
  );

  /* Jump immediately when Command Palette targets a passage inside the already-open book */
  useEffect(() => {
    if (!docKey || initializedDocRef.current !== docKey || pendingChunk === null || total <= 0) return;
    const target = consumePendingChunk();
    if (target === null) return;
    const clamped = clamp(target, 0, Math.max(0, total - 1));
    setScenesMode(false);
    setChunkIdx(clamped);
    setFocusIdx(clamped);
    setFlashIdx(clamped);
    window.setTimeout(() => setFlashIdx((cur) => (cur === clamped ? null : cur)), 2400);
    requestAnimationFrame(() => scrollToChunk(clamped, "smooth"));
  }, [docKey, pendingChunk, total, consumePendingChunk, scrollToChunk]);

  /* scroll tracking */
  useEffect(() => {
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        ticking.current = false;
        /* In scene view the prose paragraphs aren't mounted, so there are no
           refs to probe — tracking must stay idle or it would snap the reader
           back to chunk 0 (Chapter 1) on every scroll of the scene cards. */
        if (scenesModeRef.current || chunkRefs.current.size === 0) return;
        const probe = window.innerHeight * 0.38;
        let best = -1;
        let bestDist = Infinity;
        chunkRefs.current.forEach((el, gi) => {
          const rect = el.getBoundingClientRect();
          const d = Math.abs(rect.top - probe);
          if (d < bestDist) {
            bestDist = d;
            best = gi;
          }
        });
        if (best === -1) return;
        setChunkIdx((cur) => (cur === best ? cur : best));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const gotoChapter = useCallback(
    (idx: number) => {
      if (!chapters.length) return;
      const target = clamp(idx, 0, chapters.length - 1);
      const gi = chapters[target]?.startChunk ?? 0;
      setChunkIdx(gi);
      setFocusIdx(gi);
      if (scenesModeRef.current) {
        // prose refs are unmounted in scene view — bring the new chapter's
        // scenes into view from the top instead
        window.scrollTo({ top: 0, behavior: "auto" });
      } else {
        scrollToChunk(gi);
      }
    },
    [chapters, scrollToChunk],
  );

  const jumpToChunk = useCallback(
    (gi: number) => {
      setChunkIdx(gi);
      setFocusIdx(gi);
      scrollToChunk(gi);
    },
    [scrollToChunk],
  );

  /* ---------------- In-book search with live match highlighting ---------------- */
  const activeSearchQuery = searchOpen ? searchQuery.trim() : "";
  const searchMatches = useMemo(
    () =>
      activeSearchQuery.length >= 2
        ? findBookMatches(chapters, activeSearchQuery)
        : [],
    [activeSearchQuery, chapters],
  );

  useEffect(() => {
    setActiveMatchIdx(searchMatches.length > 0 ? 0 : -1);
  }, [searchMatches.length, activeSearchQuery]);

  // Reset search state cleanly when switching books.
  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery("");
    setActiveMatchIdx(-1);
  }, [docKey]);

  const activeMatch =
    activeMatchIdx >= 0 && activeMatchIdx < searchMatches.length
      ? searchMatches[activeMatchIdx]
      : null;

  const focusSearchMatch = useCallback(
    (match: BookSearchMatch) => {
      setActiveMatchIdx(match.index);
      setChunkIdx(match.gi);
      setFocusIdx(match.gi);
      if (scenesModeRef.current) {
        pendingJumpRef.current = match.gi;
        setScenesMode(false);
        return;
      }
      requestAnimationFrame(() => {
        const host = chunkRefs.current.get(match.gi);
        const target =
          host?.querySelector<HTMLElement>('[data-search-active="true"]') ??
          host;
        target?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    },
    [],
  );

  const stepSearchMatch = useCallback(
    (delta: 1 | -1) => {
      if (searchMatches.length === 0) return;
      const nextIdx = stepMatchIndex(activeMatchIdx, searchMatches.length, delta);
      const nextMatch = searchMatches[nextIdx];
      if (nextMatch) focusSearchMatch(nextMatch);
    },
    [searchMatches, activeMatchIdx, focusSearchMatch],
  );

  /* Exit scene view and scroll the reader to a specific chunk within the
     current chapter. Used by ScenesView's "View source passage" CTA. The
     actual scroll happens in the pending-jump effect below — once scenesMode
     flips to false and the article mounts its chunk refs. */
  const exitSceneToChunk = useCallback(
    (localIdx: number) => {
      const ch = chapters[chapterIndex];
      if (!ch) {
        setScenesMode(false);
        return;
      }
      const clamped = clamp(localIdx, 0, Math.max(0, ch.chunks.length - 1));
      pendingJumpRef.current = ch.startChunk + clamped;
      setScenesMode(false);
    },
    [chapters, chapterIndex],
  );

  /* Perform the deferred source-passage jump once the prose paragraphs
     have mounted (scenesMode just flipped to false). Refs are populated
     synchronously during React's commit phase, so by the time this effect
     fires chunkRefs.current.get(gi) is ready. */
  useEffect(() => {
    if (scenesMode) return;
    const gi = pendingJumpRef.current;
    if (gi === null) return;
    pendingJumpRef.current = null;
    setChunkIdx(gi);
    setFocusIdx(gi);
    // Two rAFs guarantee the prose paragraphs are mounted and registered
    // before we probe their offsetTop — a single rAF can fire mid-commit
    // on slower devices.
    const id = window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => scrollToChunk(gi)),
    );
    return () => window.cancelAnimationFrame(id);
  }, [scenesMode, scrollToChunk]);

  /* ---------------- Read-aloud narration (Web Speech API) ---------------- */
  const speechGenRef = useRef(0);
  const autoScrollAudioRef = useRef(autoScrollAudio);
  autoScrollAudioRef.current = autoScrollAudio;
  const speechRateRef = useRef(speechRate);
  speechRateRef.current = speechRate;
  const voiceUriRef = useRef(voiceUri);
  voiceUriRef.current = voiceUri;
  const voicesRef = useRef(voices);
  voicesRef.current = voices;

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  const stopNarration = useCallback(() => {
    speechGenRef.current++;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    setSpeaking(false);
    setSpeakingIdx(null);
  }, []);

  const speakFrom = useCallback(
    (startGi: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        toast("error", "Read-aloud narration isn’t supported in this browser.");
        return;
      }
      if (total <= 0) return;
      const gi = clamp(startGi, 0, total - 1);
      const text = currentChunkText(chapters, gi).trim();
      if (!text) {
        if (gi + 1 < total) {
          speakFrom(gi + 1);
        } else {
          stopNarration();
        }
        return;
      }
      speechGenRef.current++;
      const gen = speechGenRef.current;
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = speechRateRef.current;
      const chosen = voicesRef.current.find((v) => v.voiceURI === voiceUriRef.current);
      if (chosen) utter.voice = chosen;

      setSpeaking(true);
      setSpeakingIdx(gi);
      setChunkIdx(gi);
      setFocusIdx(gi);
      if (autoScrollAudioRef.current && !scenesModeRef.current) {
        requestAnimationFrame(() => {
          const el = chunkRefs.current.get(gi);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      }

      utter.onend = () => {
        if (speechGenRef.current !== gen) return;
        if (gi + 1 < total) {
          speakFrom(gi + 1);
        } else {
          setSpeaking(false);
          setSpeakingIdx(null);
          toast("info", "Finished reading the book aloud.");
        }
      };
      utter.onerror = (ev) => {
        if (speechGenRef.current !== gen) return;
        if (ev.error === "canceled" || ev.error === "interrupted") return;
        setSpeaking(false);
        setSpeakingIdx(null);
      };
      window.speechSynthesis.speak(utter);
    },
    [chapters, total, stopNarration],
  );

  useEffect(() => () => stopNarration(), [stopNarration, docKey]);

  const askLumaInline = useCallback(
    (prompt: string) => {
      setSel(null);
      window.getSelection()?.removeAllRanges();
      setLumaSeed({ question: prompt, nonce: Date.now(), autoSend: true });
      setDrawerTab("luma");
      setDrawerOpen(true);
    },
    [],
  );

  /* keyboard shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      // Never hijack keys while the user is typing or editing.
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (target?.isContentEditable) return;
      // Alt+arrows are chapter navigation — allowed even with overlays open.
      if (e.key === "ArrowRight" && e.altKey) {
        e.preventDefault();
        gotoChapter(chapterIndex + 1);
        return;
      }
      if (e.key === "ArrowLeft" && e.altKey) {
        e.preventDefault();
        gotoChapter(chapterIndex - 1);
        return;
      }
      // Cmd/Ctrl+F opens in-book search with live match highlighting.
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      // Letter shortcuts must not fire when a modifier is held (Ctrl+B,
      // Cmd+S … belong to the browser/editor, not the reader).
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Letter shortcuts must not fire behind an open modal — Dialog/Sheet/
      // SearchOverlay own the keyboard while mounted.
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      if (e.key === "b" || e.key === "B") setBmOpen(true);
      else if (e.key === "f" || e.key === "F")
        setReader({ focusMode: !rs.focusMode });
      else if (e.key === "t" || e.key === "T") setTocOpen(true);
      else if (e.key === "r" || e.key === "R") {
        setAudioOpen((v) => {
          const next = !v;
          if (!next) stopNarration();
          return next;
        });
      } else if (e.key === "l" || e.key === "L") {
        setDrawerTab("luma");
        setDrawerOpen(true);
      } else if (e.key === "s" || e.key === "S") setScenesMode((v) => !v);
      else if (e.key === "/") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "?") setHintsOpen(true);
      else if (e.key === "Escape") {
        setSel(null);
        setBmOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chapterIndex, gotoChapter, rs.focusMode, setReader, stopNarration]);

  /* text selection → annotation candidate */
  const onMouseUp = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) {
      setSel(null);
      return;
    }
    const range = selection.getRangeAt(0);
    const startEl =
      range.startContainer instanceof HTMLElement
        ? range.startContainer
        : range.startContainer.parentElement;
    const node = startEl?.closest("[data-gi]");
    if (!node) {
      // selection outside the prose (UI chrome) — clear any stale popover
      setSel(null);
      return;
    }
    const gi = Number((node as HTMLElement).dataset.gi);
    // Derive the offset from the DOM Range itself: a substring search
    // anchors to the FIRST occurrence, so highlighting the second repeat
    // of a phrase used to mark the wrong passage.
    let start = -1;
    let rawSel = "";
    try {
      const probe = document.createRange();
      probe.selectNodeContents(node);
      probe.setEnd(range.startContainer, range.startOffset);
      start = probe.toString().length;
      rawSel = range.toString();
    } catch {
      setSel(null);
      return;
    }
    // Align to the trimmed text the annotation stores.
    const lead = rawSel.length - rawSel.trimStart().length;
    start += lead;
    const selText = rawSel.trim();
    if (selText.length < 2 || selText.length > 400) {
      setSel(null);
      return;
    }
    // Selections that spill past this chunk cannot be anchored here.
    const chunkLen = (node.textContent ?? "").length;
    if (start < 0 || start + selText.length > chunkLen) {
      setSel(null);
      return;
    }
    setSel({ gi, start, end: start + selText.length, text: selText });
  }, []);

  /* Touch / mobile selection support: touch handles emit selectionchange
     without a desktop mouseup. Guard against clearing while user interacts
     with the annotation popover itself. */
  useEffect(() => {
    let t: number | null = null;
    const onSelectionChange = () => {
      if (scenesModeRef.current) return;
      const active = document.activeElement as HTMLElement | null;
      if (active?.closest('[data-annotation-popover="true"]')) return;
      if (t !== null) window.clearTimeout(t);
      t = window.setTimeout(() => {
        const curActive = document.activeElement as HTMLElement | null;
        if (curActive?.closest('[data-annotation-popover="true"]')) return;
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount) return;
        const range = selection.getRangeAt(0);
        const startEl =
          range.startContainer instanceof HTMLElement
            ? range.startContainer
            : range.startContainer.parentElement;
        if (startEl?.closest("[data-gi]")) {
          onMouseUp();
        }
      }, 220);
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      if (t !== null) window.clearTimeout(t);
    };
  }, [onMouseUp]);

  if (docQ.loading || (!!docId && contentQ.loading)) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="space-y-3 mb-10">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-1 w-16 mt-3" />
        </div>
        {[...Array(8)].map((_, i) => (
          <Skeleton
            key={i}
            className={cx(
              "mb-5",
              i % 3 === 0
                ? "h-4 w-full"
                : i % 3 === 1
                  ? "h-4 w-11/12"
                  : "h-4 w-4/5",
            )}
          />
        ))}
      </div>
    );
  }
  if (docQ.error || !doc) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-ink-850 border border-ink-600 mb-6">
          <BookmarkGlyph />
        </div>
        <p className="font-display text-xl text-mist-200 mb-2">
          This page isn’t in your reading room.
        </p>
        <p className="text-sm text-mist-500 mb-7 max-w-sm mx-auto">
          {docQ.error ?? "The document could not be found."}
        </p>
        <div className="flex justify-center gap-3 flex-wrap">
          <Button variant="gold" onClick={docQ.retry}>
            Try again
          </Button>
          <Button variant="outline" onClick={() => go("library")}>
            <ArrowLeft className="w-4 h-4" />
            Back to library
          </Button>
        </div>
      </div>
    );
  }

  const prevChapter = chapters[chapterIndex - 1];
  const nextChapter = chapters[chapterIndex + 1];
  const atStart = chapterIndex === 0;
  const atEnd = chapterIndex >= chapters.length - 1;

  return (
    <div
      className="reader-scope min-h-[calc(100vh-3.5rem)]"
      data-rtheme={rs.theme}
      data-rcontrast={rs.contrast}
      style={
        {
          /* Each reader theme applies its sunlit vellum, parchment, or walnut
             cloth gradient wash across the reading room. */
          background: "var(--r-bg-grad, var(--r-bg))",
          color: "var(--r-fg)",
          "--r-accent": isPaper
            ? `color-mix(in srgb, ${accentHex} 58%, #5f4b1e)`
            : accentHex,
        } as React.CSSProperties
      }
    >
      {/* Reader toolbar — theme-aware hairline chrome */}
      <div
        className={cx(
          "sticky z-20 border-b border-ink-700 bg-ink-900/95 backdrop-blur-md",
          rs.focusMode ? "top-0" : "top-14",
        )}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 h-13 flex items-center gap-1.5 sm:gap-2">
          <IconBtn
            label="Back to library"
            onClick={() => go("library")}
            className="shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </IconBtn>

          <div className="min-w-0 flex-1 px-1">
            <p className="text-[12px] sm:text-[13px] font-body truncate leading-tight text-mist-400">
              <span className="text-mist-100 font-medium">{doc.title}</span>
              <span className="mx-1.5 opacity-45">·</span>
              <span className="hidden sm:inline">{chapter?.title}</span>
              <span className="sm:hidden">Ch. {chapterIndex + 1}</span>
            </p>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <IconBtn
              label="Read aloud (r)"
              onClick={() => {
                setAudioOpen((v) => {
                  const next = !v;
                  if (!next) stopNarration();
                  return next;
                });
              }}
              active={audioOpen || speaking}
            >
              <SpeakerHigh className="w-4 h-4" />
            </IconBtn>
            <IconBtn
              label="Search in document (⌘F or /)"
              onClick={() => setSearchOpen((v) => !v)}
              active={searchOpen}
            >
              <MagnifyingGlass className="w-4 h-4" />
            </IconBtn>
            <IconBtn
              label="Scene Atlas (s)"
              onClick={() => setScenesMode((v) => !v)}
              active={scenesMode}
            >
              <MapTrifold className="w-4 h-4" />
            </IconBtn>
            <IconBtn
              label="Focus mode (f)"
              onClick={() => setReader({ focusMode: !rs.focusMode })}
              active={rs.focusMode}
            >
              <Crosshair className="w-4 h-4" />
            </IconBtn>
            <IconBtn label="Chapter index (t)" onClick={() => setTocOpen(true)}>
              <List className="w-4 h-4" />
            </IconBtn>
            <IconBtn
              label="Companions: Luma, Ouro & Ankaa (l)"
              onClick={() => setDrawerOpen((v) => !v)}
              active={drawerOpen}
            >
              <ChatText className="w-4 h-4" />
            </IconBtn>
            <IconBtn
              label="Reader settings"
              onClick={() => setSettingsOpen(true)}
              className="hidden sm:inline-flex"
            >
              <Sliders className="w-4 h-4" />
            </IconBtn>
            {rs.kbdHints && (
              <IconBtn
                label="Keyboard shortcuts ( ? )"
                onClick={() => setHintsOpen(true)}
                className="hidden md:inline-flex"
              >
                <Keyboard className="w-4 h-4" />
              </IconBtn>
            )}
          </div>
        </div>

        {/* Hairline reading progress bar */}
        <div className="relative h-0.5 w-full bg-ink-800 overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 transition-[width] duration-300 ease-out"
            style={{
              width: `${progress}%`,
              background: accentHex,
            }}
            role="progressbar"
            aria-valuenow={Math.round(progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Reading progress"
          />
        </div>

        {audioOpen && (
          <div className="border-t border-ink-700 bg-ink-875/95 backdrop-blur-md">
            <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-2 flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
              <div className="flex items-center gap-1">
                <IconBtn
                  label="Previous paragraph"
                  onClick={() => speakFrom(Math.max(0, (speakingIdx ?? chunkIdx) - 1))}
                  className="w-8 h-8"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </IconBtn>
                <button
                  type="button"
                  onClick={() => {
                    if (speaking) stopNarration();
                    else speakFrom(speakingIdx ?? chunkIdx);
                  }}
                  aria-label={speaking ? "Pause narration" : "Play narration"}
                  className="h-8 px-3 rounded-lg bg-gold-500 text-(--acc-ink) hover:bg-gold-400 transition-colors inline-flex items-center gap-1.5 font-medium"
                >
                  {speaking ? (
                    <>
                      <Pause className="w-3.5 h-3.5" weight="fill" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" weight="fill" />
                      <span>Listen</span>
                    </>
                  )}
                </button>
                <IconBtn
                  label="Next paragraph"
                  onClick={() =>
                    speakFrom(Math.min(Math.max(0, total - 1), (speakingIdx ?? chunkIdx) + 1))
                  }
                  className="w-8 h-8"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </IconBtn>
              </div>

              <span className="font-mono text-[11px] text-mist-400 tabular-nums">
                Paragraph {(speakingIdx ?? chunkIdx) + 1} / {Math.max(1, total)}
              </span>

              <div className="flex items-center gap-2 ml-auto flex-wrap">
                <label className="inline-flex items-center gap-1.5 text-mist-400">
                  <span className="hidden sm:inline text-[11px]">Speed</span>
                  <select
                    aria-label="Narration speed"
                    value={speechRate}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setSpeechRate(next);
                      speechRateRef.current = next;
                      if (speaking && speakingIdx !== null) speakFrom(speakingIdx);
                    }}
                    className="h-7 rounded-md border border-ink-700 bg-ink-850 px-2 text-xs text-mist-200 font-mono tabular-nums"
                  >
                    {[0.75, 1, 1.25, 1.5, 1.75, 2].map((r) => (
                      <option key={r} value={r}>
                        {r}×
                      </option>
                    ))}
                  </select>
                </label>

                {voices.length > 0 && (
                  <select
                    aria-label="Narration voice"
                    value={voiceUri}
                    onChange={(e) => {
                      setVoiceUri(e.target.value);
                      voiceUriRef.current = e.target.value;
                      if (speaking && speakingIdx !== null) speakFrom(speakingIdx);
                    }}
                    className="h-7 max-w-44 rounded-md border border-ink-700 bg-ink-850 px-2 text-xs text-mist-200 truncate"
                  >
                    <option value="">System default voice</option>
                    {voices.slice(0, 40).map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                )}

                <label className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-mist-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoScrollAudio}
                    onChange={(e) => setAutoScrollAudio(e.target.checked)}
                    className="accent-gold-500"
                  />
                  Follow text
                </label>

                <IconBtn
                  label="Close read aloud"
                  onClick={() => {
                    stopNarration();
                    setAudioOpen(false);
                  }}
                  className="w-7 h-7"
                >
                  <X className="w-3.5 h-3.5" />
                </IconBtn>
              </div>
            </div>
          </div>
        )}

        {searchOpen && (
          <DocSearchBar
            query={searchQuery}
            onQueryChange={setSearchQuery}
            matches={searchMatches}
            activeIndex={activeMatchIdx}
            onSelectMatch={focusSearchMatch}
            onStep={stepSearchMatch}
            onClose={() => setSearchOpen(false)}
          />
        )}
      </div>

      {/* Split-pane body: reading column + docked desktop companion workbench */}
      <div className="flex items-start w-full">
      <div
        className={cx(
          "flex-1 min-w-0 max-w-4xl mx-auto py-8 sm:py-12 lg:py-14",
          isPaper ? "px-3 sm:px-6 lg:px-8" : "px-4 sm:px-6 lg:px-8",
        )}
      >
        {scenesMode ? (
          <ScenesView
            key={doc.id}
            doc={fullDoc ?? { ...doc, contentJson: { chapters } }}
            chapterIndex={chapterIndex}
            onExit={() => setScenesMode(false)}
            onExitToChunk={exitSceneToChunk}
            onAskLuma={(question) => {
              setLumaSeed({ question, nonce: Date.now() });
              setDrawerTab("luma");
              setDrawerOpen(true);
            }}
            onPrev={() => gotoChapter(chapterIndex - 1)}
            onNext={() => gotoChapter(chapterIndex + 1)}
          />
        ) : (
          <article
            onMouseUp={onMouseUp}
            className={cx(
              isPaper &&
                "paper rounded-xl px-6 sm:px-12 lg:px-14 py-10 sm:py-14",
            )}
          >
            <header
              className="mb-10 sm:mb-12 mx-auto"
              style={{ maxWidth: `${rs.width}ch` }}
            >
              <div className="flex items-center gap-2 mb-3">
                <span
                  className="text-[11px] font-mono uppercase tracking-[0.14em]"
                  style={{ color: "var(--r-accent)" }}
                >
                  Chapter {chapterIndex + 1}
                </span>
                <span
                  className="text-[11px] font-mono tracking-[0.06em] opacity-65 tabular-nums"
                  style={{ color: "var(--r-muted)" }}
                >
                  of {chapters.length}
                </span>
              </div>
              <h1
                className="font-display font-medium text-3xl sm:text-[2.45rem] leading-[1.12] tracking-[-0.005em] text-balance"
                style={{ color: "var(--r-fg)" }}
              >
                {chapter?.title}
              </h1>
              <div
                className="gold-rule mt-6 max-w-20"
                style={{ opacity: 0.7 }}
              />
            </header>

            <div
              className="reader-prose mx-auto"
              style={{
                maxWidth: `${rs.width}ch`,
                fontFamily: `var(--font-${rs.fontFamily})`,
                fontSize: `${rs.fontSize}px`,
                lineHeight: rs.lineHeight,
                letterSpacing: `${rs.letterSpacing / 100}em`,
              }}
            >
              {chapter?.chunks.map((chunk, j) => {
                // Local index comes from position, not from parsing the
                // serialized id — any future id shape can't break the math.
                const localIdx = j;
                const gi = chapter.startChunk + localIdx;
                const anns = annsMap.get(gi) ?? EMPTY_ANNS;
                const dist = focusIdx === null ? 0 : Math.abs(gi - focusIdx);
                const dim = rs.focusMode
                  ? dist === 0
                    ? 1
                    : dist === 1
                      ? 0.45
                      : 0.22
                  : 1;
                return (
                  <ChunkP
                    key={chunk.id}
                    gi={gi}
                    text={chunk.text}
                    dim={dim}
                    dropcap={localIdx === 0 && anns.length === 0}
                    anns={anns}
                    markStyles={markStyles}
                    activeStart={sel && sel.gi === gi ? sel.start : null}
                    searchQuery={activeSearchQuery}
                    activeSearchOcc={
                      activeMatch && activeMatch.gi === gi
                        ? activeMatch.occurrence
                        : null
                    }
                    isSpeaking={speakingIdx === gi}
                    isFlashed={flashIdx === gi}
                    registerRef={registerChunk}
                    onFocus={onChunkFocus}
                  />
                );
              })}
            </div>

            {/* ───────── chapter navigation — responsive, always reachable ───────── */}
            <nav
              className="mx-auto mt-14 sm:mt-20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4"
              style={{ maxWidth: `${rs.width}ch` }}
              aria-label="Chapter navigation"
            >
              <Button
                variant="outline"
                disabled={atStart}
                onClick={() => gotoChapter(chapterIndex - 1)}
                className="justify-start sm:justify-center w-full sm:w-auto"
              >
                <CaretLeft className="w-4 h-4 shrink-0" />
                <span className="min-w-0 truncate text-left">
                  <span className="block text-[9px] font-body font-medium uppercase tracking-[0.14em] opacity-60 -mb-0.5">
                    Previous
                  </span>
                  {prevChapter ? truncate(prevChapter.title, 22) : "Start"}
                </span>
              </Button>

              <div className="flex items-center justify-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setBmOpen(true)}
                  className="group inline-flex flex-col items-center gap-1 text-[11px] font-mono uppercase tracking-[0.12em] transition-colors px-3.5 py-1.5 rounded-lg hover:bg-ink-800/40"
                  style={{ color: "var(--r-muted)" }}
                  aria-label="Bookmark this passage"
                >
                  <Bookmark className="w-4 h-4 group-hover:text-(--r-accent) transition-colors" />
                  <span className="hidden sm:inline">Bookmark</span>
                </button>
              </div>

              <Button
                variant={atEnd ? "outline" : "gold"}
                disabled={atEnd}
                onClick={() => gotoChapter(chapterIndex + 1)}
                className="justify-end sm:justify-center w-full sm:w-auto"
              >
                <span className="min-w-0 truncate text-right">
                  <span className="block text-[9px] font-body font-medium uppercase tracking-[0.14em] opacity-60 -mb-0.5">
                    Next
                  </span>
                  {nextChapter ? truncate(nextChapter.title, 22) : "End"}
                </span>
                <CaretRight className="w-4 h-4 shrink-0" />
              </Button>
            </nav>

            <div className="sm:hidden mt-10 flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSettingsOpen(true)}
              >
                <Sliders className="w-4 h-4" />
                Reader settings
              </Button>
            </div>
          </article>
        )}
      </div>

      {/* Desktop docked split-pane companion workbench */}
      {isDesktop && (
        <CompanionDrawer
          docked
          topOffsetClass={
            rs.focusMode
              ? "top-[3.375rem] h-[calc(100vh-3.375rem)]"
              : "top-[6.875rem] h-[calc(100vh-6.875rem)]"
          }
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          doc={fullDoc ?? { ...doc, contentJson: { chapters } }}
          chapterIndex={chapterIndex}
          tab={drawerTab}
          setTab={setDrawerTab}
          selection={sel?.text ?? null}
          seed={lumaSeed}
        />
      )}
      </div>

      {/* annotation & inline AI popover */}
      {sel && !scenesMode && (
        <AnnotationPopover
          sel={sel}
          anchorEl={chunkRefs.current.get(sel.gi)}
          onAskAi={askLumaInline}
          onSave={async (note, color) => {
            await addAnnotation({
              documentId: doc.id,
              chunkIndex: sel.gi,
              start: sel.start,
              end: sel.end,
              text: sel.text,
              note,
              color,
            });
            setSel(null);
            window.getSelection()?.removeAllRanges();
            toast("success", "Annotation saved.");
          }}
          onClose={() => {
            setSel(null);
            window.getSelection()?.removeAllRanges();
          }}
        />
      )}

      {/* bookmark dialog */}
      <BookmarkDialog
        open={bmOpen}
        onClose={() => setBmOpen(false)}
        onSave={async (label, note) => {
          await addBookmark(doc.id, chunkIdx, label, note);
          setBmOpen(false);
        }}
        chunkText={currentChunkText(chapters, chunkIdx)}
      />

      {/* hints */}
      <Dialog
        open={hintsOpen}
        onClose={() => setHintsOpen(false)}
        title="Keyboard shortcuts"
      >
        <ul className="space-y-2.5 text-sm text-mist-300">
          {[
            ["alt + →", "Next chapter"],
            ["alt + ←", "Previous chapter"],
            ["r", "Toggle read-aloud narration"],
            ["b", "Bookmark this passage"],
            ["f", "Toggle focus mode"],
            ["s", "Toggle Scene Atlas"],
            ["t", "Chapter index"],
            ["l", "Open companions (Luma · Ouro · Ankaa)"],
            ["⌘ / ctrl + f · /", "Find in document"],
            ["⌘ / ctrl + k", "Global command palette"],
            ["?", "This panel"],
          ].map(([k, d]) => (
            <li key={k} className="flex items-center justify-between gap-4">
              <span className="text-mist-400">{d}</span>
              <kbd>{k}</kbd>
            </li>
          ))}
        </ul>
      </Dialog>

      <ChapterIndexSheet
        open={tocOpen}
        onClose={() => setTocOpen(false)}
        doc={fullDoc ?? { ...doc, contentJson: { chapters } }}
        chapterIndex={chapterIndex}
        onJumpChapter={gotoChapter}
        onJumpChunk={jumpToChunk}
      />
      {!isDesktop && (
        <CompanionDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          doc={fullDoc ?? { ...doc, contentJson: { chapters } }}
          chapterIndex={chapterIndex}
          tab={drawerTab}
          setTab={setDrawerTab}
          selection={sel?.text ?? null}
          seed={lumaSeed}
        />
      )}
      <ReaderSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        docTitle={doc.title}
        effectiveSettings={rs}
        onUpdateSettings={updateReaderSettings}
        rememberForBook={rememberForBook}
        hasBookOverride={hasAnyOverride(bookOverride)}
        onToggleRememberForBook={toggleRememberForBook}
        onResetBookOverride={resetBookOverride}
      />
    </div>
  );
}

/* ---------------- helpers ---------------- */

const EMPTY_ANNS: AnnotationRow[] = [];

function BookmarkGlyph() {
  return <Bookmark className="w-7 h-7 text-gold-500" />;
}

/** Memoized reading paragraph. Identity-stable props mean focus dimming and
 *  selection only re-render the paragraphs they actually touch. */
const ChunkP = memo(function ChunkP({
  gi,
  text,
  dim,
  anns,
  markStyles,
  activeStart,
  searchQuery,
  activeSearchOcc,
  isSpeaking,
  isFlashed,
  dropcap,
  registerRef,
  onFocus,
}: {
  gi: number;
  text: string;
  dim: number;
  anns: AnnotationRow[];
  markStyles: Record<AnnotationColor, string>;
  activeStart: number | null;
  searchQuery?: string;
  activeSearchOcc?: number | null;
  isSpeaking?: boolean;
  isFlashed?: boolean;
  dropcap?: boolean;
  registerRef: (gi: number, el: HTMLElement | null) => void;
  onFocus: (gi: number) => void;
}) {
  const hasSearch = Boolean(searchQuery && searchQuery.length >= 2);
  return (
    <p
      data-gi={gi}
      data-speaking={isSpeaking ? "true" : undefined}
      ref={(el) => registerRef(gi, el)}
      onMouseEnter={() => onFocus(gi)}
      onClick={() => onFocus(gi)}
      className={cx(
        "mb-[1.35em] cursor-text rounded-lg transition-colors duration-300",
        dropcap && "dropcap",
        (isSpeaking || isFlashed) && "-mx-3 px-3 py-1.5",
      )}
      style={{
        opacity: dim,
        background: isSpeaking
          ? "color-mix(in srgb, var(--r-accent) 14%, transparent)"
          : isFlashed
            ? "color-mix(in srgb, var(--r-accent) 18%, transparent)"
            : undefined,
        boxShadow: isSpeaking
          ? "inset 0 0 0 1px color-mix(in srgb, var(--r-accent) 34%, transparent)"
          : undefined,
      }}
    >
      {anns.length || hasSearch
        ? renderAnnotated(
            text,
            anns,
            activeStart,
            markStyles,
            searchQuery ?? "",
            activeSearchOcc ?? null,
          )
        : text}
    </p>
  );
});

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function currentChunkText(chapters: Chapter[], gi: number): string {
  for (const ch of chapters) {
    if (gi < ch.startChunk + ch.chunks.length)
      return ch.chunks[gi - ch.startChunk]?.text ?? "";
  }
  return "";
}

function renderAnnotated(
  text: string,
  anns: AnnotationRow[],
  activeStart: number | null,
  markStyles: Record<AnnotationColor, string>,
  searchQuery = "",
  activeSearchOcc: number | null = null,
) {
  const segments = buildParagraphSegments(
    text,
    anns,
    searchQuery,
    activeSearchOcc,
  );
  return segments.map((seg) => {
    const key = `${seg.start}-${seg.end}`;
    if (!seg.ann && !seg.searchHit) return seg.text;

    const annBg = seg.ann
      ? activeStart === seg.ann.start
        ? `color-mix(in srgb, ${markStyles[seg.ann.color]} 100%, var(--r-accent) 26%)`
        : markStyles[seg.ann.color]
      : undefined;

    if (seg.searchHit) {
      return (
        <mark
          key={key}
          data-search-hit="true"
          data-search-active={seg.searchActive ? "true" : "false"}
          title={seg.ann ? seg.ann.note || seg.ann.text : undefined}
          style={{
            background: seg.searchActive
              ? "color-mix(in srgb, var(--r-accent) 44%, #f7e49e)"
              : "color-mix(in srgb, var(--r-accent) 22%, transparent)",
            color: seg.searchActive ? "#1c1309" : "inherit",
            boxShadow: seg.searchActive
              ? "0 0 0 1.5px var(--r-accent)"
              : "0 1px 0 color-mix(in srgb, var(--r-accent) 55%, transparent)",
            borderRadius: "2px",
          }}
        >
          {seg.text}
        </mark>
      );
    }

    const a = seg.ann!;
    return (
      <mark
        key={key}
        title={a.note || a.text}
        data-active={activeStart === a.start ? "true" : "false"}
        style={{ background: annBg }}
      >
        {seg.text}
      </mark>
    );
  });
}

/* ---------------- annotation popover ---------------- */

const TRANSLATE_LANGUAGES = [
  "Spanish",
  "French",
  "German",
  "Japanese",
  "Hindi",
  "Arabic",
  "Mandarin",
  "English",
] as const;

function AnnotationPopover({
  sel,
  anchorEl,
  onAskAi,
  onSave,
  onClose,
}: {
  sel: { gi: number; start: number; end: number; text: string };
  anchorEl: HTMLElement | undefined;
  onAskAi: (prompt: string) => void;
  onSave: (note: string, color: AnnotationColor) => Promise<void>;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const [color, setColor] = useState<AnnotationColor>("gold");
  const [saving, setSaving] = useState(false);
  const [targetLang, setTargetLang] = useState<string>("Spanish");
  const [showTranslate, setShowTranslate] = useState(false);
  const rect = anchorEl?.getBoundingClientRect();
  // Clamp on both edges: short viewports must never push the popover
  // off-screen above the fold.
  const top = rect
    ? Math.max(16, Math.min(rect.top + 36, window.innerHeight - 360))
    : 110;
  // The reader's global shortcut handler yields while a role=dialog is
  // open, so the popover dismisses itself — Escape works like every other
  // dialog in the room.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const quote = sel.text.length > 340 ? `${sel.text.slice(0, 340)}…` : sel.text;

  return (
    <div
      data-annotation-popover="true"
      className="fixed z-60 w-[min(92vw,396px)] max-h-[calc(100vh-24px)] overflow-y-auto panel p-4 sm:p-5 shadow-lift rounded-xl animate-[rise_0.3s_cubic-bezier(0.22,1,0.36,1)_both]"
      /* Centred in pixels, not with translateX(-50%): the rise animation's
         fill-mode transform would override a centering transform. */
      style={{ left: "calc(50% - min(46vw, 198px))", top }}
      role="dialog"
      aria-label="Passage actions and annotation"
    >
      {/* Inline Reader AI toolbar */}
      <div className="mb-3 pb-3 border-b border-ink-700/80">
        <p className="text-[10px] font-body font-medium uppercase tracking-[0.14em] text-mist-500 mb-2">
          Ask Luma about selection
        </p>
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onAskAi(
                `Explain this passage clearly in context of the chapter, noting any subtle implication:\n\n“${quote}”`,
              )
            }
            className="flex items-center justify-center gap-1 h-8 px-2 rounded-lg border border-ink-700 bg-ink-875 text-xs text-mist-200 hover:border-gold-500/60 hover:text-gold-400 transition-colors"
          >
            <Sparkle className="w-3.5 h-3.5 text-gold-500 shrink-0" />
            <span>Explain</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTranslate((v) => !v)}
            aria-expanded={showTranslate}
            className={cx(
              "flex items-center justify-center gap-1 h-8 px-2 rounded-lg border text-xs transition-colors",
              showTranslate
                ? "border-gold-500/70 bg-gold-500/12 text-gold-400"
                : "border-ink-700 bg-ink-875 text-mist-200 hover:border-gold-500/60 hover:text-gold-400",
            )}
          >
            <Translate className="w-3.5 h-3.5 text-ouro-500 shrink-0" />
            <span>Translate</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onAskAi(
                `Offer a concise literary and rhetorical critique of this passage (style, argument, subtext):\n\n“${quote}”`,
              )
            }
            className="flex items-center justify-center gap-1 h-8 px-2 rounded-lg border border-ink-700 bg-ink-875 text-xs text-mist-200 hover:border-gold-500/60 hover:text-gold-400 transition-colors"
          >
            <Scales className="w-3.5 h-3.5 text-ankaa-500 shrink-0" />
            <span>Critique</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onAskAi(
                `Rewrite and simplify this passage into crisp, plain modern English while preserving its exact meaning:\n\n“${quote}”`,
              )
            }
            className="flex items-center justify-center gap-1 h-8 px-2 rounded-lg border border-ink-700 bg-ink-875 text-xs text-mist-200 hover:border-gold-500/60 hover:text-gold-400 transition-colors"
          >
            <TextAa className="w-3.5 h-3.5 text-mist-400 shrink-0" />
            <span>Simplify</span>
          </button>
        </div>

        {showTranslate && (
          <div className="mt-2 flex items-center gap-2">
            <select
              aria-label="Target translation language"
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="flex-1 h-8 rounded-lg border border-ink-700 bg-ink-850 px-2.5 text-xs text-mist-100"
            >
              {TRANSLATE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  Translate to {lang}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="gold"
              onClick={() =>
                onAskAi(
                  `Translate this passage naturally into ${targetLang}, preserving tone and literary nuance, then add one short note on any idiom:\n\n“${quote}”`,
                )
              }
            >
              Go
            </Button>
          </div>
        )}
      </div>

      <p className="text-[10px] font-body font-medium uppercase tracking-[0.14em] text-mist-500 mb-2">
        Highlight &amp; note
      </p>
      {/* The passage about to be marked, shown as the marginalia yellow it
          will become. */}
      <p className="text-xs text-highlight-ink italic font-literata line-clamp-2 bg-highlight rounded-md px-2.5 py-1.5 mb-3 leading-relaxed shadow-[inset_0_0_0_1px_rgb(180_150_70/0.25)]">
        “{sel.text}”
      </p>
      <Textarea
        rows={2}
        placeholder="Your note (optional)…"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex items-center gap-2 mt-3.5">
        <div
          className="flex items-center gap-2"
          role="radiogroup"
          aria-label="Highlight color"
        >
          {(Object.keys(SWATCH) as AnnotationColor[]).map((c) => (
            <button
              key={c}
              type="button"
              data-swatch="true"
              role="radio"
              aria-checked={color === c}
              aria-label={`${c} highlight`}
              onClick={() => setColor(c)}
              className={cx(
                "w-7 h-7 rounded-full border-2 transition-transform press",
                color === c
                  ? "border-mist-100 scale-110"
                  : "border-transparent hover:scale-105",
              )}
              style={{ background: SWATCH[c] }}
            />
          ))}
        </div>
        <div className="flex-1" />
        <Button size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          size="sm"
          variant="gold"
          loading={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await onSave(note.trim(), color);
            } finally {
              setSaving(false);
            }
          }}
        >
          Save
        </Button>
      </div>
    </div>
  );
}

/* ---------------- bookmark dialog ---------------- */

function BookmarkDialog({
  open,
  onClose,
  onSave,
  chunkText,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (label: string, note: string) => Promise<void>;
  chunkText: string;
}) {
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setLabel("");
      setNote("");
    }
  }, [open]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-gold-400" />
          Bookmark this passage
        </span>
      }
    >
      <p className="text-xs text-mist-300 italic font-literata line-clamp-3 rounded-lg border border-ink-700 bg-ink-875 px-3.5 py-2.5 mb-5 leading-relaxed">
        “{truncate(chunkText, 180)}”
      </p>
      <div className="space-y-4">
        <Input
          label="Label"
          placeholder="e.g. The knock scene"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Textarea
          label="Note"
          rows={2}
          placeholder="Why does this matter?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className="mt-6 flex flex-col-reverse sm:flex-row justify-end gap-3">
        <Button variant="ghost" onClick={onClose} className="w-full sm:w-auto">
          Cancel
        </Button>
        <Button
          variant="gold"
          loading={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await onSave(label.trim(), note.trim());
            } finally {
              setSaving(false);
            }
          }}
          className="w-full sm:w-auto"
        >
          <Bookmark className="w-4 h-4" />
          Save bookmark
        </Button>
      </div>
    </Dialog>
  );
}
