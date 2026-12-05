/**
 * Central fine-art literary photography registry.
 * Every view and curated book-cover preset imports through this module so
 * asset URLs stay static, bundled, and guaranteed free of broken links.
 */
import heroReadingDesk from "../assets/images/hero_reading_desk_1796485799556.jpg";
import libraryWalnutShelf from "../assets/images/library_walnut_shelf_1796485801145.jpg";
import dashboardMorningStudy from "../assets/images/dashboard_morning_study_1796485802619.jpg";
import uploadManuscriptFolio from "../assets/images/upload_manuscript_folio_1796485803359.jpg";
import writingDeskQuill from "../assets/images/writing_desk_quill_1796485803533.jpg";
import bookplateLinenCover from "../assets/images/bookplate_linen_cover_1796485803828.jpg";

function assetSrc(mod: string | { src: string }): string {
  return typeof mod === "string" ? mod : mod.src;
}

export const ARTWORK = {
  heroDesk: assetSrc(heroReadingDesk),
  libraryShelf: assetSrc(libraryWalnutShelf),
  morningStudy: assetSrc(dashboardMorningStudy),
  manuscriptFolio: assetSrc(uploadManuscriptFolio),
  writingDesk: assetSrc(writingDeskQuill),
  bookplateLinen: assetSrc(bookplateLinenCover),
} as const;

export interface CoverPreset {
  id: string;
  label: string;
  src: string;
}

/** Curated fine-art photographic covers available in the Library cover picker. */
export const COVER_PRESETS: readonly CoverPreset[] = [
  { id: "preset:bookplate", label: "Sandstone Linen", src: ARTWORK.bookplateLinen },
  { id: "preset:desk", label: "Sunlit Oak Desk", src: ARTWORK.heroDesk },
  { id: "preset:shelf", label: "Walnut Library", src: ARTWORK.libraryShelf },
  { id: "preset:study", label: "Morning Study", src: ARTWORK.morningStudy },
  { id: "preset:folio", label: "Archival Folio", src: ARTWORK.manuscriptFolio },
  { id: "preset:quill", label: "Writer’s Inkwell", src: ARTWORK.writingDesk },
];

/** Resolve a stored DocumentRow.coverImage value (either a curated preset id
 *  or a validated client-side data URL) into an <img src>, or null. */
export function resolveCoverImage(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  if (raw.startsWith("preset:")) {
    return COVER_PRESETS.find((p) => p.id === raw)?.src ?? null;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    return raw;
  }
  return null;
}
