"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertIcon,
  CheckLineIcon,
  ChevronDownIcon,
  LockIcon,
  StopSquareIcon,
} from "@/icons";
import type {
  AiChatProgressPhase,
  AiChatRetrievalStep,
} from "@/lib/queries/ai-chat/ai-chat.types";
import { cn } from "@/utils";

export interface AiChatActivityProgressProps {
  isStreaming: boolean;
  hasContent: boolean;
  status: "ok" | "failed" | "cancelled";
  steps: readonly AiChatRetrievalStep[];
  progressPhase?: AiChatProgressPhase | null;
  revokedBySecurityGuard?: boolean;
  startedAt?: number;
  finishedAt?: number;
  defaultExpanded?: boolean;
}

const PROGRESS_PHASE_LABEL_KEYS: Readonly<
  Record<
    AiChatProgressPhase,
    | "progressSearchingKnowledge"
    | "progressSelectingEvidence"
    | "progressGeneratingAnswer"
    | "progressVerifyingAnswer"
    | "progressFinalizing"
  >
> = {
  searching_knowledge: "progressSearchingKnowledge",
  selecting_evidence: "progressSelectingEvidence",
  generating_answer: "progressGeneratingAnswer",
  verifying_answer: "progressVerifyingAnswer",
  finalizing: "progressFinalizing",
};

type CanonicalToolKey =
  | "activityToolSearchContext"
  | "activityToolGetEntity"
  | "activityToolSearchTimeline"
  | "activityToolWebSearch"
  | "activityToolOpenUrl"
  | "activityToolExecuteCode"
  | "activityToolSearchTools";

const CANONICAL_TOOL_LABEL_KEYS: Readonly<Record<string, CanonicalToolKey>> = {
  "Tìm trong kho tri thức": "activityToolSearchContext",
  "Tìm kiếm kho tri thức": "activityToolSearchContext",
  "Knowledge Retrieval": "activityToolSearchContext",
  search_context: "activityToolSearchContext",
  "Tra cứu thực thể": "activityToolGetEntity",
  get_entity: "activityToolGetEntity",
  "Tra cứu thời gian": "activityToolSearchTimeline",
  search_timeline: "activityToolSearchTimeline",
  "Tìm kiếm Internet": "activityToolWebSearch",
  web_search: "activityToolWebSearch",
  "Mở trang web": "activityToolOpenUrl",
  open_url: "activityToolOpenUrl",
  "Thực thi truy vấn vận hành": "activityToolExecuteCode",
  execute_code: "activityToolExecuteCode",
  "Tìm công cụ vận hành": "activityToolSearchTools",
  search_tools: "activityToolSearchTools",
};

type SubToolI18nKey =
  | "activitySubToolProject"
  | "activitySubToolTaskSummary"
  | "activitySubToolTasks"
  | "activitySubToolTaskDetail"
  | "activitySubToolMembers"
  | "activitySubToolSprints"
  | "activitySubToolWorkNotes"
  | "activitySubToolWorkReports"
  | "activitySubToolDocuments"
  | "activitySubToolHandovers"
  | "activitySubToolNotifications"
  | "activitySubToolWriteTask";

const SUB_TOOL_LABEL_KEYS: Readonly<Record<string, SubToolI18nKey>> = {
  continuum_get_project: "activitySubToolProject",
  continuum_list_projects: "activitySubToolProject",
  continuum_get_project_task_summary: "activitySubToolTaskSummary",
  continuum_list_tasks: "activitySubToolTasks",
  continuum_get_task: "activitySubToolTaskDetail",
  continuum_list_project_members: "activitySubToolMembers",
  continuum_list_sprints: "activitySubToolSprints",
  continuum_list_work_notes: "activitySubToolWorkNotes",
  continuum_get_work_note: "activitySubToolWorkNotes",
  continuum_list_work_reports: "activitySubToolWorkReports",
  continuum_list_documents: "activitySubToolDocuments",
  continuum_get_document: "activitySubToolDocuments",
  continuum_list_handovers: "activitySubToolHandovers",
  continuum_get_handover: "activitySubToolHandovers",
  continuum_notifications: "activitySubToolNotifications",
  continuum_create_task: "activitySubToolWriteTask",
  continuum_update_task: "activitySubToolWriteTask",
  continuum_transition_task: "activitySubToolWriteTask",
};

const PHASE_LABEL_KEYS = {
  plan: "activityStepThinking",
  drill_down: "activityPhaseDrillDown",
  pivot_plane: "activityPhasePivotPlane",
  replan_error: "activityPhaseReplanError",
} as const;

