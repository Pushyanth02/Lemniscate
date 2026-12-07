import { z } from "zod";
import { isSafeCoverGradient } from "./utils";

export const safeIdSchema = z
  .string()
  .min(1)
  .max(128)
  .refine(
    (v) => v !== "." && v !== ".." && !/[\\/]/.test(v),
    "Invalid identifier",
  );

const PRESET_COVER_RE = /^preset:[a-z0-9-]+$/i;
const DATA_IMAGE_RE =
  /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export const coverImageSchema = z
  .string()
  .max(400_000)
  .refine(
    (v) => PRESET_COVER_RE.test(v) || DATA_IMAGE_RE.test(v),
    "Cover image must be a preset identifier or base64 raster image",
  );

export const coverGradientSchema = z
  .string()
  .max(320)
  .refine(
    (v) => isSafeCoverGradient(v),
    "Cover gradient must be a safe CSS gradient or hex color",
  );

export const sourceTypeSchema = z.enum([
  "pdf",
  "epub",
  "docx",
  "pptx",
  "markdown",
  "txt",
  "html",
]);

export const documentStatusSchema = z.enum(["processing", "ready", "error"]);

export const annotationColorSchema = z.enum(["gold", "ouro", "ankaa", "ok"]);

export const storyModeSchema = z.enum([
  "continue",
  "alternate",
  "chapter",
  "lore",
  "children",
  "whatif",
]);

export const storyStatusSchema = z.enum(["queued", "running", "done", "failed"]);

export const chunkSchema = z.object({
  id: z.string().min(1).max(128),
  kind: z.enum(["p", "h"]),
  text: z.string().max(100_000),
});

export const chapterSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string().max(400),
  startChunk: z.number().int().min(0).max(1_000_000),
  chunks: z.array(chunkSchema).max(20_000),
});

export const upsertBookSchema = z.object({
  id: safeIdSchema,
  title: z.string().min(1).max(400),
  author: z.string().max(240).default("Unknown"),
  sourceType: sourceTypeSchema.default("txt"),
  mimeType: z.string().max(160).default("application/octet-stream"),
  byteSize: z.number().int().min(0).max(500_000_000).default(0),
  status: documentStatusSchema.default("ready"),
  error: z.string().max(2000).nullable().default(null),
  warnings: z.array(z.string().max(500)).max(64).default([]),
  summary: z.string().max(30_000).nullable().default(null),
  language: z.string().max(24).default("en"),
  coverGradient: coverGradientSchema.default(""),
  coverImage: coverImageSchema.nullable().optional(),
  chapterCount: z.number().int().min(0).max(5_000).default(0),
  wordCount: z.number().int().min(0).max(50_000_000).default(0),
  charCount: z.number().int().min(0).max(300_000_000).default(0),
  readingProgress: z.number().min(0).max(100).default(0),
  lastChunkIndex: z.number().int().min(0).max(1_000_000).default(0),
  favorite: z.boolean().default(false),
  tags: z.array(z.string().max(64)).max(32).default([]),
  collection: z.string().max(120).nullable().default(null),
  createdAt: z.number().int().min(0),
  updatedAt: z.number().int().min(0),
  lastReadAt: z.number().int().min(0).nullable().default(null),
  chapters: z.array(chapterSchema).max(2_000).optional(),
});

export const patchBookSchema = z.object({
  title: z.string().min(1).max(400).optional(),
  author: z.string().max(240).optional(),
  summary: z.string().max(30_000).nullable().optional(),
  coverGradient: coverGradientSchema.optional(),
  coverImage: coverImageSchema.nullable().optional(),
  readingProgress: z.number().min(0).max(100).optional(),
  lastChunkIndex: z.number().int().min(0).max(1_000_000).optional(),
  favorite: z.boolean().optional(),
  tags: z.array(z.string().max(64)).max(32).optional(),
  collection: z.string().max(120).nullable().optional(),
  updatedAt: z.number().int().min(0).optional(),
  lastReadAt: z.number().int().min(0).nullable().optional(),
});

export const upsertMarkSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("bookmark"),
    id: safeIdSchema,
    bookId: safeIdSchema,
    chunkIndex: z.number().int().min(0).max(1_000_000),
    label: z.string().max(300).default(""),
    note: z.string().max(12_000).default(""),
    createdAt: z.number().int().min(0),
  }),
  z.object({
    kind: z.literal("annotation"),
    id: safeIdSchema,
    bookId: safeIdSchema,
    chunkIndex: z.number().int().min(0).max(1_000_000),
    startOffset: z.number().int().min(0).max(1_000_000).default(0),
    endOffset: z.number().int().min(0).max(1_000_000).default(0),
    text: z.string().min(1).max(12_000),
    note: z.string().max(12_000).default(""),
    color: annotationColorSchema.default("gold"),
    createdAt: z.number().int().min(0),
  }),
]);

export const deleteMarkSchema = z.object({
  kind: z.enum(["bookmark", "annotation"]),
  id: safeIdSchema,
});

export const upsertStorySchema = z.object({
  id: safeIdSchema,
  sourceDocumentId: safeIdSchema.nullable().default(null),
  title: z.string().min(1).max(300),
  mode: storyModeSchema.default("continue"),
  body: z.string().max(500_000).default(""),
  status: storyStatusSchema.default("done"),
  progress: z.number().int().min(0).max(100).default(100),
  step: z.string().max(200).default("Complete"),
  error: z.string().max(2000).nullable().default(null),
  createdAt: z.number().int().min(0),
});

export const deleteStorySchema = z.object({
  id: safeIdSchema,
});

export const readingLogSchema = z.object({
  dateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  seconds: z.number().int().min(0).max(86_400),
});
