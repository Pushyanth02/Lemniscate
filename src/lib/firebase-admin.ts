import type { Auth } from "firebase-admin/auth";
import firebaseConfig from "../../firebase-applet-config.json";

let cachedAuth: Auth | null = null;

export async function getAdminAuth(): Promise<Auth> {
  if (cachedAuth) return cachedAuth;
  const [{ getApp, getApps, initializeApp }, { getAuth }] = await Promise.all([
    import("firebase-admin/app"),
    import("firebase-admin/auth"),
  ]);
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    firebaseConfig.projectId;
  const adminApp =
    getApps().length > 0 ? getApp() : initializeApp({ projectId });
  cachedAuth = getAuth(adminApp);
  return cachedAuth;
}
