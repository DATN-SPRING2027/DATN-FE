"use client";

import { useTranslations } from "next-intl";
import { AlertIcon, CheckCircleIcon, InfoIcon } from "@/icons";
import type {
  KnowledgeGapEvaluationStatus,
  KnowledgeGapStatusClass,
  KnowledgeGapSummaryDto,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";

interface KnowledgeGapSummaryCardsProps {
  readonly scopeLevel: "PROJECT" | "ENTITY_SCOPED";
  readonly projectSummary: KnowledgeGapSummaryDto | null;
  readonly visibleSummary: KnowledgeGapSummaryDto;
  readonly evaluationStatus: KnowledgeGapEvaluationStatus;
  readonly activeStatusClass?: KnowledgeGapStatusClass | "";
  readonly hasAnyFilter?: boolean;
  readonly onSelectStatusClass?: (next: KnowledgeGapStatusClass | "") => void;
  readonly onResetAllFilters?: () => void;
}

export default function KnowledgeGapSummaryCards({
  scopeLevel,
  projectSummary,
  visibleSummary,
  evaluationStatus,
  activeStatusClass = "",
  hasAnyFilter = false,
  onSelectStatusClass,
  onResetAllFilters,
}: KnowledgeGapSummaryCardsProps) {
  const t = useTranslations("knowledgeGap");
  // Non-Leader Members receive projectSummary === null and see ONLY their authorized entity-scoped counts.
  const activeSummary =
    scopeLevel === "PROJECT" && projectSummary ? projectSummary : visibleSummary;

  const activeTotal = activeSummary.active + activeSummary.reopened;
  const confirmedCount = activeSummary.byStatusClass.CONFIRMED_VIOLATION;
  const improvementCount = activeSummary.byStatusClass.POTENTIAL_IMPROVEMENT;
  const pendingOrUnavailableCount =
    activeSummary.byStatusClass.INSUFFICIENT_INFORMATION +
    activeSummary.byStatusClass.EVALUATION_UNAVAILABLE;
  const criticalAndHighCount =
    activeSummary.bySeverity.CRITICAL + activeSummary.bySeverity.HIGH;

  const isUnavailable =
    evaluationStatus === "UNAVAILABLE" ||
    evaluationStatus === "PARTIAL_UNAVAILABLE";

  // Progressive disclosure: hide Pending / Unavailable cell when count is 0 and evaluation is healthy.
  const showPendingCell = pendingOrUnavailableCount > 0 || isUnavailable;

  const isAllSelected = Boolean(onResetAllFilters) && !hasAnyFilter;
  const isConfirmedSelected = activeStatusClass === "CONFIRMED_VIOLATION";
  const isImprovementSelected = activeStatusClass === "POTENTIAL_IMPROVEMENT";

  const cellBase =
    "group relative flex w-full flex-col justify-between bg-white px-3.5 py-2.5 text-start transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-500 sm:px-4 dark:bg-gray-900";

  const gridColsClass = showPendingCell
    ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
    : "grid-cols-2 sm:grid-cols-4";

  return (
    <div className="space-y-2.5">
      {scopeLevel === "ENTITY_SCOPED" && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-blue-light-200/80 bg-blue-light-50/70 px-3.5 py-2 text-xs text-blue-light-800 dark:border-blue-light-500/30 dark:bg-blue-light-500/10 dark:text-blue-light-200"
        >
          <InfoIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-blue-light-600 dark:text-blue-light-400"
          />
          <p className="min-w-0 break-words">{t("controls.scopedNotice")}</p>
        </div>
      )}

      {isUnavailable && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-warning-300 bg-warning-50 px-3.5 py-2 text-xs text-warning-900 dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-200"
        >
          <AlertIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-warning-600 dark:text-warning-400"
          />
          <p className="min-w-0 break-words font-medium">
            {t(`evaluationStatus.${evaluationStatus}`)}
          </p>
        </div>
      )}

      <div
        data-testid="knowledge-gap-kpi-strip"
        className={`grid ${gridColsClass} gap-px overflow-hidden rounded-xl border border-gray-200/90 bg-gray-200/80 shadow-theme-xs dark:border-gray-800 dark:bg-gray-800`}
      >
        {/* 1. Active Findings (clickable reset filter) */}
        {onResetAllFilters ? (
          <button
            type="button"
            aria-pressed={isAllSelected}
            onClick={onResetAllFilters}
            className={`${cellBase} cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/80 ${
              isAllSelected
                ? "!bg-gray-50/90 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand-500 dark:!bg-gray-800/70"
                : ""
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full bg-gray-900 dark:bg-gray-200"
              />
              <span className="truncate">{t("summary.totalActive")}</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <span className="text-lg font-semibold tracking-tight tabular-nums text-gray-900 sm:text-xl dark:text-white">
                {activeTotal}
              </span>
              {activeTotal === 0 && evaluationStatus === "VERIFIED" && (
                <CheckCircleIcon
                  aria-hidden="true"
                  className="size-4 text-success-600 dark:text-success-400"
                />
              )}
            </div>
          </button>
        ) : (
          <div className={cellBase}>
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full bg-gray-900 dark:bg-gray-200"
              />
              <span className="truncate">{t("summary.totalActive")}</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <span className="text-lg font-semibold tracking-tight tabular-nums text-gray-900 sm:text-xl dark:text-white">
                {activeTotal}
              </span>
              {activeTotal === 0 && evaluationStatus === "VERIFIED" && (
                <CheckCircleIcon
                  aria-hidden="true"
                  className="size-4 text-success-600 dark:text-success-400"
                />
              )}
            </div>
          </div>
        )}

        {/* 2. Confirmed Violations (clickable statusClass toggle) */}
        {onSelectStatusClass ? (
          <button
            type="button"
            aria-pressed={isConfirmedSelected}
            onClick={() =>
              onSelectStatusClass(
                isConfirmedSelected ? "" : "CONFIRMED_VIOLATION",
              )
            }
            className={`${cellBase} cursor-pointer hover:bg-error-50/50 dark:hover:bg-error-500/10 ${
              isConfirmedSelected
                ? "!bg-error-50/70 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-error-500 dark:!bg-error-500/15"
                : ""
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${
                  confirmedCount > 0
                    ? "bg-error-500"
                    : "bg-gray-300 dark:bg-gray-600"
                }`}
              />
              <span className="truncate">
                {t("summary.confirmedViolations")}
              </span>
            </div>
            <div
              className={`mt-0.5 text-lg font-semibold tracking-tight tabular-nums sm:text-xl ${
                confirmedCount > 0
                  ? "text-error-600 dark:text-error-400"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {confirmedCount}
            </div>
          </button>
        ) : (
          <div className={cellBase}>
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${
                  confirmedCount > 0
                    ? "bg-error-500"
                    : "bg-gray-300 dark:bg-gray-600"
                }`}
              />
              <span className="truncate">
                {t("summary.confirmedViolations")}
              </span>
            </div>
            <div
              className={`mt-0.5 text-lg font-semibold tracking-tight tabular-nums sm:text-xl ${
                confirmedCount > 0
                  ? "text-error-600 dark:text-error-400"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {confirmedCount}
            </div>
          </div>
        )}

        {/* 3. Critical & High (readout) */}
        <div className={cellBase}>
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
            <span
              aria-hidden="true"
              className={`size-1.5 shrink-0 rounded-full ${
                criticalAndHighCount > 0
                  ? "bg-warning-500"
                  : "bg-gray-300 dark:bg-gray-600"
              }`}
            />
            <span className="truncate">{t("summary.criticalAndHigh")}</span>
          </div>
          <div
            className={`mt-0.5 text-lg font-semibold tracking-tight tabular-nums sm:text-xl ${
              criticalAndHighCount > 0
                ? "text-warning-700 dark:text-warning-400"
                : "text-gray-500 dark:text-gray-400"
            }`}
          >
            {criticalAndHighCount}
          </div>
        </div>

        {/* 4. Potential Improvements (clickable statusClass toggle) */}
        {onSelectStatusClass ? (
          <button
            type="button"
            aria-pressed={isImprovementSelected}
            onClick={() =>
              onSelectStatusClass(
                isImprovementSelected ? "" : "POTENTIAL_IMPROVEMENT",
              )
            }
            className={`${cellBase} cursor-pointer hover:bg-brand-50/50 dark:hover:bg-brand-500/10 ${
              isImprovementSelected
                ? "!bg-brand-50/70 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand-500 dark:!bg-brand-500/15"
                : ""
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${
                  improvementCount > 0
                    ? "bg-brand-500"
                    : "bg-gray-300 dark:bg-gray-600"
                }`}
              />
              <span className="truncate">
                {t("summary.potentialImprovements")}
              </span>
            </div>
            <div
              className={`mt-0.5 text-lg font-semibold tracking-tight tabular-nums sm:text-xl ${
                improvementCount > 0
                  ? "text-gray-900 dark:text-gray-100"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {improvementCount}
            </div>
          </button>
        ) : (
          <div className={cellBase}>
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${
                  improvementCount > 0
                    ? "bg-brand-500"
                    : "bg-gray-300 dark:bg-gray-600"
                }`}
              />
              <span className="truncate">
                {t("summary.potentialImprovements")}
              </span>
            </div>
            <div
              className={`mt-0.5 text-lg font-semibold tracking-tight tabular-nums sm:text-xl ${
                improvementCount > 0
                  ? "text-gray-900 dark:text-gray-100"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {improvementCount}
            </div>
          </div>
        )}

        {/* 5. Pending / Unavailable — shown ONLY when > 0 or evaluation degraded */}
        {showPendingCell && (
          <div className={`${cellBase} col-span-2 sm:col-span-2 lg:col-span-1`}>
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${
                  pendingOrUnavailableCount > 0
                    ? "bg-blue-light-500"
                    : "bg-warning-500"
                }`}
              />
              <span className="truncate">
                {t("summary.insufficientOrUnavailable")}
              </span>
            </div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums text-blue-light-700 sm:text-xl dark:text-blue-light-300">
              {pendingOrUnavailableCount}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
