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
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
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

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signingIn: boolean;
  syncing: boolean;
  lastSyncedAt: number | null;
  authError: string | null;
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
          "Your browser blocked the Google sign-in popup. Allow popups for this site and click Sign in again.",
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
          "Google Sign-In could not connect. Check your network or disable ad/tracker blockers for this site, then try again.",
      };
    case "auth/internal-error":
      return {
        ignored: false,
        message:
          "Google Sign-In encountered a browser restriction. Allow popups and third-party cookies for accounts.google.com, then try again.",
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
    void getRedirectResult(auth).catch((err) => {
      const formatted = formatAuthError(err);
      if (!formatted.ignored) {
        console.error("Google redirect sign-in failed:", err);
        setAuthError(formatted.message);
      }
    });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setCloudAuthUser(nextUser);
      setLoading(false);

      if (nextUser) {
        setAuthError(null);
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

  const signInWithGoogle = useCallback(async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      if (cred.user) {
        lastSyncedUid.current = cred.user.uid;
        setCloudAuthUser(cred.user);
        toast(
          "success",
          `Signed in as ${cred.user.displayName || cred.user.email || "reader"}. Syncing library…`,
        );
        await runSync(cred.user, false);
      }
    } catch (err) {
      const formatted = formatAuthError(err);
      if (formatted.ignored) {
        return;
      }
      console.error("Google sign-in failed:", err);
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
        signInWithGoogle,
        signOut,
        syncNow,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
