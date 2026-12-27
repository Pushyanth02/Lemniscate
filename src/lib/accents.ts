/**
 * The app theme & color palette catalog — the single source of truth for
 * Settings → Appearance, the Reader's accent picker, the landing page,
 * initial-paint bootstrap, and the `[data-accent="…"]` CSS blocks in
 * globals.css.
 *
 * Combines two photo-inspired editorial parchment/study gradient themes
 * (Parchment and Walnut Study) with ten curated Gradient Archive themes
 * (six light-native, six dark-native), each carrying its exact five pigment
 * stops and calibrated Light/Dark surface tokens so every theme blends
 * seamlessly in either polarity.
 */
export type ThemePolarity = "light" | "dark";

export interface AccentSpec {
  id: string;
  /** Human label shown in pickers, command palette, and toasts. */
  label: string;
  /** Primary swatch hex (high-contrast representative accent). */
  color: string;
  /** Native polarity applied when selecting this full theme. */
  mode: ThemePolarity;
  /** Exact 5-stop palette extracted from the reference theme sheet. */
  stops: readonly [string, string, string, string, string];
  /** Pre-composed CSS gradient preview matching the reference sheet. */
  gradient: string;
  /** Short poetic descriptor shown in Settings → Appearance. */
  hint: string;
}

export const ACCENTS: readonly AccentSpec[] = [
  /* ── Light-native parchment & gradient themes ── */
  {
    id: "parchment",
    label: "Parchment",
    color: "#8A5E28",
    mode: "light",
    stops: ["#FBF7EE", "#EFE5D1", "#DCC7A1", "#B08A4E", "#4A3520"],
    gradient:
      "linear-gradient(135deg, #FBF7EE 0%, #EFE5D1 28%, #DCC7A1 55%, #B08A4E 80%, #4A3520 100%)",
    hint: "Sunlit rag paper, warm linen, and antique brass",
  },
  {
    id: "sweep",
    label: "Sweep",
    color: "#3343E6",
    mode: "light",
    stops: ["#F4F2ED", "#F76F52", "#B141D7", "#3343E6", "#0C196B"],
    gradient:
      "linear-gradient(135deg, #F4F2ED 0%, #F76F52 30%, #B141D7 58%, #3343E6 80%, #0C196B 100%)",
    hint: "Warm alabaster with coral, orchid, and cobalt",
  },
  {
    id: "clear-wave",
    label: "Clear Wave",
    color: "#736BF1",
    mode: "light",
    stops: ["#F5F9FE", "#BFD5FE", "#9EB6FE", "#839AFE", "#736BF1"],
    gradient:
      "linear-gradient(135deg, #F5F9FE 0%, #BFD5FE 28%, #9EB6FE 54%, #839AFE 78%, #736BF1 100%)",
    hint: "Luminous ice blue drifting into periwinkle indigo",
  },
  {
    id: "light-river",
    label: "Light River",
    color: "#5E8647",
    mode: "light",
    stops: ["#E5F1F9", "#9AC44B", "#5FA1CF", "#5E8647", "#193924"],
    gradient:
      "linear-gradient(135deg, #E5F1F9 0%, #9AC44B 30%, #5FA1CF 56%, #5E8647 80%, #193924 100%)",
    hint: "Fresh river mist, moss lime, and deep pine",
  },
  {
    id: "sorbet",
    label: "Sorbet",
    color: "#6368FA",
    mode: "light",
    stops: ["#69C8FE", "#F44E8D", "#D553DD", "#6368FA", "#7A65FB"],
    gradient:
      "linear-gradient(135deg, #69C8FE 0%, #F44E8D 30%, #D553DD 56%, #6368FA 80%, #7A65FB 100%)",
    hint: "Airy prism of sky blue, rose, orchid, and indigo",
  },
  {
    id: "dream-veil",
    label: "Dream Veil",
    color: "#E66180",
    mode: "light",
    stops: ["#FAB2BF", "#DB6C7D", "#8762F1", "#E66180", "#6E3932"],
    gradient:
      "linear-gradient(135deg, #FAB2BF 0%, #DB6C7D 28%, #8762F1 56%, #E66180 80%, #6E3932 100%)",
    hint: "Blush silk, berry rose, soft violet, and espresso",
  },

  /* ── Dark-native study & gradient themes ── */
  {
    id: "walnut",
    label: "Walnut Study",
    color: "#C99A4E",
    mode: "dark",
    stops: ["#E8DAC0", "#C99A4E", "#7D5632", "#3D291C", "#160F0B"],
    gradient:
      "linear-gradient(135deg, #E8DAC0 0%, #C99A4E 28%, #7D5632 56%, #3D291C 80%, #160F0B 100%)",
    hint: "Library walnut, aged leather, and warm brass light",
  },
  {
    id: "black-satin",
    label: "Black Satin",
    color: "#8E9097",
    mode: "dark",
    stops: ["#8E9097", "#5D5F66", "#3E3F46", "#1F2029", "#030304"],
    gradient:
      "linear-gradient(135deg, #8E9097 0%, #5D5F66 28%, #3E3F46 56%, #1F2029 80%, #030304 100%)",
    hint: "Monochrome brushed slate and satin obsidian",
  },
  {
    id: "gold-edge",
    label: "Gold Edge",
    color: "#E95E14",
    mode: "dark",
    stops: ["#F0E8CE", "#E95E14", "#C7470E", "#681D06", "#050201"],
    gradient:
      "linear-gradient(135deg, #F0E8CE 0%, #E95E14 30%, #C7470E 58%, #681D06 82%, #050201 100%)",
    hint: "Warm ivory horizon over molten amber and ember",
  },
  {
    id: "ice-edge",
    label: "Ice Edge",
    color: "#108EF0",
    mode: "dark",
    stops: ["#E4EED2", "#108EF0", "#0E52EC", "#0A3EB7", "#01040B"],
    gradient:
      "linear-gradient(135deg, #E4EED2 0%, #108EF0 28%, #0E52EC 56%, #0A3EB7 80%, #01040B 100%)",
    hint: "Crisp frost glow across deep cobalt and abyssal ink",
  },
  {
    id: "violet-break",
    label: "Violet Break",
    color: "#8352CF",
    mode: "dark",
    stops: ["#EFD8F2", "#8352CF", "#6430BA", "#401888", "#09070F"],
    gradient:
      "linear-gradient(135deg, #EFD8F2 0%, #8352CF 30%, #6430BA 58%, #401888 82%, #09070F 100%)",
    hint: "Lilac mist breaking over amethyst and void indigo",
  },
  {
    id: "red-fan",
    label: "Red Fan",
    color: "#B22A26",
    mode: "dark",
    stops: ["#E9CAEF", "#9D3ECD", "#B22A26", "#860F13", "#100607"],
    gradient:
      "linear-gradient(135deg, #E9CAEF 0%, #9D3ECD 28%, #B22A26 56%, #860F13 80%, #100607 100%)",
    hint: "Orchid arc cutting through crimson and dark oxblood",
  },
];

