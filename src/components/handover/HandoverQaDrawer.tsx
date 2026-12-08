"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { ChatIcon, CloseLineIcon } from "@/icons";
import type { HandoverSummaryDto } from "@/lib/queries/handovers/handover.types";
import HandoverQaPanel, {
  buildHandoverQaScopeKey,
  useScopedHandoverQaSession,
  type HandoverQaActorRole,
  type HandoverQaSessionController,
  type HandoverQaSessionState,
} from "./HandoverQaPanel";

const DRAWER_FOCUSABLE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getDrawerFocusables(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(DRAWER_FOCUSABLE_SELECTOR),
  ).filter((el) => {
    if (el.hasAttribute("disabled") || el.tabIndex === -1) return false;
    if (el.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
    if (typeof window !== "undefined") {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") {
        return false;
      }
    }
    return true;
  });
}

export default function HandoverQaDrawer({
  isOpen,
  onClose,
  title,
  closeLabel,
  projectId,
  organizationId,
  currentUserId,
  handover,
  actorRole = "COORDINATOR",
  sourceTitles,
  sourceCount,
  hasOnlyTaskNoteSources,
  session,
  sessionState,
  onSessionStateChange,
  onJumpSources,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  projectId: string;
  organizationId?: string;
  currentUserId?: string;
  handover: HandoverSummaryDto;
  actorRole?: HandoverQaActorRole;
  sourceTitles?: Record<string, string>;
  sourceCount?: number;
  hasOnlyTaskNoteSources?: boolean;
  session?: HandoverQaSessionController;
  sessionState?: HandoverQaSessionState;
  onSessionStateChange?: (
    updater: (prev: HandoverQaSessionState) => HandoverQaSessionState,
  ) => void;
  onJumpSources?: () => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const scopeKey = buildHandoverQaScopeKey(handover, {
    userId: currentUserId,
    organizationId,
    projectId,
    actorRole,
  });
  const hasController = Boolean(session);
  const isLegacyControlled =
    !hasController && Boolean(sessionState && onSessionStateChange);
  const fallbackSession = useScopedHandoverQaSession(
    scopeKey,
    !hasController && !isLegacyControlled,
  );
  const activeSessionController = hasController ? session : fallbackSession;

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      wasOpenRef.current = true;
    } else if (!isOpen && wasOpenRef.current) {
      const previous = returnFocusRef.current;
      returnFocusRef.current = null;
      wasOpenRef.current = false;
      if (previous && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab" && panelRef.current) {
        const focusables = getDrawerFocusables(panelRef.current);
        if (focusables.length === 0) {
          event.preventDefault();
          panelRef.current.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !panelRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !panelRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    const raf = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getDrawerFocusables(panel);
      (focusables[0] ?? panel).focus({ preventScroll: true });
    });

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-99999 flex justify-end">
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
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-gray-100 text-gray-600 transition-colors hover:bg-gray-200 hover:text-gray-900 focus-visible:ring-3 focus-visible:ring-brand-500/20 focus-visible:outline-none dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
          >
            <CloseLineIcon className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3 sm:p-4">
          <HandoverQaPanel
            projectId={projectId}
            organizationId={organizationId}
            currentUserId={currentUserId}
            handover={handover}
            actorRole={actorRole}
            variant="chat"
            compact
            sourceTitles={sourceTitles}
            sourceCount={sourceCount}
            hasOnlyTaskNoteSources={hasOnlyTaskNoteSources}
            session={isLegacyControlled ? undefined : activeSessionController}
            sessionState={isLegacyControlled ? sessionState : undefined}
            onSessionStateChange={
              isLegacyControlled ? onSessionStateChange : undefined
            }
            onJumpSources={onJumpSources}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
