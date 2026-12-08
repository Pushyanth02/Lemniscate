import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "./index";
import {
  annotations,
  bookChapters,
  bookmarks,
  books,
  readingLogs,
  stories,
  type StoredChunk,
} from "./schema";

export interface UpsertBookInput {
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
  coverImage?: string | null;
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
  chapters?: Array<{
    id: string;
    title: string;
    startChunk: number;
    chunks: StoredChunk[];
  }>;
}

export interface PatchBookInput {
  title?: string;
  author?: string;
  summary?: string | null;
  coverGradient?: string;
  coverImage?: string | null;
  readingProgress?: number;
  lastChunkIndex?: number;
  favorite?: boolean;
  tags?: string[];
  collection?: string | null;
  updatedAt?: number;
  lastReadAt?: number | null;
}

const BOOTSTRAP_BOOK_LIMIT = 500;
const BOOTSTRAP_CHAPTER_LIMIT = 5000;
const BOOTSTRAP_MARK_LIMIT = 2000;
const BOOTSTRAP_STORY_LIMIT = 500;
const BOOTSTRAP_LOG_LIMIT = 365;

export async function getUserBootstrap(userUid: string) {
  try {
    const [
      userBooks,
      userChapters,
      userBookmarks,
      userAnnotations,
      userStories,
      userLogs,
    ] = await Promise.all([
      db
        .select()
        .from(books)
        .where(eq(books.userUid, userUid))
        .orderBy(desc(books.updatedAt))
        .limit(BOOTSTRAP_BOOK_LIMIT),
      db
        .select()
        .from(bookChapters)
        .where(eq(bookChapters.userUid, userUid))
        .orderBy(asc(bookChapters.bookId), asc(bookChapters.chapterIndex))
        .limit(BOOTSTRAP_CHAPTER_LIMIT),
      db
        .select()
        .from(bookmarks)
        .where(eq(bookmarks.userUid, userUid))
        .orderBy(asc(bookmarks.chunkIndex))
        .limit(BOOTSTRAP_MARK_LIMIT),
      db
        .select()
        .from(annotations)
        .where(eq(annotations.userUid, userUid))
        .orderBy(desc(annotations.createdAt))
        .limit(BOOTSTRAP_MARK_LIMIT),
      db
        .select()
        .from(stories)
        .where(eq(stories.userUid, userUid))
        .orderBy(desc(stories.createdAt))
        .limit(BOOTSTRAP_STORY_LIMIT),
      db
        .select()
        .from(readingLogs)
        .where(eq(readingLogs.userUid, userUid))
        .orderBy(desc(readingLogs.dateIso))
        .limit(BOOTSTRAP_LOG_LIMIT),
    ]);

    const chaptersByBook = new Map<
      string,
      Array<{
        id: string;
        title: string;
        startChunk: number;
        chunks: StoredChunk[];
      }>
    >();

    for (const ch of userChapters) {
      const list = chaptersByBook.get(ch.bookId) ?? [];
      list.push({
        id: ch.chapterId,
        title: ch.title,
        startChunk: ch.startChunk,
        chunks: ch.chunksJson ?? [],
      });
      chaptersByBook.set(ch.bookId, list);
    }

    return {
      books: userBooks.map((b) => ({
        ...b,
        chapters: chaptersByBook.get(b.id) ?? [],
      })),
      bookmarks: userBookmarks,
      annotations: userAnnotations,
      stories: userStories,
      readingLogs: userLogs,
    };
  } catch (err) {
    console.error("Cloud SQL bootstrap query failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function listUserBooks(userUid: string) {
  try {
    return await db
      .select()
      .from(books)
      .where(eq(books.userUid, userUid))
      .orderBy(desc(books.updatedAt))
      .limit(BOOTSTRAP_BOOK_LIMIT);
  } catch (err) {
    console.error("Cloud SQL list books failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function getUserBookWithChapters(userUid: string, bookId: string) {
  try {
    const [book] = await db
      .select()
      .from(books)
      .where(and(eq(books.id, bookId), eq(books.userUid, userUid)));

    if (!book) return null;

    const chapters = await db
      .select()
      .from(bookChapters)
      .where(
        and(eq(bookChapters.bookId, bookId), eq(bookChapters.userUid, userUid)),
      )
      .orderBy(asc(bookChapters.chapterIndex));

    return {
      ...book,
      chapters: chapters.map((ch) => ({
        id: ch.chapterId,
        title: ch.title,
        startChunk: ch.startChunk,
        chunks: ch.chunksJson ?? [],
      })),
    };
  } catch (err) {
    console.error("Cloud SQL get book failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function upsertUserBook(userUid: string, input: UpsertBookInput) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ userUid: books.userUid })
        .from(books)
        .where(eq(books.id, input.id));

      if (existing && existing.userUid !== userUid) {
        throw new Error("FORBIDDEN_BOOK_ACCESS");
      }

      const [saved] = await tx
        .insert(books)
        .values({
          id: input.id,
          userUid,
          title: input.title,
          author: input.author,
          sourceType: input.sourceType,
          mimeType: input.mimeType,
          byteSize: input.byteSize,
          status: input.status,
          error: input.error,
          warnings: input.warnings,
          summary: input.summary,
          language: input.language,
          coverGradient: input.coverGradient,
          coverImage: input.coverImage ?? null,
          chapterCount: input.chapterCount,
          wordCount: input.wordCount,
          charCount: input.charCount,
          readingProgress: input.readingProgress,
          lastChunkIndex: input.lastChunkIndex,
          favorite: input.favorite,
          tags: input.tags,
          collection: input.collection,
          createdAt: input.createdAt,
          updatedAt: input.updatedAt,
          lastReadAt: input.lastReadAt,
        })
        .onConflictDoUpdate({
          target: books.id,
          set: {
            title: input.title,
            author: input.author,
            sourceType: input.sourceType,
            mimeType: input.mimeType,
            byteSize: input.byteSize,
            status: input.status,
            error: input.error,
            warnings: input.warnings,
            summary: input.summary,
            language: input.language,
            coverGradient: input.coverGradient,
            coverImage: input.coverImage ?? null,
            chapterCount: input.chapterCount,
            wordCount: input.wordCount,
            charCount: input.charCount,
            readingProgress: input.readingProgress,
            lastChunkIndex: input.lastChunkIndex,
            favorite: input.favorite,
            tags: input.tags,
            collection: input.collection,
            updatedAt: input.updatedAt,
            lastReadAt: input.lastReadAt,
          },
        })
        .returning();

      if (input.chapters) {
        await tx
          .delete(bookChapters)
          .where(
            and(
              eq(bookChapters.bookId, input.id),
              eq(bookChapters.userUid, userUid),
            ),
          );

        if (input.chapters.length > 0) {
          await tx.insert(bookChapters).values(
            input.chapters.map((ch, idx) => ({
              id: `${input.id}:${idx}`,
              bookId: input.id,
              userUid,
              chapterIndex: idx,
              chapterId: ch.id,
              title: ch.title,
              startChunk: ch.startChunk,
              chunksJson: ch.chunks,
            })),
          );
        }
      }

      return saved;
    });
  } catch (err) {
    if (err instanceof Error && err.message === "FORBIDDEN_BOOK_ACCESS") {
      throw err;
    }
    console.error("Cloud SQL upsert book failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function patchUserBook(
  userUid: string,
  bookId: string,
  patch: PatchBookInput,
) {
  try {
    const [updated] = await db
      .update(books)
      .set({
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
        ...(patch.updatedAt !== undefined
          ? { updatedAt: patch.updatedAt }
          : {}),
        ...(patch.lastReadAt !== undefined
          ? { lastReadAt: patch.lastReadAt }
          : {}),
      })
      .where(and(eq(books.id, bookId), eq(books.userUid, userUid)))
      .returning();

    return updated ?? null;
  } catch (err) {
    console.error("Cloud SQL patch book failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function deleteUserBook(userUid: string, bookId: string) {
  try {
    const deleted = await db
      .delete(books)
      .where(and(eq(books.id, bookId), eq(books.userUid, userUid)))
      .returning({ id: books.id });
    return deleted.length > 0;
  } catch (err) {
    console.error("Cloud SQL delete book failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function upsertUserBookmark(
  userUid: string,
  input: {
    id: string;
    bookId: string;
    chunkIndex: number;
    label: string;
    note: string;
    createdAt: number;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const [book] = await tx
        .select({ id: books.id })
        .from(books)
        .where(and(eq(books.id, input.bookId), eq(books.userUid, userUid)));
      if (!book) return null;

      const [existing] = await tx
        .select({ userUid: bookmarks.userUid })
        .from(bookmarks)
        .where(eq(bookmarks.id, input.id));
      if (existing && existing.userUid !== userUid) {
        throw new Error("FORBIDDEN_MARK_ACCESS");
      }

      const [saved] = await tx
        .insert(bookmarks)
        .values({ ...input, userUid })
        .onConflictDoUpdate({
          target: bookmarks.id,
          set: {
            chunkIndex: input.chunkIndex,
            label: input.label,
            note: input.note,
          },
        })
        .returning();
      return saved;
    });
  } catch (err) {
    if (err instanceof Error && err.message === "FORBIDDEN_MARK_ACCESS") {
      throw err;
    }
    console.error("Cloud SQL upsert bookmark failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function deleteUserBookmark(userUid: string, id: string) {
  try {
    await db
      .delete(bookmarks)
      .where(and(eq(bookmarks.id, id), eq(bookmarks.userUid, userUid)));
  } catch (err) {
    console.error("Cloud SQL delete bookmark failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function upsertUserAnnotation(
  userUid: string,
  input: {
    id: string;
    bookId: string;
    chunkIndex: number;
    startOffset: number;
    endOffset: number;
    text: string;
    note: string;
    color: string;
    createdAt: number;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const [book] = await tx
        .select({ id: books.id })
        .from(books)
        .where(and(eq(books.id, input.bookId), eq(books.userUid, userUid)));
      if (!book) return null;

      const [existing] = await tx
        .select({ userUid: annotations.userUid })
        .from(annotations)
        .where(eq(annotations.id, input.id));
      if (existing && existing.userUid !== userUid) {
        throw new Error("FORBIDDEN_MARK_ACCESS");
      }

      const [saved] = await tx
        .insert(annotations)
        .values({ ...input, userUid })
        .onConflictDoUpdate({
          target: annotations.id,
          set: {
            chunkIndex: input.chunkIndex,
            startOffset: input.startOffset,
            endOffset: input.endOffset,
            text: input.text,
            note: input.note,
            color: input.color,
          },
        })
        .returning();
      return saved;
    });
  } catch (err) {
    if (err instanceof Error && err.message === "FORBIDDEN_MARK_ACCESS") {
      throw err;
    }
    console.error("Cloud SQL upsert annotation failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function deleteUserAnnotation(userUid: string, id: string) {
  try {
    await db
      .delete(annotations)
      .where(and(eq(annotations.id, id), eq(annotations.userUid, userUid)));
  } catch (err) {
    console.error("Cloud SQL delete annotation failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function upsertUserStory(
  userUid: string,
  input: {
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
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ userUid: stories.userUid })
        .from(stories)
        .where(eq(stories.id, input.id));

      if (existing && existing.userUid !== userUid) {
        throw new Error("FORBIDDEN_STORY_ACCESS");
      }

      const [saved] = await tx
        .insert(stories)
        .values({ ...input, userUid })
        .onConflictDoUpdate({
          target: stories.id,
          set: {
            sourceDocumentId: input.sourceDocumentId,
            title: input.title,
            mode: input.mode,
            body: input.body,
            status: input.status,
            progress: input.progress,
            step: input.step,
            error: input.error,
          },
        })
        .returning();
      return saved;
    });
  } catch (err) {
    if (err instanceof Error && err.message === "FORBIDDEN_STORY_ACCESS") {
      throw err;
    }
    console.error("Cloud SQL upsert story failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function deleteUserStory(userUid: string, id: string) {
  try {
    await db
      .delete(stories)
      .where(and(eq(stories.id, id), eq(stories.userUid, userUid)));
  } catch (err) {
    console.error("Cloud SQL delete story failed:", err);
    throw new Error("Database operation failed");
  }
}

export async function upsertReadingLog(
  userUid: string,
  dateIso: string,
  seconds: number,
) {
  try {
    const id = `${userUid}:${dateIso}`;
    const [saved] = await db
      .insert(readingLogs)
      .values({
        id,
        userUid,
        dateIso,
        seconds,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: readingLogs.id,
        set: {
          seconds,
          updatedAt: new Date(),
        },
      })
      .returning();
    return saved;
  } catch (err) {
    console.error("Cloud SQL reading log upsert failed:", err);
    throw new Error("Database operation failed");
  }
}
