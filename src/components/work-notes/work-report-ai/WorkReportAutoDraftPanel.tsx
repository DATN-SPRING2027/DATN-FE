"use client";

import { Check, Clock, FileText, Layers, Sparkles, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import type { WorkReportAutoDraftResult } from "@/lib/queries/work-notes/work-report-ai.api";

function formatHours(minutes: number): string {
  if (minutes <= 0) return "0h";
  const hrs = minutes / 60;
  return Number.isInteger(hrs) ? `${hrs}h` : `${hrs.toFixed(1)}h`;
}

export interface WorkReportAutoDraftPanelProps {
  draft: WorkReportAutoDraftResult | null;
  isLoading: boolean;
  error: string | null;
  hasExistingContent: boolean;
  onApply: (mode: "replace" | "append") => void;
  onDismiss: () => void;
}

export default function WorkReportAutoDraftPanel({
  draft,
  isLoading,
  error,
  hasExistingContent,
  onApply,
  onDismiss,
}: Readonly<WorkReportAutoDraftPanelProps>) {
  const t = useTranslations("workNotes.reports.ai");

  if (!isLoading && !error && !draft) {
    return null;
  }

  return (
    <section
      aria-label={t("autoDraftPanelTitle")}
      data-testid="work-report-auto-draft-panel"
      className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-gray-950/60"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200/80 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h3 className="text-xs font-semibold text-gray-900 dark:text-white">
            {t("autoDraftPanelTitle")}
          </h3>
          {draft && (
            <span className="rounded-md border border-gray-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
              {draft.mode === "LLM_HYBRID"
                ? t("modeLlmHybrid")
                : t("modeSymbolicFallback")}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("dismiss")}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-200/60 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {isLoading ? (
        <div className="mt-3 space-y-2" role="status">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t("autoDraftLoading")}
          </p>
          <div className="h-3 w-3/4 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
          <div className="h-16 w-full animate-pulse rounded-lg bg-gray-200/80 dark:bg-gray-800/80" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {error}
        </div>
      ) : draft ? (
        <div className="mt-3 space-y-3">
          {/* Evidence counters */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-gray-600 dark:text-gray-300">
            <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 dark:border-gray-700 dark:bg-gray-900">
              <Layers className="h-3 w-3 text-gray-400" aria-hidden="true" />
              <span>
                {t("evidenceTasksCount", {
                  count: draft.evidenceSummary.tasksTouchedCount,
                })}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 dark:border-gray-700 dark:bg-gray-900">
              <Clock className="h-3 w-3 text-gray-400" aria-hidden="true" />
              <span>
                {t("evidenceHoursCount", {
                  hours: formatHours(draft.evidenceSummary.totalLoggedMinutes),
                })}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 dark:border-gray-700 dark:bg-gray-900">
              <FileText className="h-3 w-3 text-gray-400" aria-hidden="true" />
              <span>
                {t("evidenceNotesCount", {
                  count: draft.evidenceSummary.taskNotesCount,
                })}
              </span>
            </span>
            {(draft.evidenceSummary.tasksBlockedCount > 0 ||
              draft.evidenceSummary.tasksOverdueCount > 0) && (
              <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {t("evidenceRisksCount", {
                  blocked: draft.evidenceSummary.tasksBlockedCount,
                  overdue: draft.evidenceSummary.tasksOverdueCount,
                })}
              </span>
            )}
          </div>

          {/* Grounded citations strip */}
          {draft.citations.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {draft.citations.slice(0, 10).map((c) => (
                <span
                  key={`${c.kind}:${c.refId}`}
                  title={c.label}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-1.5 py-0.5 font-mono text-[10.5px] text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                >
                  <span className="font-semibold text-brand-600 dark:text-brand-400">
                    [{c.code}]
                  </span>
                  <span className="max-w-[160px] truncate font-sans text-gray-500 dark:text-gray-400">
                    {c.label}
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Markdown Preview */}
          <div className="max-h-52 overflow-y-auto rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs font-semibold text-gray-900 dark:text-white">
              {draft.title}
            </p>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">
              {draft.contentMarkdown}
            </pre>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onDismiss}
            >
              {t("dismiss")}
            </Button>
            {hasExistingContent && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onApply("append")}
              >
                {t("appendDraft")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => onApply("replace")}
            >
              <Check className="me-1 h-3.5 w-3.5" aria-hidden="true" />
              {t("applyDraft")}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
