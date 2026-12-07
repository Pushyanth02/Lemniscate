"use client";

import { lazy, Suspense, useState } from "react";
import type { Icon } from "@phosphor-icons/react";
import {
  FilePlus,
  BookOpen,
  Bookmark,
  Highlighter,
  Sparkle,
  FilmSlate,
  Trash,
  Star,
  Feather,
  FileText,
  CheckCircle,
  Pulse,
} from "@phosphor-icons/react";
import type { ActivityRow, ActivityType, DocumentRow } from "../lib/types";
import { resolveCoverImage } from "../lib/artwork";
import { coverInitial, cx, sanitizeCoverGradient, timeAgo } from "../lib/utils";

const NumberFlow = lazy(() => import("@number-flow/react"));

const fmtNum = new Intl.NumberFormat();

export function LazyNumberFlow({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return (
    <Suspense
      fallback={
        <span className={cx("tabular-nums", className)}>
          {fmtNum.format(value)}
        </span>
      }
    >
      <NumberFlow value={value} className={cx("tabular-nums", className)} />
    </Suspense>
  );
}

export function CoverArt({
  doc,
  className,
  showInitial = true,
}: {
  doc: DocumentRow;
  className?: string;
  showInitial?: boolean;
}) {
  const coverSrc = resolveCoverImage(doc.coverImage);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = coverSrc !== null && failedSrc === coverSrc;

  return (
    <div
      className={cx(
        "relative overflow-hidden rounded-lg cover-noise border border-black/10 dark:border-white/10",
        className,
      )}
      style={{ background: sanitizeCoverGradient(doc.coverGradient) }}
      aria-hidden
    >
      {coverSrc && !failed ? (
        <>
          <img
            src={coverSrc}
            alt=""
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={() => setFailedSrc(coverSrc)}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(160deg, rgb(12 10 8 / 0.14), rgb(12 10 8 / 0.08) 45%, rgb(12 10 8 / 0.52) 100%)",
            }}
          />
        </>
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(155deg, rgb(255 255 255 / 0.08), transparent 45%, rgb(10 8 6 / 0.48) 96%)",
          }}
        />
      )}
      {/* Spine crease along the left binding edge */}
      <div
        className="absolute inset-y-0 left-0 w-[9%]"
        style={{
          background:
            "linear-gradient(90deg, rgb(8 6 3 / 0.45), rgb(8 6 3 / 0.12) 55%, transparent)",
        }}
      />
      {/* Stamped gilt hairline frame — warm ivory foil reads cleanly in both themes */}
      {showInitial && (
        <div className="absolute inset-2 rounded-[5px] border border-[#f5e7c8]/30" />
      )}
      {showInitial && (!coverSrc || failed) && (
        <span className="absolute inset-0 flex items-center justify-center font-display italic text-4xl text-[#f7ebd1]/92 drop-shadow-[0_2px_8px_rgb(10_8_6/0.6)]">
          {coverInitial(doc.title)}
        </span>
      )}
    </div>
  );
}

export function activityIcon(type: ActivityType): Icon {
  const map: Record<ActivityType, Icon> = {
    upload: FilePlus,
    read: BookOpen,
    bookmark: Bookmark,
    annotation: Highlighter,
    summary: Sparkle,
    scenes: FilmSlate,
    delete: Trash,
    favorite: Star,
    story: Feather,
    analyze: FileText,
    finish: CheckCircle,
  };
  return map[type] ?? Pulse;
}

export function ActivityLine({
  row,
  onOpen,
  dense,
}: {
  row: ActivityRow;
  onOpen?: (docId: string) => void;
  dense?: boolean;
}) {
  const Icon = activityIcon(row.type);
  return (
    <button
      type="button"
      onClick={() => row.documentId && onOpen?.(row.documentId)}
      disabled={!row.documentId}
      className={cx(
        "w-full flex items-start gap-3 text-left rounded-lg px-2 -mx-2 transition-colors",
        row.documentId && onOpen && "hover:bg-ink-800 cursor-pointer",
        dense ? "py-1.5" : "py-2.5",
      )}
    >
      <span className="w-8 h-8 rounded-lg border border-ink-700 bg-ink-875 flex items-center justify-center text-gold-500 shrink-0 mt-0.5">
        <Icon className="w-3.5 h-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-mist-200 leading-snug truncate">
          {row.detail}
        </span>
        <span className="block text-[11px] text-mist-500 mt-0.5 font-mono tabular-nums">
          {timeAgo(row.createdAt)}
        </span>
      </span>
    </button>
  );
}
