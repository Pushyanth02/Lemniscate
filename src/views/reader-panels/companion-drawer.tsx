import { X } from "@phosphor-icons/react";
import { IconBtn, Sheet, Tabs } from "../../components/ui";
import { LumaSigil, OuroSigil, AnkaaSigil } from "../../components/sigils";
import type { DocWithContent } from "../../lib/types";
import { cx } from "../../lib/utils";
import { LumaChat } from "./luma-chat";
import { OuroPanel } from "./ouro-panel";
import { AnkaaPanel } from "./ankaa-panel";

/* ================= Companion workbench (Luma + Ouro + Ankaa) ================= */

export type CompanionTab = "luma" | "ouro" | "ankaa";

export interface LumaSeed {
  question: string;
  nonce: number;
  autoSend?: boolean;
}

export function CompanionDrawer({
  open,
  onClose,
  doc,
  chapterIndex,
  tab,
  setTab,
  selection,
  seed,
  docked = false,
  topOffsetClass = "top-28 h-[calc(100vh-7rem)]",
}: {
  open: boolean;
  onClose: () => void;
  doc: DocWithContent;
  chapterIndex: number;
  tab: CompanionTab;
  setTab: (t: CompanionTab) => void;
  selection: string | null;
  seed?: LumaSeed | null;
  /** When true (desktop lg+), renders as a docked split-pane column alongside the reader text. */
  docked?: boolean;
  topOffsetClass?: string;
}) {
  const tabHeader = (
    <Tabs
      value={tab}
      onChange={(id) => setTab(id as CompanionTab)}
      tabs={[
        {
          id: "luma",
          label: "Luma",
          icon: <LumaSigil size={15} />,
        },
        {
          id: "ouro",
          label: "Ouro",
          icon: <OuroSigil size={15} />,
        },
        {
          id: "ankaa",
          label: "Ankaa",
          icon: <AnkaaSigil size={15} />,
        },
      ]}
    />
  );

  const panels = (
    <>
      <div
        className={cx("flex flex-col h-full", tab !== "luma" && "hidden")}
        aria-hidden={tab !== "luma"}
      >
        <LumaChat
          key={doc.id}
          doc={doc}
          chapterIndex={chapterIndex}
          selection={selection}
          seed={seed}
        />
      </div>
      <div
        className={cx("flex flex-col h-full", tab !== "ouro" && "hidden")}
        aria-hidden={tab !== "ouro"}
      >
        <OuroPanel key={doc.id} doc={doc} chapterIndex={chapterIndex} />
      </div>
      <div
        className={cx("flex flex-col h-full", tab !== "ankaa" && "hidden")}
        aria-hidden={tab !== "ankaa"}
      >
        <AnkaaPanel key={doc.id} doc={doc} />
      </div>
    </>
  );

  if (docked) {
    return (
      <aside
        aria-label="Reading companions"
        className={cx(
          "w-[388px] xl:w-[420px] shrink-0 border-l border-ink-700 bg-ink-850 text-mist-100 sticky flex-col overflow-hidden",
          topOffsetClass,
          open ? "flex" : "hidden",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-ink-700 shrink-0">
          {tabHeader}
          <IconBtn label="Close companion panel" onClick={onClose} className="w-8 h-8">
            <X className="w-4 h-4" />
          </IconBtn>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">{panels}</div>
      </aside>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="right"
      width="max-w-lg"
      title={tabHeader}
    >
      {panels}
    </Sheet>
  );
}
