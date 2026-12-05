"use client";

import type { ReactNode } from "react";
import type { ProviderId } from "../lib/providers";
import { cx } from "../lib/utils";

/* Redesigned duotone editorial sigils for Lemniscate's companions,
   engines, and AI providers. Each mark pairs a soft tonal wash
   (fill="currentColor" opacity 0.16) with crisp 1.55px engraved ink
   strokes — matching Phosphor's duotone icon weight across the app. */

type SigilProps = { className?: string; size?: number };

function Sigil({
  className,
  size,
  children,
  viewBox = "0 0 24 24",
}: SigilProps & { children: ReactNode; viewBox?: string }) {
  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.55}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("shrink-0", className)}
      aria-hidden
    >
      {children}
    </svg>
  );
}

/* Luma — the brass reading lamp over an open spread: warm shaded dome,
   focused light cone onto open pages, and a glowing filament point. */
export function LumaSigil({ className, size }: SigilProps) {
  return (
    <Sigil className={className} size={size}>
      {/* duotone lamp shade fill + light pool */}
      <path
        d="M6.4 9.2a5.6 5.6 0 0 1 11.2 0Z"
        fill="currentColor"
        fillOpacity={0.18}
        stroke="none"
      />
      <path
        d="M7.8 9.2h8.4l3.1 7.6H4.7Z"
        fill="currentColor"
        fillOpacity={0.09}
        stroke="none"
      />
      {/* suspension cord & finial */}
      <path d="M12 1.8v1.9" />
      <circle cx="12" cy="3.9" r="0.85" fill="currentColor" stroke="none" />
      {/* brass shade dome */}
      <path d="M6.4 9.2a5.6 5.6 0 0 1 11.2 0Z" />
      {/* lit filament */}
      <circle cx="12" cy="11.1" r="1.25" fill="currentColor" stroke="none" />
      {/* light rays */}
      <path d="M8.6 12.8l-1.5 1.8" />
      <path d="M15.4 12.8l1.5 1.8" />
      {/* open book spread */}
      <path d="M4.2 19.6c2.6-2.3 5.2-2.3 7.8 0 2.6-2.3 5.2-2.3 7.8 0" />
      <path d="M4.2 21.4c2.6-1.8 5.2-1.8 7.8 0 2.6-1.8 5.2-1.8 7.8 0" opacity={0.55} />
      <path d="M12 17.7v3.6" />
    </Sigil>
  );
}

/* Ouro — the study ouroboros: continuous analytical ring, four cardinal
   ticks of close reading, and a faceted study crystal at the core. */
export function OuroSigil({ className, size }: SigilProps) {
  return (
    <Sigil className={className} size={size}>
      {/* duotone inner field & crystal */}
      <circle
        cx="12"
        cy="12.2"
        r="7.8"
        fill="currentColor"
        fillOpacity={0.1}
        stroke="none"
      />
      <polygon
        points="12,8.4 15.6,12.2 12,16 8.4,12.2"
        fill="currentColor"
        fillOpacity={0.22}
      />
      {/* ouroboros loop */}
      <path d="M9.6 4.7a8.1 8.1 0 1 0 4.8 0" />
      {/* serpent head + jaw */}
      <path d="M14.4 4.7l2.2-.9" />
      <path d="M14.4 4.7l1.3 1.9" />
      <circle cx="15.3" cy="5.2" r="0.6" fill="currentColor" stroke="none" />
      {/* tail tip */}
      <path d="M9.6 4.7l-1.9-.8" />
      {/* core stone */}
      <circle cx="12" cy="12.2" r="1.1" fill="currentColor" stroke="none" />
    </Sigil>
  );
}

/* Ankaa — the literary quill & faceted inkwell: swept plume with duotone
   vane, split calligraphy nib, and a grounded square inkstand. */
export function AnkaaSigil({ className, size }: SigilProps) {
  return (
    <Sigil className={className} size={size}>
      {/* duotone plume vane + inkwell body */}
      <path
        d="M19.2 3.2c-4.5.3-8.6 3.5-11.2 9.4l-.8 3.2 3.2-.8c5.6-2.4 8.7-6.6 8.8-11.8Z"
        fill="currentColor"
        fillOpacity={0.18}
      />
      <path
        d="M12.4 17.8h6.4l-.9 3.6h-4.6Z"
        fill="currentColor"
        fillOpacity={0.2}
      />
      {/* central quill rachis */}
      <path d="M18.6 3.8 7.2 15.8" />
      {/* nib split + ink drop */}
      <path d="M7.2 15.8l-1.5 2.4" />
      <circle cx="5.2" cy="20.1" r="0.9" fill="currentColor" stroke="none" />
      {/* inkwell collar */}
      <path d="M13.6 15.8h4" />
      <path d="M12.4 17.8h6.4l-.9 3.6h-4.6Z" />
    </Sigil>
  );
}

/* Meridian — the armillary routing sphere: calibrated great circles,
   equator axis, and zenith routing star. */
