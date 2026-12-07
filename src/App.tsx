"use client";

import { Suspense, useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import { IconContext } from "@phosphor-icons/react";
import { useNav, usePrefs, useToasts } from "./lib/store";
import { migrateOwnership, useDoc, reapActivity } from "./lib/data";
import { cacheSweepExpired } from "./lib/cache";
import type { View } from "./lib/types";
import { recoverStaleJobs, startJobReaper } from "./lib/jobs";
import { lazyView } from "./lib/lazy";
import { startVitals } from "./lib/vitals";
import { WorkspaceShell } from "./components/header";
import {
  PageFade,
  ToastHost,
  ErrorBoundary,
  PageLoader,
} from "./components/ui";
import { AppAmbient } from "./components/brand";
import { AuthProvider } from "./components/auth-provider";
import Landing from "./views/Landing";
import { cx } from "./lib/utils";

const Dashboard = lazyView(() => import("./views/Dashboard"));
const Upload = lazyView(() => import("./views/Upload"));
const Library = lazyView(() => import("./views/Library"));
const Reader = lazyView(() => import("./views/Reader"));
const Create = lazyView(() => import("./views/Create"));
const Insights = lazyView(() => import("./views/Insights"));
const Settings = lazyView(() => import("./views/Settings"));
const Legal = lazyView(() => import("./views/Legal"));

const VIEW_TITLES: Record<View, string> = {
  landing: "Open the reading room",
  dashboard: "Dashboard",
  library: "Library",
  upload: "Add documents",
  create: "Writing desk",
  analytics: "Insights",
  history: "History",
  settings: "Settings",
  account: "Settings",
  reader: "Reader",
  legal: "Terms & privacy",
};

export default function App() {
  const view = useNav((s) => s.view);
  const docId = useNav((s) => s.docId);
  const motionOn = usePrefs((s) => s.prefs.reader.motion);
  const readerFocus = usePrefs((s) => s.prefs.reader.focusMode);
  const ring = usePrefs((s) => s.prefs.ring);
  const accent = usePrefs((s) => s.prefs.accent);
  const colorMode = usePrefs((s) => s.prefs.colorMode);
  const uiScale = usePrefs((s) => s.prefs.uiScale);
  const touchTargets = usePrefs((s) => s.prefs.touchTargets);
  const underlineLinks = usePrefs((s) => s.prefs.underlineLinks);

  /* Synchronize Light / Dark / System mode onto <html class="dark"> */
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark =
        colorMode === "dark" || (colorMode === "system" && mq.matches);
      root.classList.toggle("dark", dark);
      root.style.colorScheme = dark ? "dark" : "light";
    };
    apply();
    if (colorMode === "system") {
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [colorMode]);

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);

  useEffect(() => {
    document.documentElement.style.zoom =
      uiScale === 1 ? "" : String(uiScale);
  }, [uiScale]);

  useEffect(() => {
    void migrateOwnership();
    void recoverStaleJobs();
    startJobReaper();
    startVitals();
    void cacheSweepExpired();
    void reapActivity();
  }, []);

  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      console.error("Uncaught error:", e.error ?? e.message);
      useToasts
        .getState()
        .push(
          "error",
          `Something went wrong: ${e.message || "unknown error"}. Your library is safe — try the action again.`,
        );
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const msg =
        e.reason instanceof Error
          ? e.reason.message
          : "a background task failed";
      console.error("Unhandled rejection:", e.reason);
      useToasts.getState().push("error", `Background task failed: ${msg}`);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [view, docId]);

  const docQ = useDoc(view === "reader" ? docId : null);
  const docTitle = view === "reader" ? (docQ.data?.title ?? null) : null;
  useEffect(() => {
    document.title =
      view === "reader" && docTitle
        ? `Lemniscate — ${docTitle}`
        : `Lemniscate — ${VIEW_TITLES[view]}`;
  }, [view, docTitle]);

  const isLanding = view === "landing";
  const insightsView = view === "analytics" || view === "history";
  const pageKey = insightsView
    ? "insights"
    : view === "reader"
      ? `reader-${docId}`
      : view;

  const pageContent = (
    <ErrorBoundary key={pageKey}>
      <AnimatePresence mode="wait">
        <PageFade id={pageKey} key={pageKey}>
          <Suspense fallback={<PageLoader />}>
            {view === "landing" && <Landing />}
            {view === "dashboard" && <Dashboard />}
            {view === "library" && <Library />}
            {view === "upload" && <Upload />}
            {view === "reader" && <Reader key={docId ?? "none"} />}
            {view === "create" && <Create />}
            {insightsView && <Insights />}
            {(view === "settings" || view === "account") && <Settings />}
            {view === "legal" && <Legal />}
          </Suspense>
        </PageFade>
      </AnimatePresence>
    </ErrorBoundary>
  );

  return (
    <AuthProvider>
      <IconContext.Provider value={{ weight: "duotone" }}>
        <div
          className={cx("min-h-screen flex flex-col bg-ink-900 text-mist-100", !motionOn && "motion-off")}
          data-ring={ring}
          data-accent={accent}
          data-touch={touchTargets}
          data-underline={underlineLinks ? "on" : "off"}
        >
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-99 focus:px-4 focus:py-2 focus:bg-gold-500 focus:text-(--acc-ink) focus:rounded-lg font-display text-sm"
          >
            Skip to content
          </a>
          {!isLanding && <AppAmbient />}
          {isLanding ? (
            <main id="main" className="relative z-10 flex-1">
              {pageContent}
            </main>
          ) : (
            <WorkspaceShell
              docTitle={docTitle}
              immersive={view === "reader" && readerFocus}
            >
              {pageContent}
            </WorkspaceShell>
          )}
          <ToastHost />
        </div>
      </IconContext.Provider>
    </AuthProvider>
  );
}
