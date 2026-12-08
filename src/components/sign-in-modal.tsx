"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowSquareOut,
  CheckCircle,
  CloudArrowUp,
  LockSimple,
  Warning,
  X,
} from "@phosphor-icons/react";
import { googleOAuthClientId } from "../lib/firebase";
import { BrandMark } from "./brand";
import { Button } from "./ui";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityAccounts {
  id: {
    initialize: (config: {
      client_id: string;
      callback: (response: GoogleCredentialResponse) => void;
      auto_select?: boolean;
      cancel_on_tap_outside?: boolean;
      context?: "signin" | "signup" | "use";
      use_fedcm_for_prompt?: boolean;
    }) => void;
    prompt: (
      momentListener?: (notification: {
        isNotDisplayed?: () => boolean;
        isSkippedMoment?: () => boolean;
      }) => void,
    ) => void;
    cancel: () => void;
  };
}

declare global {
  interface Window {
    google?: {
      accounts?: GoogleIdentityAccounts;
    };
  }
}

let gsiScriptPromise: Promise<boolean> | null = null;

function loadGoogleIdentityScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.google?.accounts?.id) return Promise.resolve(true);
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.id));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export function detectEmbeddedIframe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function SignInModal({
  open,
  signingIn,
  authError,
  onClose,
  onContinueRedirect,
  onContinuePopupFallback,
  onGoogleCredential,
}: {
  open: boolean;
  signingIn: boolean;
  authError: string | null;
  onClose: () => void;
  onContinueRedirect: () => Promise<void>;
  onContinuePopupFallback: () => Promise<void>;
  onGoogleCredential: (idToken: string) => Promise<void>;
}) {
  const [mounted, setMounted] = useState(false);
  const [isIframe, setIsIframe] = useState(false);
  const [fedCmAvailable, setFedCmAvailable] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCredentialRef = useRef(onGoogleCredential);
  onCredentialRef.current = onGoogleCredential;

  useEffect(() => {
    setMounted(true);
    setIsIframe(detectEmbeddedIframe());
  }, []);

  useEffect(() => {
    if (!open) return;

    const timer = setTimeout(() => closeBtnRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !signingIn) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);

    let cancelled = false;
    // Offer Google's native browser-embedded FedCM account chooser when supported
    // (never opens a popup window; works inline inside the browser chrome).
    if (googleOAuthClientId && !detectEmbeddedIframe()) {
      void loadGoogleIdentityScript().then((loaded) => {
        if (cancelled || !loaded || !window.google?.accounts?.id) return;
        try {
          window.google.accounts.id.initialize({
            client_id: googleOAuthClientId,
            use_fedcm_for_prompt: true,
            cancel_on_tap_outside: false,
            context: "signin",
            callback: (res) => {
              if (res?.credential) {
                void onCredentialRef.current(res.credential);
              }
            },
          });
          window.google.accounts.id.prompt((notification) => {
            if (cancelled) return;
            if (
              notification.isNotDisplayed?.() ||
              notification.isSkippedMoment?.()
            ) {
              setFedCmAvailable(false);
            } else {
              setFedCmAvailable(true);
            }
          });
        } catch {
          setFedCmAvailable(false);
        }
      });
    }

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      try {
        window.google?.accounts?.id.cancel();
      } catch {
        /* ignore cleanup errors */
      }
    };
  }, [open, signingIn, onClose]);

  if (!mounted) return null;

  const currentUrl =
    typeof window !== "undefined" ? window.location.href : "/";

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lemniscate-signin-title"
        >
          <motion.div
            className="absolute inset-0 backdrop-blur-sm"
            style={{ background: "var(--surface-backdrop)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (!signingIn) onClose();
            }}
          />

          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md rounded-xl border border-ink-700 bg-ink-850 shadow-float overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 pt-5 pb-4 border-b border-ink-700/80 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-ink-800 border border-ink-700 flex items-center justify-center shrink-0">
                  <BrandMark size={20} className="text-gold-500" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="lemniscate-signin-title"
                    className="font-display text-xl font-medium text-mist-100 leading-tight"
                  >
                    Sign in to Lemniscate Cloud
                  </h2>
                  <p className="text-xs text-mist-500 mt-0.5">
                    No popups required — continues right in this tab
                  </p>
                </div>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                disabled={signingIn}
                onClick={onClose}
                aria-label="Close sign-in dialog"
                className="p-1.5 rounded-lg text-mist-500 hover:text-mist-100 hover:bg-ink-800 transition-colors disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-5 space-y-4">
              <ul className="space-y-2 text-xs text-mist-400">
                {[
                  "Sync books, chapters, bookmarks, highlights, and reading streaks across devices.",
                  "Your library stays private to your verified Google account and offline-ready locally.",
                  "AI companion keys remain strictly in browser memory and are never uploaded.",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle className="w-4 h-4 text-gold-500 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{line}</span>
                  </li>
                ))}
              </ul>

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-danger-500/40 bg-danger-500/10 px-3.5 py-2.5 flex items-start gap-2.5"
                >
                  <Warning className="w-4 h-4 text-danger-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-mist-200 leading-relaxed">
                    {authError}
                  </p>
                </div>
              )}

              {isIframe ? (
                <div className="space-y-3 pt-1">
                  <div className="rounded-lg border border-ink-700 bg-ink-875 px-3.5 py-3 text-xs text-mist-400 leading-relaxed">
                    Google prevents full-page sign-in redirects inside an
                    embedded preview frame. Open Lemniscate in its own tab for
                    popup-free sign-in, or use the quick window below.
                  </div>
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-10 px-4 rounded-lg bg-gold-500 text-(--acc-ink) hover:bg-gold-400 transition-colors flex items-center justify-center gap-2 text-sm font-medium"
                  >
                    <ArrowSquareOut className="w-4 h-4" />
                    Open in full tab for popup-free sign-in
                  </a>
                  <Button
                    variant="outline"
                    className="w-full"
                    loading={signingIn}
                    onClick={() => void onContinuePopupFallback()}
                  >
                    <CloudArrowUp className="w-4 h-4" />
                    Continue with Google in preview
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  <Button
                    variant="gold"
                    className="w-full h-10"
                    loading={signingIn}
                    onClick={() => void onContinueRedirect()}
                  >
                    <CloudArrowUp className="w-4 h-4" />
                    <span>
                      {signingIn
                        ? "Connecting to Google…"
                        : "Continue with Google"}
                    </span>
                    {!signingIn && <ArrowRight className="w-4 h-4" />}
                  </Button>
                  <p className="text-[11px] text-mist-500 text-center leading-relaxed">
                    {fedCmAvailable
                      ? "Choose your account from the browser prompt above, or continue on Google’s sign-in page in this tab — you will return right where you left off."
                      : "Opens Google’s sign-in page in this same tab (works with popup blockers enabled) and returns you right where you left off."}
                  </p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-ink-700/70 bg-ink-875/70 flex items-center justify-between gap-3 text-[11px] text-mist-500">
              <span className="flex items-center gap-1.5">
                <LockSimple className="w-3.5 h-3.5 text-gold-500 shrink-0" />
                Verified Firebase Authentication
              </span>
              <button
                type="button"
                disabled={signingIn}
                onClick={onClose}
                className="text-mist-400 hover:text-mist-100 transition-colors"
              >
                Stay local-only
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
