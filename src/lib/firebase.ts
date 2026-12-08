"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  doc,
  getDocFromServer,
  getFirestore,
} from "firebase/firestore";
import defaultFirebaseConfig from "../../firebase-applet-config.json";

/**
 * Runtime Firebase web configuration.
 * Values are injected automatically at build time by `next.config.ts` via
 * `buildPublicEnv()` (derived from `firebase-applet-config.json`), while still
 * honoring explicit `NEXT_PUBLIC_FIREBASE_*` overrides for zero-code rotation.
 */
export function resolveFirebaseWebConfig(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID:
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    NEXT_PUBLIC_FIREBASE_DATABASE_ID:
      process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID,
    NEXT_PUBLIC_FIREBASE_OAUTH_CLIENT_ID:
      process.env.NEXT_PUBLIC_FIREBASE_OAUTH_CLIENT_ID,
  },
) {
  const pick = (key: string, fallback: string) => {
    const val = env[key]?.trim();
    return val ? val : fallback;
  };
  return {
    apiKey: pick("NEXT_PUBLIC_FIREBASE_API_KEY", defaultFirebaseConfig.apiKey),
    authDomain: pick(
      "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
      defaultFirebaseConfig.authDomain,
    ),
    projectId: pick(
      "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
      defaultFirebaseConfig.projectId,
    ),
    storageBucket: pick(
      "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
      defaultFirebaseConfig.storageBucket,
    ),
    appId: pick("NEXT_PUBLIC_FIREBASE_APP_ID", defaultFirebaseConfig.appId),
    firestoreDatabaseId: pick(
      "NEXT_PUBLIC_FIREBASE_DATABASE_ID",
      defaultFirebaseConfig.firestoreDatabaseId,
    ),
    oAuthClientId: pick(
      "NEXT_PUBLIC_FIREBASE_OAUTH_CLIENT_ID",
      defaultFirebaseConfig.oAuthClientId ?? "",
    ),
  };
}

const firebaseConfig = resolveFirebaseWebConfig();
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: "select_account" });

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const firebaseProjectId = firebaseConfig.projectId;
export const firestoreDatabaseId = firebaseConfig.firestoreDatabaseId;
export const googleOAuthClientId = firebaseConfig.oAuthClientId;

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested || typeof window === "undefined") return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error(
        "Please check your Firebase configuration — Firestore client appears offline.",
      );
    }
  }
}

if (typeof window !== "undefined") {
  void testFirestoreConnection();
}
