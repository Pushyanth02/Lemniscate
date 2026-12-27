import { Sun, Moon, Monitor, Check } from "@phosphor-icons/react";
import { usePrefs, useShallow, toast } from "../../../lib/store";
import type { AppColorMode } from "../../../lib/types";
import { getAccentSpec, type AccentSpec } from "../../../lib/accents";
import { cx } from "../../../lib/utils";
import { Panel } from "../../../components/ui";
import { APP_ACCENTS } from "../constants";

const COLOR_MODES: {
  id: AppColorMode;
  label: string;
  hint: string;
  icon: typeof Sun;
}[] = [
  {
    id: "light",
    label: "Daylight",
    hint: "Sunlit parchment rag paper and sepia ink",
    icon: Sun,
  },
  {
    id: "dark",
    label: "Dark study",
    hint: "Deep walnut cloth and warm brass light",
    icon: Moon,
  },
  {
    id: "system",
    label: "System",
    hint: "Follows your device appearance automatically",
    icon: Monitor,
  },
];

const LIGHT_THEMES = APP_ACCENTS.filter((a) => a.mode === "light");
const DARK_THEMES = APP_ACCENTS.filter((a) => a.mode === "dark");

function ThemeSwatchCard({
  theme,
  active,
  onSelect,
}: {
  theme: AccentSpec;
  active: boolean;
  onSelect: (theme: AccentSpec) => void;
}) {
  return (
    <button
      key={theme.id}
      type="button"
      role="radio"
      aria-checked={active}
      title={`${theme.label} — ${theme.hint}`}
      aria-label={`${theme.label}: ${theme.hint}`}
      onClick={() => onSelect(theme)}
      className={cx(
        "group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all press min-h-[124px]",
        active
          ? "border-gold-500 ring-1 ring-gold-500/40 bg-ink-800/80 shadow-card"
          : "border-ink-700 bg-ink-850/85 hover:border-ink-600 hover:bg-ink-800/65",
      )}
    >
      {/* 5-stop gradient swatch with tactile paper fiber grain */}
      <div
        className="relative h-16 w-full shrink-0 overflow-hidden border-b border-black/10"
        style={{ background: theme.gradient }}
      >
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.09] mix-blend-multiply"
          style={{ backgroundImage: "url(/noise.svg)" }}
        />
        {/* Active check mark — clear non-color state indicator */}
        {active && (
          <span
            aria-hidden
            className="absolute top-2 right-2 w-5 h-5 rounded-full bg-ink-900/90 text-mist-100 border border-mist-100/30 flex items-center justify-center shadow-sm"
          >
            <Check className="w-3 h-3" weight="bold" />
          </span>
        )}
        {/* Subtle 5-stop pigment ribbon along the bottom edge */}
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1.5 flex"
        >
          {theme.stops.map((stop, idx) => (
            <span
              key={`${theme.id}-stop-${idx}`}
              className="flex-1 h-full"
              style={{ background: stop }}
            />
          ))}
        </div>
      </div>

      {/* Label and descriptor */}
      <div className="flex-1 p-3 flex flex-col justify-between gap-1">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden
            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
            style={{ background: theme.color }}
          />
          <span
            className={cx(
              "text-[13px] font-display font-medium leading-tight truncate",
              active ? "text-mist-100" : "text-mist-200",
            )}
          >
            {theme.label}
          </span>
        </div>
        <p className="text-[11px] font-body text-mist-500 leading-snug line-clamp-2">
          {theme.hint}
        </p>
      </div>
    </button>
  );
}

