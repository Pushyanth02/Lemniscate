/**
 * Security & privacy regression tests from the comprehensive audit:
 *  - Complete storage erasure (including dynamic Luma chat transcripts, desk state, UI flags)
 *  - Per-document and per-profile chat transcript cleanup
 *  - Backup prototype-pollution sanitization and top-level array rejection
 *  - Partial-backup docContent schema validation when documents[] is omitted
 */
import { beforeEach, describe, expect, test } from "bun:test";
import {
  clearAppStorageKeys,
  createAndSwitchProfile,
  getUserId,
} from "../src/lib/db";
import {
  clearCurrentProfileData,
  deleteDocument,
  deleteProfileData,
  eraseAllDeviceData,
  importParsed,
} from "../src/lib/data";
import { parseBackup } from "../src/lib/backup";
import { freshDb, installLocalStorage } from "./helpers";
import type { ParsedDoc } from "../src/lib/types";

installLocalStorage();

const parsed = (title: string): ParsedDoc => ({
  title,
  author: "Audit Author",
  language: "en",
  sourceType: "txt",
  chapters: [
    {
      id: "c0",
      title: "One",
      startChunk: 0,
      chunks: [{ id: "k0", kind: "p", text: `${title} body text.` }],
    },
  ],
  wordCount: 3,
  charCount: 20,
  quality: { score: 90, notes: [] },
  warnings: [],
});

const fileish = { type: "text/plain", size: 64 } as never;

async function importOne(title: string): Promise<string> {
  const row = await importParsed(fileish, parsed(title));
  return row.id;
}

beforeEach(() => {
  freshDb();
});

describe("privacy erasure & per-document chat cleanup", () => {
  test("clearAppStorageKeys sweeps every lemniscate:* key while preserving unrelated keys", () => {
    getUserId();
    localStorage.setItem("lemniscate:prefs", JSON.stringify({ accent: "ouro" }));
    localStorage.setItem("lemniscate:whisper-dismissed", "1");
    localStorage.setItem("lemniscate:desk:v1", JSON.stringify({ open: true }));
    localStorage.setItem(
      "lemniscate:luma:doc-secret-1",
      JSON.stringify([{ role: "user", text: "Private question" }]),
    );
    localStorage.setItem(
      "lemniscate:luma:doc-secret-2",
      JSON.stringify([{ role: "assistant", text: "Private answer" }]),
    );
    localStorage.setItem("unrelated-app:flag", "keep-me");

    clearAppStorageKeys();

    expect(localStorage.getItem("lemniscate:prefs")).toBeNull();
    expect(localStorage.getItem("lemniscate:whisper-dismissed")).toBeNull();
    expect(localStorage.getItem("lemniscate:desk:v1")).toBeNull();
    expect(localStorage.getItem("lemniscate:luma:doc-secret-1")).toBeNull();
    expect(localStorage.getItem("lemniscate:luma:doc-secret-2")).toBeNull();
    expect(localStorage.getItem("unrelated-app:flag")).toBe("keep-me");
  });

  test("eraseAllDeviceData removes all dynamic Luma transcripts and desk state", async () => {
    const docId = await importOne("Confidential Notes");
    localStorage.setItem(
      `lemniscate:luma:${docId}`,
      JSON.stringify([{ role: "user", text: "Sensitive passage" }]),
    );
    localStorage.setItem("lemniscate:desk:v1", JSON.stringify({ width: 420 }));
    localStorage.setItem("lemniscate:whisper-dismissed", "1");

    await eraseAllDeviceData();

    expect(localStorage.getItem(`lemniscate:luma:${docId}`)).toBeNull();
    expect(localStorage.getItem("lemniscate:desk:v1")).toBeNull();
    expect(localStorage.getItem("lemniscate:whisper-dismissed")).toBeNull();
  });

  test("deleteDocument removes only that document's Luma chat transcript", async () => {
    const docA = await importOne("Book A");
    const docB = await importOne("Book B");
    localStorage.setItem(`lemniscate:luma:${docA}`, JSON.stringify(["chat A"]));
    localStorage.setItem(`lemniscate:luma:${docB}`, JSON.stringify(["chat B"]));

    await deleteDocument(docA);

    expect(localStorage.getItem(`lemniscate:luma:${docA}`)).toBeNull();
    expect(localStorage.getItem(`lemniscate:luma:${docB}`)).toBe(
      JSON.stringify(["chat B"]),
    );
  });

  test("clearCurrentProfileData removes only the active profile's Luma chat transcripts", async () => {
    const docA = await importOne("Profile A Book");
    localStorage.setItem(`lemniscate:luma:${docA}`, JSON.stringify(["chat A"]));

    createAndSwitchProfile();
    const docB = await importOne("Profile B Book");
    localStorage.setItem(`lemniscate:luma:${docB}`, JSON.stringify(["chat B"]));

    await clearCurrentProfileData();

    expect(localStorage.getItem(`lemniscate:luma:${docB}`)).toBeNull();
    expect(localStorage.getItem(`lemniscate:luma:${docA}`)).toBe(
      JSON.stringify(["chat A"]),
    );
  });

  test("deleteProfileData removes the deleted profile's Luma chat transcripts", async () => {
    const profileA = getUserId();
    const docA = await importOne("Profile A Book");
    localStorage.setItem(`lemniscate:luma:${docA}`, JSON.stringify(["chat A"]));

    createAndSwitchProfile();
    const docB = await importOne("Profile B Book");
    localStorage.setItem(`lemniscate:luma:${docB}`, JSON.stringify(["chat B"]));

    await deleteProfileData(profileA);

    expect(localStorage.getItem(`lemniscate:luma:${docA}`)).toBeNull();
    expect(localStorage.getItem(`lemniscate:luma:${docB}`)).toBe(
      JSON.stringify(["chat B"]),
    );
  });
});

