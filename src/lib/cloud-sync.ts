import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import { getUserId, idbAllByIndex, idbGet, idbPut } from "./db";
import { isSafeCoverImageValue, sanitizeCoverGradient } from "./utils";
import type {
  AnnotationColor,
  AnnotationRow,
  AnkaaMode,
  BookmarkRow,
  Chapter,
  DocContentRow,
  DocumentRow,
  DocumentStatus,
  SourceType,
  StoryRow,
} from "./types";

export interface CloudSyncResult {
  uploadedBooks: number;
  downloadedBooks: number;
  usedCloudSql: boolean;
  usedFirestore: boolean;
}

let activeUser: User | null = null;
let cloudSqlAvailable: boolean | null = null;
let bumpCallback: (() => void) | null = null;

export function registerCloudBump(fn: () => void): void {
  bumpCallback = fn;
}

export function setCloudAuthUser(user: User | null): void {
  activeUser = user;
  if (!user) {
    cloudSqlAvailable = null;
  }
}

export function getCloudAuthUser(): User | null {
  return activeUser;
}

function isBrowserReady(): boolean {
  return typeof window !== "undefined" && activeUser !== null;
}

async function authHeaders(user: User): Promise<Record<string, string>> {
  const token = await user.getIdToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function callCloudApi<T>(
  user: User,
  path: string,
  init: RequestInit = {},
): Promise<T | null> {
  if (cloudSqlAvailable === false) return null;
  try {
    const headers = await authHeaders(user);
    const res = await fetch(path, {
      ...init,
      headers: {
        ...headers,
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    if (res.status === 503 || (cloudSqlAvailable === null && res.status >= 500)) {
      cloudSqlAvailable = false;
      return null;
    }
    if (res.status === 404 || res.status === 405) {
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        // Static export host has no Next.js API routes.
        cloudSqlAvailable = false;
        return null;
      }
    }
    if (!res.ok) return null;
    cloudSqlAvailable = true;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface BookVersionStamp {
  updatedAt: number;
  lastReadAt: number | null;
}

/** Decide whether a remote book should replace the local copy, only update its
 *  reading progress, or leave local untouched. */
export function compareRemoteBook(
  local: BookVersionStamp | undefined,
  remote: BookVersionStamp,
): "replace" | "progress-only" | "keep-local" {
  if (!local || remote.updatedAt > local.updatedAt) return "replace";
  if (
    remote.updatedAt === local.updatedAt &&
    (remote.lastReadAt ?? 0) > (local.lastReadAt ?? 0)
  ) {
    return "progress-only";
  }
  return "keep-local";
}

/** Decide whether a local book needs to be pushed to a remote store (either
 *  missing remotely, edited more recently, or read more recently). */
export function shouldUploadBook(
  local: BookVersionStamp,
  remote: BookVersionStamp | undefined,
): boolean {
  if (!remote) return true;
  if (local.updatedAt > remote.updatedAt) return true;
  if ((local.lastReadAt ?? 0) > (remote.lastReadAt ?? 0)) return true;
  return false;
}

/* ────────────────────────────────────────────────────────────
   Firestore helpers (strictly conforming to firestore.rules)
   ──────────────────────────────────────────────────────────── */

function clampStr(v: string | null | undefined, max: number): string {
  return (v ?? "").slice(0, max);
}

function extractCoverPreset(coverImage?: string | null): string | undefined {
  if (!coverImage || !coverImage.startsWith("preset:")) return undefined;
  return coverImage.slice(0, 64);
}

async function upsertFirestoreProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    const email = user.email ?? "";
    const displayName = clampStr(user.displayName ?? "", 120);
    const photoURL = user.photoURL ? clampStr(user.photoURL, 1024) : undefined;
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function upsertFirestoreBook(
  user: User,
  book: DocumentRow,
  chapters?: Chapter[],
): Promise<void> {
  const path = `users/${user.uid}/books/${book.id}`;
  const ref = doc(db, "users", user.uid, "books", book.id);
  const coverPreset = extractCoverPreset(book.coverImage);
  const baseFields = {
    id: book.id,
    ownerId: user.uid,
    title: clampStr(book.title || "Untitled", 400),
    author: clampStr(book.author, 240),
    sourceType: book.sourceType,
    mimeType: clampStr(book.mimeType, 160),
    byteSize: Math.max(0, Math.min(500_000_000, Math.round(book.byteSize))),
    status: book.status,
    language: clampStr(book.language || "en", 24),
    coverGradient: clampStr(sanitizeCoverGradient(book.coverGradient), 320),
    ...(coverPreset ? { coverPreset } : {}),
    ...(book.summary ? { summary: clampStr(book.summary, 20_000) } : {}),
    chapterCount: Math.max(0, Math.min(5_000, Math.round(book.chapterCount))),
    wordCount: Math.max(0, Math.min(50_000_000, Math.round(book.wordCount))),
    charCount: Math.max(0, Math.min(300_000_000, Math.round(book.charCount))),
    readingProgress: Math.max(0, Math.min(100, book.readingProgress)),
    lastChunkIndex: Math.max(
      0,
      Math.min(1_000_000, Math.round(book.lastChunkIndex)),
    ),
    favorite: Boolean(book.favorite),
    ...(book.collection
      ? { collection: clampStr(book.collection, 120) }
      : {}),
    tags: (book.tags ?? []).slice(0, 32).map((t) => clampStr(t, 64)),
    clientCreatedAt: Math.max(0, Math.round(book.createdAt)),
    clientUpdatedAt: Math.max(0, Math.round(book.updatedAt)),
    lastReadAt:
      book.lastReadAt !== null ? Math.max(0, Math.round(book.lastReadAt)) : null,
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: baseFields.title,
        author: baseFields.author,
        status: baseFields.status,
        language: baseFields.language,
        coverGradient: baseFields.coverGradient,
        ...(coverPreset ? { coverPreset } : {}),
        ...(book.summary ? { summary: clampStr(book.summary, 20_000) } : {}),
        chapterCount: baseFields.chapterCount,
        wordCount: baseFields.wordCount,
        charCount: baseFields.charCount,
        readingProgress: baseFields.readingProgress,
        lastChunkIndex: baseFields.lastChunkIndex,
        favorite: baseFields.favorite,
        ...(book.collection
          ? { collection: clampStr(book.collection, 120) }
          : {}),
        tags: baseFields.tags,
        clientUpdatedAt: baseFields.clientUpdatedAt,
        lastReadAt: baseFields.lastReadAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  if (chapters && chapters.length > 0) {
    for (let idx = 0; idx < Math.min(chapters.length, 500); idx++) {
      const ch = chapters[idx];
      if (!ch) continue;
      const chKey = `ch_${idx}`;
      const chPath = `users/${user.uid}/books/${book.id}/chapters/${chKey}`;
      const chRef = doc(db, "users", user.uid, "books", book.id, "chapters", chKey);
      let chunksJson = JSON.stringify(ch.chunks);
      if (chunksJson.length > 580_000) {
        // Bound Firestore chapter doc below 600 KB; full text lives in Cloud SQL.
        const trimmed = [];
        let acc = 2;
        for (const chunk of ch.chunks) {
          const piece = JSON.stringify(chunk);
          if (acc + piece.length + 1 > 580_000) break;
          trimmed.push(chunk);
          acc += piece.length + 1;
        }
        chunksJson = JSON.stringify(trimmed);
      }
      try {
        const snap = await getDoc(chRef);
        if (!snap.exists()) {
          await setDoc(chRef, {
            bookId: book.id,
            ownerId: user.uid,
            chapterIndex: idx,
            chapterId: clampStr(ch.id || chKey, 128),
            title: clampStr(ch.title, 300),
            startChunk: Math.max(0, Math.round(ch.startChunk)),
            chunksJson,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(chRef, {
            chapterIndex: idx,
            chapterId: clampStr(ch.id || chKey, 128),
            title: clampStr(ch.title, 300),
            startChunk: Math.max(0, Math.round(ch.startChunk)),
            chunksJson,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, chPath);
      }
    }
  }
}

async function deleteFirestoreBook(user: User, bookId: string): Promise<void> {
  const path = `users/${user.uid}/books/${bookId}`;
  try {
    const chCol = collection(db, "users", user.uid, "books", bookId, "chapters");
    const chSnaps = await getDocs(chCol);
    await Promise.all(chSnaps.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(db, "users", user.uid, "books", bookId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function upsertFirestoreBookmark(
  user: User,
  row: BookmarkRow,
): Promise<void> {
  const path = `users/${user.uid}/marks/${row.id}`;
  const ref = doc(db, "users", user.uid, "marks", row.id);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: row.id,
        ownerId: user.uid,
        bookId: row.documentId,
        kind: "bookmark",
        chunkIndex: Math.max(0, Math.round(row.chunkIndex)),
        label: clampStr(row.label, 300),
        note: clampStr(row.note, 12_000),
        clientCreatedAt: Math.max(0, Math.round(row.createdAt)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        chunkIndex: Math.max(0, Math.round(row.chunkIndex)),
        label: clampStr(row.label, 300),
        note: clampStr(row.note, 12_000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function upsertFirestoreAnnotation(
  user: User,
  row: AnnotationRow,
): Promise<void> {
  const path = `users/${user.uid}/marks/${row.id}`;
  const ref = doc(db, "users", user.uid, "marks", row.id);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: row.id,
        ownerId: user.uid,
        bookId: row.documentId,
        kind: "annotation",
        chunkIndex: Math.max(0, Math.round(row.chunkIndex)),
        startOffset: Math.max(0, Math.round(row.start)),
        endOffset: Math.max(0, Math.round(row.end)),
        text: clampStr(row.text, 12_000),
        note: clampStr(row.note, 12_000),
        color: row.color,
        clientCreatedAt: Math.max(0, Math.round(row.createdAt)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        chunkIndex: Math.max(0, Math.round(row.chunkIndex)),
        startOffset: Math.max(0, Math.round(row.start)),
        endOffset: Math.max(0, Math.round(row.end)),
        text: clampStr(row.text, 12_000),
        note: clampStr(row.note, 12_000),
        color: row.color,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function deleteFirestoreMark(user: User, markId: string): Promise<void> {
  const path = `users/${user.uid}/marks/${markId}`;
  try {
    await deleteDoc(doc(db, "users", user.uid, "marks", markId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function upsertFirestoreStory(user: User, row: StoryRow): Promise<void> {
  const path = `users/${user.uid}/stories/${row.id}`;
  const ref = doc(db, "users", user.uid, "stories", row.id);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: row.id,
        ownerId: user.uid,
        ...(row.sourceDocumentId
          ? { sourceDocumentId: clampStr(row.sourceDocumentId, 128) }
          : {}),
        title: clampStr(row.title || "Untitled draft", 300),
        mode: row.mode,
        body: clampStr(row.body, 400_000),
        status: row.status,
        progress: Math.max(0, Math.min(100, Math.round(row.progress))),
        step: clampStr(row.step, 200),
        clientCreatedAt: Math.max(0, Math.round(row.createdAt)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampStr(row.title || "Untitled draft", 300),
        mode: row.mode,
        body: clampStr(row.body, 400_000),
        status: row.status,
        progress: Math.max(0, Math.min(100, Math.round(row.progress))),
        step: clampStr(row.step, 200),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function deleteFirestoreStory(user: User, storyId: string): Promise<void> {
  const path = `users/${user.uid}/stories/${storyId}`;
  try {
    await deleteDoc(doc(db, "users", user.uid, "stories", storyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/* ────────────────────────────────────────────────────────────
   Full Bi-Directional Sync (Cloud SQL + Firestore <-> IndexedDB)
   ──────────────────────────────────────────────────────────── */

interface SqlBootstrapResponse {
  books: Array<{
    id: string;
    title: string;
    author: string;
    sourceType: string;
    mimeType: string;
    byteSize: number;
    status: string;
    error: string | null;
    warnings: string[];
    summary: string | null;
    language: string;
    coverGradient: string;
    coverImage: string | null;
    chapterCount: number;
    wordCount: number;
    charCount: number;
    readingProgress: number;
    lastChunkIndex: number;
    favorite: boolean;
    tags: string[];
    collection: string | null;
    createdAt: number;
    updatedAt: number;
    lastReadAt: number | null;
    chapters: Chapter[];
  }>;
  bookmarks: Array<{
    id: string;
    bookId: string;
    chunkIndex: number;
    label: string;
    note: string;
    createdAt: number;
  }>;
  annotations: Array<{
    id: string;
    bookId: string;
    chunkIndex: number;
    startOffset: number;
    endOffset: number;
    text: string;
    note: string;
    color: string;
    createdAt: number;
  }>;
  stories: Array<{
    id: string;
    sourceDocumentId: string | null;
    title: string;
    mode: string;
    body: string;
    status: string;
    progress: number;
    step: string;
    error: string | null;
    createdAt: number;
  }>;
}

export async function syncLibraryWithCloud(user: User): Promise<CloudSyncResult> {
  let uploadedBooks = 0;
  let downloadedBooks = 0;
  let usedCloudSql = false;
  let usedFirestore = false;

  const localUserId = getUserId();

  // 1. Ensure Firestore profile exists
  try {
    await upsertFirestoreProfile(user);
    usedFirestore = true;
  } catch {
    // Continue even if Firestore is momentarily unreachable
  }

  // 2. Load local IndexedDB data
  const [localDocs, localContents, localBookmarks, localAnnotations, localStories] =
    await Promise.all([
      idbAllByIndex<DocumentRow>("documents", "by_user", localUserId),
      idbAllByIndex<DocContentRow>("docContent", "by_user", localUserId),
      idbAllByIndex<BookmarkRow>("bookmarks", "by_user", localUserId),
      idbAllByIndex<AnnotationRow>("annotations", "by_user", localUserId),
      idbAllByIndex<StoryRow>("stories", "by_user", localUserId),
    ]);

  const localDocMap = new Map(localDocs.map((d) => [d.id, d]));
  const localContentMap = new Map(localContents.map((c) => [c.id, c]));

  // 3. Pull from Cloud SQL PostgreSQL (primary relational book store)
  const sqlRemoteVersions = new Map<string, BookVersionStamp>();
  const sqlBoot = await callCloudApi<SqlBootstrapResponse>(
    user,
    "/api/cloud/bootstrap",
    { method: "GET" },
  );

  if (sqlBoot) {
    usedCloudSql = true;
    for (const remote of sqlBoot.books) {
      const remoteStamp: BookVersionStamp = {
        updatedAt: remote.updatedAt,
        lastReadAt: remote.lastReadAt,
      };
      sqlRemoteVersions.set(remote.id, remoteStamp);
      const local = localDocMap.get(remote.id);
      const decision = compareRemoteBook(local, remoteStamp);
      if (decision === "replace") {
        const mergedDoc: DocumentRow = {
          id: remote.id,
          userId: localUserId,
          title: remote.title,
          author: remote.author,
          sourceType: remote.sourceType as SourceType,
          mimeType: remote.mimeType,
          byteSize: remote.byteSize,
          status: remote.status as DocumentStatus,
          error: remote.error,
          warnings: remote.warnings ?? [],
          summary: remote.summary,
          language: remote.language,
          coverGradient: sanitizeCoverGradient(remote.coverGradient),
          coverImage: isSafeCoverImageValue(remote.coverImage)
            ? remote.coverImage
            : null,
          chapterCount: remote.chapterCount,
          wordCount: remote.wordCount,
          charCount: remote.charCount,
          createdAt: remote.createdAt,
          updatedAt: remote.updatedAt,
          lastReadAt: remote.lastReadAt,
          readingProgress: remote.readingProgress,
          lastChunkIndex: remote.lastChunkIndex,
          favorite: remote.favorite,
          tags: remote.tags ?? [],
          collection: remote.collection,
        };
        await idbPut("documents", mergedDoc);
        localDocMap.set(mergedDoc.id, mergedDoc);
        if (remote.chapters.length > 0) {
          const contentRow: DocContentRow = {
            id: remote.id,
            userId: localUserId,
            chapters: remote.chapters,
          };
          await idbPut("docContent", contentRow);
          localContentMap.set(remote.id, contentRow);
        }
        downloadedBooks++;
      } else if (decision === "progress-only" && local) {
        const mergedDoc: DocumentRow = {
          ...local,
          lastReadAt: remote.lastReadAt,
          readingProgress: remote.readingProgress,
          lastChunkIndex: remote.lastChunkIndex,
        };
        await idbPut("documents", mergedDoc);
        localDocMap.set(mergedDoc.id, mergedDoc);
        downloadedBooks++;
      }
    }

    for (const bm of sqlBoot.bookmarks) {
      const existing = await idbGet<BookmarkRow>("bookmarks", bm.id);
      if (!existing) {
        await idbPut("bookmarks", {
          id: bm.id,
          userId: localUserId,
          documentId: bm.bookId,
          chunkIndex: bm.chunkIndex,
          label: bm.label,
          note: bm.note,
          createdAt: bm.createdAt,
        });
      }
    }

    for (const an of sqlBoot.annotations) {
      const existing = await idbGet<AnnotationRow>("annotations", an.id);
      if (!existing) {
        await idbPut("annotations", {
          id: an.id,
          userId: localUserId,
          documentId: an.bookId,
          chunkIndex: an.chunkIndex,
          start: an.startOffset,
          end: an.endOffset,
          text: an.text,
          note: an.note,
          color: an.color as AnnotationColor,
          createdAt: an.createdAt,
        });
      }
    }

    for (const st of sqlBoot.stories) {
      const existing = await idbGet<StoryRow>("stories", st.id);
      if (!existing) {
        await idbPut("stories", {
          id: st.id,
          userId: localUserId,
          sourceDocumentId: st.sourceDocumentId,
          title: st.title,
          mode: st.mode as AnkaaMode,
          body: st.body,
          status: st.status as StoryRow["status"],
          progress: st.progress,
          step: st.step,
          error: st.error,
          createdAt: st.createdAt,
        });
      }
    }
  }

  // 4. Pull from Cloud Firestore (works both alongside Cloud SQL and standalone)
  const fsRemoteVersions = new Map<string, BookVersionStamp>();
  try {
    const booksPath = `users/${user.uid}/books`;
    const booksSnap = await getDocs(collection(db, "users", user.uid, "books"));
    usedFirestore = true;

    for (const snap of booksSnap.docs) {
      const d = snap.data();
      const id = String(d.id ?? snap.id);
      const remoteUpdated = Number(d.clientUpdatedAt ?? 0);
      const remoteLastReadAt =
        typeof d.lastReadAt === "number" ? d.lastReadAt : null;
      const remoteStamp: BookVersionStamp = {
        updatedAt: remoteUpdated,
        lastReadAt: remoteLastReadAt,
      };
      fsRemoteVersions.set(id, remoteStamp);
      const local = localDocMap.get(id);
      const decision = compareRemoteBook(local, remoteStamp);
      if (decision === "replace") {
        const chSnap = await getDocs(
          collection(db, "users", user.uid, "books", id, "chapters"),
        );
        const chapters: Chapter[] = chSnap.docs
          .map((cd) => {
            const c = cd.data();
            let chunks = [];
            try {
              chunks = JSON.parse(String(c.chunksJson ?? "[]"));
            } catch {
              chunks = [];
            }
            return {
              idx: Number(c.chapterIndex ?? 0),
              chapter: {
                id: String(c.chapterId ?? cd.id),
                title: String(c.title ?? ""),
                startChunk: Number(c.startChunk ?? 0),
                chunks,
              },
            };
          })
          .sort((a, b) => a.idx - b.idx)
          .map((x) => x.chapter);

        const mergedDoc: DocumentRow = {
          id,
          userId: localUserId,
          title: String(d.title ?? "Untitled"),
          author: String(d.author ?? "Unknown"),
          sourceType: String(d.sourceType ?? "txt") as SourceType,
          mimeType: String(d.mimeType ?? "application/octet-stream"),
          byteSize: Number(d.byteSize ?? 0),
          status: String(d.status ?? "ready") as DocumentStatus,
          error: null,
          warnings: [],
          summary: typeof d.summary === "string" ? d.summary : null,
          language: String(d.language ?? "en"),
          coverGradient: sanitizeCoverGradient(d.coverGradient),
          coverImage: isSafeCoverImageValue(d.coverPreset)
            ? d.coverPreset
            : local?.coverImage ?? null,
          chapterCount: Number(d.chapterCount ?? chapters.length),
          wordCount: Number(d.wordCount ?? 0),
          charCount: Number(d.charCount ?? 0),
          createdAt: Number(d.clientCreatedAt ?? Date.now()),
          updatedAt: remoteUpdated || Date.now(),
          lastReadAt: remoteLastReadAt,
          readingProgress: Number(d.readingProgress ?? 0),
          lastChunkIndex: Number(d.lastChunkIndex ?? 0),
          favorite: Boolean(d.favorite),
          tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
          collection: typeof d.collection === "string" ? d.collection : null,
        };
        await idbPut("documents", mergedDoc);
        localDocMap.set(id, mergedDoc);
        if (chapters.length > 0) {
          const contentRow: DocContentRow = {
            id,
            userId: localUserId,
            chapters,
          };
          await idbPut("docContent", contentRow);
          localContentMap.set(id, contentRow);
        }
        downloadedBooks++;
      } else if (decision === "progress-only" && local) {
        const mergedDoc: DocumentRow = {
          ...local,
          lastReadAt: remoteLastReadAt,
          readingProgress: Number(d.readingProgress ?? local.readingProgress),
          lastChunkIndex: Number(d.lastChunkIndex ?? local.lastChunkIndex),
        };
        await idbPut("documents", mergedDoc);
        localDocMap.set(id, mergedDoc);
        downloadedBooks++;
      }
    }

    const marksSnap = await getDocs(collection(db, "users", user.uid, "marks"));
    for (const snap of marksSnap.docs) {
      const m = snap.data();
      const id = String(m.id ?? snap.id);
      if (m.kind === "bookmark") {
        const existing = await idbGet<BookmarkRow>("bookmarks", id);
        if (!existing) {
          await idbPut("bookmarks", {
            id,
            userId: localUserId,
            documentId: String(m.bookId ?? ""),
            chunkIndex: Number(m.chunkIndex ?? 0),
            label: String(m.label ?? ""),
            note: String(m.note ?? ""),
            createdAt: Number(m.clientCreatedAt ?? Date.now()),
          });
        }
      } else if (m.kind === "annotation") {
        const existing = await idbGet<AnnotationRow>("annotations", id);
        if (!existing) {
          await idbPut("annotations", {
            id,
            userId: localUserId,
            documentId: String(m.bookId ?? ""),
            chunkIndex: Number(m.chunkIndex ?? 0),
            start: Number(m.startOffset ?? 0),
            end: Number(m.endOffset ?? 0),
            text: String(m.text ?? ""),
            note: String(m.note ?? ""),
            color: String(m.color ?? "gold") as AnnotationColor,
            createdAt: Number(m.clientCreatedAt ?? Date.now()),
          });
        }
      }
    }

    const storiesSnap = await getDocs(
      collection(db, "users", user.uid, "stories"),
    );
    for (const snap of storiesSnap.docs) {
      const s = snap.data();
      const id = String(s.id ?? snap.id);
      const existing = await idbGet<StoryRow>("stories", id);
      if (!existing) {
        await idbPut("stories", {
          id,
          userId: localUserId,
          sourceDocumentId:
            typeof s.sourceDocumentId === "string" ? s.sourceDocumentId : null,
          title: String(s.title ?? "Untitled"),
          mode: String(s.mode ?? "continue") as AnkaaMode,
          body: String(s.body ?? ""),
          status: String(s.status ?? "done") as StoryRow["status"],
          progress: Number(s.progress ?? 100),
          step: String(s.step ?? "Complete"),
          error: null,
          createdAt: Number(s.clientCreatedAt ?? Date.now()),
        });
      }
    }

    void booksPath;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/books`);
    } catch {
      // Logged via handleFirestoreError; continue with Cloud SQL / local state
    }
  }

  // 5. Upload local books missing from or newer than either Cloud SQL or Firestore
  for (const docRow of localDocMap.values()) {
    const content = localContentMap.get(docRow.id);
    const chapters = content?.chapters ?? [];
    const localStamp: BookVersionStamp = {
      updatedAt: docRow.updatedAt,
      lastReadAt: docRow.lastReadAt,
    };
    let uploadedThis = false;

    if (usedCloudSql && shouldUploadBook(localStamp, sqlRemoteVersions.get(docRow.id))) {
      const saved = await callCloudApi(user, "/api/cloud/books", {
        method: "POST",
        body: JSON.stringify({ ...docRow, chapters }),
      });
      if (saved) uploadedThis = true;
    }

    if (usedFirestore && shouldUploadBook(localStamp, fsRemoteVersions.get(docRow.id))) {
      try {
        await upsertFirestoreBook(user, docRow, chapters);
        uploadedThis = true;
      } catch {
        // Error logged by handleFirestoreError
      }
    }

    if (uploadedThis) uploadedBooks++;
  }

  // 6. Push local marks & stories up to cloud
  for (const bm of localBookmarks) {
    if (usedCloudSql) {
      void callCloudApi(user, "/api/cloud/marks", {
        method: "POST",
        body: JSON.stringify({
          kind: "bookmark",
          id: bm.id,
          bookId: bm.documentId,
          chunkIndex: bm.chunkIndex,
          label: bm.label,
          note: bm.note,
          createdAt: bm.createdAt,
        }),
      });
    }
    if (usedFirestore) {
      void upsertFirestoreBookmark(user, bm).catch(() => {});
    }
  }

  for (const an of localAnnotations) {
    if (usedCloudSql) {
      void callCloudApi(user, "/api/cloud/marks", {
        method: "POST",
        body: JSON.stringify({
          kind: "annotation",
          id: an.id,
          bookId: an.documentId,
          chunkIndex: an.chunkIndex,
          startOffset: an.start,
          endOffset: an.end,
          text: an.text,
          note: an.note,
          color: an.color,
          createdAt: an.createdAt,
        }),
      });
    }
    if (usedFirestore) {
      void upsertFirestoreAnnotation(user, an).catch(() => {});
    }
  }

  for (const st of localStories) {
    if (usedCloudSql) {
      void callCloudApi(user, "/api/cloud/stories", {
        method: "POST",
        body: JSON.stringify(st),
      });
    }
    if (usedFirestore) {
      void upsertFirestoreStory(user, st).catch(() => {});
    }
  }

  if (downloadedBooks > 0) {
    bumpCallback?.();
  }

  return {
    uploadedBooks,
    downloadedBooks,
    usedCloudSql,
    usedFirestore,
  };
}

/* ────────────────────────────────────────────────────────────
   Background Mutation Hooks (no-ops when signed out)
   ──────────────────────────────────────────────────────────── */

export function queueCloudBookUpsert(
  docRow: DocumentRow,
  chapters: Chapter[],
): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, "/api/cloud/books", {
    method: "POST",
    body: JSON.stringify({ ...docRow, chapters }),
  });
  void upsertFirestoreBook(user, docRow, chapters).catch(() => {});
}

export function queueCloudBookPatch(
  bookId: string,
  fullRow: DocumentRow,
  patch: Partial<DocumentRow>,
): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, `/api/cloud/books/${encodeURIComponent(bookId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.author !== undefined ? { author: patch.author } : {}),
      ...(patch.summary !== undefined ? { summary: patch.summary } : {}),
      ...(patch.coverGradient !== undefined
        ? { coverGradient: patch.coverGradient }
        : {}),
      ...(patch.coverImage !== undefined
        ? { coverImage: patch.coverImage }
        : {}),
      ...(patch.readingProgress !== undefined
        ? { readingProgress: patch.readingProgress }
        : {}),
      ...(patch.lastChunkIndex !== undefined
        ? { lastChunkIndex: patch.lastChunkIndex }
        : {}),
      ...(patch.favorite !== undefined ? { favorite: patch.favorite } : {}),
      ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
      ...(patch.collection !== undefined
        ? { collection: patch.collection }
        : {}),
      ...(patch.lastReadAt !== undefined
        ? { lastReadAt: patch.lastReadAt }
        : {}),
      updatedAt: fullRow.updatedAt,
    }),
  });
  void upsertFirestoreBook(user, fullRow).catch(() => {});
}

export function queueCloudBookDelete(bookId: string): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, `/api/cloud/books/${encodeURIComponent(bookId)}`, {
    method: "DELETE",
  });
  void deleteFirestoreBook(user, bookId).catch(() => {});
}

export function queueCloudBookmarkUpsert(row: BookmarkRow): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, "/api/cloud/marks", {
    method: "POST",
    body: JSON.stringify({
      kind: "bookmark",
      id: row.id,
      bookId: row.documentId,
      chunkIndex: row.chunkIndex,
      label: row.label,
      note: row.note,
      createdAt: row.createdAt,
    }),
  });
  void upsertFirestoreBookmark(user, row).catch(() => {});
}

export function queueCloudBookmarkDelete(id: string): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, "/api/cloud/marks", {
    method: "DELETE",
    body: JSON.stringify({ kind: "bookmark", id }),
  });
  void deleteFirestoreMark(user, id).catch(() => {});
}

export function queueCloudAnnotationUpsert(row: AnnotationRow): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, "/api/cloud/marks", {
    method: "POST",
    body: JSON.stringify({
      kind: "annotation",
      id: row.id,
      bookId: row.documentId,
      chunkIndex: row.chunkIndex,
      startOffset: row.start,
      endOffset: row.end,
      text: row.text,
      note: row.note,
      color: row.color,
      createdAt: row.createdAt,
    }),
  });
  void upsertFirestoreAnnotation(user, row).catch(() => {});
}

export function queueCloudAnnotationDelete(id: string): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, "/api/cloud/marks", {
    method: "DELETE",
    body: JSON.stringify({ kind: "annotation", id }),
  });
  void deleteFirestoreMark(user, id).catch(() => {});
}

export function queueCloudStoryUpsert(row: StoryRow): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, "/api/cloud/stories", {
    method: "POST",
    body: JSON.stringify(row),
  });
  void upsertFirestoreStory(user, row).catch(() => {});
}

export function queueCloudStoryDelete(id: string): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, "/api/cloud/stories", {
    method: "DELETE",
    body: JSON.stringify({ id }),
  });
  void deleteFirestoreStory(user, id).catch(() => {});
}

export function queueCloudReadingLog(dateIso: string, seconds: number): void {
  if (!isBrowserReady() || !activeUser) return;
  const user = activeUser;
  void callCloudApi(user, "/api/cloud/reading-log", {
    method: "POST",
    body: JSON.stringify({ dateIso, seconds }),
  });
}
