"use client";

import { CaretRight } from "@phosphor-icons/react";
import { useNav } from "../lib/store";
import type { View } from "../lib/types";
import { cx } from "../lib/utils";

const MAX_CRUMB = 34;

function ellipsize(s: string, max = MAX_CRUMB): string {
  const t = s.trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

interface Crumb {
  label: string;
  to?: View;
  full?: string;
}

function trailFor(view: View, docTitle: string | null): Crumb[] {
  switch (view) {
    case "dashboard":
      return [{ label: "Dashboard" }];
    case "library":
      return [{ label: "Library" }];
    case "reader":
      return [
        { label: "Library", to: "library" },
        {
          label: docTitle ? ellipsize(docTitle) : "Reader",
          full: docTitle ?? undefined,
        },
      ];
    case "upload":
      return [
        { label: "Library", to: "library" },
        { label: "Import" },
      ];
    case "create":
      return [{ label: "Writing desk" }];
    case "analytics":
      return [{ label: "Insights" }];
    case "history":
      return [
        { label: "Insights", to: "analytics" },
        { label: "History" },
      ];
    case "settings":
    case "account":
      return [{ label: "Settings" }];
    case "legal":
      return [{ label: "Terms & privacy" }];
    default:
      return [];
  }
}

export function Breadcrumbs({ docTitle }: { docTitle: string | null }) {
  const view = useNav((s) => s.view);
  const go = useNav((s) => s.go);

  const trail = trailFor(view, docTitle);
  if (trail.length === 0) return null;

  const crumbs: Crumb[] =
    view === "dashboard"
      ? trail
      : [{ label: "Study", to: "dashboard" }, ...trail];

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol
        itemScope
        itemType="https://schema.org/BreadcrumbList"
        className="flex items-center gap-1 text-[13px] whitespace-nowrap overflow-hidden"
      >
        {crumbs.map((crumb, i) => {
          const current = i === crumbs.length - 1;
          return (
            <li
              key={`${crumb.label}-${i}`}
              itemProp="itemListElement"
              itemScope
              itemType="https://schema.org/ListItem"
              className={cx(
                "flex items-center gap-1",
                current ? "min-w-0" : "shrink-0",
              )}
            >
              {current ? (
                <span
                  aria-current="page"
                  itemProp="name"
                  title={crumb.full}
                  className="font-medium text-mist-100 truncate"
                >
                  {crumb.label}
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    itemProp="name"
                    onClick={() => {
                      if (crumb.to) go(crumb.to);
                    }}
                    title={crumb.full}
                    className="text-mist-500 hover:text-mist-100 transition-colors"
                  >
                    {crumb.label}
                  </button>
                  <CaretRight
                    aria-hidden
                    className="w-3 h-3 text-mist-600 shrink-0"
                  />
                </>
              )}
              <meta itemProp="position" content={String(i + 1)} />
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
