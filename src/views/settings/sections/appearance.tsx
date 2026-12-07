import { Sun, Moon, Monitor } from "@phosphor-icons/react";
import { usePrefs, useShallow, toast } from "../../../lib/store";
import type { AppColorMode } from "../../../lib/types";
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
    hint: "Warm alabaster paper and charcoal ink",
    icon: Sun,
  },
  {
    id: "dark",
    label: "Dark study",
    hint: "Deep walnut cloth for late-night reading",
    icon: Moon,
  },
  {
    id: "system",
    label: "System",
    hint: "Follows your device appearance automatically",
    icon: Monitor,
  },
];

/* Appearance: app theme mode + app accent picker. */
export function AppearanceSection() {
  const { prefs, setPrefs } = usePrefs(
    useShallow((s) => ({ prefs: s.prefs, setPrefs: s.setPrefs })),
  );

  return (
    <>
      <Panel className="p-5 sm:p-6">
        <h2 className="font-display text-xl font-medium text-mist-100 mb-1.5">
          App theme
        </h2>
        <p className="text-xs text-mist-500 mb-5 leading-relaxed">
          Switch the workspace between Daylight paper and the Dark study, or
          match your system setting. The Reader keeps its own independent Paper,
          Sepia, and Dark themes under Typography defaults.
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
                  "flex flex-col items-start gap-2 p-4 rounded-xl border text-left transition-colors press",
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

      <Panel className="p-5 sm:p-6">
        <h2 className="font-display text-xl font-medium text-mist-100 mb-1.5">
          App accent
        </h2>
        <p className="text-xs text-mist-500 mb-5 leading-relaxed">
          One pigment retints the whole room — buttons, progress bars, and focus
          rings across the dashboard, library, and reader. Gilt is the house
          color; every other chair in the register stays just as quiet.
        </p>
        <div
          className="flex flex-wrap gap-3"
          role="radiogroup"
          aria-label="App accent color"
        >
          {APP_ACCENTS.map((a) => {
            const active = prefs.accent === a.id;
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={active}
                title={a.label}
                aria-label={a.label}
                onClick={() => {
                  setPrefs({ accent: a.id });
                  toast("success", `Accent set to ${a.label.toLowerCase()}.`);
                }}
                className={cx(
                  "group flex flex-col items-center gap-2 p-3 rounded-xl border transition-colors press min-w-[78px]",
                  active
                    ? "border-gold-600/70 bg-gold-500/8"
                    : "border-ink-700 bg-ink-850 hover:border-ink-600",
                )}
              >
                <span
                  className={cx(
                    "w-8 h-8 rounded-full border-2 transition-transform",
                    active ? "scale-105" : "group-hover:scale-105",
                  )}
                  style={{
                    background: a.color,
                    borderColor: active
                      ? "var(--color-mist-100)"
                      : "transparent",
                  }}
                />
                <span
                  className={cx(
                    "text-[11px] font-body font-medium",
                    active ? "text-mist-100" : "text-mist-400",
                  )}
                >
                  {a.label}
                </span>
              </button>
            );
          })}
        </div>
      </Panel>
    </>
  );
}