export function MeridianSigil({ className, size }: SigilProps) {
  return (
    <Sigil className={className} size={size}>
      <circle
        cx="12"
        cy="12"
        r="8.4"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <ellipse cx="12" cy="12" rx="3.4" ry="8.4" />
      <ellipse cx="12" cy="12" rx="8.4" ry="3.4" />
      <path d="M2.2 12h19.6" />
      <circle cx="12" cy="3.6" r="1.45" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
    </Sigil>
  );
}

/* Anchor — the offline NLP engine: solid nautical ring, crossbar stock,
   weighted diamond core, and sweeping flukes that never drift. */
export function AnchorSigil({ className, size }: SigilProps) {
  return (
    <Sigil className={className} size={size}>
      <circle
        cx="12"
        cy="4.8"
        r="2.1"
        fill="currentColor"
        fillOpacity={0.18}
      />
      <polygon
        points="12,10.1 13.9,12 12,13.9 10.1,12"
        fill="currentColor"
        fillOpacity={0.28}
      />
      <path d="M12 6.9v13.4" />
      <path d="M7.2 9.2h9.6" />
      <path d="M4.7 14.3c.7 4 3.6 6.2 7.3 6.2s6.6-2.2 7.3-6.2" />
      <path d="M4.7 14.3 3.1 12.6" />
      <path d="M4.7 14.3l2.2-.5" />
      <path d="M19.3 14.3l1.6-1.7" />
      <path d="M19.3 14.3l-2.2-.5" />
    </Sigil>
  );
}

/* Bespoke duotone glyphs for the six BYOK AI providers. */
export function ProviderSigil({
  provider,
  className,
  size,
}: {
  provider: ProviderId;
  className?: string;
  size?: number;
}) {
  switch (provider) {
    case "gemini":
      return (
        <Sigil className={className} size={size}>
          <path
            d="M12 2.8c1.1 4.8 4.4 8.1 9.2 9.2-4.8 1.1-8.1 4.4-9.2 9.2-1.1-4.8-4.4-8.1-9.2-9.2 4.8-1.1 8.1-4.4 9.2-9.2Z"
            fill="currentColor"
            fillOpacity={0.2}
          />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        </Sigil>
      );
    case "openrouter":
      return (
        <Sigil className={className} size={size}>
          <circle cx="5.5" cy="12" r="2.2" fill="currentColor" fillOpacity={0.2} />
          <circle cx="18.5" cy="6.2" r="2.2" fill="currentColor" fillOpacity={0.2} />
          <circle cx="18.5" cy="17.8" r="2.2" fill="currentColor" fillOpacity={0.2} />
          <path d="M7.7 11.2 16.3 7" />
          <path d="M7.7 12.8 16.3 17" />
        </Sigil>
      );
    case "xai":
      return (
        <Sigil className={className} size={size}>
          <path
            d="M5 5l14 14M19 5 5 19"
            strokeWidth={1.85}
          />
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity={0.1} stroke="none" />
        </Sigil>
      );
    case "groq":
      return (
        <Sigil className={className} size={size}>
          <path
            d="M13.2 2.8 5.8 13.2h5.4l-1.4 8 8.4-10.8h-5.6Z"
            fill="currentColor"
            fillOpacity={0.2}
          />
        </Sigil>
      );
    case "mistral":
      return (
        <Sigil className={className} size={size}>
          <rect x="3.5" y="4.5" width="4" height="4" rx="0.6" fill="currentColor" fillOpacity={0.25} />
          <rect x="16.5" y="4.5" width="4" height="4" rx="0.6" fill="currentColor" fillOpacity={0.25} />
          <rect x="7.5" y="9.8" width="9" height="4" rx="0.6" fill="currentColor" fillOpacity={0.18} />
          <rect x="3.5" y="15.2" width="4" height="4" rx="0.6" fill="currentColor" fillOpacity={0.25} />
          <rect x="16.5" y="15.2" width="4" height="4" rx="0.6" fill="currentColor" fillOpacity={0.25} />
        </Sigil>
      );
    case "cerebras":
      return (
        <Sigil className={className} size={size}>
          <polygon
            points="12,2.8 19.8,7.3 19.8,16.7 12,21.2 4.2,16.7 4.2,7.3"
            fill="currentColor"
            fillOpacity={0.16}
          />
          <polygon points="12,7.2 16,9.6 16,14.4 12,16.8 8,14.4 8,9.6" />
        </Sigil>
      );
  }
}

/* A hairline with a small duotone diamond at its center — the rule
   stamped under a spine title, reused as a section ornament. */
export function DiamondRule({ className }: SigilProps) {
  return (
    <span className={cx("flex items-center gap-2", className)} aria-hidden>
      <span className="h-px flex-1 bg-current opacity-30" />
      <svg viewBox="0 0 10 10" className="h-2 w-2 shrink-0" aria-hidden>
        <rect
          x="2.2"
          y="2.2"
          width="5.6"
          height="5.6"
          transform="rotate(45 5 5)"
          fill="currentColor"
          fillOpacity={0.25}
          stroke="currentColor"
          strokeWidth={1.1}
        />
      </svg>
      <span className="h-px flex-1 bg-current opacity-30" />
    </span>
  );
}
