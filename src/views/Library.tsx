"use client";

import { useMemo, useState, useEffect } from "react";
import {
  MagnifyingGlass,
  GridFour,
  List,
  Star,
  Trash,
  DotsThree,
  BookOpen,
  UploadSimple,
  FileText,
  DownloadSimple,
  PlayCircle,
  Warning,
  FilmSlate,
  Users,
  Quotes,
  CircleNotch,
  CheckCircle,
  XCircle,
  CheckSquare,
  Check,
  X,
  SlidersHorizontal,
  CaretDown,
  FolderSimple,
  ImageSquare,
  Plus,
  PencilSimple,
  ArrowCounterClockwise,
} from "@phosphor-icons/react";
import { useNav, usePrefs, useShallow, toast } from "../lib/store";
import {
  useDocuments,
  deleteDocument,
  setFavorite,
  patchDocument,
  putJob,
  getDocContent,
  withContent,
} from "../lib/data";
import { seedSampleBooks } from "../lib/seed";
import { getUserId } from "../lib/db";
import { runDeepAnalysis } from "../lib/ai";
import { ARTWORK, COVER_PRESETS } from "../lib/artwork";
import type { AnalysisJob, DeepAnalysis, DocumentRow } from "../lib/types";
import {
  fmtBytes,
  fmtWords,
  sortDocs,
  timeAgo,
  uid,
  download,
  cx,
} from "../lib/utils";
import {
  Button,
  IconBtn,
  Panel,
  Progress,
  Menu,
  Dialog,
  Select,
  Input,
  EmptyState,
  Skeleton,
  Eyebrow,
} from "../components/ui";
import { CoverArt } from "../components/bits";

/* ---------------- thin gilt progress — the shelf's house bar ---------------- */

/** 2px reading bar: ink-700 track, gilt (or moss when finished) fill.
 *  The shared Progress surface is 6px; the shelf wants a hairline. */
