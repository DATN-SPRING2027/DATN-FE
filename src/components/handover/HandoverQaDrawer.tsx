"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { ChatIcon, CloseLineIcon } from "@/icons";
import type { HandoverSummaryDto } from "@/lib/queries/handovers/handover.types";
import HandoverQaPanel from "./HandoverQaPanel";

export default function HandoverQaDrawer({
  isOpen,
  onClose,
  title,
  closeLabel,
  projectId,
  handover,
  sourceTitles,
  hasOnlyTaskNoteSources,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  projectId: string;
  handover: HandoverSummaryDto;
  sourceTitles?: Record<string, string>;
  hasOnlyTaskNoteSources?: boolean;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    const raf = requestAnimationFrame(() => {
      panelRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex justify-end">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-gray-950/40 backdrop-blur-[2px] transition-opacity dark:bg-gray-950/65"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative z-10 flex h-full w-full max-w-xl flex-col border-s border-gray-200 bg-gray-50 shadow-theme-xl focus:outline-none dark:border-gray-800 dark:bg-gray-950"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 bg-white px-5 py-4 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 ring-1 ring-brand-200/70 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
              <ChatIcon className="size-4" aria-hidden="true" />
            </span>
            <h2
              id={titleId}
              className="truncate text-base font-semibold text-gray-900 dark:text-white"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-gray-100 text-gray-500 transition-colors hover:bg-gray-200 hover:text-gray-900 focus-visible:ring-3 focus-visible:ring-brand-500/20 focus-visible:outline-none dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
          >
            <CloseLineIcon className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <HandoverQaPanel
            projectId={projectId}
            handover={handover}
            sourceTitles={sourceTitles}
            hasOnlyTaskNoteSources={hasOnlyTaskNoteSources}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
