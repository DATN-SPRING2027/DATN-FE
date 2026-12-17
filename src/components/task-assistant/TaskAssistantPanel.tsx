"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { tr } from "@/i18n/tr";
import { ApiError } from "@/lib/api-client";
import {
  AlertCircleIcon,
  CloseLineIcon,
  PaperPlaneIcon,
  RefreshIcon,
  SparkleIcon,
  StopSquareIcon,
  TrashBinIcon,
} from "@/icons";
import { formatHandoverTaskStatus } from "@/components/handover/handover-ui.utils";
import { useTaskAssistantSession } from "@/lib/queries/task-assistant/useTaskAssistant";
import type { TaskAssistantSuggestedQuestionId } from "@/lib/queries/task-assistant/task-assistant.types";
import TaskAssistantMessageCard from "./TaskAssistantMessageCard";

export interface TaskAssistantPanelProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  taskId: string;
  taskKey: string;
  taskTitle: string;
  returnUrl: string;
  /** Client fingerprint of live Task state (status|assigneeId|updatedAt) so edits refresh context. */
  clientTaskVersionHint: string;
  /** Optional trigger element ref to restore focus when the modal drawer closes (F02). */
  returnFocusToRef?: RefObject<HTMLElement | null>;
}

const DIALOG_FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(root: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    root.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE_SELECTOR),
  );
  return candidates.filter((el) => {
    if (el.getAttribute("aria-hidden") === "true") return false;
    const style =
      typeof window !== "undefined" ? window.getComputedStyle(el) : null;
    if (style && (style.display === "none" || style.visibility === "hidden")) {
      return false;
    }
    return true;
  });
}

const DEFAULT_SUGGESTED_QUESTIONS: readonly TaskAssistantSuggestedQuestionId[] = [
  "objective",
  "blockers",
  "technical_decisions",
  "related_docs",
  "missing_info",
  "new_assignee_start",
];

const SUGGESTED_FALLBACKS: Readonly<
  Record<TaskAssistantSuggestedQuestionId, string>
> = {
  objective: "What is the objective of this Task?",
  next_steps: "What needs to be completed?",
  related_docs: "Which documents are related?",
  technical_decisions: "What technical decisions are documented?",
  blockers: "What blockers currently exist?",
  dependencies: "What dependencies must be understood?",
  approved_version: "Which approved version should be followed?",
  missing_info: "What information is missing?",
  new_assignee_start: "Where should a new assignee begin?",
  historical_decision: "What relevant historical decision exists?",
};

