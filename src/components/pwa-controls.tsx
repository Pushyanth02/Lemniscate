"use client";

import { useCallback, useEffect, useState } from "react";
import { DownloadSimple, WifiSlash, X } from "@phosphor-icons/react";
import { cx } from "../lib/utils";
import { Button } from "./ui";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  return online;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as { standalone?: boolean }).standalone);
    setIsInstalled(standalone);

    const ua = navigator.userAgent;
    const ios =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(ua);
    setIsIosSafari(ios && safari && !standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    canInstall: !isInstalled && (deferredPrompt !== null || isIosSafari),
    hasNativePrompt: deferredPrompt !== null,
    isIosSafari,
    isInstalled,
    promptInstall,
  };
}

export function PWAInstallButton({
  variant = "button",
  collapsed = false,
}: {
  variant?: "button" | "rail";
  collapsed?: boolean;
}) {
  const { canInstall, hasNativePrompt, isIosSafari, isInstalled, promptInstall } =
    usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (isInstalled || !canInstall) return null;

  const handleClick = () => {
    if (hasNativePrompt) {
      void promptInstall();
    } else if (isIosSafari) {
      setIosGuideOpen(true);
    }
  };

  return (
    <>
      {variant === "rail" ? (
        <button
          type="button"
          onClick={handleClick}
          title={collapsed ? "Install Lemniscate app" : undefined}
          aria-label="Install Lemniscate app"
          className={cx(
            "w-full h-9 rounded-lg flex items-center gap-2.5 text-[13px] font-medium text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition-colors whitespace-nowrap shrink-0",
            collapsed ? "justify-center px-0" : "px-2.5",
          )}
        >
          <DownloadSimple className="w-4 h-4 text-gold-500 shrink-0" />
          {!collapsed && <span>Install app</span>}
        </button>
      ) : (
        <Button size="sm" variant="outline" onClick={handleClick}>
          <DownloadSimple className="w-3.5 h-3.5" />
          Install app
        </Button>
      )}

      {iosGuideOpen && (
        <div
          className="fixed inset-0 z-90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install Lemniscate on iOS"
        >
          <div
            className="absolute inset-0 backdrop-blur-sm"
            style={{ background: "var(--surface-backdrop)" }}
            onClick={() => setIosGuideOpen(false)}
          />
          <div className="relative w-full max-w-sm rounded-xl border border-ink-700 bg-ink-850 p-5 shadow-float">
            <div className="flex items-start justify-between gap-3 mb-3">
              <h3 className="font-display text-lg font-medium text-mist-100">
                Install Lemniscate
              </h3>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setIosGuideOpen(false)}
                className="p-1 rounded-md text-mist-500 hover:text-mist-100 hover:bg-ink-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-mist-400 leading-relaxed mb-3">
              Add Lemniscate to your home screen for full-screen offline reading:
            </p>
            <ol className="text-sm text-mist-300 space-y-2 list-decimal list-inside mb-4">
              <li>
                Tap the <strong className="text-mist-100">Share</strong> button in
                Safari&apos;s toolbar.
              </li>
              <li>
                Choose <strong className="text-mist-100">Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong className="text-mist-100">Add</strong> to open
                Lemniscate as a standalone reading room.
              </li>
            </ol>
            <Button
              size="sm"
              variant="gold"
              className="w-full"
              onClick={() => setIosGuideOpen(false)}
            >
              Got it
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineNotice() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-ink-700 bg-ink-875 px-4 py-2 text-xs text-mist-300 flex items-center justify-center gap-2"
    >
      <WifiSlash className="w-3.5 h-3.5 text-gold-500 shrink-0" />
      <span>
        Offline — your local library and offline study tools remain available.
        Cloud sync resumes automatically when reconnected.
      </span>
    </div>
  );
}