function ThinProgress({
  value,
  done,
  className,
}: {
  value: number;
  done: boolean;
  className?: string;
}) {
  const v = Math.min(100, Math.max(0, value));
  return (
    <div
      className={cx(
        "h-0.5 w-full rounded-full bg-ink-700 overflow-hidden",
        className,
      )}
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cx(
          "h-full rounded-full transition-[width] duration-500 ease-out",
          done ? "bg-ok-500" : "bg-gold-500",
        )}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

/** Incremental-render page size — how many shelf cards mount before the
 *  "Show more" affordance takes over. 24 fills a 4-column grid three rows
 *  deep without asking low-end devices to build hundreds of covers. */
const LIBRARY_PAGE = 24;

export default function Library() {
  const openDoc = useNav((s) => s.openDoc);
  const docsQ = useDocuments();
  const [q, setQ] = useState("");
  /* The search input stays responsive (qInput) while the filter + grid
     re-render at most ~4×/second on the debounced value (q). */
  const [qInput, setQInput] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setQ(qInput.trim()), 220);
    return () => window.clearTimeout(t);
  }, [qInput]);
  const [sort, setSort] = useState("recent");
  const [status, setStatus] = useState("all");
  const [favOnly, setFavOnly] = useState(false);
  const [collection, setCollection] = useState("all");
  const [mode, setMode] = useState<"grid" | "list">("grid");
  /* Large shelves render incrementally — the first LIBRARY_PAGE cards
     mount, the rest arrive on demand, so a 400-document library doesn't
     build 400 covers on first paint. */
  const [visible, setVisible] = useState(LIBRARY_PAGE);
  useEffect(() => {
    setVisible(LIBRARY_PAGE);
  }, [q, status, favOnly, collection, sort]);
  const [deleteTarget, setDeleteTarget] = useState<DocumentRow | null>(null);
  const [analyzeTarget, setAnalyzeTarget] = useState<DocumentRow | null>(null);
  const [coverTarget, setCoverTarget] = useState<DocumentRow | null>(null);
  const [moveTarget, setMoveTarget] = useState<DocumentRow | null>(null);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selIds, setSelIds] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const { savedCollections, setPrefs } = usePrefs(
    useShallow((s) => ({
      savedCollections: s.prefs.collections,
      setPrefs: s.setPrefs,
    })),
  );

  const docs = useMemo(() => docsQ.data ?? [], [docsQ.data]);

  const toggleSel = (id: string) =>
    setSelIds((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const exitSelect = () => {
    setSelectMode(false);
    setSelIds(new Set());
  };

  /* Esc leaves selection mode from anywhere in the view — but never while
     a dialog is open (the confirm dialog's own Escape handler owns the key,
     and both firing would clear the selection underneath the dialog). */
  useEffect(() => {
    if (!selectMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      if (e.key === "Escape") exitSelect();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectMode]);

  const bulkStar = async (value: boolean) => {
    const n = selIds.size;
    for (const id of selIds) await setFavorite(id, value);
    toast(
      "success",
      value
        ? `Starred ${n} document${n === 1 ? "" : "s"}.`
        : `Removed stars from ${n} document${n === 1 ? "" : "s"}.`,
    );
    exitSelect();
  };

  const bulkDelete = async () => {
    setBulkDeleting(true);
    let failed = 0;
    const ids = [...selIds];
    try {
      for (const id of ids) {
        try {
          await deleteDocument(id);
        } catch {
          failed++;
        }
      }
      if (failed === 0) {
        toast(
          "info",
          `Deleted ${ids.length} document${ids.length === 1 ? "" : "s"}.`,
        );
      } else {
        toast(
          "error",
          `Deleted ${ids.length - failed}, but ${failed} could not be removed (storage error). They remain selected.`,
        );
      }
    } finally {
      setBulkDeleting(false);
      if (failed === 0) {
        setBulkDeleteOpen(false);
        exitSelect();
      }
    }
  };
  const collections = useMemo(() => {
    const set = new Set<string>(savedCollections);
    for (const d of docs) {
      if (d.collection?.trim()) set.add(d.collection.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [savedCollections, docs]);

  const ensureCollectionSaved = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (!savedCollections.includes(trimmed)) {
      setPrefs({ collections: [...savedCollections, trimmed] });
    }
  };

  const assignDocCollection = async (doc: DocumentRow, next: string | null) => {
    const clean = next?.trim() || null;
    if (clean) ensureCollectionSaved(clean);
    await patchDocument(doc.id, { collection: clean });
    toast(
      "success",
      clean
        ? `Moved “${doc.title}” to ${clean}.`
        : `Removed “${doc.title}” from its collection.`,
    );
  };

  const bulkMoveCollection = async (next: string | null) => {
    const clean = next?.trim() || null;
    if (clean) ensureCollectionSaved(clean);
    const ids = [...selIds];
    for (const id of ids) {
      await patchDocument(id, { collection: clean });
    }
    toast(
      "success",
      clean
        ? `Moved ${ids.length} document${ids.length === 1 ? "" : "s"} to ${clean}.`
        : `Cleared collection on ${ids.length} document${ids.length === 1 ? "" : "s"}.`,
    );
    setBulkMoveOpen(false);
    exitSelect();
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let rows = docs;
    if (needle) {
      rows = rows.filter(
        (d) =>
          d.title.toLowerCase().includes(needle) ||
          d.author.toLowerCase().includes(needle) ||
          d.tags.some((t) => t.toLowerCase().includes(needle)) ||
          (d.collection ?? "").toLowerCase().includes(needle),
      );
    }
    if (status === "reading")
      rows = rows.filter(
        (d) => d.readingProgress > 0 && d.readingProgress < 99.5,
      );
    if (status === "finished")
      rows = rows.filter((d) => d.readingProgress >= 99.5);
    if (status === "unstarted")
      rows = rows.filter((d) => d.readingProgress === 0);
    if (favOnly) rows = rows.filter((d) => d.favorite);
    if (collection !== "all")
      rows = rows.filter((d) => d.collection === collection);
    return sortDocs(rows, sort);
  }, [docs, q, status, favOnly, collection, sort]);

  const exportText = async (d: DocumentRow) => {
    const content = await getDocContent(d.id);
    const text = (content?.chapters ?? [])
      .map((c) => `${c.title}\n\n${c.chunks.map((k) => k.text).join("\n\n")}`)
      .join("\n\n\n");
    download(
      `${d.title.replace(/[^\w\s-]/g, "")}.txt`,
      `${d.title}\n${d.author}\n\n${text}`,
      "text/plain",
    );
    toast("success", `Exported “${d.title}” as plain text.`);
  };

  const menuFor = (d: DocumentRow) => [
    {
      label: d.readingProgress > 0 ? "Resume reading" : "Start reading",
      icon: <PlayCircle className="w-4 h-4" />,
      onClick: () => openDoc(d.id),
    },
    {
      label: d.favorite ? "Unfavorite" : "Favorite",
      icon: <Star className="w-4 h-4" />,
      onClick: () => void setFavorite(d.id, !d.favorite),
    },
    {
      label: "Move to collection",
      icon: <FolderSimple className="w-4 h-4" />,
      onClick: () => setMoveTarget(d),
    },
    {
      label: "Change cover",
      icon: <ImageSquare className="w-4 h-4" />,
      onClick: () => setCoverTarget(d),
    },
    {
      label: "Deep analysis",
      icon: <FileText className="w-4 h-4" />,
      onClick: () => setAnalyzeTarget(d),
    },
    {
      label: "Export text",
      icon: <DownloadSimple className="w-4 h-4" />,
      onClick: () => exportText(d),
    },
    {
      label: "Delete",
      icon: <Trash className="w-4 h-4" />,
      danger: true,
      onClick: () => setDeleteTarget(d),
    },
  ];

  const activeFilterCount =
    (status !== "all" ? 1 : 0) +
    (favOnly ? 1 : 0) +
    (collection !== "all" ? 1 : 0) +
    (sort !== "recent" ? 1 : 0);

  const clearFilters = () => {
    setQ("");
    setQInput("");
    setStatus("all");
    setFavOnly(false);
    setCollection("all");
    setSort("recent");
  };

  if (docsQ.error) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <EmptyState
          icon={<Warning className="w-6 h-6" />}
          title="The shelf won’t load"
          body={docsQ.error}
          action={
            <div className="flex gap-3">
              <Button variant="gold" onClick={docsQ.retry}>
                Try again
              </Button>
              <Button variant="outline" onClick={() => location.reload()}>
                Reload app
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 pb-32">
      {/* header plate */}
      <div className="panel rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-[1.35fr_0.65fr]">
        <div className="p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="min-w-0">
            <Eyebrow className="mb-2.5">The stacks</Eyebrow>
            <h1 className="font-display font-semibold text-3xl sm:text-4xl text-mist-100">
              Library
            </h1>
            <p className="text-sm text-mist-500 mt-2">
              <span className="font-mono tabular-nums">{docs.length}</span>{" "}
              document{docs.length === 1 ? "" : "s"} shelved on this device
              {collections.length > 0 && (
                <>
                  {" "}
                  ·{" "}
                  <span className="font-mono tabular-nums">
                    {collections.length}
                  </span>{" "}
                  collection{collections.length === 1 ? "" : "s"}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="gold" onClick={() => useNav.getState().go("upload")}>
              <UploadSimple className="w-4 h-4" />
              Import
            </Button>
            <Button
              variant="outline"
              onClick={() => setCollectionsOpen(true)}
            >
              <FolderSimple className="w-4 h-4" />
              Collections
            </Button>
          </div>
        </div>
        <div className="hidden md:block relative min-h-[11rem] bg-ink-875 border-l border-ink-700 overflow-hidden">
          {!bannerImgFailed ? (
            <img
              src={ARTWORK.libraryShelf}
              alt="Sunlit walnut bookshelf lined with clothbound editions"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgFailed(true)}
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
        </div>
      </div>

      {/* filter rail — mobile */}
      <div className="mt-6 sm:hidden">
        <div className="relative">
          <MagnifyingGlass className="w-4 h-4 text-mist-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Search title, author, tags…"
            aria-label="Search library"
            className="w-full rounded-lg border border-ink-600 bg-ink-850/80 backdrop-blur pl-10 pr-3 py-3 text-sm text-mist-100 placeholder:text-mist-500 hover:border-ink-500 focus:border-gold-600 outline-none transition-colors"
          />
        </div>
        <button
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-ink-600 bg-ink-850/60 text-xs font-body font-medium text-mist-300 hover:text-gold-300 hover:border-gold-700 transition-colors min-h-11"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filters
          {activeFilterCount > 0 && (
            <span className="ml-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-gold-500/15 text-gold-300 text-[10px]">
              {activeFilterCount}
            </span>
          )}
          <CaretDown
            className={cx(
              "w-3.5 h-3.5 transition-transform",
              filtersOpen && "rotate-180",
            )}
          />
        </button>
        {filtersOpen && (
          <div className="mt-3 grid grid-cols-2 gap-3 p-3 panel rounded-xl">
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="reading">In progress</option>
              <option value="finished">Finished</option>
              <option value="unstarted">Not started</option>
            </Select>
            {collections.length > 0 && (
              <Select
                aria-label="Filter by collection"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
              >
                <option value="all">All collections</option>
                {collections.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
            <Select
              aria-label="Sort documents"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recent">Most recent</option>
              <option value="title">Title A–Z</option>
              <option value="size">File size</option>
              <option value="progress">Reading progress</option>
            </Select>
            <button
              onClick={() => setFavOnly((f) => !f)}
              aria-pressed={favOnly}
              className={cx(
                "inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border text-xs font-body font-medium transition-colors min-h-11",
                favOnly
                  ? "border-gold-600 text-gold-300 bg-gold-500/10"
                  : "border-ink-600 text-mist-400 hover:text-gold-300 hover:border-gold-700",
              )}
            >
              <Star
                className={cx(
                  "w-3.5 h-3.5",
                  favOnly && "fill-gold-400 text-gold-400",
                )}
              />
              Starred
            </button>
            {activeFilterCount > 0 && (
              <button
                onClick={clearFilters}
                className="col-span-2 text-xs text-mist-500 hover:text-gold-300 transition-colors"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
            aria-pressed={selectMode}
            className={cx(
              "flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-lg border text-xs font-body font-medium transition-colors min-h-11",
              selectMode
                ? "border-gold-600 text-gold-300 bg-gold-500/10"
                : "border-ink-600 text-mist-400 hover:text-gold-300 hover:border-gold-700",
            )}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            Select{selIds.size > 0 ? ` · ${selIds.size}` : ""}
          </button>
          <div
            className="flex rounded-lg border border-ink-600 overflow-hidden"
            role="group"
            aria-label="View mode"
          >
            <button
              onClick={() => setMode("grid")}
              aria-label="Grid view"
              aria-pressed={mode === "grid"}
              className={cx(
                "p-3 transition-colors",
                mode === "grid"
                  ? "bg-gold-500/15 text-gold-300"
                  : "text-mist-500 hover:text-mist-200",
              )}
            >
              <GridFour className="w-4 h-4" />
            </button>
            <button
              onClick={() => setMode("list")}
              aria-label="List view"
              aria-pressed={mode === "list"}
              className={cx(
                "p-3 transition-colors",
                mode === "list"
                  ? "bg-gold-500/15 text-gold-300"
                  : "text-mist-500 hover:text-mist-200",
              )}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* filter rail — desktop */}
      <div className="hidden sm:flex mt-8 flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-56">
          <MagnifyingGlass className="w-4 h-4 text-mist-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Search title, author, tags…"
            aria-label="Search library"
            className="w-full rounded-lg border border-ink-600 bg-ink-850/80 backdrop-blur pl-10 pr-3 py-2.5 text-sm text-mist-100 placeholder:text-mist-500 hover:border-ink-500 focus:border-gold-600 outline-none transition-colors"
          />
        </div>
        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="w-auto py-2.5"
        >
          <option value="all">All statuses</option>
          <option value="reading">In progress</option>
          <option value="finished">Finished</option>
          <option value="unstarted">Not started</option>
        </Select>
        <Select
          aria-label="Sort documents"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="w-auto py-2.5"
        >
          <option value="recent">Most recent</option>
          <option value="title">Title A–Z</option>
          <option value="size">File size</option>
          <option value="progress">Reading progress</option>
        </Select>
        <button
          onClick={() => setFavOnly((f) => !f)}
          aria-pressed={favOnly}
          className={cx(
            "inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border text-xs font-body font-medium transition-colors",
            favOnly
              ? "border-gold-600 text-gold-300 bg-gold-500/10"
              : "border-ink-600 text-mist-400 hover:text-gold-300 hover:border-gold-700",
          )}
        >
          <Star
            className={cx(
              "w-3.5 h-3.5",
              favOnly && "fill-gold-400 text-gold-400",
            )}
          />
          Starred
        </button>
        <button
          onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
          aria-pressed={selectMode}
          title="Select multiple documents"
          className={cx(
            "inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border text-xs font-body font-medium transition-colors",
            selectMode
              ? "border-gold-600 text-gold-300 bg-gold-500/10"
              : "border-ink-600 text-mist-400 hover:text-gold-300 hover:border-gold-700",
          )}
        >
          <CheckSquare className="w-3.5 h-3.5" />
          Select{selIds.size > 0 ? ` · ${selIds.size}` : ""}
        </button>
        <div
          className="flex rounded-lg border border-ink-600 overflow-hidden"
          role="group"
          aria-label="View mode"
        >
          <button
            onClick={() => setMode("grid")}
            aria-label="Grid view"
            aria-pressed={mode === "grid"}
            className={cx(
              "p-2.5 transition-colors",
              mode === "grid"
                ? "bg-gold-500/15 text-gold-300"
                : "text-mist-500 hover:text-mist-200",
            )}
          >
            <GridFour className="w-4 h-4" />
          </button>
          <button
            onClick={() => setMode("list")}
            aria-label="List view"
            aria-pressed={mode === "list"}
            className={cx(
              "p-2.5 transition-colors",
              mode === "list"
                ? "bg-gold-500/15 text-gold-300"
                : "text-mist-500 hover:text-mist-200",
            )}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {collections.length > 0 && (
        <div
          className="hidden sm:flex flex-wrap items-center gap-1.5 mt-3"
          role="group"
          aria-label="Filter by collection"
        >
          <button
            type="button"
            onClick={() => setCollection("all")}
            aria-pressed={collection === "all"}
            className={cx(
              "px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap",
              collection === "all"
                ? "border-gold-600/60 bg-gold-500/10 text-gold-300"
                : "border-ink-700 bg-ink-850 text-mist-400 hover:text-mist-100 hover:border-ink-600",
            )}
          >
            All
          </button>
          {collections.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCollection(c)}
              aria-pressed={collection === c}
              className={cx(
                "px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap",
                collection === c
                  ? "border-gold-600/60 bg-gold-500/10 text-gold-300"
                  : "border-ink-700 bg-ink-850 text-mist-400 hover:text-mist-100 hover:border-ink-600",
              )}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 sm:mt-8">
        {docsQ.loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 sm:gap-x-5 gap-y-7 sm:gap-y-9">
            {[...Array(8)].map((_, i) => (
              <Skeleton key={i} className="h-[25rem] sm:h-[28rem] lg:h-[33rem]" />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <EmptyLibrary />
        ) : filtered.length === 0 ? (
          <Panel className="p-6 sm:p-10">
            <EmptyState
              icon={<MagnifyingGlass className="w-6 h-6" />}
              title="No matches in the stacks"
              body={`Nothing fits ${q ? `“${q}”` : "the current filters"}. Loosen a filter or search for something else.`}
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          </Panel>
        ) : mode === "grid" ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 sm:gap-x-5 gap-y-7 sm:gap-y-9">
            {filtered.slice(0, visible).map((d) => {
              const selected = selIds.has(d.id);
              return (
                <article
                  key={d.id}
                  className={cx(
                    "group cursor-pointer rounded-xl border hover-lift bg-ink-850",
                    selected
                      ? "border-gold-500 bg-gold-500/5"
                      : "border-ink-700 hover:border-ink-600",
                  )}
                  onClick={() => (selectMode ? toggleSel(d.id) : openDoc(d.id))}
                  role={selectMode ? "button" : undefined}
                  aria-pressed={selectMode ? selected : undefined}
                >
                  <div className="relative p-3">
                    <CoverArt
                      doc={d}
                      className="aspect-[2/3] w-full transition-transform duration-200 group-hover:-translate-y-0.5"
                    />
                    {selectMode && (
                      <span
                        aria-hidden
                        className={cx(
                          "absolute top-4 left-4 w-7 h-7 rounded-lg border flex items-center justify-center transition-all duration-150",
                          selected
                            ? "bg-gold-500 border-gold-500 text-(--acc-ink)"
                            : "bg-ink-900/85 border-ink-600 text-transparent",
                        )}
                      >
                        <Check className="w-4 h-4" />
                      </span>
                    )}
                    {!selectMode && (
                      <button
                        type="button"
                        aria-label={
                          d.favorite
                            ? "Remove from favorites"
                            : "Add to favorites"
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          void setFavorite(d.id, !d.favorite);
                        }}
                        className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-[#1c1917]/65 backdrop-blur-sm flex items-center justify-center transition-colors hover:bg-[#1c1917]/85"
                      >
                        <Star
                          weight={d.favorite ? "fill" : "regular"}
                          className={cx(
                            "w-4 h-4 transition-colors",
                            d.favorite ? "text-[#e9c576]" : "text-[#f5f1e8]",
                          )}
                        />
                      </button>
                    )}
                  </div>
                  <div className="px-3.5 pb-3.5 pt-0.5">
                    <h2 className="font-display font-medium text-[17px] leading-snug text-mist-100 line-clamp-2 group-hover:text-gold-400 transition-colors">
                      {d.title}
                    </h2>
                    <p className="font-body text-xs text-mist-500 mt-1 truncate">
                      {d.author}
                      {d.collection ? ` · ${d.collection}` : ""}
                    </p>
                    <div className="mt-2.5 flex items-center gap-2.5">
                      <ThinProgress
                        value={d.readingProgress}
                        done={d.readingProgress >= 99.5}
                        className="flex-1"
                      />
                      <span className="text-[11px] font-mono text-mist-500 tabular-nums w-8 text-right">
                        {Math.round(d.readingProgress)}%
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-mist-500 truncate tabular-nums">
                        {d.sourceType.toUpperCase()} · {fmtWords(d.wordCount)} ·{" "}
                        {timeAgo(d.lastReadAt ?? d.createdAt)}
                      </span>
                      {!selectMode && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0"
                        >
                          <Menu
                            button={
                              <IconBtn
                                label={`Actions for ${d.title}`}
                                className="w-7 h-7"
                              >
                                <DotsThree className="w-4 h-4" />
                              </IconBtn>
                            }
                            items={menuFor(d)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Panel className="divide-y divide-ink-700/60">
            {filtered.slice(0, visible).map((d) => {
              const selected = selIds.has(d.id);
              return (
                <div
                  key={d.id}
                  className={cx(
                    "flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-4 first:rounded-t-xl last:rounded-b-xl transition-colors cursor-pointer group",
                    selected ? "bg-gold-500/7" : "hover:bg-ink-800/50",
                  )}
                  onClick={() => (selectMode ? toggleSel(d.id) : openDoc(d.id))}
                >
                  {selectMode && (
                    <span
                      aria-hidden
                      className={cx(
                        "w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all",
                        selected
                          ? "bg-gold-500 border-gold-500 text-(--acc-ink)"
                          : "border-ink-600 text-transparent",
                      )}
                    >
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                  <CoverArt
                    doc={d}
                    className="w-10 sm:w-11 aspect-[2/3] shrink-0"
                    showInitial={false}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-display font-medium text-[15px] sm:text-base text-mist-100 truncate group-hover:text-gold-400 transition-colors">
                        {d.title}
                      </h2>
                      {d.favorite && (
                        <Star
                          weight="fill"
                          className="w-3.5 h-3.5 text-gold-500 shrink-0"
                        />
                      )}
                    </div>
                    <p className="font-body text-xs text-mist-500 mt-0.5 truncate tabular-nums">
                      {d.author}
                      {d.collection ? ` · ${d.collection}` : ""} ·{" "}
                      {d.sourceType.toUpperCase()} · {d.chapterCount} ch ·{" "}
                      {fmtWords(d.wordCount)} · {fmtBytes(d.byteSize)}
                    </p>
                  </div>
                  <div className="w-24 sm:w-32 hidden sm:flex items-center gap-2">
                    <ThinProgress
                      value={d.readingProgress}
                      done={d.readingProgress >= 99.5}
                      className="flex-1"
                    />
                    <span className="text-[11px] font-mono text-mist-500 tabular-nums">
                      {Math.round(d.readingProgress)}%
                    </span>
                  </div>
                  {!selectMode && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0"
                    >
                      <Menu
                        button={
                          <IconBtn
                            label={`Actions for ${d.title}`}
                            className="w-8 h-8 sm:w-9 sm:h-9"
                          >
                            <DotsThree className="w-4 h-4" />
                          </IconBtn>
                        }
                        items={menuFor(d)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </Panel>
        )}
        {filtered.length > visible && (
          <div className="mt-8 flex flex-col items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setVisible((v) => v + LIBRARY_PAGE)}
            >
              <CaretDown className="w-4 h-4" />
              Show {Math.min(LIBRARY_PAGE, filtered.length - visible)} more of{" "}
              {filtered.length}
            </Button>
            <p className="text-[11px] font-mono text-mist-600 tabular-nums">
              {visible} of {filtered.length} shown
            </p>
          </div>
        )}
      </div>

      {/* delete dialog */}
      <Dialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Remove from the shelf?"
      >
        {deleteTarget && (
          <>
            <div className="flex items-start gap-4 mb-4 p-4 rounded-xl border border-ink-700 bg-ink-850/60">
              <CoverArt
                doc={deleteTarget}
                className="w-10 aspect-[2/3] shrink-0"
                showInitial={false}
              />
              <div className="min-w-0">
                <p className="font-display text-base text-mist-100 truncate">
                  {deleteTarget.title}
                </p>
                <p className="text-xs text-mist-500 mt-0.5">
                  {deleteTarget.author} · {fmtWords(deleteTarget.wordCount)}
                </p>
              </div>
            </div>
            <p className="text-sm text-mist-400 leading-relaxed">
              This document and its bookmarks, annotations and scenes will be
              deleted from this device. This can’t be undone.
            </p>
            <div className="mt-6 flex flex-col-reverse sm:flex-row justify-end gap-3">
              <Button
                variant="ghost"
                onClick={() => setDeleteTarget(null)}
                className="justify-center"
              >
                Keep it
              </Button>
              <Button
                variant="danger"
                loading={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await deleteDocument(deleteTarget.id);
                    toast("info", `“${deleteTarget.title}” was deleted.`);
                    setDeleteTarget(null);
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="justify-center"
              >
                <Trash className="w-4 h-4" />
                Delete
              </Button>
            </div>
          </>
        )}
      </Dialog>

      <AnalyzeDialog
        doc={analyzeTarget}
        onClose={() => setAnalyzeTarget(null)}
      />

      {/* bulk-action bar */}
      {(selectMode || selIds.size > 0) && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-rise w-[min(94vw,640px)] px-2 safe-bottom">
          <div className="bg-ink-850 border border-ink-700 rounded-xl flex items-center gap-1.5 px-3 py-2.5 shadow-float">
            <span className="text-xs font-mono text-gold-300 tabular-nums px-2 whitespace-nowrap">
              {selIds.size} selected
            </span>
            <span className="w-px h-5 bg-ink-700" aria-hidden />
            <div className="flex items-center gap-1 overflow-x-auto">
              <Button
                size="sm"
                variant="ghost"
                disabled={selIds.size === 0}
                onClick={() => void bulkStar(true)}
              >
                <Star className="w-3.5 h-3.5" />
                Star
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={selIds.size === 0}
                onClick={() => void bulkStar(false)}
              >
                <Star className="w-3.5 h-3.5" />
                Unstar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={selIds.size === 0}
                onClick={() => setBulkMoveOpen(true)}
              >
                <FolderSimple className="w-3.5 h-3.5" />
                Collection
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={selIds.size === 0}
                onClick={() => setBulkDeleteOpen(true)}
              >
                <Trash className="w-3.5 h-3.5" />
                Delete
              </Button>
            </div>
            <span className="w-px h-5 bg-ink-600 ml-auto" aria-hidden />
            <Button
              size="sm"
              variant="ghost"
              onClick={exitSelect}
              aria-label="Cancel selection"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* bulk delete confirm */}
      <Dialog
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title={`Delete ${selIds.size} document${selIds.size === 1 ? "" : "s"}?`}
      >
        <div className="flex items-start gap-3 mb-4 p-3 rounded-xl border border-danger-500/30 bg-danger-500/6">
          <Warning className="w-5 h-5 text-danger-400 shrink-0 mt-0.5" />
          <p className="text-sm text-mist-300 leading-relaxed">
            <span className="text-mist-200">
              {docs
                .filter((d) => selIds.has(d.id))
                .slice(0, 3)
                .map((d) => `“${d.title}”`)
                .join(", ")}
              {selIds.size > 3 ? ` and ${selIds.size - 3} more` : ""}
            </span>{" "}
            will be removed from this device, along with their bookmarks,
            annotations and scenes. This can’t be undone.
          </p>
        </div>
        <div className="mt-6 flex flex-col-reverse sm:flex-row justify-end gap-3">
          <Button
            variant="ghost"
            onClick={() => setBulkDeleteOpen(false)}
            className="justify-center"
          >
            Keep them
          </Button>
          <Button
            variant="danger"
            loading={bulkDeleting}
            onClick={() => void bulkDelete()}
            className="justify-center"
          >
            <Trash className="w-4 h-4" />
            Delete {selIds.size}
          </Button>
        </div>
      </Dialog>
      <CollectionsDialog
        open={collectionsOpen}
        onClose={() => setCollectionsOpen(false)}
        collections={collections}
        docs={docs}
        onCreate={(name) => {
          ensureCollectionSaved(name);
          toast("success", `Created collection “${name.trim()}”.`);
        }}
        onRename={async (oldName, nextName) => {
          const clean = nextName.trim();
          if (!clean || clean === oldName) return;
          const updated = [
            ...new Set(
              collections.map((c) => (c === oldName ? clean : c)),
            ),
          ];
          setPrefs({ collections: updated });
          for (const d of docs) {
            if (d.collection === oldName) {
              await patchDocument(d.id, { collection: clean });
            }
          }
          if (collection === oldName) setCollection(clean);
          toast("success", `Renamed “${oldName}” to “${clean}”.`);
        }}
        onDelete={async (name) => {
          setPrefs({
            collections: savedCollections.filter((c) => c !== name),
          });
          for (const d of docs) {
            if (d.collection === name) {
              await patchDocument(d.id, { collection: null });
            }
          }
          if (collection === name) setCollection("all");
          toast("info", `Removed collection “${name}”.`);
        }}
      />

      <MoveCollectionDialog
        open={!!moveTarget}
        onClose={() => setMoveTarget(null)}
        title={moveTarget ? `Move “${moveTarget.title}”` : ""}
        current={moveTarget?.collection ?? null}
        collections={collections}
        onSelect={async (name) => {
          if (!moveTarget) return;
          const t = moveTarget;
          setMoveTarget(null);
          await assignDocCollection(t, name);
        }}
      />

      <MoveCollectionDialog
        open={bulkMoveOpen}
        onClose={() => setBulkMoveOpen(false)}
        title={`Move ${selIds.size} document${selIds.size === 1 ? "" : "s"}`}
        current={null}
        collections={collections}
        onSelect={(name) => void bulkMoveCollection(name)}
      />

      <CoverPickerDialog
        doc={coverTarget}
        onClose={() => setCoverTarget(null)}
      />
    </div>
  );
}

/* ---------------- empty library (opt-in samples) ---------------- */

/** Shown when this device's library is empty. Samples are loaded ONLY on
 *  explicit request — a fresh visitor never sees fabricated documents or
 *  reading history that could be mistaken for another user's data. */
function EmptyLibrary() {
  const [loading, setLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <Panel className="overflow-hidden">
      <div className="relative h-44 sm:h-52 bg-ink-875 border-b border-ink-700 overflow-hidden">
        {!imgFailed ? (
          <img
            src={ARTWORK.libraryShelf}
            alt="Sunlit walnut bookshelf lined with clothbound editions"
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
      </div>
      <div className="p-6 sm:p-10">
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="Nothing on the shelf yet"
          body="Import a document and Lemniscate will turn it into a chapter-aware reading experience with companions, scenes and study tools. Everything stays on this device; nothing is shared."
          action={
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                variant="gold"
                onClick={() => useNav.getState().go("upload")}
              >
                <UploadSimple className="w-4 h-4" />
                Import a document
              </Button>
              <Button
                variant="outline"
                loading={loading}
                onClick={async () => {
                  setLoading(true);
                  try {
                    await seedSampleBooks();
                    toast("success", "Sample books added to your library.");
                  } finally {
                    setLoading(false);
                  }
                }}
              >
                <BookOpen className="w-4 h-4" />
                Load sample books
              </Button>
            </div>
          }
        />
      </div>
    </Panel>
  );
}

/* ---------------- collections manager & cover picker ---------------- */

function CollectionsDialog({
  open,
  onClose,
  collections,
  docs,
  onCreate,
  onRename,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  collections: string[];
  docs: DocumentRow[];
  onCreate: (name: string) => void;
  onRename: (oldName: string, nextName: string) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    onCreate(name);
    setDraft("");
  };

  return (
    <Dialog open={open} onClose={onClose} title="Collections">
      <div className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="flex gap-2"
        >
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="New shelf (e.g. Philosophy, Essays…)"
            aria-label="New collection name"
          />
          <Button type="submit" variant="gold" disabled={!draft.trim()}>
            <Plus className="w-4 h-4" />
            Add
          </Button>
        </form>

        {collections.length === 0 ? (
          <p className="text-xs text-mist-500 py-6 text-center">
            No collections yet. Create a shelf above to group related books.
          </p>
        ) : (
          <ul className="divide-y divide-ink-700/70 rounded-xl border border-ink-700 bg-ink-875/60">
            {collections.map((c) => {
              const count = docs.filter((d) => d.collection === c).length;
              const isEditing = editing === c;
              return (
                <li key={c} className="px-3.5 py-2.5 flex items-center gap-2.5">
                  <FolderSimple className="w-4 h-4 text-gold-500 shrink-0" />
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void onRename(c, editVal).then(() => setEditing(null));
                      }}
                      className="flex-1 flex items-center gap-2"
                    >
                      <Input
                        value={editVal}
                        onChange={(e) => setEditVal(e.target.value)}
                        aria-label="Rename collection"
                        autoFocus
                      />
                      <Button size="xs" variant="gold" type="submit">
                        Save
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        type="button"
                        onClick={() => setEditing(null)}
                      >
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <>
                      <span className="text-sm text-mist-100 flex-1 truncate">
                        {c}
                      </span>
                      <span className="text-[11px] font-mono text-mist-500 tabular-nums">
                        {count}
                      </span>
                      <IconBtn
                        label={`Rename ${c}`}
                        className="w-7 h-7"
                        onClick={() => {
                          setEditing(c);
                          setEditVal(c);
                        }}
                      >
                        <PencilSimple className="w-3.5 h-3.5" />
                      </IconBtn>
                      <IconBtn
                        label={`Delete ${c}`}
                        className="w-7 h-7 hover:text-danger-400!"
                        onClick={() => void onDelete(c)}
                      >
                        <Trash className="w-3.5 h-3.5" />
                      </IconBtn>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

function MoveCollectionDialog({
  open,
  onClose,
  title,
  current,
  collections,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  current: string | null;
  collections: string[];
  onSelect: (collection: string | null) => void;
}) {
  const [newName, setNewName] = useState("");
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <div className="space-y-1.5 max-h-60 overflow-y-auto">
          <button
            type="button"
            onClick={() => onSelect(null)}
            className={cx(
              "w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-sm transition-colors text-left",
              current === null
                ? "border-gold-600/60 bg-gold-500/10 text-gold-300"
                : "border-ink-700 bg-ink-875 text-mist-300 hover:border-ink-600",
            )}
          >
            <span>No collection</span>
            {current === null && <Check className="w-4 h-4" />}
          </button>
          {collections.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onSelect(c)}
              className={cx(
                "w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-sm transition-colors text-left",
                current === c
                  ? "border-gold-600/60 bg-gold-500/10 text-gold-300"
                  : "border-ink-700 bg-ink-875 text-mist-200 hover:border-ink-600",
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <FolderSimple className="w-4 h-4 text-gold-500 shrink-0" />
                <span className="truncate">{c}</span>
              </span>
              {current === c && <Check className="w-4 h-4 shrink-0" />}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            const n = newName.trim();
            setNewName("");
            onSelect(n);
          }}
          className="pt-3 border-t border-ink-700 flex gap-2"
        >
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Or create new collection…"
            aria-label="Create and move to new collection"
          />
          <Button type="submit" variant="gold" disabled={!newName.trim()}>
            <Plus className="w-4 h-4" />
            Create
          </Button>
        </form>
      </div>
    </Dialog>
  );
}

/** Resize an uploaded image client-side into a crisp 360x480 JPEG data URL
 *  so custom book covers stay tiny in IndexedDB and fast to paint. */
function resizeCoverFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image file."));
      img.onload = () => {
        const maxW = 360;
        const maxH = 480;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function CoverPickerDialog({
  doc,
  onClose,
}: {
  doc: DocumentRow | null;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);

  const applyCover = async (coverImage: string | null) => {
    if (!doc) return;
    setSaving(true);
    try {
      await patchDocument(doc.id, { coverImage });
      toast(
        "success",
        coverImage ? `Updated cover for “${doc.title}”.` : `Reset cover to clothbound monogram.`,
      );
      onClose();
    } catch {
      toast("error", "Could not save custom cover.");
    } finally {
      setSaving(false);
    }
  };

  const onUpload = async (file: File | undefined) => {
    if (!file || !doc) return;
    setSaving(true);
    try {
      const dataUrl = await resizeCoverFile(file);
      await applyCover(dataUrl);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not process image.");
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={!!doc}
      onClose={onClose}
      title={doc ? `Customize cover · ${doc.title}` : "Customize cover"}
      wide
    >
      {doc && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
            <CoverArt doc={doc} className="w-28 aspect-[2/3] rounded-lg shrink-0" />
            <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
              <p className="text-sm text-mist-300 leading-relaxed">
                Choose a curated fine-art plate below or upload your own cover
                artwork. Uploaded images are resized locally and stored only on
                this device.
              </p>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2.5">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gold-600/60 bg-gold-500/10 text-gold-300 hover:bg-gold-500/15 text-xs font-medium cursor-pointer transition-colors">
                  <UploadSimple className="w-3.5 h-3.5" />
                  Upload image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={saving}
                    onChange={(e) => {
                      void onUpload(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {doc.coverImage && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void applyCover(null)}
                  >
                    <ArrowCounterClockwise className="w-3.5 h-3.5" />
                    Reset to monogram
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-mist-500 mb-3">
              Curated bookplates
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {COVER_PRESETS.map((p) => {
                const active = doc.coverImage === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={saving}
                    onClick={() => void applyCover(p.id)}
                    className={cx(
                      "group text-left rounded-lg overflow-hidden border transition-all focus-visible:outline-none",
                      active
                        ? "border-gold-500 ring-2 ring-gold-500/30"
                        : "border-ink-700 hover:border-gold-500/60",
                    )}
                  >
                    <div className="aspect-[2/3] bg-ink-875 overflow-hidden">
                      <img
                        src={p.src}
                        alt={p.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <p className="px-2 py-1.5 text-[10px] font-medium text-mist-300 truncate bg-ink-850">
                      {p.label}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

/* ---------------- deep analysis ---------------- */

const ANALYZE_STEPS = [
  "Denoising & refining",
  "Summarizing",
  "Extracting themes",
  "Mapping characters",
  "Writing criticism",
];

function AnalyzeDialog({
  doc,
  onClose,
}: {
  doc: DocumentRow | null;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<"idle" | "running" | "done" | "failed">(
    "idle",
  );
  const [stepIdx, setStepIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<DeepAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) {
      setPhase("idle");
      setResult(null);
      setError(null);
      setStepIdx(0);
      setProgress(0);
      return;
    }
    let on = true;
    const job: AnalysisJob = {
      id: uid("job"),
      documentId: doc.id,
      // Stamp with the real local identity — rows written as "local" are
      // invisible to useJobs(), which filters by the session identity.
      userId: getUserId(),
      status: "running",
      step: ANALYZE_STEPS[0] ?? "Analyzing",
      progress: 0,
      etaSec: 8,
      results: null,
      error: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      label: `Deep analysis · ${doc.title}`,
      bot: "ouro",
    };
    void putJob(job);
    setPhase("running");
    void (async () => {
      try {
        const full = withContent(doc, await getDocContent(doc.id));
        if (!full) throw new Error("Document content is missing.");
        const { data, offline } = await runDeepAnalysis(full, (label, pctv) => {
          if (!on) return;
          setStepIdx(Math.max(0, ANALYZE_STEPS.indexOf(label)));
          setProgress(pctv);
          void putJob({
            ...job,
            step: label,
            progress: pctv,
            etaSec: Math.max(1, Math.round((100 - pctv) / 14)),
            updatedAt: Date.now(),
          });
        });
        // Terminal writes run regardless of `on`: the dialog closing must
        // not abandon the job row as "running" (next boot would mislabel
        // it failed) nor discard the finished summary.
        void putJob({
          ...job,
          status: "done",
          progress: 100,
          step: "Complete",
          results: data,
          etaSec: null,
          updatedAt: Date.now(),
        });
        await patchDocument(doc.id, { summary: data.summary });
        if (!on) return;
        setResult(data);
        setPhase("done");
        toast(
          "success",
          offline ? "Analysis complete (Anchor engine)." : "Analysis complete.",
        );
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Analysis failed.";
        void putJob({
          ...job,
          status: "failed",
          error: msg,
          updatedAt: Date.now(),
        });
        if (!on) return;
        setError(msg);
        setPhase("failed");
      }
    })();
    return () => {
      on = false;
    };

    // `doc` is intentionally omitted: the analysis must restart only when the
    // document id changes, not on every store bump that mutates the doc's
    // object identity (which would relaunch a long-running analysis).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);

  return (
    <Dialog
      open={!!doc}
      onClose={onClose}
      title={
        doc ? (
          <>
            Deep analysis: <span className="text-gold-400">{doc.title}</span>
          </>
        ) : (
          ""
        )
      }
      wide
    >
      {phase === "running" && (
        <div className="py-2">
          <div className="flex items-center gap-3 mb-5">
            <CircleNotch className="w-5 h-5 animate-spin text-gold-400" />
            <p className="text-sm text-mist-300">Working through the text…</p>
            <span className="ml-auto text-xs font-mono text-gold-300 tabular-nums">
              {progress}%
            </span>
          </div>
          <Progress value={progress} className="mb-6" />
          <ol className="space-y-2.5">
            {ANALYZE_STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-3 text-sm">
                {i < stepIdx || progress === 100 ? (
                  <CheckCircle className="w-4 h-4 text-ok-400" />
                ) : i === stepIdx ? (
                  <CircleNotch className="w-4 h-4 animate-spin text-gold-400" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-ink-600 inline-block" />
                )}
                <span
                  className={i <= stepIdx ? "text-mist-200" : "text-mist-600"}
                >
                  {s}
                </span>
              </li>
            ))}
          </ol>
          <p className="text-[11px] text-mist-600 mt-5">
            ETA ~{Math.max(1, Math.round((100 - progress) / 14))}s · results are
            cached on the document
          </p>
        </div>
      )}
      {phase === "failed" && (
        <div className="py-4 text-center">
          <XCircle className="w-8 h-8 text-danger-400 mx-auto mb-3" />
          <p className="text-sm text-mist-300">{error}</p>
          <Button variant="outline" className="mt-5" onClick={onClose}>
            Close
          </Button>
        </div>
      )}
      {phase === "done" && result && (
        <div className="space-y-6">
          <section>
            <h3 className="text-xs font-body text-mist-500 mb-2">
              Summary
            </h3>
            <p className="text-sm text-mist-300 leading-relaxed font-literata">
              {result.summary}
            </p>
          </section>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <section>
              <h3 className="text-xs font-body text-mist-500 mb-2">
                Themes
              </h3>
              <ul className="space-y-2.5">
                {result.themes.map((t) => (
                  <li key={t.name}>
                    <p className="text-sm text-mist-200 font-display">
                      {t.name}
                    </p>
                    <p className="text-xs text-mist-500 leading-relaxed">
                      {t.note}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="text-xs font-body text-mist-500 mb-2">
                Characters
              </h3>
              {result.characters.length === 0 ? (
                <p className="text-xs text-mist-500">
                  No recurring figures detected.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {result.characters.map((c) => (
                    <li key={c.name}>
                      <p className="text-sm text-mist-200 font-display inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-gold-500" />
                        {c.name}
                      </p>
                      <p className="text-xs text-mist-500 leading-relaxed line-clamp-2">
                        {c.note}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <section>
            <h3 className="text-xs font-body text-mist-500 mb-2">
              Criticism
            </h3>
            <p className="text-sm text-mist-300 leading-relaxed font-literata rounded-lg border border-ink-700 bg-ink-875/70 px-4 py-3">
              <Quotes className="w-4 h-4 text-gold-600 inline mr-1 -mt-1" />
              {result.criticism}
            </p>
          </section>
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                onClose();
                if (doc) useNav.getState().openDoc(doc.id, "scenes");
              }}
              className="justify-center"
            >
              <FilmSlate className="w-4 h-4" />
              Read with scenes
            </Button>
            <Button
              variant="gold"
              onClick={() => {
                onClose();
                if (doc) useNav.getState().openDoc(doc.id);
              }}
              className="justify-center"
            >
              Open reader
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