describe("backup validation & prototype-pollution hardening", () => {
  test("parseBackup strips __proto__, constructor, and prototype keys without polluting Object.prototype", () => {
    const raw =
      '{"app":"lemniscate","version":3,"data":{"bookmarks":[{"id":"b1","userId":"u1","documentId":"d1","__proto__":{"polluted":true},"constructor":{"prototype":{"evil":1}},"nested":{"prototype":{"x":1},"note":"safe"}}]}}';
    const res = parseBackup(raw);
    expect(res.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).evil).toBeUndefined();
    if (!res.ok) return;
    const rows = res.rows.get("bookmarks") ?? [];
    expect(rows.length).toBe(1);
    const row = rows[0]!;
    expect(Object.prototype.hasOwnProperty.call(row, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(row, "constructor")).toBe(false);
    const nested = row.nested as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(nested, "prototype")).toBe(false);
    expect(nested.note).toBe("safe");
  });

  test("parseBackup rejects top-level JSON arrays", () => {
    const res = parseBackup("[]");
    expect(res.ok).toBe(false);
  });

  test("parseBackup strictly validates docContent even when documents[] is omitted", () => {
    const malformedPartial = JSON.stringify({
      app: "lemniscate",
      version: 3,
      data: {
        docContent: [
          {
            id: "d1",
            userId: "u1",
            chapters: [], // violates min(1) chapter requirement
          },
        ],
      },
    });
    const res = parseBackup(malformedPartial);
    expect(res.ok).toBe(false);

    const malformedChunk = JSON.stringify({
      app: "lemniscate",
      version: 3,
      data: {
        docContent: [
          {
            id: "d2",
            userId: "u1",
            chapters: [
              {
                id: "c0",
                title: "Bad",
                startChunk: 0,
                chunks: [{ id: "k0", kind: "script", text: "nope" }],
              },
            ],
          },
        ],
      },
    });
    const res2 = parseBackup(malformedChunk);
    expect(res2.ok).toBe(false);
  });
});