const RETRY_REASON_LABEL_KEYS = {
  invalid_argument: "activityRetryInvalidArg",
  runtime_error: "activityRetryRuntimeError",
  syntax_error: "activityRetrySyntaxError",
  timeout: "activityRetryTimeout",
} as const;

function ActivityText({ text }: { text: string }) {
  const [characters, setCharacters] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let count = 0;
    const timer = window.setInterval(() => {
      count = Math.min(text.length, count + 2);
      setCharacters(count);
      if (count === text.length) window.clearInterval(timer);
    }, 24);
    return () => window.clearInterval(timer);
  }, [text]);
  return (
    <span role="status" aria-live="polite" aria-atomic="true">
      <span className="sr-only">{text}</span>
      <span
        aria-hidden="true"
        className="motion-reduce:hidden"
        data-testid="activity-animated-text"
      >
        {text.slice(0, characters)}
        <span className="ms-0.5 inline-block h-3 w-px bg-brand-500 align-middle motion-safe:animate-pulse" />
      </span>
      <span aria-hidden="true" className="hidden motion-reduce:inline">
        {text}
      </span>
    </span>
  );
}

function StepThoughtBlock({
  thought,
  isRunning,
  label,
  expandLabel,
  collapseLabel,
}: {
  thought: string;
  isRunning: boolean;
  label: string;
  expandLabel: string;
  collapseLabel: string;
}) {
  const [showFull, setShowFull] = useState(false);
  const PREVIEW_LIMIT = 520;
  const isLong = !isRunning && thought.length > PREVIEW_LIMIT;
  const visibleText =
    isLong && !showFull
      ? `${thought.slice(0, PREVIEW_LIMIT).trimEnd()}…`
      : thought;

  return (
    <div
      data-testid="step-thought-block"
      className="mt-1.5 rounded-lg border border-gray-200/80 border-s-2 border-s-brand-500/70 bg-white/90 px-3 py-2 dark:border-white/10 dark:border-s-brand-400/70 dark:bg-white/[0.04]"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-brand-700 uppercase dark:text-brand-300">
          {label}
        </span>
        {isLong && (
          <button
            type="button"
            onClick={() => setShowFull((prev) => !prev)}
            className="text-[11px] font-medium text-brand-600 transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:text-brand-300 dark:hover:text-brand-200"
          >
            {showFull ? collapseLabel : expandLabel}
          </button>
        )}
      </div>
      <p className="max-h-60 overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere] break-words text-[13px] leading-relaxed text-gray-700 dark:text-gray-200">
        {visibleText}
        {isRunning && (
          <span
            aria-hidden="true"
            className="ms-1 inline-block h-3 w-1 rounded-xs bg-brand-500 align-middle motion-safe:animate-pulse dark:bg-brand-400"
          />
        )}
      </p>
    </div>
  );
}

type DisplayStepStatus = "running" | "completed" | "failed" | "stopped";

function resolveEffectiveStepStatus(
  step: AiChatRetrievalStep,
  isStreaming: boolean,
  turnStatus: "ok" | "failed" | "cancelled",
): DisplayStepStatus {
  if (step.status === "failed") return "failed";
  if (step.status === "running") {
    if (isStreaming) return "running";
    if (turnStatus === "failed") return "failed";
    if (turnStatus === "cancelled") return "stopped";
  }
  return "completed";
}