export default function TaskAssistantPanel({
  isOpen,
  onClose,
  projectId,
  taskId,
  taskKey,
  taskTitle,
  returnUrl,
  clientTaskVersionHint,
  returnFocusToRef,
}: TaskAssistantPanelProps) {
  const t = useTranslations("taskAssistant");
  const tShared = useTranslations("aiShared");
  const tCommon = useTranslations("common");
  const localeCode = tr(tCommon, "localeCode", "en") === "vi" ? "vi" : "en";
  const draftScopeKey = `${projectId}:${taskId}`;
  const [draftState, setDraftState] = useState<{
    scopeKey: string;
    value: string;
  }>({ scopeKey: draftScopeKey, value: "" });
  const draft = draftState.scopeKey === draftScopeKey ? draftState.value : "";
  const setDraft = (value: string) =>
    setDraftState({ scopeKey: draftScopeKey, value });
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dialogPanelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const session = useTaskAssistantSession({
    projectId,
    taskId,
    isOpen,
    clientTaskVersionHint,
  });

  // F02: Capture triggering element on open, focus drawer input, and restore
  // focus to trigger on close (or unmount while open).
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const active =
        typeof document !== "undefined"
          ? (document.activeElement as HTMLElement | null)
          : null;
      previousFocusRef.current =
        returnFocusToRef?.current ??
        (active && active !== document.body ? active : null);
      wasOpenRef.current = true;
    }
    if (isOpen) {
      const target =
        textareaRef.current && !textareaRef.current.disabled
          ? textareaRef.current
          : dialogPanelRef.current;
      target?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const restoreTarget =
        returnFocusToRef?.current ?? previousFocusRef.current;
      previousFocusRef.current = null;
      if (restoreTarget && restoreTarget.isConnected) {
        restoreTarget.focus();
      }
    }
  }, [isOpen, taskId, returnFocusToRef]);

  // F02: Mark background siblings inert/aria-hidden while modal drawer is open
  // so focus and assistive tech cannot escape to underlying modals behind backdrop.
  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    const overlayEl = overlayRef.current;
    const modified: Array<{
      el: HTMLElement;
      prevInert: boolean;
      prevAriaHidden: string | null;
    }> = [];
    for (const child of Array.from(document.body.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (overlayEl && (child === overlayEl || child.contains(overlayEl))) {
        continue;
      }
      modified.push({
        el: child,
        prevInert: Boolean((child as HTMLElement & { inert?: boolean }).inert),
        prevAriaHidden: child.getAttribute("aria-hidden"),
      });
      (child as HTMLElement & { inert?: boolean }).inert = true;
      child.setAttribute("aria-hidden", "true");
    }
    return () => {
      for (const entry of modified) {
        (entry.el as HTMLElement & { inert?: boolean }).inert = entry.prevInert;
        if (entry.prevAriaHidden === null) {
          entry.el.removeAttribute("aria-hidden");
        } else {
          entry.el.setAttribute("aria-hidden", entry.prevAriaHidden);
        }
      }
    };
  }, [isOpen]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session.turns.length]);

  // F02: Modal focus trap (Tab / Shift+Tab loop inside drawer) + Escape closes drawer only.
  useEffect(() => {
    if (!isOpen) return;
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        session.cancelInFlight();
        onClose();
        return;
      }
      if (event.key === "Tab") {
        const panel = dialogPanelRef.current;
        if (!panel) return;
        const focusable = getFocusableElements(panel);
        if (focusable.length === 0) {
          event.preventDefault();
          event.stopPropagation();
          panel.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!active || !panel.contains(active)) {
          event.preventDefault();
          event.stopPropagation();
          (event.shiftKey ? last : first).focus();
          return;
        }
        if (event.shiftKey && (active === first || active === panel)) {
          event.preventDefault();
          event.stopPropagation();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          event.stopPropagation();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown, true);
    };
  }, [isOpen, onClose, session]);

  if (!isOpen) {
    return null;
  }

  const ctx = session.contextQuery.data;
  const ctxError = session.contextQuery.error;
  const isContextUnauthorized =
    ctxError instanceof ApiError &&
    (ctxError.status === 401 ||
      ctxError.status === 403 ||
      ctxError.status === 404);

  const suggestedIds = (
    ctx?.suggestedQuestions?.slice(0, 6) ?? DEFAULT_SUGGESTED_QUESTIONS
  );

  const handleSubmit = (event?: FormEvent) => {
    event?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || session.isGenerating || isContextUnauthorized) return;
    setDraft("");
    void session.ask(trimmed);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const handleSuggestedClick = (id: TaskAssistantSuggestedQuestionId) => {
    if (session.isGenerating || isContextUnauthorized) return;
    const label = tr(t, `suggested.${id}`, SUGGESTED_FALLBACKS[id]);
    void session.ask(label);
  };

  const panelContent = (
    <div
      ref={overlayRef}
      data-testid="task-assistant-overlay"
      className="fixed inset-0 z-999999 flex justify-end"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={() => {
          session.cancelInFlight();
          onClose();
        }}
        className="fixed inset-0 bg-gray-950/35 backdrop-blur-[1px] transition-opacity"
      />
      <div
        ref={dialogPanelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-assistant-dialog-title"
        tabIndex={-1}
        data-testid="task-assistant-panel"
        className="relative z-10 flex h-dvh w-full max-w-md flex-col border-s border-gray-200 bg-gray-50 shadow-theme-xl focus:outline-none dark:border-gray-800 dark:bg-gray-950"
      >
      {/* Header */}
      <header className="flex shrink-0 items-start justify-between gap-2 border-b border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-gray-900">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <SparkleIcon
              className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400"
              aria-hidden="true"
            />
            <h2
              id="task-assistant-dialog-title"
              className="truncate text-sm font-semibold text-gray-900 dark:text-white"
            >
              {tr(t, "title", "Task Assistant")}
            </h2>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-gray-500 dark:text-gray-400">
            {tr(t, "subtitle", "Contextual Task Q&A (read-only)")}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {session.turns.length > 0 && (
            <button
              type="button"
              onClick={session.clearConversation}
              title={tr(t, "actions.clearConversation", "Clear")}
              aria-label={tr(t, "actions.clearConversation", "Clear")}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-gray-200 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
            >
              <TrashBinIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void session.refreshContext()}
            title={tr(t, "refreshContextAria", "Refresh live Task context")}
            aria-label={tr(t, "refreshContextAria", "Refresh live Task context")}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-gray-200 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
          >
            <RefreshIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              session.cancelInFlight();
              onClose();
            }}
            aria-label={tr(t, "closePanelAria", "Close Task Assistant")}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-gray-200 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
          >
            <CloseLineIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Live Task Context Header */}
      <div
        data-testid="task-assistant-context-header"
        className="shrink-0 space-y-2 border-b border-gray-200 bg-white/80 px-4 py-2.5 text-start dark:border-gray-800 dark:bg-gray-900/70"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-gray-700 dark:bg-gray-800 dark:text-gray-200">
              {ctx?.task.key ?? taskKey}
            </span>
            <p className="truncate text-xs font-medium text-gray-900 dark:text-gray-100">
              {ctx?.task.title ?? taskTitle}
            </p>
          </div>
          {ctx?.context.contextRevision && (
            <span className="shrink-0 font-mono text-[10px] text-gray-500 tabular-nums dark:text-gray-400">
              v{ctx.task.version}
            </span>
          )}
        </div>

        {session.contextQuery.isLoading ? (
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {tr(t, "states.loadingContext", "Loading live Task context…")}
          </p>
        ) : ctx ? (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded bg-blue-light-50 px-1.5 py-0.5 font-medium text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-300">
              {tr(t, "header.statusLabel", "Status")}:{" "}
              {formatHandoverTaskStatus(ctx.task.status, localeCode)}
            </span>
            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-gray-700 dark:bg-gray-800 dark:text-gray-300">
              {tr(t, "header.assigneeLabel", "Assignee")}:{" "}
              {ctx.task.assigneeName ?? tr(t, "header.unassigned", "Unassigned")}
            </span>
            {ctx.task.dueDate && (
              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-gray-700 tabular-nums dark:bg-gray-800 dark:text-gray-300">
                {tr(t, "header.dueDateLabel", "Due date")}:{" "}
                {ctx.task.dueDate.slice(0, 10)}
              </span>
            )}
            {ctx.linkedSources.length > 0 && (
              <span className="rounded bg-success-50 px-1.5 py-0.5 font-medium text-success-700 tabular-nums dark:bg-success-500/15 dark:text-success-300">
                {tr(
                  t,
                  "header.linkedSourcesCount",
                  `${ctx.linkedSources.length} linked approved source(s)`,
                  { count: ctx.linkedSources.length },
                )}
              </span>
            )}
            {ctx.handoverRelations.length > 0 && (
              <span className="rounded bg-brand-50 px-1.5 py-0.5 font-medium text-brand-700 tabular-nums dark:bg-brand-500/15 dark:text-brand-300">
                {tr(
                  t,
                  "header.handoverLinked",
                  `${ctx.handoverRelations.length} linked handover(s)`,
                  { count: ctx.handoverRelations.length },
                )}
              </span>
            )}
            {ctx.unreviewedNotesCount > 0 && (
              <p className="w-full text-[11px] text-warning-800 dark:text-warning-300">
                {tr(
                  t,
                  "header.unreviewedNotesNotice",
                  `${ctx.unreviewedNotesCount} unreviewed Task Note(s) excluded from verified decisions`,
                  { count: ctx.unreviewedNotesCount },
                )}
              </p>
            )}
          </div>
        ) : null}
      </div>

      {/* Stale revision banner */}
      {session.hasStaleTurns && (
        <div
          role="status"
          data-testid="task-assistant-stale-banner"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-warning-200 bg-warning-50 px-4 py-2 text-[11px] text-warning-900 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-200"
        >
          <span>
            {tr(
              t,
              "states.staleBanner",
              "This Task changed since earlier answers below. Ask again for the latest state.",
            )}
          </span>
        </div>
      )}

      {/* Body / Conversation Timeline */}
      <div className="custom-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {isContextUnauthorized ? (
          <div
            role="alert"
            data-testid="task-assistant-unauthorized"
            className="rounded-lg border border-error-200 bg-error-50 p-3 text-start text-xs text-error-800 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {tr(t, "states.unauthorizedTitle", "Task Assistant unavailable")}
                </p>
                <p>
                  {tr(
                    t,
                    "states.unauthorizedDescription",
                    "You do not have active Project membership or permission to use Task Assistant for this Task.",
                  )}
                </p>
              </div>
            </div>
          </div>
        ) : ctxError ? (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-warning-200 bg-warning-50 p-3 text-start text-xs text-warning-900 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-200"
          >
            <p className="font-semibold">
              {tr(
                t,
                "states.unavailableTitle",
                "Task Assistant temporarily unavailable",
              )}
            </p>
            <p>
              {tr(
                t,
                "states.unavailableDescription",
                "Could not reach the assistant service. Try again in a moment.",
              )}
            </p>
            <button
              type="button"
              onClick={() => void session.refreshContext()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-warning-300 bg-white px-2.5 py-1 text-xs font-medium text-warning-900 hover:bg-warning-100 dark:border-warning-500/40 dark:bg-gray-900 dark:text-warning-200"
            >
              <RefreshIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr(t, "actions.retry", "Try again")}</span>
            </button>
          </div>
        ) : session.turns.length === 0 ? (
          <div
            data-testid="task-assistant-empty"
            className="space-y-3 py-2 text-start"
          >
            <div className="rounded-xl border border-gray-200 bg-white p-3.5 dark:border-gray-800 dark:bg-gray-900">
              <p className="text-xs font-semibold text-gray-900 dark:text-white">
                {tr(t, "states.emptyTitle", "Ask about this Task")}
              </p>
              <p className="mt-1 text-xs leading-5 text-gray-600 dark:text-gray-400">
                {tr(
                  t,
                  "states.emptyDescription",
                  "Get live operational facts from this Task separated clearly from cited, approved Project knowledge.",
                )}
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                {tr(t, "suggested.heading", "Suggested questions")}
              </p>
              <div className="flex flex-col gap-1.5">
                {suggestedIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    data-testid={`task-assistant-suggested-${id}`}
                    onClick={() => handleSuggestedClick(id)}
                    className="cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-2 text-start text-xs font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50/60 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/10 dark:hover:text-brand-300"
                  >
                    {tr(t, `suggested.${id}`, SUGGESTED_FALLBACKS[id])}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {session.turns.map((turn) => (
              <TaskAssistantMessageCard
                key={turn.id}
                projectId={projectId}
                returnUrl={returnUrl}
                turn={turn}
                currentContextRevision={session.currentContextRevision}
                onRetry={(q) => void session.ask(q)}
              />
            ))}
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 space-y-2 border-t border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
      >
        <label htmlFor="task-assistant-input" className="sr-only">
          {tr(t, "composer.label", "Ask about this Task")}
        </label>
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            id="task-assistant-input"
            data-testid="task-assistant-input"
            rows={2}
            maxLength={2000}
            value={draft}
            disabled={isContextUnauthorized}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={tr(
              t,
              "composer.placeholder",
              "Ask about status, blockers, documented decisions, or where to start…",
            )}
            className="min-w-0 flex-1 resize-none rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100 dark:placeholder:text-gray-400"
          />

          {session.isGenerating ? (
            <button
              type="button"
              data-testid="task-assistant-cancel-btn"
              onClick={session.cancelInFlight}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-error-300 bg-error-50 px-3 text-xs font-semibold text-error-700 transition-colors hover:bg-error-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-error-500 dark:border-error-500/40 dark:bg-error-500/15 dark:text-error-300"
            >
              <StopSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr(t, "composer.cancelButton", "Stop")}</span>
            </button>
          ) : (
            <button
              type="submit"
              data-testid="task-assistant-send-btn"
              disabled={!draft.trim() || isContextUnauthorized}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-brand-500 dark:hover:bg-brand-600"
            >
              <PaperPlaneIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr(t, "composer.sendButton", "Ask")}</span>
            </button>
          )}
        </div>
        <p className="text-start text-[11px] text-gray-500 dark:text-gray-400">
          {tr(
            tShared,
            "advisory.humanAuthorityNotice",
            "AI output is advisory only and never approves, publishes, transfers, or modifies official records without your explicit action.",
          )}
        </p>
      </form>
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(panelContent, document.body);
  }
  return panelContent;
}
