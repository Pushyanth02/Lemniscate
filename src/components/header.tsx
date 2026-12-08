"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  MagnifyingGlass,
  Gear,
  List,
  ArrowLeft,
  UploadSimple,
  PenNib,
  BookOpen,
  SquaresFour,
  ChartBar,
  ClockCounterClockwise as HistoryIcon,
  FilePlus,
  Pulse as ActivityIcon,
  CircleNotch,
  CheckCircle,
  XCircle,
  Circle,
  Trash,
  Sun,
  Moon,
  SidebarSimple,
  BookmarkSimple,
  Highlighter,
  Quotes,
  SlidersHorizontal,
  Sparkle,
  CloudArrowUp,
  ArrowsClockwise,
  SignOut,
} from "@phosphor-icons/react";
import { useNav, usePrefs, useShallow } from "../lib/store";
import { useDocuments, useDoc, useJobs, bump } from "../lib/data";
import { idbAll, idbAllByIndex, idbDelete, getUserId } from "../lib/db";
import type {
  AnalysisJob,
  AnnotationRow,
  BookmarkRow,
  DocContentRow,
  View,
} from "../lib/types";
import { searchLibraryContent } from "../lib/search";
import { resolveCoverImage } from "../lib/artwork";
import { cx, fmtClock, sanitizeCoverGradient } from "../lib/utils";
import { useAuth } from "./auth-provider";
import { BrandMark } from "./brand";
import { Breadcrumbs } from "./breadcrumbs";
import { OfflineNotice, PWAInstallButton } from "./pwa-controls";
import { IconBtn, Sheet, Progress } from "./ui";

export function ThemeToggleButton({
  className,
  showLabel,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const colorMode = usePrefs((s) => s.prefs.colorMode);
  const setPrefs = usePrefs((s) => s.setPrefs);
  const [resolvedDark, setResolvedDark] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      setResolvedDark(
        colorMode === "dark" || (colorMode === "system" && mq.matches),
      );
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [colorMode]);

  const toggle = () => {
    setPrefs({ colorMode: resolvedDark ? "light" : "dark" });
  };

  const label = resolvedDark ? "Switch to daylight theme" : "Switch to dark study theme";

  if (showLabel) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        className={cx(
          "w-full flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13px] font-medium text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition-colors whitespace-nowrap shrink-0",
          className,
        )}
      >
        {resolvedDark ? (
          <Sun className="w-4 h-4 shrink-0" />
        ) : (
          <Moon className="w-4 h-4 shrink-0" />
        )}
        <span>{resolvedDark ? "Daylight" : "Dark study"}</span>
      </button>
    );
  }

  return (
    <IconBtn label={label} onClick={toggle} className={className}>
      {resolvedDark ? (
        <Sun className="w-4 h-4" />
      ) : (
        <Moon className="w-4 h-4" />
      )}
    </IconBtn>
  );
}

const NAV_LINKS: { view: View; label: string; icon: typeof BookOpen }[] = [
  { view: "dashboard", label: "Dashboard", icon: SquaresFour },
  { view: "library", label: "Library", icon: BookOpen },
  { view: "create", label: "Writing desk", icon: PenNib },
  { view: "analytics", label: "Insights", icon: ChartBar },
];

