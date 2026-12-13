import React, { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";

const noticeKey = "imt_research_notice_dismissed";
const displayTime = 15_000;

export default function ResearchNotice() {
  const [visible, setVisible] = useState(() => {
    try { return sessionStorage.getItem(noticeKey) !== "1"; } catch { return true; }
  });

  const close = useCallback(() => {
    try { sessionStorage.setItem(noticeKey, "1"); } catch {}
    setVisible(false);
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    const timeout = setTimeout(close, displayTime);
    return () => clearTimeout(timeout);
  }, [visible, close]);

  if (!visible) return null;
  return (
    <aside aria-label="Research disclaimer" className="fixed z-[60] bottom-[max(12px,env(safe-area-inset-bottom))] inset-x-3 sm:left-auto sm:right-4 sm:w-[375px] flex items-start gap-2 border border-border-default border-l-2 border-l-accent-primary bg-surface px-3 py-2">
      <div role="status" className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-text-primary">Research use only</p>
        <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">Data may be delayed or historical. This is not investment advice.</p>
      </div>
      <button data-terminal-control="icon" type="button" aria-label="Dismiss research disclaimer" onClick={close}
        className="shrink-0 inline-grid place-items-center min-w-11 min-h-11 rounded text-text-muted hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary">
        <X size={17} aria-hidden="true" />
      </button>
    </aside>
  );
}