export default function AiChatActivityProgress({
  isStreaming,
  hasContent,
  status,
  steps,
  progressPhase = null,
  revokedBySecurityGuard = false,
  startedAt,
  finishedAt,
  defaultExpanded = false,
}: AiChatActivityProgressProps) {
  const t = useTranslations("AiChat");
  const panelId = useId();
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const isOpen = expanded ?? (isStreaming || defaultExpanded);

  useEffect(() => {
    if (!isStreaming || startedAt === undefined) return;
    const timer = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startedAt));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isStreaming, startedAt]);

  if (!isStreaming && steps.length === 0 && startedAt === undefined)
    return null;

  const resolveStepTitle = (step: AiChatRetrievalStep): string => {
    if (step.kind === "thinking") {
      const phaseKey = step.phase ? PHASE_LABEL_KEYS[step.phase] : undefined;
      return t(phaseKey ?? "activityStepThinking");
    }
    if (step.kind === "session_context") return t("activityStepSessionContext");
    if (step.kind === "answer") return t("activityStepAnswer");
    const canonicalKey = CANONICAL_TOOL_LABEL_KEYS[step.label.trim()];
    return canonicalKey ? t(canonicalKey) : step.label;
  };

  const formatSubTool = (toolName: string): string => {
    const knownKey = SUB_TOOL_LABEL_KEYS[toolName];
    if (knownKey) return t(knownKey);
    const canonical = CANONICAL_TOOL_LABEL_KEYS[toolName];
    if (canonical) return t(canonical);
    return toolName.replace(/^continuum_/, "").replace(/_/g, " ");
  };

  const seconds = Math.floor(
    (finishedAt !== undefined && startedAt !== undefined
      ? Math.max(0, finishedAt - startedAt)
      : elapsedMs) / 1000,
  );
  const title = revokedBySecurityGuard && !isStreaming
    ? t("statusSecurityWithheld")
    : status === "failed"
      ? t("statusFailed")
      : status === "cancelled"
        ? t("statusCancelled")
        : isStreaming
          ? t("activityThinking")
          : startedAt !== undefined
            ? t("activityProcessed")
            : t("activityHistory");

  const activeRunningStep = isStreaming
    ? [...steps].reverse().find((step) => step.status === "running")
    : undefined;
  const hasThoughtTrace = steps.some(
    (step) => typeof step.thought === "string" && step.thought.trim().length > 0,
  );

  const stage = hasContent
    ? t("activityWriting")
    : progressPhase
      ? t(PROGRESS_PHASE_LABEL_KEYS[progressPhase])
      : activeRunningStep?.kind === "tool"
        ? t("activityRunningTool", { tool: resolveStepTitle(activeRunningStep) })
        : activeRunningStep?.kind === "answer"
          ? t("activitySynthesizing")
          : activeRunningStep?.kind === "thinking"
            ? activeRunningStep.phase && activeRunningStep.phase !== "plan"
              ? `${resolveStepTitle(activeRunningStep)}…`
              : t("activityPlanning")
            : steps.some((step) => step.kind === "answer")
              ? t("activitySynthesizing")
              : steps.some((step) => step.kind === "tool")
                ? t("activityToolResults")
                : steps.some((step) => step.kind === "session_context")
                  ? t("activityContext")
                  : t("activityPreparing");

  return (
    <section
      className="min-w-0 rounded-xl border border-gray-200/70 bg-gray-50/80 dark:border-white/10 dark:bg-gpt-sidebar"
      aria-label={t("activityAriaLabel")}
      aria-busy={isStreaming}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setExpanded(!isOpen)}
        className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-200 dark:hover:bg-white/5"
      >
        {isStreaming ? (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full bg-brand-500 motion-safe:animate-pulse dark:bg-brand-400"
          />
        ) : revokedBySecurityGuard ? (
          <LockIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-warning-600 dark:text-warning-400"
          />
        ) : status === "failed" ? (
          <AlertIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-error-600 dark:text-error-400"
          />
        ) : status === "cancelled" ? (
          <StopSquareIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-gray-500 dark:text-gray-400"
          />
        ) : (
          <CheckLineIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-success-600 dark:text-success-400"
          />
        )}
        <span>{title}</span>
        {startedAt !== undefined && (
          <span className="text-gray-600 tabular-nums dark:text-gray-300">
            {t("activityElapsed", { seconds })}
          </span>
        )}
        {hasThoughtTrace && (
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
            {t("activityHasReasoningBadge")}
          </span>
        )}
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            "ms-auto size-3.5 shrink-0 text-gray-500 transition-transform motion-reduce:transition-none dark:text-gray-400",
            isOpen && "rotate-180",
          )}
        />
      </button>
      <div
        id={panelId}
        hidden={!isOpen}
        className="min-w-0 space-y-3 px-4 pt-1 pb-3 text-sm leading-6 text-gray-700 dark:text-gray-300"
      >
        {steps.length > 0 && (
          <ol className="space-y-2.5 border-s border-gray-200 ps-3.5 dark:border-white/10">
            {steps.map((step, index) => {
              const stepStatus = resolveEffectiveStepStatus(
                step,
                isStreaming,
                status,
              );
              const stepTitle = resolveStepTitle(step);
              const showDuration =
                stepStatus !== "running" || step.durationMs > 0;

              return (
                <li
                  key={step.id ?? `${index}-${step.kind}`}
                  data-step-status={stepStatus}
                  className="min-w-0"
                >
                  <div className="flex items-start gap-2">
                    {stepStatus === "running" ? (
                      <span
                        aria-hidden="true"
                        className="mt-1.5 inline-block size-2 shrink-0 rounded-full bg-brand-500 ring-4 ring-brand-500/15 motion-safe:animate-pulse dark:bg-brand-400 dark:ring-brand-400/20"
                      />
                    ) : stepStatus === "failed" ? (
                      <AlertIcon
                        aria-hidden="true"
                        className="mt-0.5 size-3.5 shrink-0 text-error-600 dark:text-error-400"
                      />
                    ) : stepStatus === "stopped" ? (
                      <StopSquareIcon
                        aria-hidden="true"
                        className="mt-0.5 size-3.5 shrink-0 text-gray-500 dark:text-gray-400"
                      />
                    ) : (
                      <CheckLineIcon
                        aria-hidden="true"
                        className="mt-1 size-3.5 shrink-0 text-success-600 dark:text-success-400"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        className={cn(
                          "[overflow-wrap:anywhere] break-words text-sm leading-5 font-medium",
                          stepStatus === "running"
                            ? "text-gray-900 dark:text-white"
                            : stepStatus === "failed"
                              ? "text-error-700 dark:text-error-300"
                              : "text-gray-800 dark:text-gray-200",
                        )}
                      >
                        {stepTitle}
                      </p>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-4 text-gray-600 tabular-nums dark:text-gray-400">
                        <span
                          className={cn(
                            stepStatus === "running" &&
                              "font-medium text-brand-600 dark:text-brand-300",
                            stepStatus === "failed" &&
                              "font-medium text-error-600 dark:text-error-400",
                          )}
                        >
                          {stepStatus === "running"
                            ? t("activityStepRunning")
                            : stepStatus === "failed"
                              ? t("activityStepFailed")
                              : stepStatus === "stopped"
                                ? t("statusCancelled")
                                : t("activityStepCompleted")}
                        </span>
                        {showDuration && (
                          <span>
                            {t("retrievalStepDuration", {
                              ms: step.durationMs,
                            })}
                          </span>
                        )}
                        {step.count !== undefined &&
                          !(stepStatus === "failed" && step.count === 0) &&
                          !(
                            step.count === 0 &&
                            Boolean(step.resultSummary?.trim())
                          ) && (
                            <span>
                              {t("retrievalStepCount", { count: step.count })}
                            </span>
                          )}
                        {step.verificationStatus?.startsWith("verified_") && (
                          <span className="rounded bg-success-50 px-1.5 py-0.5 text-[11px] font-medium text-success-700 dark:bg-success-500/15 dark:text-success-300">
                            {t("activityVerifiedFastPass")}
                          </span>
                        )}
                      </p>
                      {step.retryReason && stepStatus === "failed" && (
                        <p className="text-xs leading-4 text-error-600 dark:text-error-400">
                          {t(RETRY_REASON_LABEL_KEYS[step.retryReason])}
                        </p>
                      )}
                      {step.thought && step.thought.trim().length > 0 && (
                        <StepThoughtBlock
                          thought={step.thought}
                          isRunning={stepStatus === "running"}
                          label={t("activityThoughtLabel")}
                          expandLabel={t("activityThoughtExpand")}
                          collapseLabel={t("activityThoughtCollapse")}
                        />
                      )}
                      {((step.subTools && step.subTools.length > 0) ||
                        (step.refs && step.refs.length > 0)) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {step.subTools?.map((toolName) => (
                            <span
                              key={toolName}
                              className="inline-flex items-center rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-gray-700 dark:border-white/10 dark:bg-white/5 dark:text-gray-300"
                            >
                              {formatSubTool(toolName)}
                            </span>
                          ))}
                          {step.refs?.map((refToken) => (
                            <span
                              key={refToken}
                              className="inline-flex items-center rounded-md bg-brand-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                            >
                              {`[${refToken}]`}
                            </span>
                          ))}
                        </div>
                      )}
                      {step.resultSummary &&
                        step.resultSummary.trim().length > 0 && (
                          <p
                            data-testid="step-result-summary"
                            className="mt-1.5 rounded-md bg-gray-100/80 px-2.5 py-1.5 text-xs leading-5 text-gray-700 [overflow-wrap:anywhere] break-words dark:bg-white/[0.05] dark:text-gray-300"
                          >
                            <span className="font-semibold text-gray-600 dark:text-gray-300">
                              {t("activityToolFindingLabel")}
                            </span>{" "}
                            <span>{step.resultSummary}</span>
                          </p>
                        )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {isStreaming && (
          <p
            className={cn(
              "min-h-6 break-words text-xs font-medium text-gray-600 dark:text-gray-300",
              steps.length > 0 &&
                "border-t border-gray-200/60 pt-2 dark:border-white/8",
            )}
          >
            <ActivityText key={stage} text={stage} />
          </p>
        )}
        {!isStreaming && steps.length === 0 && (
          <p>
            {t(
              revokedBySecurityGuard
                ? "activitySecurityWithheld"
                : status === "failed"
                  ? "activityFailed"
                  : status === "cancelled"
                    ? "activityStopped"
                    : "activityNoSteps",
            )}
          </p>
        )}
      </div>
    </section>
  );
}
