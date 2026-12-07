import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowsClockwise,
  Columns,
  CopySimple,
  Eraser,
  PaperPlaneTilt,
  Quotes,
  SlidersHorizontal,
  StopCircle,
} from "@phosphor-icons/react";
import { Badge, Button, IconBtn } from "../../components/ui";
import { LumaSigil, ProviderSigil } from "../../components/sigils";
import { useNav, usePrefs, useShallow, toast } from "../../lib/store";
import {
  askLumaStream,
  compareLumaStream,
  LUMA_QUESTIONS,
  AiUnavailable,
  aiConfigured,
  offlineReasonText,
} from "../../lib/ai";
import {
  PROVIDERS,
  PROVIDER_LIST,
  hasKey,
  type ProviderId,
} from "../../lib/providers";
import type { ChatMsg, DocWithContent } from "../../lib/types";
import { cx, uid } from "../../lib/utils";
import { RichText, clipQuote } from "./rich-text";
import type { LumaSeed } from "./companion-drawer";

interface CompareChoice {
  key: string;
  provider: ProviderId;
  model: string;
  label: string;
  keyed: boolean;
}

interface CompareRun {
  id: string;
  question: string;
  left: {
    provider: ProviderId;
    model: string;
    text: string;
    done: boolean;
    latencyMs?: number;
    error?: string;
  };
  right: {
    provider: ProviderId;
    model: string;
    text: string;
    done: boolean;
    latencyMs?: number;
    error?: string;
  };
}

function buildCompareChoices(): CompareChoice[] {
  const choices: CompareChoice[] = [];
  for (const p of PROVIDER_LIST) {
    const keyed = hasKey(p.id);
    const models = Array.from(
      new Set([
        p.defaultModel,
        ...(Object.values(p.defaultModelsByBot ?? {}).filter(Boolean) as string[]),
        ...p.knownFreeModels.slice(0, 4),
      ]),
    );
    for (const m of models) {
      const short = m.split("/").pop()?.replace(/:free$/, "") ?? m;
      choices.push({
        key: `${p.id}::${m}`,
        provider: p.id,
        model: m,
        label: `${p.label} · ${short}`,
        keyed,
      });
    }
  }
  return choices;
}

/* ---------- Luma — streaming chat + side-by-side Model Comparison ---------- */

