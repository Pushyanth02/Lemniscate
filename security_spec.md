# Lemniscate v2.1.2 — Firestore, Cloud SQL & Client Security Specification

## 1. Security Model & Data Invariants

Every cloud record in Lemniscate is strictly **private and owner-isolated** under `/users/{userId}/...` (Firestore) and scoped by `user_uid = auth.uid` (Cloud SQL PostgreSQL).

- **Authentication & Verification**:
  - Client authentication uses an embedded Google Sign-In dialog with popup-free same-tab redirect (`signInWithRedirect`) and browser-embedded Google Identity Services / FedCM (`signInWithCredential`).
  - Firestore rules require `request.auth != null && request.auth.token.email_verified == true`.
  - Cloud SQL API routes (`/api/cloud/*`) require a valid `Authorization: Bearer <Firebase ID Token>` verified server-side via `firebase-admin` `verifyIdToken`.
  - Firebase web config supports `NEXT_PUBLIC_FIREBASE_*` environment variable overrides for zero-code API key rotation in production.
- **No Unauthenticated Public Access**:
  - Root catch-all rule (`match /{document=**} { allow read, write: if false; }`) explicitly denies all unspecified paths and operations.
  - No public PII collection exists; user email and profile data live exclusively under `/users/{userId}` where `request.auth.uid == userId`.
- **Ownership & Immutability**:
  - `uid` on `/users/{userId}` must equal `userId` and cannot be modified on update.
  - `ownerId` on books, chapters, marks, stories, and settings must equal `userId` (`request.auth.uid`) on create and is immutable on update.
  - `createdAt` is enforced to equal `request.time` on create and is immutable on update.
  - `updatedAt` is enforced to equal `request.time` on every create and update.
- **Bounded Payloads, Visual Sanitization & Type Strictness**:
  - Every string, list, and numeric range is explicitly bounded to prevent storage exhaustion and Firestore 1 MiB document overflows.
  - Base64 cover images are NEVER written to Firestore (only bounded `coverPreset` ids `<= 64` chars are mirrored to Firestore; full covers persist in Cloud SQL PostgreSQL and are restricted to built-in presets or base64 raster images).
  - Cover gradients are validated against a strict CSS gradient/hex allowlist across API schemas, backup restores, cloud sync ingest, and UI render sinks (rejecting `url()`, `image-set()`, `var()`, `expression()`, and CSS delimiters).
  - Chapter JSON payloads in Firestore are capped at `600,000` characters per chapter document.

## 2. Adversarial Test Matrix ("Dirty Dozen")

1. **Unauthenticated read/write** to `/users/{uid}`, `/users/{uid}/books/{bookId}`, or `/api/cloud/books` -> **DENIED**.
2. **Cross-user access** (User B attempting to read, update, or delete User A's book or mark) -> **DENIED**.
3. **Unverified email token** attempting Firestore write -> **DENIED**.
4. **Privilege / extra field injection** (e.g., adding `isAdmin: true` or `role: "admin"` on `/users/{uid}` or `/books/{id}`) -> **DENIED** via `keys().hasOnly(...)`.
5. **Owner spoofing on create** (setting `ownerId: "victim-uid"` inside own subtree) -> **DENIED** (`data.ownerId == userId`).
6. **Owner hijacking on update** (changing `ownerId` or `uid` on an existing document) -> **DENIED** via `affectedKeys().hasOnly(...)` + immutability check.
7. **Timestamp spoofing** (forging `createdAt` or `updatedAt` to past/future timestamps instead of `request.time`) -> **DENIED**.
8. **Invalid / path-traversal document IDs** (`.`, `..`, slashes, or >128 chars) -> **DENIED** via `isValidId()`.
9. **Oversized string / DoS payload** (book title > 400 chars, tags > 32 items, chapter JSON > 600 KB) -> **DENIED**.
10. **Invalid enum / out-of-range numeric values** (`readingProgress: 999`, `sourceType: "exe"`, `kind: "admin"`, negative `wordCount`) -> **DENIED**.
11. **Arbitrary unspecified collection access** (`/admin/config`, `/test/connection` writes, `/public/leak`) -> **DENIED** by catch-all deny rule.
12. **SQL IDOR / cross-tenant mutation** (User B sending User A's existing `book.id` in `POST /api/cloud/books` or `PATCH /api/cloud/books/[id]`) -> **DENIED** (`403` / `404` scoped by `userUid`).
