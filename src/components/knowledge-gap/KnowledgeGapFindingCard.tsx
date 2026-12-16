"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { ArrowRightIcon } from "@/icons";
import type {
  KnowledgeGapAuthorizedAction,
  KnowledgeGapFindingDto,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";
import {
  buildActionHref,
  formatShortTimestamp,
  formatTriggerFactField,
  formatTriggerFactValue,
  lifecycleBadgeColor,
  resolveLocalizedExplanation,
  resolveLocalizedRemediation,
  severityBadgeColor,
  statusClassBadgeColor,
} from "./knowledge-gap-ui.utils";

interface KnowledgeGapFindingCardProps {
  readonly projectId: string;
  readonly finding: KnowledgeGapFindingDto;
  readonly compact?: boolean;
  readonly onInspect: (finding: KnowledgeGapFindingDto) => void;
  readonly onTriggerMutationAction?: (
    finding: KnowledgeGapFindingDto,
    action: KnowledgeGapAuthorizedAction,
  ) => void;
}

export default function KnowledgeGapFindingCard({
  projectId,
  finding,
  compact = false,
  onInspect,
  onTriggerMutationAction,
}: KnowledgeGapFindingCardProps) {
  const t = useTranslations("knowledgeGap");
  const tCommon = useTranslations("common");
  const localeCode = tCommon("localeCode") === "vi" ? "vi" : "en";

  const navigationActions = finding.authorizedActions.filter(
    (a) => !a.isMutation,
  );
  const mutationActions = finding.authorizedActions.filter((a) => a.isMutation);

  return (
    <article className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-gray-300 dark:border-gray-800 dark:bg-white/[0.03] dark:hover:border-gray-700">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              size="sm"
              color={severityBadgeColor(finding.severity)}
              variant="light"
            >
              {t(`severity.${finding.severity}`)}
            </Badge>
            <Badge
              size="sm"
              color={statusClassBadgeColor(finding.statusClass)}
              variant="light"
            >
              {t(`statusClass.${finding.statusClass}`)}
            </Badge>
            <Badge
              size="sm"
              color={lifecycleBadgeColor(finding.lifecycleState)}
              variant="light"
            >
              {t(`lifecycle.${finding.lifecycleState}`)}
            </Badge>
            <span className="rounded-md bg-gray-100 px-2 py-0.5 text-theme-xs font-medium tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
              {t("card.ruleVersion", {
                ruleId: finding.ruleId,
                version: finding.ruleVersion,
              })}
            </span>
            {finding.occurrenceCount > 1 && (
              <span className="text-theme-xs font-medium tabular-nums text-error-600 dark:text-error-400">
                {t("card.reopenedCount", { count: finding.occurrenceCount })}
              </span>
            )}
            {finding.linkedGapRecord && (
              <Badge size="sm" color="primary" variant="light">
                {t("card.linkedRecord", {
                  status: t(`lifecycle.${finding.linkedGapRecord.status}`),
                })}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-theme-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {t(`entityTypes.${finding.entityType}`)}
            </span>
            <h3 className="min-w-0 break-words text-sm font-semibold text-gray-900 dark:text-white">
              {finding.entityDisplayLabel}
            </h3>
          </div>

          <p className="break-words text-sm text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300">
            {resolveLocalizedExplanation(finding, t as never, localeCode)}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="text-theme-xs tabular-nums text-gray-500 dark:text-gray-400">
            {t("card.detectedAt", {
              time: formatShortTimestamp(finding.lastDetectedAt),
            })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onInspect(finding)}
            className="py-1.5"
          >
            {t("card.inspectDetails")}
          </Button>
        </div>
      </div>

      {!compact && (
        <>
          {finding.triggeringFacts.length > 0 && (
            <div className="mt-3 border-t border-gray-100 pt-3 dark:border-gray-800">
              <div className="mb-1.5 text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                {t("card.factsHeading")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {finding.triggeringFacts.slice(0, 6).map((fact, idx) => (
                  <span
                    key={`${fact.code}-${idx}`}
                    title={`${fact.field}: ${String(fact.value)}`}
                    className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-theme-xs tabular-nums text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                  >
                    <span className="shrink-0 font-medium">
                      {formatTriggerFactField(fact.field, localeCode)}:
                    </span>
                    <span className="min-w-0 truncate">
                      {formatTriggerFactValue(fact.value, localeCode)}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 break-words rounded-lg bg-gray-50 px-3 py-2 text-theme-xs text-gray-700 [overflow-wrap:anywhere] dark:bg-gray-900/60 dark:text-gray-300">
            <span className="me-1.5 font-semibold text-gray-800 dark:text-gray-200">
              {t("card.remediationHeading")}:
            </span>
            {resolveLocalizedRemediation(finding, t as never)}
          </div>
        </>
      )}

      {(navigationActions.length > 0 || mutationActions.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
          {navigationActions.slice(0, compact ? 2 : 4).map((action) => {
            const href = buildActionHref(projectId, action);
            if (!href) return null;
            return (
              <Link
                key={`${action.kind}-${action.targetId}`}
                href={href}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-theme-xs font-medium text-brand-700 transition hover:border-brand-300 hover:bg-brand-50/60 dark:border-gray-700 dark:bg-gray-900 dark:text-brand-300 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/10"
              >
                <span>{t(action.labelKey as never)}</span>
                <ArrowRightIcon
                  aria-hidden="true"
                  className="size-3 shrink-0 rtl:rotate-180"
                />
              </Link>
            );
          })}

          {!compact &&
            onTriggerMutationAction &&
            mutationActions.map((action) => (
              <Button
                key={`${action.kind}-${action.targetId}`}
                type="button"
                variant={action.kind === "RETRY_INDEXING" ? "primary" : "outline"}
                size="sm"
                onClick={() => onTriggerMutationAction(finding, action)}
                className="px-2.5 py-1.5 text-theme-xs"
              >
                {t(action.labelKey as never)}
              </Button>
            ))}
        </div>
      )}
    </article>
  );
}
