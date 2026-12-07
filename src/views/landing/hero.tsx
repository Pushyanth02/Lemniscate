"use client";

import { useState } from "react";
import { UploadSimple, ArrowRight } from "@phosphor-icons/react";
import { Button, Reveal, Eyebrow } from "../../components/ui";
import ReaderDesk from "../../components/reader-desk";
import { FORMATS } from "./content";
import { HeroReveal } from "./motion";
import type { Quote } from "../../lib/quotes";
import type { DocumentRow } from "../../lib/types";
import { ARTWORK } from "../../lib/artwork";

export function Hero({
  heroQuote,
  docs,
  onUpload,
  onEnter,
  onOpenDoc,
  onLibrary,
}: {
  heroQuote: Quote | undefined;
  docs: DocumentRow[];
  onUpload: () => void;
  onEnter: () => void;
  onOpenDoc: (id: string) => void;
  onLibrary: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <>
      {/* Hero — daylight editorial two-column spread */}
      <section className="relative px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 lg:pt-20 pb-20 sm:pb-24 lg:pb-28">
        <div className="max-w-6xl mx-auto relative grid grid-cols-1 lg:grid-cols-[1.02fr_0.98fr] gap-12 lg:gap-14 items-center">
          {/* Left: Editorial headline and actions */}
          <div className="text-left">
            <HeroReveal>
              <Eyebrow className="mb-4 sm:mb-5">
                Local-first reading room
              </Eyebrow>
            </HeroReveal>
            <HeroReveal delay={0.04}>
              <h1 className="font-display font-medium text-[2.65rem] sm:text-6xl lg:text-[4.25rem] leading-[1.05] text-mist-100 tracking-tight text-balance">
                A quieter place for{" "}
                <span className="italic text-gold-400">deeper reading</span>.
              </h1>
            </HeroReveal>
            <HeroReveal delay={0.08}>
              <p className="mt-6 max-w-lg text-[15px] sm:text-base leading-relaxed text-mist-400">
                Build your library, read without distraction, and keep your
                marginalia. Everything stays in your browser by default —
                nothing leaves your device unless you ask a companion a
                question.
              </p>
            </HeroReveal>
            <HeroReveal delay={0.12}>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button
                  variant="gold"
                  size="lg"
                  onClick={onUpload}
                  className="min-h-11"
                >
                  <UploadSimple className="w-4 h-4 shrink-0" />
                  Bring a document
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={onEnter}
                  className="min-h-11"
                >
                  Enter reading room
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Button>
              </div>
            </HeroReveal>
            <HeroReveal delay={0.16}>
              <p className="mt-6 text-[11px] font-mono tracking-[0.14em] uppercase text-mist-500">
                Local-first · Optional cloud sync · Offline capable
              </p>
            </HeroReveal>
          </div>

          {/* Right: Daylight architectural reading desk + floating archival quote card */}
          <HeroReveal delay={0.1} className="relative">
            <div className="relative pb-8 sm:pb-6 lg:pb-0">
              <div className="relative rounded-xl overflow-hidden border border-ink-700 bg-ink-850 shadow-card aspect-[4/3]">
                {!imgFailed ? (
                  <img
                    src={ARTWORK.heroDesk}
                    alt="Sunlit antique oak reading desk beside a tall window with an open hardcover book, brass banker lamp, and tortoiseshell glasses"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center p-8"
                    style={{
                      background:
                        "linear-gradient(145deg, var(--color-ink-800), var(--color-ink-850))",
                    }}
                  >
                    <p className="font-display italic text-2xl text-mist-400">
                      Lemniscate Reading Room
                    </p>
                  </div>
                )}
              </div>

              {/* Archival paper quote plate overlapping bottom-left */}
              <div className="paper rounded-xl p-5 sm:p-6 absolute bottom-0 left-3 sm:-bottom-7 sm:-left-6 max-w-[290px] min-h-[6.5rem]">
                {heroQuote ? (
                  <>
                    <p className="font-display italic text-lg sm:text-[1.2rem] leading-snug text-paper-ink">
                      &ldquo;{heroQuote.text}&rdquo;
                    </p>
                    <p className="mt-2.5 text-[10px] font-mono tracking-[0.16em] uppercase text-paper-ink-soft">
                      {heroQuote.source}
                    </p>
                  </>
                ) : (
                  <span className="block" aria-hidden />
                )}
              </div>
            </div>
          </HeroReveal>
        </div>
      </section>

      {/* Format ledger — clean unboxed archival strip */}
      <section className="border-y border-ink-700 bg-ink-875 py-5 sm:py-6">
        <Reveal className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-2 justify-between">
          <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-5 gap-y-1.5">
            <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-mist-500">
              Reads
            </span>
            <span className="font-mono text-xs tracking-[0.06em] text-mist-200">
              {FORMATS.join(" · ")}
            </span>
          </div>
          <span className="text-xs text-mist-500">
            Parsed locally into one calm reading surface
          </span>
        </Reveal>
      </section>

      {/* The margin — live interactive reader desk */}
      <section
        id="demo"
        className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 scroll-mt-20"
      >
        <Reveal>
          <div className="flex items-end justify-between gap-6 flex-wrap mb-10 sm:mb-12">
            <div className="max-w-xl">
              <Eyebrow className="mb-3">The margin</Eyebrow>
              <h2 className="font-display font-medium text-3xl sm:text-4xl lg:text-[2.65rem] text-mist-100 leading-[1.1] text-balance">
                Read like it&rsquo;s paper, think like it&rsquo;s software.
              </h2>
              <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-mist-400">
                Chapters detected from real structure, typography tuned like a
                book, and a margin that keeps the thoughts you have while
                reading.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const latest = docs[0];
                if (latest) onOpenDoc(latest.id);
                else onLibrary();
              }}
              className="group inline-flex items-center gap-2 text-sm font-medium text-mist-300 hover:text-gold-400 transition-colors min-h-10 rounded-lg whitespace-nowrap shrink-0"
            >
              Open the reader
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </div>
        </Reveal>

        <Reveal delay={0.06}>
          <ReaderDesk />
        </Reveal>

        <Reveal delay={0.1}>
          <p className="mt-5 text-center font-mono text-[11px] tracking-[0.08em] text-mist-500">
            Live excerpt — select any passage to highlight or add a margin note.
            Marks persist on this device.
          </p>
        </Reveal>
      </section>
    </>
  );
}
