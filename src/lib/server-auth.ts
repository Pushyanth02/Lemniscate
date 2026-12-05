import { NextRequest } from "next/server";
import { adminAuth } from "./firebase-admin";
import { getOrCreateUser } from "../db/users";

export interface AuthenticatedApiUser {
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
}

export class ApiAuthError extends Error {
  readonly status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = "ApiAuthError";
    this.status = status;
  }
}

export async function requireApiAuth(
  req: NextRequest,
): Promise<AuthenticatedApiUser> {
  const header = req.headers.get("authorization");
  if (!header || !header.startsWith("Bearer ")) {
    throw new ApiAuthError("Missing authentication token", 401);
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token || token.length > 8192) {
    throw new ApiAuthError("Invalid authentication token", 401);
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch {
    throw new ApiAuthError("Invalid or expired authentication token", 401);
  }

  if (!decoded.uid) {
    throw new ApiAuthError("Malformed authentication token", 401);
  }

  if (decoded.email_verified === false) {
    throw new ApiAuthError("Verified account email required", 403);
  }

  const email = typeof decoded.email === "string" ? decoded.email : "";
  const displayName =
    typeof decoded.name === "string" ? decoded.name : null;
  const photoUrl =
    typeof decoded.picture === "string" ? decoded.picture : null;

  await getOrCreateUser(decoded.uid, email, displayName, photoUrl);

  return {
    uid: decoded.uid,
    email,
    displayName,
    photoUrl,
  };
}