export function WorkspaceShell({
  docTitle,
  immersive,
  children,
}: {
  docTitle: string | null;
  immersive?: boolean;
  children: ReactNode;
}) {
  const { view, docId, go, back } = useNav(
    useShallow((s) => ({
      view: s.view,
      docId: s.docId,
      go: s.go,
      back: s.back,
    })),
  );
  const collapsed = usePrefs((s) => s.prefs.sidebarCollapsed);
  const setPrefs = usePrefs((s) => s.setPrefs);
  const doc = useDoc(view === "reader" ? docId : null);
  const jobsQ = useJobs();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [jobsOpen, setJobsOpen] = useState(false);
  const { user, signingIn, syncing, signInWithGoogle, signOut, syncNow } =
    useAuth();

  const liveJobs = useMemo(
    () =>
      (jobsQ.data ?? []).filter(
        (j) => j.status === "running" || j.status === "queued",
      ),
    [jobsQ.data],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isNavActive = (target: View) =>
    view === target || (target === "analytics" && view === "history");

  return (
    <div className="flex min-h-screen w-full relative z-10">
      {/* Desktop collapsible editorial sidebar */}
      {!immersive && (
        <aside
          aria-label="Workspace navigation"
          className={cx(
            "hidden lg:flex flex-col sticky top-0 h-screen shrink-0 border-r border-ink-700 bg-ink-875 transition-[width] duration-200 ease-out select-none z-40",
            collapsed ? "w-[68px]" : "w-[236px]",
          )}
        >
          {/* Brand bar */}
          <div
            className={cx(
              "h-14 flex items-center border-b border-ink-700/80 shrink-0",
              collapsed ? "justify-center px-2" : "justify-between px-4",
            )}
          >
            <button
              type="button"
              onClick={() => go("dashboard")}
              className="flex items-center gap-2.5 group min-w-0"
              aria-label="Lemniscate dashboard"
            >
              <BrandMark
                size={24}
                className="text-gold-500 group-hover:text-gold-400 transition-colors shrink-0"
              />
              {!collapsed && (
                <span className="font-display font-semibold tracking-[0.16em] uppercase text-[13px] text-mist-100 truncate">
                  Lemniscate
                </span>
              )}
            </button>
            {!collapsed && (
              <IconBtn
                label="Collapse sidebar"
                onClick={() => setPrefs({ sidebarCollapsed: true })}
                className="w-7 h-7"
              >
                <SidebarSimple className="w-4 h-4" />
              </IconBtn>
            )}
          </div>

          {/* Primary import action */}
          <div className={cx("pt-4 pb-2", collapsed ? "px-2.5" : "px-3")}>
            <button
              type="button"
              onClick={() => go("upload")}
              title={collapsed ? "Import document" : undefined}
              aria-label="Import document"
              className={cx(
                "w-full h-9 rounded-lg flex items-center justify-center gap-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0",
                view === "upload"
                  ? "bg-gold-400 text-(--acc-ink)"
                  : "bg-gold-500 text-(--acc-ink) hover:bg-gold-400",
                !collapsed && "px-3",
              )}
            >
              <UploadSimple className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Import</span>}
            </button>
          </div>

          {/* Primary nav items */}
          <nav
            className="flex-1 px-2.5 py-2 space-y-1 overflow-y-auto"
            aria-label="Primary"
          >
            {NAV_LINKS.map((l) => {
              const active = isNavActive(l.view);
              return (
                <button
                  key={l.view}
                  type="button"
                  onClick={() => go(l.view)}
                  title={collapsed ? l.label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "w-full h-9 rounded-lg flex items-center gap-2.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 border",
                    collapsed ? "justify-center px-0" : "px-2.5",
                    active
                      ? "bg-ink-850 text-mist-100 border-ink-700 shadow-xs"
                      : "text-mist-400 border-transparent hover:text-mist-100 hover:bg-ink-800/70",
                  )}
                >
                  <l.icon
                    className={cx(
                      "w-4 h-4 shrink-0",
                      active ? "text-gold-500" : "text-mist-500",
                    )}
                    weight={active ? "fill" : "duotone"}
                  />
                  {!collapsed && <span className="truncate">{l.label}</span>}
                </button>
              );
            })}
          </nav>

          {/* Bottom utility rail */}
          <div className="px-2.5 py-3 border-t border-ink-700/80 space-y-1 shrink-0">
            {collapsed && (
              <button
                type="button"
                onClick={() => setPrefs({ sidebarCollapsed: false })}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="w-full h-9 rounded-lg flex items-center justify-center text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition-colors"
              >
                <SidebarSimple className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title={collapsed ? "Search (⌘K)" : undefined}
              aria-label="Search library"
              className={cx(
                "w-full h-9 rounded-lg flex items-center gap-2.5 text-[13px] font-medium text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition-colors whitespace-nowrap shrink-0",
                collapsed ? "justify-center px-0" : "px-2.5",
              )}
            >
              <MagnifyingGlass className="w-4 h-4 shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Search</span>
                  <kbd className="text-[10px]">⌘K</kbd>
                </>
              )}
            </button>
            <PWAInstallButton variant="rail" collapsed={collapsed} />
            <button
              type="button"
              onClick={() => go("settings")}
              title={collapsed ? "Settings" : undefined}
              aria-current={
                view === "settings" || view === "account" ? "page" : undefined
              }
              className={cx(
                "w-full h-9 rounded-lg flex items-center gap-2.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 border",
                collapsed ? "justify-center px-0" : "px-2.5",
                view === "settings" || view === "account"
                  ? "bg-ink-850 text-mist-100 border-ink-700"
                  : "text-mist-400 border-transparent hover:text-mist-100 hover:bg-ink-800",
              )}
            >
              <Gear
                className={cx(
                  "w-4 h-4 shrink-0",
                  view === "settings" || view === "account"
                    ? "text-gold-500"
                    : "text-mist-500",
                )}
              />
              {!collapsed && <span>Settings</span>}
            </button>
            {user ? (
              <div
                className={cx(
                  "pt-1.5 mt-1 border-t border-ink-700/60 flex items-center gap-1.5",
                  collapsed ? "justify-center" : "px-1",
                )}
              >
                <button
                  type="button"
                  onClick={() => go("settings")}
                  title={user.displayName || user.email || "Cloud account"}
                  className={cx(
                    "flex items-center gap-2 min-w-0 flex-1 h-9 rounded-lg hover:bg-ink-800 transition-colors",
                    collapsed ? "justify-center px-0" : "px-1.5",
                  )}
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover border border-ink-700 shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-gold-500/20 text-gold-400 border border-gold-500/30 flex items-center justify-center text-[11px] font-medium shrink-0">
                      {(user.displayName || user.email || "R")[0]?.toUpperCase()}
                    </span>
                  )}
                  {!collapsed && (
                    <span className="min-w-0 text-left">
                      <span className="block text-[12px] font-medium text-mist-100 truncate">
                        {user.displayName || "Reader"}
                      </span>
                      <span
                        aria-live="polite"
                        className="block text-[10px] text-mist-500 truncate"
                      >
                        {syncing ? "Syncing…" : "Cloud synced"}
                      </span>
                    </span>
                  )}
                </button>
                {!collapsed && (
                  <IconBtn
                    label="Sync cloud library"
                    onClick={() => void syncNow()}
                    className="w-7 h-7 shrink-0"
                  >
                    <ArrowsClockwise
                      className={cx("w-3.5 h-3.5", syncing && "animate-spin")}
                    />
                  </IconBtn>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                title={collapsed ? "Sign in to sync library" : undefined}
                aria-label="Sign in with Google to sync library"
                className={cx(
                  "w-full h-9 rounded-lg flex items-center gap-2.5 text-[13px] font-medium text-mist-300 hover:text-mist-100 hover:bg-ink-800 transition-colors whitespace-nowrap shrink-0 border border-ink-700/70",
                  collapsed ? "justify-center px-0" : "px-2.5",
                )}
              >
                <CloudArrowUp className="w-4 h-4 text-gold-500 shrink-0" />
                {!collapsed && (
                  <span>{signingIn ? "Signing in…" : "Sign in to sync"}</span>
                )}
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {!immersive && (
          <header className="sticky top-0 z-30 h-14 border-b border-ink-700 bg-ink-900/92 backdrop-blur-md safe-top shrink-0">
            <div className="h-full px-3 sm:px-5 lg:px-6 flex items-center gap-2 sm:gap-3">
              {/* Mobile menu trigger + compact brand */}
              <IconBtn
                label="Open menu"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
              >
                <List className="w-5 h-5" />
              </IconBtn>
              <button
                type="button"
                onClick={() => go("dashboard")}
                className="lg:hidden flex items-center gap-2 shrink-0"
                aria-label="Lemniscate home"
              >
                <BrandMark size={22} className="text-gold-500" />
                <span className="font-display font-semibold tracking-[0.16em] uppercase text-xs text-mist-100 hidden sm:inline">
                  Lemniscate
                </span>
              </button>

              {/* Reader quick back button */}
              {view === "reader" && (
                <IconBtn
                  label="Back to library"
                  onClick={back}
                  className="w-8 h-8"
                >
                  <ArrowLeft className="w-4 h-4" />
                </IconBtn>
              )}

              {/* Inline contextual breadcrumb trail */}
              <div className="min-w-0 flex-1 flex items-center gap-2 overflow-hidden">
                <Breadcrumbs docTitle={docTitle} />
                {view === "reader" && doc.data && (
                  <span className="hidden md:inline-block text-[11px] font-mono uppercase tracking-[0.12em] text-mist-500 shrink-0">
                    · {doc.data.sourceType}
                  </span>
                )}
              </div>

              {/* Live background jobs trigger */}
              {liveJobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setJobsOpen(true)}
                  aria-label={`${liveJobs.length} background job${liveJobs.length === 1 ? "" : "s"} running`}
                  className="flex items-center gap-2 h-8 px-2.5 rounded-lg border border-ankaa-500/45 bg-ankaa-500/10 text-ankaa-300 hover:bg-ankaa-500/15 transition-colors text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <CircleNotch className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="hidden sm:inline truncate max-w-28">
                    {liveJobs[0]?.label ?? "Working"}…
                  </span>
                  <span className="font-mono tabular-nums">{liveJobs.length}</span>
                </button>
              )}

              {/* Quick Search */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hidden sm:flex items-center gap-2 h-8 px-2.5 rounded-lg border border-ink-700 bg-ink-850 text-mist-500 hover:text-mist-100 hover:border-ink-600 transition-colors text-xs whitespace-nowrap shrink-0"
                aria-label="Search library"
              >
                <MagnifyingGlass className="w-3.5 h-3.5 shrink-0" />
                <span>Search</span>
                <kbd className="text-[10px]">⌘K</kbd>
              </button>
              <IconBtn
                label="Search"
                className="sm:hidden"
                onClick={() => setSearchOpen(true)}
              >
                <MagnifyingGlass className="w-4 h-4" />
              </IconBtn>

              {/* Theme toggle */}
              <ThemeToggleButton />
            </div>
          </header>
        )}

        {!immersive && <OfflineNotice />}
        <main id="main" className="relative z-10 flex-1 flex flex-col min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile navigation drawer */}
      <Sheet
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title="Navigation"
        side="left"
        width="max-w-xs"
      >
        <div className="p-4 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              go("upload");
            }}
            className="w-full h-10 mb-3 rounded-lg bg-gold-500 text-(--acc-ink) hover:bg-gold-400 transition-colors flex items-center justify-center gap-2 text-sm font-medium"
          >
            <UploadSimple className="w-4 h-4" />
            Import document
          </button>
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {NAV_LINKS.map((l) => {
              const active = isNavActive(l.view);
              return (
                <button
                  key={l.view}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    go(l.view);
                  }}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    active
                      ? "text-mist-100 bg-ink-800 border border-ink-700"
                      : "text-mist-400 hover:text-mist-100 hover:bg-ink-800/60",
                  )}
                >
                  <l.icon
                    className={cx(
                      "w-4 h-4",
                      active ? "text-gold-500" : "text-mist-500",
                    )}
                  />
                  {l.label}
                </button>
              );
            })}
            <div className="gold-rule my-3" />
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                go("history");
              }}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-mist-400 hover:text-mist-100 hover:bg-ink-800/60 transition-colors"
            >
              <HistoryIcon className="w-4 h-4 text-mist-500" />
              Reading history
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                go("settings");
              }}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-mist-400 hover:text-mist-100 hover:bg-ink-800/60 transition-colors"
            >
              <Gear className="w-4 h-4 text-mist-500" />
              Settings
            </button>
            <div className="pt-2">
              <ThemeToggleButton showLabel />
            </div>
            <div className="gold-rule my-2" />
            {user ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 px-3 py-2">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover border border-ink-700 shrink-0"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-gold-500/20 text-gold-400 flex items-center justify-center text-xs font-medium shrink-0">
                      {(user.displayName || user.email || "R")[0]?.toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-mist-100 truncate">
                      {user.displayName || "Reader"}
                    </p>
                    <p className="text-[11px] text-mist-500 truncate">
                      {user.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void syncNow();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-mist-400 hover:text-mist-100 hover:bg-ink-800/60 transition-colors"
                >
                  <ArrowsClockwise
                    className={cx("w-4 h-4 text-gold-500", syncing && "animate-spin")}
                  />
                  {syncing ? "Syncing library…" : "Sync cloud library"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void signOut();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-mist-400 hover:text-mist-100 hover:bg-ink-800/60 transition-colors"
                >
                  <SignOut className="w-4 h-4 text-mist-500" />
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => {
                  setMobileOpen(false);
                  void signInWithGoogle();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-mist-200 hover:bg-ink-800/60 border border-ink-700 transition-colors"
              >
                <CloudArrowUp className="w-4 h-4 text-gold-500" />
                {signingIn ? "Signing in…" : "Sign in with Google"}
              </button>
            )}
          </nav>
        </div>
      </Sheet>

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Background jobs drawer */}
      <Sheet
        open={jobsOpen}
        onClose={() => setJobsOpen(false)}
        title="Background jobs"
        side="right"
        width="max-w-sm"
      >
        <div className="p-4 space-y-3">
          {(jobsQ.data ?? []).length === 0 ? (
            <p className="text-sm text-mist-500 py-8 text-center px-4 leading-relaxed">
              Long-running AI work — Ankaa drafts, deep analyses — appears here
              with live steps, word counts and ETAs, even if you leave the page.
            </p>
          ) : (
            (jobsQ.data ?? []).slice(0, 12).map((j) => (
              <div key={j.id} className="hairline rounded-xl bg-ink-875 p-3.5">
                <div className="flex items-center gap-2.5 mb-1.5">
                  {j.status === "done" ? (
                    <CheckCircle className="w-4 h-4 text-ok-400 shrink-0" />
                  ) : j.status === "failed" ? (
                    <XCircle className="w-4 h-4 text-danger-400 shrink-0" />
                  ) : j.status === "running" ? (
                    <CircleNotch className="w-4 h-4 animate-spin text-ankaa-400 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-ink-600 shrink-0" />
                  )}
                  <p className="text-sm font-medium text-mist-100 truncate flex-1">
                    {j.label ?? j.step}
                  </p>
                  {typeof j.words === "number" && j.words > 0 && (
                    <span className="text-[11px] font-mono text-ankaa-300 tabular-nums shrink-0">
                      {j.words.toLocaleString()} words
                    </span>
                  )}
                </div>
                {j.status === "running" || j.status === "queued" ? (
                  <>
                    <Progress value={j.progress} className="mb-1.5" />
                    <p className="text-[11px] text-mist-500 tabular-nums">
                      {j.step}
                      {j.etaSec ? ` · ~${fmtClock(j.etaSec)} left` : ""}
                    </p>
                  </>
                ) : j.status === "failed" ? (
                  <p className="text-[11px] text-danger-400">{j.error}</p>
                ) : (
                  <p className="text-[11px] text-mist-500 font-mono">
                    Completed{" "}
                    {new Date(j.updatedAt).toLocaleTimeString(undefined, {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                )}
              </div>
            ))
          )}
          {(jobsQ.data ?? []).some(
            (j) => j.status === "done" || j.status === "failed",
          ) && (
            <button
              type="button"
              onClick={async () => {
                const mine = getUserId();
                const rows = await idbAll<AnalysisJob>("jobs");
                for (const j of rows) {
                  if (
                    j.userId === mine &&
                    (j.status === "done" || j.status === "failed")
                  )
                    await idbDelete("jobs", j.id);
                }
                bump("jobs");
              }}
              className="w-full text-xs font-medium text-mist-500 hover:text-danger-400 transition-colors flex items-center justify-center gap-1.5 py-2 rounded-lg hover:bg-danger-500/8"
            >
              <Trash className="w-3.5 h-3.5" />
              Clear finished jobs
            </button>
          )}
          <p className="text-[11px] text-mist-500 flex items-center gap-1.5 pt-1">
            <ActivityIcon className="w-3.5 h-3.5 shrink-0" />
            Finished jobs auto-clear after 30 minutes and survive reloads.
          </p>
        </div>
      </Sheet>
    </div>
  );
}

interface PaletteItem {
  key: string;
  section: "Books" | "Marks & notes" | "Passages" | "Commands";
  run: () => void;
  render: (selected: boolean) => ReactNode;
}

function SearchOverlay({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { go, openDoc, openDocAt } = useNav(
    useShallow((s) => ({
      go: s.go,
      openDoc: s.openDoc,
      openDocAt: s.openDocAt,
    })),
  );
  const colorMode = usePrefs((s) => s.prefs.colorMode);
  const setPrefs = usePrefs((s) => s.setPrefs);
  const docs = useDocuments();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [corpus, setCorpus] = useState<{
    contents: DocContentRow[];
    bookmarks: BookmarkRow[];
    annotations: AnnotationRow[];
    loaded: boolean;
  }>({ contents: [], bookmarks: [], annotations: [], loaded: false });

  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setQ("");
    setSel(0);
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    setTimeout(() => inputRef.current?.focus(), 40);

    let cancelled = false;
    const uid = getUserId();
    Promise.all([
      idbAllByIndex<DocContentRow>("docContent", "by_user", uid),
      idbAllByIndex<BookmarkRow>("bookmarks", "by_user", uid),
      idbAllByIndex<AnnotationRow>("annotations", "by_user", uid),
    ])
      .then(([contents, bookmarks, annotations]) => {
        if (!cancelled) {
          setCorpus({ contents, bookmarks, annotations, loaded: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCorpus({ contents: [], bookmarks: [], annotations: [], loaded: true });
        }
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      document.removeEventListener("keydown", onKey);
      previouslyFocused.current?.focus?.();
      previouslyFocused.current = null;
    };
  }, [open]);

  const searchRes = useMemo(
    () =>
      searchLibraryContent(
        q,
        docs.data ?? [],
        corpus.contents,
        corpus.bookmarks,
        corpus.annotations,
      ),
    [q, docs.data, corpus],
  );

  const commands = useMemo(() => {
    const all = [
      {
        id: "cmd-dashboard",
        label: "Go to Dashboard",
        hint: "Reading desk & goals",
        keywords: "home overview dashboard goals streak",
        icon: SquaresFour,
        run: () => go("dashboard"),
      },
      {
        id: "cmd-library",
        label: "Open Library",
        hint: "Books, shelves & collections",
        keywords: "books shelf collections library",
        icon: BookOpen,
        run: () => go("library"),
      },
      {
        id: "cmd-upload",
        label: "Import a document",
        hint: "PDF, EPUB, DOCX, Markdown",
        keywords: "upload add file import book pdf epub",
        icon: FilePlus,
        run: () => go("upload"),
      },
      {
        id: "cmd-create",
        label: "Open Writing desk",
        hint: "Draft chapters with Ankaa",
        keywords: "write ankaa story draft creative",
        icon: PenNib,
        run: () => go("create"),
      },
      {
        id: "cmd-insights",
        label: "View Reading Insights",
        hint: "Analytics & reading history",
        keywords: "analytics stats history charts insights",
        icon: ChartBar,
        run: () => go("analytics"),
      },
      {
        id: "cmd-ai",
        label: "Configure AI Providers & Presets",
        hint: "Gemini, OpenRouter, xAI, Groq, Mistral, Cerebras",
        keywords: "ai key api openrouter gemini grok groq mistral cerebras models preset",
        icon: Sparkle,
        run: () => go("settings", { sub: "ai" }),
      },
      {
        id: "cmd-settings",
        label: "Reading & Appearance Settings",
        hint: "Typography, contrast, backups",
        keywords: "settings preferences font typography backup",
        icon: SlidersHorizontal,
        run: () => go("settings"),
      },
      {
        id: "cmd-theme",
        label:
          colorMode === "dark"
            ? "Switch to Daylight theme"
            : "Switch to Dark study theme",
        hint: "Toggle light / dark surface",
        keywords: "theme dark light daylight night mode appearance",
        icon: colorMode === "dark" ? Sun : Moon,
        run: () => setPrefs({ colorMode: colorMode === "dark" ? "light" : "dark" }),
      },
    ];
    const needle = q.trim().toLowerCase();
    if (!needle) return all.slice(0, 6);
    return all.filter(
      (c) =>
        c.label.toLowerCase().includes(needle) ||
        c.hint.toLowerCase().includes(needle) ||
        c.keywords.includes(needle),
    );
  }, [q, colorMode, go, setPrefs]);

  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];
    for (const { doc: d } of searchRes.books) {
      const coverSrc = resolveCoverImage(d.coverImage);
      out.push({
        key: `doc:${d.id}`,
        section: "Books",
        run: () => openDoc(d.id),
        render: () => (
          <>
            <span
              className="w-7 h-9 rounded shrink-0 cover-noise relative border border-black/10 overflow-hidden"
              style={{ background: sanitizeCoverGradient(d.coverGradient) }}
              aria-hidden
            >
              {coverSrc && (
                <img
                  src={coverSrc}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-mist-100 truncate">
                {d.title}
              </span>
              <span className="block text-xs text-mist-500 truncate tabular-nums">
                {d.author}
                {d.collection ? ` · ${d.collection}` : ""} ·{" "}
                {d.sourceType.toUpperCase()} · {Math.round(d.readingProgress)}%
              </span>
            </span>
          </>
        ),
      });
    }
    for (const m of searchRes.marks) {
      out.push({
        key: m.id,
        section: "Marks & notes",
        run: () => openDocAt(m.docId, m.chunkIndex),
        render: () => (
          <>
            <span className="w-7 h-7 rounded-md bg-ink-800 border border-ink-700 flex items-center justify-center shrink-0 text-gold-500">
              {m.kind === "bookmark" ? (
                <BookmarkSimple className="w-3.5 h-3.5" />
              ) : (
                <Highlighter className="w-3.5 h-3.5" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-medium text-mist-200 truncate">
                {m.docTitle} · {m.label}
              </span>
              <span className="block text-xs text-mist-500 truncate">
                “{m.excerpt}”
              </span>
            </span>
          </>
        ),
      });
    }
    for (const p of searchRes.passages) {
      out.push({
        key: p.id,
        section: "Passages",
        run: () => openDocAt(p.docId, p.chunkIndex),
        render: () => (
          <>
            <span className="w-7 h-7 rounded-md bg-ink-800 border border-ink-700 flex items-center justify-center shrink-0 text-ouro-500">
              <Quotes className="w-3.5 h-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-medium text-mist-200 truncate">
                {p.docTitle} · {p.chapterTitle}
              </span>
              <span className="block text-xs text-mist-500 line-clamp-1">
                {p.snippet}
              </span>
            </span>
          </>
        ),
      });
    }
    for (const c of commands) {
      out.push({
        key: c.id,
        section: "Commands",
        run: c.run,
        render: () => (
          <>
            <c.icon className="w-4 h-4 text-gold-500 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-mist-100 truncate">
                {c.label}
              </span>
              <span className="block text-[11px] text-mist-500 truncate">
                {c.hint}
              </span>
            </span>
          </>
        ),
      });
    }
    return out;
  }, [searchRes, commands, openDoc, openDocAt]);

  const activeOptionId =
    items.length > 0 ? `palette-opt-${Math.min(sel, items.length - 1)}` : undefined;

  useEffect(() => {
    if (!open || !activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeOptionId]);

  const onKey = (e: React.KeyboardEvent) => {
    const total = items.length;
    if (total === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => (s + 1) % total);
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => (s - 1 + total) % total);
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const target = items[Math.min(sel, total - 1)];
      if (target) {
        target.run();
        onClose();
      }
    }
  };

  // Group items while preserving their flat keyboard index
  const grouped = useMemo(() => {
    const order: PaletteItem["section"][] = [
      "Books",
      "Marks & notes",
      "Passages",
      "Commands",
    ];
    return order
      .map((section) => ({
        section,
        rows: items
          .map((item, idx) => ({ item, idx }))
          .filter((x) => x.item.section === section),
      }))
      .filter((g) => g.rows.length > 0);
  }, [items]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-85"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette and cross-book search"
        >
          <motion.div
            className="absolute inset-0 backdrop-blur-sm"
            style={{ background: "var(--surface-backdrop)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute top-[9vh] left-1/2 -translate-x-1/2 w-[min(94vw,640px)] bg-ink-850 border border-ink-700 rounded-xl overflow-hidden shadow-float"
            tabIndex={-1}
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-ink-700">
              <MagnifyingGlass className="w-4 h-4 text-gold-500 shrink-0" />
              <input
                ref={inputRef}
                role="combobox"
                aria-expanded={open}
                aria-controls="palette-listbox"
                aria-activedescendant={activeOptionId}
                aria-autocomplete="list"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onKeyDown={onKey}
                placeholder="Search books, passages, highlights, or type a command…"
                className="flex-1 bg-transparent outline-none text-sm text-mist-100 placeholder:text-mist-500"
                aria-label="Command palette search query"
              />
              <kbd>esc</kbd>
            </div>
            <div
              id="palette-listbox"
              role="listbox"
              aria-label="Search results and commands"
              className="max-h-[60vh] overflow-y-auto p-2"
            >
              {grouped.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-mist-500">
                  No books, passages, notes, or commands match “{q}”.
                </p>
              ) : (
                grouped.map((g, gi) => (
                  <div
                    key={g.section}
                    role="group"
                    aria-label={g.section}
                    className={gi > 0 ? "mt-2" : undefined}
                  >
                    <p className="px-3 pt-2 pb-1 text-[11px] font-mono uppercase tracking-[0.14em] text-mist-500 flex items-center justify-between">
                      <span>{g.section}</span>
                      <span className="tabular-nums text-[10px] text-mist-500/80">
                        {g.rows.length}
                      </span>
                    </p>
                    {g.rows.map(({ item, idx }) => {
                      const active = sel === idx;
                      return (
                        <button
                          key={item.key}
                          id={`palette-opt-${idx}`}
                          role="option"
                          aria-selected={active}
                          type="button"
                          onMouseEnter={() => setSel(idx)}
                          onClick={() => {
                            item.run();
                            onClose();
                          }}
                          className={cx(
                            "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors",
                            active
                              ? "bg-ink-800 text-mist-100"
                              : "hover:bg-ink-800/60",
                          )}
                        >
                          {item.render(active)}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
            <div className="px-4 py-2 border-t border-ink-700/80 bg-ink-875/70 flex items-center justify-between text-[11px] text-mist-500">
              <span>
                {q.trim().length < 2
                  ? "Type 2+ characters to search full chapter text across your library"
                  : corpus.loaded
                    ? `Searched ${corpus.contents.length} ${corpus.contents.length === 1 ? "book" : "books"} locally`
                    : "Indexing library passages…"}
              </span>
              <span className="hidden sm:inline font-mono">↑↓ · ↵ open</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