export function LumaChat({
  doc,
  chapterIndex,
  selection,
  seed,
}: {
  doc: DocWithContent;
  chapterIndex: number;
  selection: string | null;
  seed?: LumaSeed | null;
}) {
  const { prefs, setPrefs } = usePrefs(
    useShallow((s) => ({ prefs: s.prefs, setPrefs: s.setPrefs })),
  );
  const go = useNav((s) => s.go);
  const motion = prefs.reader.motion;
  const serverOnline = aiConfigured();
  const storeKey = `lemniscate:luma:${doc.id}`;
  const chapterTitle =
    doc.contentJson.chapters[chapterIndex]?.title ?? "this chapter";

  const lumaPresets = useMemo(
    () => prefs.companionPresets.filter((p) => p.bot === "luma"),
    [prefs.companionPresets],
  );
  const activePresetId = prefs.activePresetByBot.luma ?? "";

  const [messages, setMessages] = useState<ChatMsg[]>(() => {
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (
          Array.isArray(parsed) &&
          parsed.every(
            (m): m is ChatMsg =>
              !!m &&
              typeof m === "object" &&
              (m as { role?: unknown }).role !== undefined &&
              typeof (m as { text?: unknown }).text === "string",
          )
        ) {
          return parsed;
        }
      }
    } catch {
      /* fresh thread */
    }
    return [
      {
        id: uid("m"),
        role: "assistant",
        at: Date.now(),
        text: `Hello, I’m Luma, reading “${doc.title}” beside you. Ask about this chapter, a passage, a word, or have me paint the scene.`,
      },
    ];
  });

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState<string | null>(null);
  const [lastOffline, setLastOffline] = useState<boolean | null>(null);
  const [lastReason, setLastReason] = useState("");

  /* Side-by-side Model Comparison state */
  const [compareMode, setCompareMode] = useState(false);
  const compareChoices = useMemo(
    () => (compareMode || serverOnline ? buildCompareChoices() : buildCompareChoices()),
    [compareMode, serverOnline],
  );
  const keyedChoices = useMemo(
    () => compareChoices.filter((c) => c.keyed),
    [compareChoices],
  );
  const availableChoices = keyedChoices.length > 0 ? keyedChoices : compareChoices;
  const [leftKey, setLeftKey] = useState<string>(() => availableChoices[0]?.key ?? "");
  const [rightKey, setRightKey] = useState<string>(
    () => availableChoices[1]?.key ?? availableChoices[0]?.key ?? "",
  );
  const [compareRuns, setCompareRuns] = useState<CompareRun[]>([]);

  useEffect(() => {
    if (!availableChoices.length) return;
    if (!availableChoices.some((c) => c.key === leftKey)) {
      setLeftKey(availableChoices[0]!.key);
    }
    if (!availableChoices.some((c) => c.key === rightKey)) {
      setRightKey((availableChoices[1] ?? availableChoices[0])!.key);
    }
  }, [availableChoices, leftKey, rightKey]);

  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => {
    endRef.current?.scrollIntoView({
      behavior: motion ? "smooth" : "auto",
      block: "end",
    });
  }, [messages, compareRuns, motion]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(storeKey, JSON.stringify(messages.slice(-30)));
      } catch {
        /* full */
      }
    }, 500);
    return () => clearTimeout(t);
  }, [messages, storeKey]);

  const pendingRef = useRef<Map<string, string>>(new Map());
  const flushTimer = useRef<number | null>(null);
  const flush = useCallback(() => {
    if (flushTimer.current != null) {
      window.clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    if (pendingRef.current.size === 0) return;
    const pending = pendingRef.current;
    pendingRef.current = new Map();
    setMessages((m) =>
      m.map((x) => {
        const chunk = pending.get(x.id);
        return chunk ? { ...x, text: x.text + chunk } : x;
      }),
    );
  }, []);

  useEffect(
    () => () => {
      if (flushTimer.current != null) window.clearTimeout(flushTimer.current);
      abortRef.current?.abort();
    },
    [],
  );

  const append = useCallback(
    (msgId: string, chunk: string) => {
      pendingRef.current.set(
        msgId,
        (pendingRef.current.get(msgId) ?? "") + chunk,
      );
      if (flushTimer.current == null) {
        flushTimer.current = window.setTimeout(flush, 80);
      }
    },
    [flush],
  );

  const runCompare = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || busy) return;
      const leftChoice = availableChoices.find((c) => c.key === leftKey) ?? availableChoices[0];
      const rightChoice =
        availableChoices.find((c) => c.key === rightKey) ??
        availableChoices[1] ??
        availableChoices[0];
      if (!leftChoice || !rightChoice) return;
      if (!hasKey(leftChoice.provider) || !hasKey(rightChoice.provider)) {
        toast("error", "Add a session API key in Settings → AI to compare live models.");
        return;
      }

      setInput("");
      const runId = uid("cmp");
      setCompareRuns((prev) => [
        ...prev,
        {
          id: runId,
          question: q,
          left: {
            provider: leftChoice.provider,
            model: leftChoice.model,
            text: "",
            done: false,
          },
          right: {
            provider: rightChoice.provider,
            model: rightChoice.model,
            text: "",
            done: false,
          },
        },
      ]);

      setBusy(true);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const history = messagesRef.current
        .filter((m) => m.text)
        .slice(-4)
        .map((m) => ({ role: m.role, text: m.text }));

      const runSide = async (
        side: "left" | "right",
        choice: CompareChoice,
      ) => {
        try {
          const res = await compareLumaStream(
            doc,
            chapterIndex,
            q,
            history,
            { provider: choice.provider, model: choice.model },
            (chunk) => {
              setCompareRuns((runs) =>
                runs.map((r) =>
                  r.id === runId
                    ? { ...r, [side]: { ...r[side], text: r[side].text + chunk } }
                    : r,
                ),
              );
            },
            ctrl.signal,
          );
          setCompareRuns((runs) =>
            runs.map((r) =>
              r.id === runId
                ? {
                    ...r,
                    [side]: {
                      ...r[side],
                      done: true,
                      latencyMs: res.latencyMs,
                    },
                  }
                : r,
            ),
          );
        } catch (e) {
          const msg = ctrl.signal.aborted
            ? "Stopped."
            : e instanceof Error
              ? e.message
              : "Model request failed.";
          setCompareRuns((runs) =>
            runs.map((r) =>
              r.id === runId
                ? { ...r, [side]: { ...r[side], done: true, error: msg } }
                : r,
            ),
          );
        }
      };

      try {
        await Promise.all([
          runSide("left", leftChoice),
          runSide("right", rightChoice),
        ]);
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
    },
    [busy, availableChoices, leftKey, rightKey, doc, chapterIndex],
  );

  const send = useCallback(
    async (question: string, forceSingle = false) => {
      if (compareMode && !forceSingle) {
        await runCompare(question);
        return;
      }
      const q = question.trim();
      if (!q || busy) return;
      setInput("");
      const userMsg: ChatMsg = {
        id: uid("m"),
        role: "user",
        text: q,
        at: Date.now(),
      };
      const botId = uid("m");
      setMessages((m) => [
        ...m,
        userMsg,
        { id: botId, role: "assistant", text: "", at: Date.now() },
      ]);
      setBusy(true);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLastOffline(null);
      try {
        const history = messagesRef.current
          .filter((m) => m.text)
          .map((m) => ({ role: m.role, text: m.text }));
        const res = await askLumaStream(
          doc,
          chapterIndex,
          q,
          history,
          (chunk) => append(botId, chunk),
          ctrl.signal,
        );
        flush();
        setModel(res.model ?? null);
        setLastOffline(res.offline);
        setLastReason(res.offline ? offlineReasonText(res.reason) : "");
      } catch (e) {
        flush();
        if (ctrl.signal.aborted) {
          setMessages((m) =>
            m.map((x) =>
              x.id === botId && !x.text ? { ...x, text: "_Stopped._" } : x,
            ),
          );
        } else {
          const msg =
            e instanceof AiUnavailable
              ? e.message
              : "Luma lost the thread for a moment. Try again?";
          setMessages((m) =>
            m.map((x) => (x.id === botId && !x.text ? { ...x, text: msg } : x)),
          );
          if (e instanceof AiUnavailable) toast("error", msg);
        }
      } finally {
        flush();
        abortRef.current = null;
        setBusy(false);
      }
    },
    [compareMode, runCompare, busy, doc, chapterIndex, append, flush],
  );

  // Seeded questions: Scene Atlas places into composer; inline Reader AI toolbar auto-sends.
  useEffect(() => {
    if (!seed || busy) return;
    if (seed.autoSend) {
      if (compareMode) setCompareMode(false);
      void send(seed.question, true);
    } else {
      setInput(seed.question);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed?.nonce]);

  const regenerate = useCallback(() => {
    const lastUser = [...messagesRef.current]
      .reverse()
      .find((m) => m.role === "user");
    if (!lastUser || busy) return;
    const idx = messagesRef.current.findIndex((x) => x.id === lastUser.id);
    const trimmed = messagesRef.current.slice(0, idx);
    messagesRef.current = trimmed;
    setMessages(trimmed);
    void send(lastUser.text);
  }, [busy, send]);

  const clearThread = useCallback(() => {
    setMessages([
      {
        id: uid("m"),
        role: "assistant",
        at: Date.now(),
        text: `Fresh page. What shall we look at in “${chapterTitle}”?`,
      },
    ]);
    setCompareRuns([]);
    setModel(null);
    setLastOffline(null);
    try {
      localStorage.removeItem(storeKey);
    } catch {
      /* ignore */
    }
  }, [chapterTitle, storeKey]);

  const autosize = (el: HTMLTextAreaElement) => {
    el.style.height = "auto";
    el.style.height = Math.min(140, el.scrollHeight) + "px";
  };

  return (
    <div className="flex flex-col h-full">
      {/* header */}
      <div className="px-4 sm:px-5 py-3 border-b border-ink-700 shrink-0 bg-ink-875 space-y-2.5">
        <div className="flex items-center gap-3">
          <span
            className={cx(
              "w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors",
              busy
                ? "border-gold-500 bg-gold-500/15 text-gold-400"
                : "border-gold-700/45 bg-gold-500/10 text-gold-500",
            )}
          >
            <LumaSigil size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-display text-mist-100 flex items-center gap-2 leading-tight">
              Luma
              {model ? (
                <span className="text-[10px] font-mono text-mist-500 truncate max-w-32">
                  {model}
                </span>
              ) : (
                <Badge tone={serverOnline ? "gold" : "muted"}>
                  {serverOnline ? "online" : "Anchor engine"}
                </Badge>
              )}
            </p>
            <p className="text-[11px] text-mist-500 truncate mt-0.5">
              grounded in “{chapterTitle}”
            </p>
          </div>
          <IconBtn
            label={compareMode ? "Return to single chat" : "Compare two models side-by-side"}
            onClick={() => setCompareMode((v) => !v)}
            active={compareMode}
          >
            <Columns className="w-4 h-4" />
          </IconBtn>
          <IconBtn label="Clear conversation" onClick={clearThread}>
            <Eraser className="w-4 h-4" />
          </IconBtn>
        </div>

        {/* Persona preset bar */}
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-mist-500 shrink-0" />
          <select
            aria-label="Luma persona preset"
            value={activePresetId}
            onChange={(e) => {
              const next = e.target.value;
              const copy = { ...prefs.activePresetByBot };
              if (next) copy.luma = next;
              else delete copy.luma;
              setPrefs({ activePresetByBot: copy });
            }}
            className="flex-1 h-7 rounded-md border border-ink-700 bg-ink-850 px-2 text-[11px] text-mist-200 truncate"
          >
            <option value="">Default editorial persona</option>
            {lumaPresets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (temp {p.temperature.toFixed(1)})
              </option>
            ))}
          </select>
        </div>

        {/* Side-by-side model selectors when Compare mode is active */}
        {compareMode && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <select
              aria-label="Model A for comparison"
              value={leftKey}
              onChange={(e) => setLeftKey(e.target.value)}
              className="h-7 rounded-md border border-ink-700 bg-ink-850 px-2 text-[11px] text-mist-200 truncate"
            >
              {availableChoices.map((c) => (
                <option key={c.key} value={c.key}>
                  A: {c.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Model B for comparison"
              value={rightKey}
              onChange={(e) => setRightKey(e.target.value)}
              className="h-7 rounded-md border border-ink-700 bg-ink-850 px-2 text-[11px] text-mist-200 truncate"
            >
              {availableChoices.map((c) => (
                <option key={c.key} value={c.key}>
                  B: {c.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Transcript or Compare view */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
        {compareMode ? (
          <>
            {keyedChoices.length === 0 ? (
              <div className="rounded-xl border border-ink-700 bg-ink-875 p-4 text-center space-y-2.5">
                <Columns className="w-6 h-6 text-gold-500 mx-auto" />
                <p className="text-sm font-display text-mist-100">
                  Compare two live models side-by-side
                </p>
                <p className="text-xs text-mist-500 leading-relaxed">
                  Add a session API key for Gemini, OpenRouter, xAI, Groq, Mistral,
                  or Cerebras to stream two models simultaneously on the same passage.
                </p>
                <Button
                  size="xs"
                  variant="gold"
                  onClick={() => go("settings", { sub: "ai" })}
                >
                  Configure AI keys
                </Button>
              </div>
            ) : compareRuns.length === 0 ? (
              <p className="text-xs text-mist-500 text-center py-6 leading-relaxed">
                Ask any question below to stream both selected models side-by-side
                on “{chapterTitle}”.
              </p>
            ) : (
              compareRuns.map((run) => (
                <div key={run.id} className="space-y-2.5">
                  <div className="flex justify-end">
                    <div className="max-w-[90%] rounded-xl px-3 py-2 text-xs bg-ink-750 border border-ink-600 text-mist-100">
                      {run.question}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    {(["left", "right"] as const).map((side, idx) => {
                      const col = run[side];
                      const short = col.model.split("/").pop()?.replace(/:free$/, "") ?? col.model;
                      return (
                        <div
                          key={side}
                          className="rounded-xl border border-ink-700 bg-ink-850 overflow-hidden"
                        >
                          <div className="px-3 py-2 border-b border-ink-700/80 bg-ink-875/70 flex items-center gap-2 text-[11px]">
                            <ProviderSigil
                              provider={col.provider}
                              size={14}
                              className="text-gold-500 shrink-0"
                            />
                            <span className="font-mono text-mist-200 truncate">
                              {idx === 0 ? "A" : "B"} · {PROVIDERS[col.provider].label} / {short}
                            </span>
                            {col.latencyMs !== undefined && (
                              <span className="ml-auto font-mono text-[10px] text-mist-500 tabular-nums">
                                {(col.latencyMs / 1000).toFixed(1)}s
                              </span>
                            )}
                          </div>
                          <div className="p-3 text-xs leading-relaxed text-mist-300">
                            {col.error ? (
                              <p className="text-danger-400">{col.error}</p>
                            ) : col.text ? (
                              <RichText text={col.text} />
                            ) : (
                              <span className="text-mist-500">Streaming…</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </>
        ) : (
          messages.map((m, i) => {
            const isLast = i === messages.length - 1;
            const streaming = busy && isLast && m.role === "assistant";
            return m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-[13px] leading-relaxed bg-ink-750 border border-ink-600 text-mist-100 whitespace-pre-wrap">
                  {m.text}
                </div>
              </div>
            ) : (
              <div key={m.id} className="group">
                <div className="rounded-2xl border border-gold-500/30 bg-ink-850 px-4 py-3.5 text-[13px] leading-relaxed text-mist-300">
                  {!m.text ? (
                    <span
                      className="text-xs text-mist-500 py-1 block"
                      aria-label="Luma is thinking"
                    >
                      Reading the passage…
                    </span>
                  ) : (
                    <RichText text={m.text} />
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1.5 pl-1 min-h-6">
                  {m.text && !streaming && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            .writeText(m.text)
                            .then(() => toast("success", "Copied to clipboard."))
                            .catch(() => toast("error", "Clipboard access was denied."));
                        }}
                        className="text-[10px] font-body font-medium uppercase tracking-[0.14em] text-mist-600 hover:text-gold-300 inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                      >
                        <CopySimple className="w-3 h-3" />
                        Copy
                      </button>
                      {isLast && !busy && (
                        <button
                          type="button"
                          onClick={regenerate}
                          className="text-[10px] font-body font-medium uppercase tracking-[0.14em] text-mist-600 hover:text-gold-300 inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                        >
                          <ArrowsClockwise className="w-3 h-3" />
                          Regenerate
                        </button>
                      )}
                      {lastOffline !== null && isLast && (
                        <span className="text-[10px] font-body text-mist-600 ml-auto">
                          {lastOffline
                            ? `Anchor engine (${lastReason || "offline"})`
                            : "live model"}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}

        <div ref={endRef} />
      </div>

      {/* ask about the reader selection */}
      {selection && !busy && (
        <div className="px-4 sm:px-5 pb-2 shrink-0">
          <button
            onClick={() =>
              void send(`Explain this passage: “${clipQuote(selection)}”`)
            }
            className="w-full flex items-center gap-2.5 rounded-xl border border-gold-700/50 bg-gold-500/7 px-3 py-2.5 text-left hover:bg-gold-500/13 hover:border-gold-600/70 transition-all press"
          >
            <Quotes className="w-4 h-4 text-gold-400 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-body font-medium uppercase tracking-[0.14em] text-gold-400">
                Ask about your selection
              </span>
              <span className="block text-xs text-mist-400 italic font-literata truncate mt-0.5">
                “{selection}”
              </span>
            </span>
          </button>
        </div>
      )}

      {/* quick prompts */}
      <div className="px-4 sm:px-5 pb-2 shrink-0">
        <div
          className="flex gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1"
          style={{ scrollbarWidth: "none" }}
        >
          {LUMA_QUESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void send(s)}
              disabled={busy}
              className="shrink-0 text-[11px] font-medium px-2.5 py-1.5 rounded-lg border border-ink-700 bg-ink-875 text-mist-400 hover:border-gold-600/60 hover:text-mist-100 hover:bg-ink-800 transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* composer */}
      <form
        className="px-4 sm:px-5 pb-5 pt-1.5 shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <div className="flex items-end gap-2 rounded-xl border border-ink-600 bg-ink-850 focus-within:border-gold-600 focus-within:shadow-[0_0_0_3px_var(--acc-soft)] transition-all p-2">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              autosize(e.target);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            placeholder={
              compareMode
                ? "Ask both models to compare responses…"
                : "Ask about the text…"
            }
            aria-label="Ask Luma"
            className="flex-1 bg-transparent resize-none outline-none text-sm text-mist-100 placeholder:text-mist-500 max-h-35 px-2 py-1.5 leading-relaxed"
          />
          {busy ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              aria-label="Stop answer"
              onClick={() => abortRef.current?.abort()}
            >
              <StopCircle className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="gold"
              size="sm"
              aria-label="Send question"
              disabled={!input.trim()}
            >
              <PaperPlaneTilt className="w-4 h-4" />
            </Button>
          )}
        </div>
        <p className="text-[10px] text-mist-600 mt-1.5 px-1 hidden sm:block">
          Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </div>
  );
}
