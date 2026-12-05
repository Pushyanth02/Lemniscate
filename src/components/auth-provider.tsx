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
  signInWithGoogle: async () => {},
  signOut: async () => {},
  syncNow: async () => null,
  getIdToken: async () => null,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const lastSyncedUid = useRef<string | null>(null);

  const runSync = useCallback(async (target: User, quiet = false) => {
    setSyncing(true);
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
        toast("error", "Could not reach cloud sync right now. Your local library is safe.");
      }
      return null;
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setCloudAuthUser(nextUser);
      setLoading(false);

      if (nextUser && lastSyncedUid.current !== nextUser.uid) {
        lastSyncedUid.current = nextUser.uid;
        void runSync(nextUser, true);
      } else if (!nextUser) {
        lastSyncedUid.current = null;
        setLastSyncedAt(null);
      }
    });
    return () => unsubscribe();
  }, [runSync]);

  const signInWithGoogle = useCallback(async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      if (cred.user) {
        setCloudAuthUser(cred.user);
        toast(
          "success",
          `Signed in as ${cred.user.displayName || cred.user.email || "reader"}. Syncing library…`,
        );
        lastSyncedUid.current = cred.user.uid;
        await runSync(cred.user, false);
      }
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        return;
      }
      console.error("Google sign-in failed:", err);
      toast("error", "Sign-in could not be completed. Check popup permissions and try again.");
    } finally {
      setSigningIn(false);
    }
  }, [signingIn, runSync]);

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
      setCloudAuthUser(null);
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