/* Appearance: app polarity mode + parchment & gradient theme library. */
export function AppearanceSection() {
  const { prefs, setPrefs } = usePrefs(
    useShallow((s) => ({ prefs: s.prefs, setPrefs: s.setPrefs })),
  );

  const activeTheme = getAccentSpec(prefs.accent);

  const handleSelectTheme = (theme: AccentSpec) => {
    setPrefs({ accent: theme.id, colorMode: theme.mode });
    toast("success", `Theme set to ${theme.label}.`);
  };

  return (
    <>
      <Panel className="p-5 sm:p-6">
        <h2 className="font-display text-xl font-medium text-mist-100 mb-1.5">
          App theme
        </h2>
        <p className="text-xs text-mist-500 mb-5 leading-relaxed">
          Switch the workspace between Daylight parchment and the Dark study, or
          match your system setting. The Reader keeps its own independent
          Vellum, Parchment, and Cloth themes under Typography defaults.
        </p>
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          role="radiogroup"
          aria-label="App color theme"
        >
          {COLOR_MODES.map((m) => {
            const active = prefs.colorMode === m.id;
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setPrefs({ colorMode: m.id });
                  toast("success", `Theme set to ${m.label.toLowerCase()}.`);
                }}
                className={cx(
                  "flex flex-col items-start gap-2 p-4 rounded-xl border text-left transition-colors press min-h-[44px]",
                  active
                    ? "border-gold-600/70 bg-gold-500/8 text-mist-100"
                    : "border-ink-700 bg-ink-850 hover:border-ink-600 text-mist-300",
                )}
              >
                <span
                  className={cx(
                    "w-8 h-8 rounded-lg border flex items-center justify-center",
                    active
                      ? "border-gold-600/50 bg-gold-500/12 text-gold-400"
                      : "border-ink-700 bg-ink-800 text-mist-400",
                  )}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-mist-100">{m.label}</p>
                  <p className="text-[11px] text-mist-500 mt-0.5 leading-snug">
                    {m.hint}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel className="p-5 sm:p-6 space-y-6">
        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-medium text-mist-100">
            Gradient &amp; parchment palettes
          </h2>
          <p className="text-xs text-mist-500 leading-relaxed">
            Each palette blends a five-stop pigment gradient with tactile paper
            grain across the canvas, cards, and reader. Selecting a theme sets
            both its gradient wash and matching daylight or dark study polarity.
          </p>
        </div>

        {/* Live atmosphere preview strip for the active palette */}
        <div className="relative rounded-xl border border-ink-700 overflow-hidden">
          <div
            aria-hidden
            className="theme-canvas-wash absolute inset-0"
          />
          <div
            aria-hidden
            className="absolute inset-0 opacity-[0.06] mix-blend-multiply dark:mix-blend-soft-light"
            style={{ backgroundImage: "url(/noise.svg)" }}
          />
          <div className="relative p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-mist-500">
                Active palette ·{" "}
                {activeTheme.mode === "light" ? "Daylight" : "Dark study"}
              </p>
              <p className="font-display text-lg font-medium text-mist-100 leading-snug">
                {activeTheme.label}
              </p>
              <p className="text-xs text-mist-400 leading-relaxed">
                {activeTheme.hint}
              </p>
            </div>
            <div className="rounded-lg p-3 shrink-0 sm:w-56 space-y-2.5 bg-ink-850/90 border border-ink-700/80 shadow-card">
              <div
                aria-hidden
                className="h-6 rounded-md overflow-hidden border border-ink-700/60 flex"
                style={{ background: activeTheme.gradient }}
              />
              <div className="flex items-center justify-between gap-1.5">
                {activeTheme.stops.map((hex, i) => (
                  <span
                    key={`active-stop-${i}`}
                    title={hex}
                    className="h-3 flex-1 rounded-[3px] border border-ink-700/50"
                    style={{ background: hex }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Gradient and parchment color palettes"
          className="space-y-6"
        >
          {/* Light parchment & daylight group */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2 border-b border-ink-700/70 pb-2">
              <h3 className="text-[11px] font-mono uppercase tracking-[0.14em] text-mist-400">
                Light parchment &amp; daylight themes
              </h3>
              <span className="text-[11px] text-mist-500 tabular-nums">
                {LIGHT_THEMES.length} palettes
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {LIGHT_THEMES.map((theme) => (
                <ThemeSwatchCard
                  key={theme.id}
                  theme={theme}
                  active={prefs.accent === theme.id}
                  onSelect={handleSelectTheme}
                />
              ))}
            </div>
          </div>

          {/* Dark study & atmospheric group */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2 border-b border-ink-700/70 pb-2">
              <h3 className="text-[11px] font-mono uppercase tracking-[0.14em] text-mist-400">
                Dark study &amp; atmospheric themes
              </h3>
              <span className="text-[11px] text-mist-500 tabular-nums">
                {DARK_THEMES.length} palettes
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {DARK_THEMES.map((theme) => (
                <ThemeSwatchCard
                  key={theme.id}
                  theme={theme}
                  active={prefs.accent === theme.id}
                  onSelect={handleSelectTheme}
                />
              ))}
            </div>
          </div>
        </div>
      </Panel>
    </>
  );
}

