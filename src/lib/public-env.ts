import defaultFirebaseConfig from "../../firebase-applet-config.json";
import packageMetadata from "../../package.json";

export const DEFAULT_SITE_URL = "https://lemniscate02.vercel.app";

const PUBLIC_ENV_KEY_RE = /^NEXT_PUBLIC_[A-Z0-9_]+$/;

export interface PublicEnvConfig {
  NEXT_PUBLIC_FIREBASE_API_KEY: string;
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: string;
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: string;
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: string;
  NEXT_PUBLIC_FIREBASE_APP_ID: string;
  NEXT_PUBLIC_FIREBASE_DATABASE_ID: string;
  NEXT_PUBLIC_FIREBASE_OAUTH_CLIENT_ID: string;
  NEXT_PUBLIC_SITE_URL: string;
  NEXT_PUBLIC_APP_VERSION: string;
  [key: string]: string;
}

function cleanValue(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeOrigin(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Resolves the canonical public site origin from deployment context or
 * falls back to the production default.
 */
export function resolvePublicSiteUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const explicit = cleanValue(env.NEXT_PUBLIC_SITE_URL);
  if (explicit) return normalizeOrigin(explicit);

  const appUrl = cleanValue(env.APP_URL);
  if (appUrl) return normalizeOrigin(appUrl);

  const vercelProd = cleanValue(env.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercelProd) return normalizeOrigin(vercelProd);

  return DEFAULT_SITE_URL;
}

/**
 * Automatically builds the complete map of public `NEXT_PUBLIC_*` environment
 * variables for Next.js `next.config.ts` (`env` option) at build/dev time.
 *
 * - Derives Firebase web config directly from `firebase-applet-config.json`.
 * - Derives app version from `package.json` and canonical origin from hosting context.
 * - Preserves explicit `process.env.NEXT_PUBLIC_*` override precedence (for key rotation).
 * - Automatically forwards any future `NEXT_PUBLIC_*` keys present in the build environment
 *   while strictly blocking non-public variables so server secrets can never leak.
 */
export function buildPublicEnv(
  env: Record<string, string | undefined> = process.env,
): PublicEnvConfig {
  const pick = (key: string, fallback: string): string => {
    const override = cleanValue(env[key]);
    return override || fallback;
  };

  const resolved: PublicEnvConfig = {
    NEXT_PUBLIC_FIREBASE_API_KEY: pick(
      "NEXT_PUBLIC_FIREBASE_API_KEY",
      defaultFirebaseConfig.apiKey,
    ),
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: pick(
      "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
      defaultFirebaseConfig.authDomain,
    ),
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: pick(
      "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
      defaultFirebaseConfig.projectId,
    ),
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: pick(
      "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
      defaultFirebaseConfig.storageBucket,
    ),
    NEXT_PUBLIC_FIREBASE_APP_ID: pick(
      "NEXT_PUBLIC_FIREBASE_APP_ID",
      defaultFirebaseConfig.appId,
    ),
    NEXT_PUBLIC_FIREBASE_DATABASE_ID: pick(
      "NEXT_PUBLIC_FIREBASE_DATABASE_ID",
      defaultFirebaseConfig.firestoreDatabaseId,
    ),
    NEXT_PUBLIC_FIREBASE_OAUTH_CLIENT_ID: pick(
      "NEXT_PUBLIC_FIREBASE_OAUTH_CLIENT_ID",
      defaultFirebaseConfig.oAuthClientId ?? "",
    ),
    NEXT_PUBLIC_SITE_URL: resolvePublicSiteUrl(env),
    NEXT_PUBLIC_APP_VERSION: pick(
      "NEXT_PUBLIC_APP_VERSION",
      packageMetadata.version,
    ),
  };

  // Automatically pick up any future NEXT_PUBLIC_* keys provided at build time
  // without requiring manual edits to .env.example or next.config.ts.
  for (const [key, rawValue] of Object.entries(env)) {
    if (!PUBLIC_ENV_KEY_RE.test(key)) continue;
    if (key in resolved) continue;
    const value = cleanValue(rawValue);
    if (value) {
      resolved[key as `NEXT_PUBLIC_${string}`] = value;
    }
  }

  return resolved;
}
