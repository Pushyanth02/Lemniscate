import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const rules = readFileSync(resolve(ROOT, "firestore.rules"), "utf8");
const blueprint = JSON.parse(
  readFileSync(resolve(ROOT, "firebase-blueprint.json"), "utf8"),
) as {
  entities: Record<
    string,
    { title: string; type: string; properties: Record<string, unknown>; required: string[] }
  >;
  firestore: Record<string, { schema: string; description: string }>;
};

describe("Firebase Blueprint & Firestore Security Rules (Eight Pillars)", () => {
  test("blueprint defines every cloud collection with valid entity schemas", () => {
    const paths = Object.keys(blueprint.firestore);
    expect(paths).toContain("/users/{userId}");
    expect(paths).toContain("/users/{userId}/books/{bookId}");
    expect(paths).toContain("/users/{userId}/books/{bookId}/chapters/{chapterId}");
    expect(paths).toContain("/users/{userId}/marks/{markId}");
    expect(paths).toContain("/users/{userId}/stories/{storyId}");
    expect(paths).toContain("/users/{userId}/settings/{settingId}");

    for (const [path, entry] of Object.entries(blueprint.firestore)) {
      const entity = blueprint.entities[entry.schema];
      expect(entity, `Schema ${entry.schema} for ${path} must exist`).toBeDefined();
      expect(entity?.type).toBe("object");
      expect(Array.isArray(entity?.required)).toBe(true);
    }
  });

  test("rules enforce rules_version 2 and default catch-all deny", () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
    expect(rules).not.toMatch(/allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+true\b/);
  });

  test("rules enforce verified-email authentication and owner isolation", () => {
    expect(rules).toContain("request.auth != null && request.auth.token.email_verified == true");
    expect(rules).toContain("request.auth.uid == userId");
    // Root user listing is explicitly denied to prevent PII enumeration
    expect(rules).toMatch(/match \/users\/\{userId\}[\s\S]*allow list: if false;/);
  });

  test("rules enforce ID sanity checks against traversal and empty ids", () => {
    expect(rules).toContain("function isValidId(id)");
    expect(rules).toContain("id != '.'");
    expect(rules).toContain("id != '..'");
    expect(rules).toContain(String.raw`!id.matches('.*[/\\\\].*')`);
  });

  test("rules enforce strict field whitelists, immutability, and server timestamps", () => {
    expect(rules).toContain("data.keys().hasAll(");
    expect(rules).toContain("data.keys().hasOnly(");
    expect(rules).toContain("data.diff(existing).affectedKeys().hasOnly(");
    expect(rules).toContain("data.createdAt == request.time");
    expect(rules).toContain("data.updatedAt == request.time");
    expect(rules).toContain("data.ownerId == existing.ownerId");
    expect(rules).toContain("data.createdAt == existing.createdAt");
  });

  test("rules bound all strings, lists (including element types/lengths), and numeric ranges", () => {
    expect(rules).toContain("isStringWithin(data.title, 1, 400)");
    expect(rules).toContain("isStringWithin(data.chunksJson, 2, 600000)");
    expect(rules).toContain("function isValidStringList(val, maxItems, maxItemLen)");
    expect(rules).toContain("isValidStringList(data.tags, 32, 64)");
    expect(rules).toContain("isValidStringList(data.collections, 64, 64)");
    expect(rules).toContain("data.readingProgress >= 0");
    expect(rules).toContain("data.readingProgress <= 100");
  });

  test("no base64 coverImage field is permitted inside Firestore CloudBook", () => {
    expect(blueprint.entities.CloudBook?.properties).not.toHaveProperty("coverImage");
    expect(rules).not.toContain("'coverImage'");
  });
});
