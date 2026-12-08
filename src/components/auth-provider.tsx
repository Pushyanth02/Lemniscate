"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { auth, googleAuthProvider } from "../lib/firebase";
import {
  setCloudAuthUser,
  syncLibraryWithCloud,
  type CloudSyncResult,
} from "../lib/cloud-sync";
import { toast } from "../lib/store";
import { SignInModal } from "./sign-in-modal";

const RETURN_HASH_KEY = "lemniscate:auth-return-hash";
const REDIRECT_PENDING_KEY = "lemniscate:auth-redirect-pending";

/** Validates an in-app SPA hash fragment saved across a sign-in redirect. */
export function isSafeReturnHash(hash: string): boolean {
  return !hash.includes("//") && /^#\/[a-zA-Z0-9/_%-]{0,160}$/.test(hash);
}

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signingIn: boolean;
  syncing: boolean;
  lastSyncedAt: number | null;
  authError: string | null;
  signInModalOpen: boolean;
  openSignInModal: () => void;
  closeSignInModal: () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<CloudSyncResult | null>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  signingIn: false,
  syncing: false,
  lastSyncedAt: null,
  authError: null,
  signInModalOpen: false,
  openSignInModal: () => {},
  closeSignInModal: () => {},
  signInWithGoogle: async () => {},
  signOut: async () => {},
  syncNow: async () => null,
  getIdToken: async () => null,
});

