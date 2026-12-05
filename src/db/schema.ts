import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export interface StoredChunk {
  id: string;
  kind: "p" | "h";
  text: string;
}

export const users = pgTable("users", {
  uid: text("uid").primaryKey(),
  email: text("email").notNull(),
  displayName: text("display_name"),
  photoUrl: text("photo_url"),
  prefsJson: jsonb("prefs_json").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const books = pgTable(
  "books",
  {
    id: text("id").primaryKey(),
    userUid: text("user_uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    title: text("title").notNull(),
    author: text("author").notNull().default("Unknown"),
    sourceType: text("source_type").notNull().default("txt"),
    mimeType: text("mime_type").notNull().default("application/octet-stream"),
    byteSize: integer("byte_size").notNull().default(0),
    status: text("status").notNull().default("ready"),
    error: text("error"),
    warnings: jsonb("warnings").$type<string[]>().notNull().default([]),
    summary: text("summary"),
    language: text("language").notNull().default("en"),
    coverGradient: text("cover_gradient").notNull().default(""),
    coverImage: text("cover_image"),
    chapterCount: integer("chapter_count").notNull().default(0),
    wordCount: integer("word_count").notNull().default(0),
    charCount: integer("char_count").notNull().default(0),
    readingProgress: doublePrecision("reading_progress").notNull().default(0),
    lastChunkIndex: integer("last_chunk_index").notNull().default(0),
    favorite: boolean("favorite").notNull().default(false),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    collection: text("collection"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    lastReadAt: bigint("last_read_at", { mode: "number" }),
  },
  (table) => [
    index("books_user_uid_idx").on(table.userUid),
    index("books_user_updated_idx").on(table.userUid, table.updatedAt),
  ],
);

export const bookChapters = pgTable(
  "book_chapters",
  {
    id: text("id").primaryKey(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    userUid: text("user_uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    chapterIndex: integer("chapter_index").notNull(),
    chapterId: text("chapter_id").notNull(),
    title: text("title").notNull(),
    startChunk: integer("start_chunk").notNull().default(0),
    chunksJson: jsonb("chunks_json").$type<StoredChunk[]>().notNull().default([]),
  },
  (table) => [
    index("book_chapters_book_idx").on(table.bookId, table.chapterIndex),
    index("book_chapters_user_idx").on(table.userUid),
  ],
);

export const bookmarks = pgTable(
  "bookmarks",
  {
    id: text("id").primaryKey(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    userUid: text("user_uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    label: text("label").notNull().default(""),
    note: text("note").notNull().default(""),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("bookmarks_book_idx").on(table.bookId),
    index("bookmarks_user_idx").on(table.userUid),
  ],
);

export const annotations = pgTable(
  "annotations",
  {
    id: text("id").primaryKey(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    userUid: text("user_uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    startOffset: integer("start_offset").notNull().default(0),
    endOffset: integer("end_offset").notNull().default(0),
    text: text("text").notNull(),
    note: text("note").notNull().default(""),
    color: text("color").notNull().default("gold"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("annotations_book_idx").on(table.bookId),
    index("annotations_user_idx").on(table.userUid),
  ],
);

export const stories = pgTable(
  "stories",
  {
    id: text("id").primaryKey(),
    userUid: text("user_uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    sourceDocumentId: text("source_document_id"),
    title: text("title").notNull(),
    mode: text("mode").notNull().default("continue"),
    body: text("body").notNull().default(""),
    status: text("status").notNull().default("done"),
    progress: integer("progress").notNull().default(100),
    step: text("step").notNull().default("Complete"),
    error: text("error"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [index("stories_user_idx").on(table.userUid)],
);

export const readingLogs = pgTable(
  "reading_logs",
  {
    id: text("id").primaryKey(),
    userUid: text("user_uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    dateIso: text("date_iso").notNull(),
    seconds: integer("seconds").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("reading_logs_user_idx").on(table.userUid)],
);

export const usersRelations = relations(users, ({ many }) => ({
  books: many(books),
  bookmarks: many(bookmarks),
  annotations: many(annotations),
  stories: many(stories),
  readingLogs: many(readingLogs),
}));

export const booksRelations = relations(books, ({ one, many }) => ({
  user: one(users, {
    fields: [books.userUid],
    references: [users.uid],
  }),
  chapters: many(bookChapters),
  bookmarks: many(bookmarks),
  annotations: many(annotations),
}));

export const bookChaptersRelations = relations(bookChapters, ({ one }) => ({
  book: one(books, {
    fields: [bookChapters.bookId],
    references: [books.id],
  }),
  user: one(users, {
    fields: [bookChapters.userUid],
    references: [users.uid],
  }),
}));

export const bookmarksRelations = relations(bookmarks, ({ one }) => ({
  book: one(books, {
    fields: [bookmarks.bookId],
    references: [books.id],
  }),
  user: one(users, {
    fields: [bookmarks.userUid],
    references: [users.uid],
  }),
}));

export const annotationsRelations = relations(annotations, ({ one }) => ({
  book: one(books, {
    fields: [annotations.bookId],
    references: [books.id],
  }),
  user: one(users, {
    fields: [annotations.userUid],
    references: [users.uid],
  }),
}));

export const storiesRelations = relations(stories, ({ one }) => ({
  user: one(users, {
    fields: [stories.userUid],
    references: [users.uid],
  }),
}));

export const readingLogsRelations = relations(readingLogs, ({ one }) => ({
  user: one(users, {
    fields: [readingLogs.userUid],
    references: [users.uid],
  }),
}));
