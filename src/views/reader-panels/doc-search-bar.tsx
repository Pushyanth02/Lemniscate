"use client";

import { useEffect, useRef, useState } from "react";
import {
  CaretDown,
  CaretUp,
  ListBullets,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";
import type { BookSearchMatch } from "../../lib/in-book-search";
import { cx } from "../../lib/utils";
import { IconBtn } from "../../components/ui";

function HighlightedSnippet({
  snippet,
  needle,
}: {
  snippet: string;
  needle: string;
}) {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return <>{snippet}</>;
  const parts = snippet.split(new RegExp(`(${escaped})`, "ig"));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === needle.toLowerCase() ? (
          <mark
            key={i}
            className="rounded-[2px] px-0.5"
            style={{
              background: "color-mix(in srgb, var(--acc) 32%, transparent)",
              color: "inherit",
            }}
          >
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

/**
 * Persistent in-book find bar with exact occurrence counter, prev/next
 * match stepping (Enter / Shift+Enter), clear button, and expandable match list.
 */
export function DocSearchBar({
  query,
  onQueryChange,
  matches,
  activeIndex,
  onSelectMatch,
  onStep,
  onClose,
}: {
  query: string;
  onQueryChange: (q: string) => void;
  matches: BookSearchMatch[];
  activeIndex: number;
  onSelectMatch: (match: BookSearchMatch) => void;
  onStep: (delta: 1 | -1) => void;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [listExpanded, setListExpanded] = useState(true);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const trimmed = query.trim();
  const hasQuery = trimmed.length >= 2;
  const countLabel = !hasQuery
    ? ""
    : matches.length === 0
      ? "0 matches"
      : `${Math.max(1, activeIndex + 1)} / ${matches.length}`;

  return (
    <div
      className="border-t border-ink-700 bg-ink-850/98 backdrop-blur-md"
      role="dialog"
      aria-label="Search in document"
    >
      <div className="max-w-4xl mx-auto px-3 sm:px-5 py-2.5">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <MagnifyingGlass className="w-4 h-4 shrink-0 text-gold-500" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "Enter") {
                e.preventDefault();
                onStep(e.shiftKey ? -1 : 1);
              }
            }}
            placeholder="Find in this book… (Enter next · Shift+Enter prev)"
            aria-label="Find in this book"
            className="flex-1 bg-transparent outline-none text-sm text-mist-100 placeholder:text-mist-500 min-w-0 h-8"
          />

          {trimmed.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="p-1.5 rounded-md text-mist-500 hover:text-mist-100 hover:bg-ink-750/70 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {hasQuery && (
            <span
              className="text-[11px] font-mono tabular-nums text-mist-400 shrink-0 px-1.5 whitespace-nowrap"
              aria-live="polite"
            >
              {countLabel}
            </span>
          )}

          <div className="flex items-center gap-0.5 shrink-0">
            <IconBtn
              label="Previous match (Shift+Enter)"
              disabled={matches.length === 0}
              onClick={() => onStep(-1)}
              className="w-8 h-8"
            >
              <CaretUp className="w-3.5 h-3.5" />
            </IconBtn>
            <IconBtn
              label="Next match (Enter)"
              disabled={matches.length === 0}
              onClick={() => onStep(1)}
              className="w-8 h-8"
            >
              <CaretDown className="w-3.5 h-3.5" />
            </IconBtn>
            {matches.length > 0 && (
              <IconBtn
                label={listExpanded ? "Hide match list" : "Show match list"}
                active={listExpanded}
                onClick={() => setListExpanded((v) => !v)}
                className="w-8 h-8"
              >
                <ListBullets className="w-3.5 h-3.5" />
              </IconBtn>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close find bar"
            className="text-[10px] font-mono uppercase tracking-[0.1em] text-mist-500 hover:text-mist-100 shrink-0 px-2 py-1 rounded hover:bg-ink-750/60 transition-colors"
          >
            esc
          </button>
        </div>

        {hasQuery && matches.length === 0 && (
          <p className="pt-2 text-xs text-mist-500">
            No matches for “{trimmed}” in this book.
          </p>
        )}

        {hasQuery && matches.length > 0 && listExpanded && (
          <ul
            className="mt-2.5 max-h-40 overflow-y-auto space-y-0.5 pr-1 border-t border-ink-700/60 pt-2"
            style={{ scrollbarWidth: "thin" }}
            aria-label="Search matches"
          >
            {matches.map((m) => {
              const active = m.index === activeIndex;
              return (
                <li key={`${m.gi}:${m.occurrence}`}>
                  <button
                    type="button"
                    onClick={() => onSelectMatch(m)}
                    aria-current={active ? "true" : undefined}
                    className={cx(
                      "w-full text-left px-3 py-2 rounded-lg transition-colors flex items-start justify-between gap-3",
                      active
                        ? "bg-gold-500/12 border border-gold-600/45 text-mist-100"
                        : "border border-transparent hover:bg-ink-750/60 text-mist-200",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="block text-[10px] font-mono uppercase tracking-[0.12em] text-mist-500 truncate">
                        {m.chapter}
                      </span>
                      <span className="block text-[13px] leading-snug">
                        <HighlightedSnippet snippet={m.snippet} needle={trimmed} />
                      </span>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-mist-500 shrink-0 pt-0.5">
                      #{m.index + 1}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
