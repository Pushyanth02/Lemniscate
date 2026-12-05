"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, X, List } from "@phosphor-icons/react";
import { BrandMark } from "../../components/brand";
import { ThemeToggleButton } from "../../components/header";
import { Button } from "../../components/ui";
import { cx } from "../../lib/utils";
import { EASE, scrollTo, type SectionId } from "./motion";

export function LandingHeader({
  scrolled,
  activeSection,
  onLibrary,
  onEnter,
}: {
  scrolled: boolean;
  activeSection: SectionId | null;
  onLibrary: () => void;
  onEnter: () => void;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks: [string, SectionId, () => void][] = [
    ["Demo", "demo", () => scrollTo("demo")],
    ["Companions", "bots", () => scrollTo("bots")],
    ["Features", "features", () => scrollTo("features")],
    ["FAQ", "faq", () => scrollTo("faq")],
  ];

  return (
    <>
      <header
        className={cx(
          "sticky top-0 z-40 border-b backdrop-blur-md transition-colors duration-200 safe-top",
          scrolled
            ? "border-ink-700 bg-ink-900/95"
            : "border-transparent bg-ink-900/80",
        )}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between gap-4">
            {/* Zone 1: Brand mark + single-line wordmark */}
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="flex items-center gap-2.5 shrink-0"
              aria-label="Lemniscate, back to top"
            >
              <BrandMark size={24} animated className="text-gold-500" />
              <span className="font-display font-semibold tracking-[0.18em] uppercase text-[13px] sm:text-sm text-mist-100 whitespace-nowrap">
                Lemniscate
              </span>
            </button>

            {/* Zone 2: Concise section navigation */}
            <nav
              className="hidden md:flex items-center gap-6"
              aria-label="Landing"
            >
              {navLinks.map(([label, id, run]) => {
                const active = activeSection === id;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={run}
                    aria-current={active ? "true" : undefined}
                    className={cx(
                      "relative py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0",
                      active
                        ? "text-mist-100"
                        : "text-mist-400 hover:text-mist-100",
                    )}
                  >
                    {label}
                    <span
                      className={cx(
                        "absolute -bottom-px left-0 right-0 h-[1.5px] bg-gold-500 transition-opacity duration-200",
                        active ? "opacity-100" : "opacity-0",
                      )}
                      aria-hidden
                    />
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Theme switcher + primary CTA */}
            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggleButton />
              <Button
                variant="gold"
                size="sm"
                onClick={onEnter}
                className="h-9 px-3.5"
                aria-label="Enter reading room"
              >
                <span className="sm:hidden">Enter</span>
                <span className="hidden sm:inline">Enter reading room</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((o) => !o)}
                className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-ink-700 text-mist-300 hover:text-mist-100 hover:bg-ink-800 transition-colors shrink-0"
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? (
                  <X className="w-4 h-4" />
                ) : (
                  <List className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-ink-900/98 backdrop-blur-md md:hidden flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
          >
            <div className="h-16 flex items-center justify-between px-4 border-b border-ink-700 safe-top">
              <div className="flex items-center gap-2.5">
                <BrandMark size={24} className="text-gold-500" />
                <span className="font-display font-semibold tracking-[0.18em] uppercase text-sm text-mist-100">
                  Lemniscate
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="w-9 h-9 rounded-lg border border-ink-700 flex items-center justify-center text-mist-300"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav
              className="flex-1 flex flex-col justify-center px-6 gap-2"
              aria-label="Mobile"
            >
              {navLinks.map(([label, , run], i) => (
                <motion.button
                  key={label}
                  type="button"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 + i * 0.04, duration: 0.25, ease: EASE }}
                  onClick={() => {
                    run();
                    setMobileMenuOpen(false);
                  }}
                  className="text-left font-display text-3xl text-mist-100 hover:text-gold-400 py-2.5 transition-colors"
                >
                  {label}
                </motion.button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onLibrary();
                  setMobileMenuOpen(false);
                }}
                className="text-left font-display text-3xl text-mist-400 hover:text-mist-100 py-2.5 transition-colors"
              >
                Library
              </button>
              <div className="pt-6">
                <Button
                  variant="gold"
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    onEnter();
                    setMobileMenuOpen(false);
                  }}
                >
                  Enter reading room
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
