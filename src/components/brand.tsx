"use client";

import { cx } from "../lib/utils";

export interface BrandMarkProps {
  size?: number;
  animated?: boolean;
  className?: string;
  strokeWidth?: number;
  variant?: "default" | "gold" | "glow" | "ribbon";
}

const LEMNISCATE_PATH =
  "M 32 16 C 38.5 8.8 47.5 6.2 54 10 C 60.5 13.8 60.5 20.2 54 24 C 47.5 27.8 38.5 25.2 32 16 C 25.5 6.8 16.5 4.2 10 8 C 3.5 11.8 3.5 18.2 10 22 C 16.5 25.8 25.5 23.2 32 16 Z";

/**
 * The Lemniscate mark — a duotone Bernoulli infinity ribbon with a
 * softly filled tonal under-loop, crisp editorial stroke, and centered
 * crossing diamond. Matches the app-wide duotone icon weight.
 */
export function BrandMark({
  size = 28,
  animated = false,
  className,
  strokeWidth = 2.4,
}: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size / 2}
      viewBox="0 0 64 32"
      fill="none"
      className={cx("overflow-visible select-none shrink-0", className)}
      aria-hidden
    >
      {/* Duotone ribbon wash */}
      <path
        d={LEMNISCATE_PATH}
        fill="currentColor"
        fillOpacity={0.14}
        stroke="none"
      />
      {/* Under-stroke guide when animated */}
      {animated && (
        <path
          d={LEMNISCATE_PATH}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.22}
        />
      )}
      {/* Primary engraved stroke */}
      <path
        d={LEMNISCATE_PATH}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={340}
        strokeDasharray={animated ? 340 : undefined}
        style={animated ? { animation: "trace 7s linear infinite" } : undefined}
      />
      {/* Focal crossing point */}
      <circle cx="32" cy="16" r="1.9" fill="currentColor" />
    </svg>
  );
}

/**
 * The lemniscate, written and re-written — the loading-screen mark.
 */
export function InfinityWriting({
  size = 96,
  strokeWidth = 2.5,
  className,
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const WRITE = "4.8s cubic-bezier(0.42, 0, 0.36, 1) infinite";
  return (
    <svg
      width={size}
      height={size / 2}
      viewBox="0 0 64 32"
      fill="none"
      className={cx("overflow-visible select-none shrink-0", className)}
      aria-hidden
    >
      <path
        d={LEMNISCATE_PATH}
        fill="currentColor"
        fillOpacity={0.1}
        stroke="none"
      />
      <path
        d={LEMNISCATE_PATH}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.18}
      />
      <path
        d={LEMNISCATE_PATH}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={340}
        style={{
          strokeDasharray: 340,
          strokeDashoffset: 0,
          animation: `write-draw ${WRITE}`,
        }}
      />
      <path
        d={LEMNISCATE_PATH}
        strokeWidth={strokeWidth + 0.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={340}
        style={{
          stroke: "var(--acc-hi)",
          strokeDasharray: "16 324",
          strokeDashoffset: 0,
          opacity: 0,
          animation: `write-nib ${WRITE}`,
        }}
      />
    </svg>
  );
}

/** Kept as a no-op export for compatibility — editorial clarity over floating dust particles. */
export function ParticleField({
  className,
}: {
  className?: string;
  density?: number;
  tint?: "gold" | "mixed";
}) {
  void className;
  return null;
}

/** Ambient parchment & gradient wash driven by the active theme's pigment stops. */
export function AppAmbient() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden>
      <div className="theme-canvas-wash absolute inset-0" />
      <div
        className="absolute inset-0 opacity-[0.04] dark:opacity-[0.05] mix-blend-multiply dark:mix-blend-soft-light"
        style={{ backgroundImage: "url(/noise.svg)" }}
      />
    </div>
  );
}

/** Sunlit parchment & theme gradient wash behind editorial hero sections. */
export function GlowLayer({
  variant = "landing",
}: {
  variant?: "landing" | "noir";
}) {
  void variant;
  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none"
      aria-hidden
    >
      <div className="theme-canvas-wash absolute inset-0" />
      <div
        className="absolute -top-40 -right-24 w-[42rem] h-[36rem] rounded-full opacity-75 blur-2xl"
        style={{
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--theme-mesh-a) calc(var(--theme-mesh-alpha) * 1.15), transparent), transparent 68%)",
        }}
      />
      <div
        className="absolute top-[22%] -left-28 w-[34rem] h-[34rem] rounded-full opacity-65 blur-2xl"
        style={{
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--theme-mesh-b) calc(var(--theme-mesh-alpha) * 0.9), transparent), transparent 70%)",
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.045] dark:opacity-[0.05] mix-blend-multiply dark:mix-blend-soft-light"
        style={{ backgroundImage: "url(/noise.svg)" }}
      />
    </div>
  );
}
