"use client";

import { useTranslations } from "next-intl";
import { AlertIcon, CheckCircleIcon, InfoIcon } from "@/icons";
import type {
  KnowledgeGapEvaluationStatus,
  KnowledgeGapSummaryDto,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";

interface KnowledgeGapSummaryCardsProps {
  readonly scopeLevel: "PROJECT" | "ENTITY_SCOPED";
  readonly projectSummary: KnowledgeGapSummaryDto | null;
  readonly visibleSummary: KnowledgeGapSummaryDto;
  readonly evaluationStatus: KnowledgeGapEvaluationStatus;
}

export default function KnowledgeGapSummaryCards({
  scopeLevel,
  projectSummary,
  visibleSummary,
  evaluationStatus,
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

  return (
    <div className="space-y-3">
      {scopeLevel === "ENTITY_SCOPED" && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-blue-light-200 bg-blue-light-50/70 px-4 py-3 text-sm text-blue-light-800 dark:border-blue-light-500/30 dark:bg-blue-light-500/10 dark:text-blue-light-200"
        >
          <InfoIcon
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-blue-light-600 dark:text-blue-light-400"
          />
          <p className="min-w-0 break-words">{t("controls.scopedNotice")}</p>
        </div>
      )}

      {isUnavailable && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-900 dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-200"
        >
          <AlertIcon
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-warning-600 dark:text-warning-400"
          />
          <p className="min-w-0 break-words font-medium">
            {t(`evaluationStatus.${evaluationStatus}`)}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="text-theme-xs font-medium text-gray-500 dark:text-gray-400">
            {t("summary.totalActive")}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">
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

        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="text-theme-xs font-medium text-gray-500 dark:text-gray-400">
            {t("summary.confirmedViolations")}
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-error-600 dark:text-error-400">
            {confirmedCount}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="text-theme-xs font-medium text-gray-500 dark:text-gray-400">
            {t("summary.criticalAndHigh")}
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-warning-700 dark:text-warning-400">
            {criticalAndHighCount}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="text-theme-xs font-medium text-gray-500 dark:text-gray-400">
            {t("summary.potentialImprovements")}
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-gray-800 dark:text-gray-200">
            {improvementCount}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="text-theme-xs font-medium text-gray-500 dark:text-gray-400">
            {t("summary.insufficientOrUnavailable")}
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-blue-light-700 dark:text-blue-light-300">
            {pendingOrUnavailableCount}
          </div>
        </div>
      </div>
    </div>
  );
}
