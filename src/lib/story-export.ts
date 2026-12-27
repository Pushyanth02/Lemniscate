/**
 * Clean, offline-safe Markdown and printable HTML exporters for Writing Desk drafts.
 * Escapes all dynamic content in HTML output so saved files are safe to open anywhere.
 */

import type { StoryRow } from "./types";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function storySlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "lemniscate-draft"
  );
}

export function formatStoryMarkdown(
  story: Pick<StoryRow, "title" | "mode" | "body" | "createdAt">,
): string {
  const dateStr = new Date(story.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const header = [
    `# ${story.title.trim() || "Untitled draft"}`,
    "",
    `_${dateStr} · ${story.mode}_`,
    "",
    "---",
    "",
  ].join("\n");
  return `${header}${story.body.trim()}\n`;
}

export function formatStoryHtml(
  story: Pick<StoryRow, "title" | "mode" | "body" | "createdAt">,
): string {
  const safeTitle = escapeHtml(story.title.trim() || "Untitled draft");
  const safeMode = escapeHtml(story.mode);
  const dateStr = escapeHtml(
    new Date(story.createdAt).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }),
  );

  const blocks = story.body
    .trim()
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith("## ")) {
        return `<h2>${escapeHtml(block.slice(3).trim())}</h2>`;
      }
      if (block.startsWith("# ")) {
        return `<h2>${escapeHtml(block.slice(2).trim())}</h2>`;
      }
      if (block === "---" || block === "***") {
        return `<hr />`;
      }
      const lines = block.split("\n").map((l) => escapeHtml(l));
      return `<p>${lines.join("<br />")}</p>`;
    })
    .join("\n      ");

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <style>
      :root { color-scheme: light; }
      body {
        margin: 0;
        padding: 48px 24px 80px;
        background: linear-gradient(180deg, #fcf9f2 0%, #f4ede0 100%);
        color: #241911;
        font-family: Georgia, "EB Garamond", serif;
        line-height: 1.75;
      }
      article {
        max-width: 65ch;
        margin: 0 auto;
        background: #fdfaf3;
        border: 1px solid #dfd0b4;
        border-radius: 12px;
        padding: 48px 44px;
        box-shadow: 0 18px 46px -22px rgba(56, 38, 20, 0.22);
      }
      h1 {
        margin: 0 0 8px;
        font-size: 2.1rem;
        line-height: 1.2;
        font-weight: 600;
      }
      .meta {
        margin: 0 0 28px;
        font-family: system-ui, sans-serif;
        font-size: 0.78rem;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #755f4a;
      }
      h2 {
        margin: 2rem 0 0.75rem;
        font-size: 1.35rem;
        font-weight: 600;
      }
      p { margin: 0 0 1.2em; font-size: 1.06rem; }
      hr {
        border: 0;
        border-top: 1px solid #dfd0b4;
        margin: 2rem auto;
        width: 5rem;
      }
      @media print {
        body { background: #fff; padding: 0; }
        article { border: 0; box-shadow: none; padding: 0; max-width: none; }
      }
    </style>
  </head>
  <body>
    <article>
      <h1>${safeTitle}</h1>
      <p class="meta">${dateStr} · ${safeMode}</p>
      ${blocks}
    </article>
  </body>
</html>
`;
}