function formatAuthError(err: unknown): { ignored: boolean; message: string } {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";
  if (
    code === "auth/popup-closed-by-user" ||
    code === "auth/cancelled-popup-request"
  ) {
    return { ignored: true, message: "" };
  }
  const host =
    typeof window !== "undefined" ? window.location.hostname : "this host";
  switch (code) {
    case "auth/popup-blocked":
      return {
        ignored: false,
        message:
          "Your browser blocked the sign-in window. Open Lemniscate in a full tab to sign in without popups.",
      };
    case "auth/unauthorized-domain":
      return {
        ignored: false,
        message: `Domain "${host}" is not authorized in Firebase Authentication. Add it under Authentication → Settings → Authorized domains.`,
      };
    case "auth/operation-not-allowed":
      return {
        ignored: false,
        message:
          "Google Sign-In is not enabled in Firebase Authentication for this project.",
      };
    case "auth/network-request-failed":
      return {
        ignored: false,
        message:
          "Google Sign-In could not connect. Check your network or disable tracker blockers for this site, then try again.",
      };
    case "auth/internal-error":
      return {
        ignored: false,
        message:
          "Google Sign-In hit a browser storage restriction. Try opening Lemniscate in a standard tab and signing in again.",
      };
    default: {
      const detail =
        code || (err instanceof Error ? err.message : "unknown error");
      return {
        ignored: false,
        message: `Google sign-in failed (${detail}). Please try again.`,
      };
    }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const lastSyncedUid = useRef<string | null>(null);
  const syncInFlight = useRef<Promise<CloudSyncResult | null> | null>(null);

  const runSync = useCallback(async (target: User, quiet = false) => {
    if (syncInFlight.current) {
      return syncInFlight.current;
    }
    setSyncing(true);
    const task = (async () => {
      try {
        const result = await syncLibraryWithCloud(target);
        setLastSyncedAt(Date.now());
        if (!quiet) {
          const total = result.uploadedBooks + result.downloadedBooks;
          if (total > 0) {
            toast(
              "success",
              `Library synced (${result.downloadedBooks} restored, ${result.uploadedBooks} backed up to cloud).`,
            );
          } else {
            toast("success", "Your cloud library is up to date.");
          }
        }
        return result;
      } catch (err) {
        console.error("Cloud sync failed:", err);
        if (!quiet) {
          toast(
            "error",
            "Could not reach cloud sync right now. Your local library is safe.",
          );
        }
        return null;
      } finally {
        syncInFlight.current = null;
        setSyncing(false);
      }
    })();
    syncInFlight.current = task;
    return task;
  }, []);

  useEffect(() => {
    // Restore the reader's previous SPA route if returning from a same-tab redirect.
    let hadPendingRedirect = false;
    try {
      hadPendingRedirect =
        sessionStorage.getItem(REDIRECT_PENDING_KEY) === "1";
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
      const savedHash = sessionStorage.getItem(RETURN_HASH_KEY);
      sessionStorage.removeItem(RETURN_HASH_KEY);
      if (savedHash && isSafeReturnHash(savedHash) && window.location.hash !== savedHash) {
        window.location.hash = savedHash;
      }
    } catch {
      /* sessionStorage unavailable */
    }

    if (hadPendingRedirect) {
      setSigningIn(true);
    }

    void getRedirectResult(auth)
      .then(async (cred) => {
        if (cred?.user) {
          lastSyncedUid.current = cred.user.uid;
          setCloudAuthUser(cred.user);
          setAuthError(null);
          setSignInModalOpen(false);
          toast(
            "success",
            `Signed in as ${cred.user.displayName || cred.user.email || "reader"}. Syncing library…`,
          );
          await runSync(cred.user, false);
        }
      })
      .catch((err) => {
        const formatted = formatAuthError(err);
        if (!formatted.ignored) {
          console.error("Google redirect sign-in failed:", err);
          setAuthError(formatted.message);
          toast("error", formatted.message);
        }
      })
      .finally(() => {
        if (hadPendingRedirect) {
          setSigningIn(false);
        }
      });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setCloudAuthUser(nextUser);
      setLoading(false);

      if (nextUser) {
        setAuthError(null);
        setSignInModalOpen(false);
        if (lastSyncedUid.current !== nextUser.uid) {
          lastSyncedUid.current = nextUser.uid;
          void runSync(nextUser, true);
        }
      } else {
        lastSyncedUid.current = null;
        setLastSyncedAt(null);
      }
    });
    return () => unsubscribe();
  }, [runSync]);

  const openSignInModal = useCallback(() => {
    setAuthError(null);
    setSignInModalOpen(true);
  }, []);

  const closeSignInModal = useCallback(() => {
    setSignInModalOpen(false);
  }, []);

  /** Default entry point for all "Sign in with Google" buttons: opens the embedded sign-in sheet. */
  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSignInModalOpen(true);
  }, []);

  /** Primary popup-free flow: same-tab Google sign-in redirect returning to the exact SPA view. */
  const signInWithRedirectFlow = useCallback(async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      try {
        if (isSafeReturnHash(window.location.hash)) {
          sessionStorage.setItem(RETURN_HASH_KEY, window.location.hash);
        }
        sessionStorage.setItem(REDIRECT_PENDING_KEY, "1");
      } catch {
        /* ignore sessionStorage restriction */
      }
      await signInWithRedirect(auth, googleAuthProvider);
    } catch (err) {
      try {
        sessionStorage.removeItem(REDIRECT_PENDING_KEY);
      } catch {
        /* ignore */
      }
      const formatted = formatAuthError(err);
      if (!formatted.ignored) {
        console.error("Google redirect sign-in failed:", err);
        setAuthError(formatted.message);
        toast("error", formatted.message);
      }
      setSigningIn(false);
    }
  }, [signingIn]);

  /** Browser-embedded FedCM / GSI ID-token exchange — zero popups, zero page reload. */
  const signInWithGoogleIdToken = useCallback(
    async (idToken: string) => {
      if (signingIn) return;
      setSigningIn(true);
      setAuthError(null);
      try {
        const credential = GoogleAuthProvider.credential(idToken);
        const result = await signInWithCredential(auth, credential);
        if (result.user) {
          lastSyncedUid.current = result.user.uid;
          setCloudAuthUser(result.user);
          setSignInModalOpen(false);
          toast(
            "success",
            `Signed in as ${result.user.displayName || result.user.email || "reader"}. Syncing library…`,
          );
          await runSync(result.user, false);
        }
      } catch (err) {
        const formatted = formatAuthError(err);
        if (!formatted.ignored) {
          console.error("Google embedded sign-in failed:", err);
          setAuthError(formatted.message);
          toast("error", formatted.message);
        }
      } finally {
        setSigningIn(false);
      }
    },
    [signingIn, runSync],
  );

  /** Explicit fallback strictly for embedded preview iframes where Google blocks top-level redirects. */
  const signInWithPopupFallback = useCallback(async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      if (cred.user) {
        lastSyncedUid.current = cred.user.uid;
        setCloudAuthUser(cred.user);
        setSignInModalOpen(false);
        toast(
          "success",
          `Signed in as ${cred.user.displayName || cred.user.email || "reader"}. Syncing library…`,
        );
        await runSync(cred.user, false);
      }
    } catch (err) {
      const formatted = formatAuthError(err);
      if (formatted.ignored) return;
      console.error("Google sign-in fallback failed:", err);
      setAuthError(formatted.message);
      toast("error", formatted.message);
    } finally {
      setSigningIn(false);
    }
  }, [signingIn, runSync]);

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
      setCloudAuthUser(null);
      setAuthError(null);
      lastSyncedUid.current = null;
      setLastSyncedAt(null);
      toast("info", "Signed out. Your local library stays on this device.");
    } catch (err) {
      console.error("Sign-out failed:", err);
      toast("error", "Could not sign out right now.");
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!user) return null;
    return runSync(user, false);
  }, [user, runSync]);

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signingIn,
        syncing,
        lastSyncedAt,
        authError,
        signInModalOpen,
        openSignInModal,
        closeSignInModal,
        signInWithGoogle,
        signOut,
        syncNow,
        getIdToken,
      }}
    >
      {children}
      <SignInModal
        open={signInModalOpen}
        signingIn={signingIn}
        authError={authError}
        onClose={closeSignInModal}
        onContinueRedirect={signInWithRedirectFlow}
        onContinuePopupFallback={signInWithPopupFallback}
        onGoogleCredential={signInWithGoogleIdToken}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
