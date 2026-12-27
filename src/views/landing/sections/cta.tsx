"use client";

import { useState } from "react";
import {
  BookOpen,
  ArrowRight,
  ClipboardText,
  ShieldCheck,
} from "@phosphor-icons/react";
import { Reveal, Eyebrow, Button } from "../../../components/ui";
import { ARTWORK } from "../../../lib/artwork";

export function Cta({
  onUpload,
  onPaste,
}: {
  onUpload: () => void;
  onPaste: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section className="border-t border-ink-700 bg-ink-875/55">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <Reveal>
          <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-14 items-center">
            <div>
              <Eyebrow className="mb-3">Add to your library</Eyebrow>
              <h2 className="font-display font-medium text-3xl sm:text-4xl text-mist-100 leading-tight text-balance">
                Bring your books with you
              </h2>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-mist-400">
                Import PDFs and EPUBs, paste text, or drop a file anywhere on
                this page.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button
                  variant="gold"
                  size="lg"
                  onClick={onUpload}
                  className="min-h-11"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  Add a book
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={onPaste}
                  className="min-h-11"
                >
                  <ClipboardText className="w-4 h-4 shrink-0" />
                  Paste text
                </Button>
              </div>
              <p className="mt-5 text-xs text-mist-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-gold-500 shrink-0" />
                No account. No server upload. Stored privately on this device.
              </p>
              <p className="mt-4 text-[11px] font-mono tracking-[0.12em] uppercase text-mist-500">
                PDF · EPUB · DOCX · PPTX · Markdown · TXT · HTML
              </p>
            </div>
            <div className="rounded-xl overflow-hidden border border-ink-700 bg-ink-850 aspect-[16/10]">
              {!imgFailed ? (
                <img
                  src={ARTWORK.libraryShelf}
                  alt="Warm floor-to-ceiling walnut bookshelves lined with clothbound hardcover books beside a sunlit mullioned window"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center p-8"
                  style={{
                    background:
                      "linear-gradient(135deg, var(--color-ink-800), var(--color-ink-850))",
                  }}
                >
                  <span className="font-display italic text-xl text-mist-400">
                    Your quiet shelf
                  </span>
                </div>
              )}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