/** Default theme IDs for light and dark mode quick toggles. */
export const DEFAULT_LIGHT_THEME_ID = "parchment";
export const DEFAULT_DARK_THEME_ID = "walnut";

/** Map retired v2.1.2 accent IDs seamlessly onto the closest current theme. */
const LEGACY_ACCENT_MAP: Readonly<Record<string, string>> = {
  gold: "parchment",
  ouro: "light-river",
  ankaa: "gold-edge",
  ok: "light-river",
  rose: "dream-veil",
  iris: "violet-break",
  sand: "parchment",
  stone: "walnut",
};

/** Every sanctioned theme/accent id, in catalog order. */
export const ACCENT_IDS: readonly string[] = ACCENTS.map((a) => a.id);

/** Is `id` a known theme/accent id? */
export function isAccentId(id: unknown): id is string {
  return typeof id === "string" && (ACCENT_IDS as readonly string[]).includes(id);
}

/** Resolve any current or legacy accent id to a valid catalog id. */
export function normalizeAccentId(id: unknown): string {
  if (typeof id !== "string") return DEFAULT_LIGHT_THEME_ID;
  if (isAccentId(id)) return id;
  return LEGACY_ACCENT_MAP[id] ?? DEFAULT_LIGHT_THEME_ID;
}

/** Look up a theme spec by id (falls back to Parchment). */
export function getAccentSpec(id: string): AccentSpec {
  const resolved = normalizeAccentId(id);
  return ACCENTS.find((a) => a.id === resolved) ?? ACCENTS[0]!;
}

/** The house primary accent — Parchment Antique Brass (#8A5E28). */
export const HOUSE_ACCENT = "#8A5E28";

/** The accent hex, falling back to Parchment Brass for unknown ids. */
export function accentColor(id: string): string {
  return getAccentSpec(id).color;
}
