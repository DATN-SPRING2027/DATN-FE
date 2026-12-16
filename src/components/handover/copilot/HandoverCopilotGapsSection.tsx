"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Badge from "@/components/ui/badge/Badge";
import { AlertIcon, ArrowRightIcon, CheckCircleIcon } from "@/icons";
import type { HandoverCopilotGapsViewDto } from "@/lib/queries/handovers/handover-copilot.types";

export default function HandoverCopilotGapsSection({
  projectId,
  gaps,
}: {
  projectId: string;
  gaps: HandoverCopilotGapsViewDto;
}) {
  const t = useTranslations("handoverCopilot.gaps");

  const evalBadgeColor =
    gaps.evaluationStatus === "VERIFIED"
      ? "success"
      : gaps.evaluationStatus === "PARTIAL_UNAVAILABLE"
        ? "warning"
        : "light";
  const evalBadgeLabel =
    gaps.evaluationStatus === "VERIFIED"
      ? t("statusVerified")
      : gaps.evaluationStatus === "PARTIAL_UNAVAILABLE"
        ? t("statusPartial")
        : gaps.evaluationStatus === "NEVER_RUN"
          ? t("statusNeverRun")
          : t("statusUnavailable");

  return (
    <section
      aria-label={t("heading")}
      className="min-w-0 space-y-3.5 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <AlertIcon
              className="size-4.5 shrink-0 text-warning-600 dark:text-warning-400"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
              {t("heading")}
            </h2>
            <Badge color={evalBadgeColor} size="sm">
              {evalBadgeLabel}
            </Badge>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t("subtitle")}
          </p>
        </div>

        {gaps.featureEnabled && (
          <Link
            href={`/projects/${encodeURIComponent(projectId)}/knowledge-gaps`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            <span>{t("openWorkspace")}</span>
            <ArrowRightIcon className="size-3.5 rtl:rotate-180" aria-hidden="true" />
          </Link>
        )}
      </div>

      {/* Never display "healthy" when G09 evaluation is unavailable or disabled */}
      {gaps.evaluationStatus === "UNAVAILABLE" || !gaps.featureEnabled ? (
        <div className="rounded-xl border border-dashed border-warning-300/80 bg-warning-50/40 px-4 py-4 text-xs text-warning-900 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-200">
          {t("unavailableBody")}
        </div>
      ) : gaps.findings.length === 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-success-200/80 bg-success-50/40 px-4 py-3 text-xs text-success-800 dark:border-success-500/25 dark:bg-success-500/10 dark:text-success-300">
          <CheckCircleIcon className="size-4 shrink-0" aria-hidden="true" />
          <span>{t("emptyHealthy")}</span>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {gaps.findings.map((finding) => {
            const sevColor =
              finding.severity === "CRITICAL" || finding.severity === "HIGH"
                ? "error"
                : finding.severity === "MEDIUM"
                  ? "warning"
                  : "light";
            return (
              <li
                key={finding.findingId}
                className="min-w-0 rounded-xl border border-gray-200/80 bg-gray-50/50 p-3 dark:border-gray-800 dark:bg-gray-800/30"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-semibold text-gray-900 dark:text-white">
                    {finding.ruleId}
                  </span>
                  <Badge color={sevColor} size="sm">
                    {finding.severity}
                  </Badge>
                  <Badge color="light" size="sm">
                    {t(`statusClass.${finding.statusClass}`)}
                  </Badge>
                  {finding.entityLabel && (
                    <span className="truncate text-xs font-medium text-gray-700 dark:text-gray-300">
                      {finding.entityLabel}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-5 text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300">
                  {finding.explanation}
                </p>
                {finding.triggeringFacts.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {finding.triggeringFacts.slice(0, 4).map((fact, idx) => (
                      <span
                        key={`${finding.findingId}-fact-${idx}`}
                        className="inline-flex items-center rounded border border-gray-200 bg-white px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                      >
                        {fact.label ?? fact.code}
                        {fact.value !== undefined && fact.value !== null
                          ? `: ${String(fact.value)}`
                          : ""}
                      </span>
                    ))}
                  </div>
                )}
                {finding.recommendedAction && (
                  <p className="mt-1 text-[11px] font-medium text-brand-700 dark:text-brand-300">
                    → {finding.recommendedAction}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
