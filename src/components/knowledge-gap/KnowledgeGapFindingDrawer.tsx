"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import AssistantMarkdownContent from "@/components/chat/AssistantMarkdownContent";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { Modal } from "@/components/ui/modal";
import {
  AlertIcon,
  ArrowRightIcon,
  RefreshIcon,
  ShootingStarIcon,
} from "@/icons";
import { ApiError } from "@/lib/api-client";
import type {
  KnowledgeGapAuthorizedAction,
  KnowledgeGapExplanationResponseDto,
  KnowledgeGapFindingDto,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";
import {
  useExplainKnowledgeGapFindingMutation,
  useRecheckKnowledgeGapFindingMutation,
} from "@/lib/queries/knowledge-gap/useKnowledgeGaps";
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

interface KnowledgeGapFindingDrawerProps {
  readonly projectId: string;
  readonly finding: KnowledgeGapFindingDto | null;
  readonly explanationFeatureEnabled: boolean;
  readonly onClose: () => void;
  readonly onFindingUpdated: (updated: KnowledgeGapFindingDto) => void;
  readonly onTriggerMutationAction: (
    finding: KnowledgeGapFindingDto,
    action: KnowledgeGapAuthorizedAction,
  ) => void;
}

export default function KnowledgeGapFindingDrawer({
  projectId,
  finding,
  explanationFeatureEnabled,
  onClose,
  onFindingUpdated,
  onTriggerMutationAction,
}: KnowledgeGapFindingDrawerProps) {
  const t = useTranslations("knowledgeGap");
  const tShared = useTranslations("aiShared");
  const tCommon = useTranslations("common");
  const localeCode = tCommon("localeCode") === "vi" ? "vi" : "en";
  const recheckMutation = useRecheckKnowledgeGapFindingMutation(projectId);
  const explainMutation = useExplainKnowledgeGapFindingMutation(projectId);

  const [recheckNotice, setRecheckNotice] = useState<string | null>(null);
  const [explanation, setExplanation] =
    useState<KnowledgeGapExplanationResponseDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!finding) return null;

  const handleRecheck = async () => {
    setActionError(null);
    setRecheckNotice(null);
    try {
      const res = await recheckMutation.mutateAsync(finding.id);
      onFindingUpdated(res.finding);
      if (!res.evaluationAvailable) {
        setRecheckNotice(t("drawer.recheckUnavailable"));
      } else if (!res.conditionStillPresent) {
        setRecheckNotice(t("drawer.recheckCleared"));
      } else {
        setRecheckNotice(t("drawer.recheckStillPresent"));
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setActionError(t("drawer.versionConflict"));
      } else {
        setActionError(tShared("states.error"));
      }
    }
  };

  const handleExplain = async () => {
    setActionError(null);
    try {
      const res = await explainMutation.mutateAsync(finding.id);
      setExplanation(res);
    } catch {
      setActionError(t("drawer.aiExplanationUnavailable"));
    }
  };

  const navActions = finding.authorizedActions.filter((a) => !a.isMutation);
  const mutActions = finding.authorizedActions.filter((a) => a.isMutation);

  return (
    <Modal
      isOpen={Boolean(finding)}
      onClose={onClose}
      ariaLabel={t("drawer.title")}
      className="max-w-2xl p-6"
    >
      <div className="space-y-5">
        <div className="space-y-2 pe-8">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" color={severityBadgeColor(finding.severity)}>
              {t(`severity.${finding.severity}`)}
            </Badge>
            <Badge size="sm" color={statusClassBadgeColor(finding.statusClass)}>
              {t(`statusClass.${finding.statusClass}`)}
            </Badge>
            <Badge size="sm" color={lifecycleBadgeColor(finding.lifecycleState)}>
              {t(`lifecycle.${finding.lifecycleState}`)}
            </Badge>
            <span className="rounded bg-gray-100 px-2 py-0.5 text-theme-xs font-medium tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
              {t("card.ruleVersion", {
                ruleId: finding.ruleId,
                version: finding.ruleVersion,
              })}
            </span>
          </div>

          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {finding.entityDisplayLabel}
          </h2>
          <p className="text-theme-xs tabular-nums text-gray-500 dark:text-gray-400">
            {t(`entityTypes.${finding.entityType}`)} ·{" "}
            {t("card.detectedAt", {
              time: formatShortTimestamp(finding.lastDetectedAt),
            })}
          </p>
        </div>

        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-error-200 bg-error-50 p-3 text-sm text-error-800 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-200"
          >
            <AlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {recheckNotice && (
          <div
            role="status"
            className="rounded-lg border border-blue-light-200 bg-blue-light-50 p-3 text-sm text-blue-light-900 dark:border-blue-light-500/30 dark:bg-blue-light-500/10 dark:text-blue-light-200"
          >
            {recheckNotice}
          </div>
        )}

        <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-900/50">
          <div className="text-theme-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("drawer.deterministicSummaryLabel")}
          </div>
          <p className="mt-1 break-words text-sm text-gray-800 [overflow-wrap:anywhere] dark:text-gray-200">
            {resolveLocalizedExplanation(finding, t as never, localeCode)}
          </p>
          <div className="mt-3 text-theme-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("card.remediationHeading")}
          </div>
          <p className="mt-1 break-words text-sm text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300">
            {resolveLocalizedRemediation(finding, t as never)}
          </p>
        </div>

        {/* Triggering Facts Table */}
        <div>
          <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">
            {t("card.factsHeading")}
          </h3>
          <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
            <table className="w-full text-start text-theme-xs">
              <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                {finding.triggeringFacts.map((fact, index) => (
                  <tr key={`${fact.code}-${index}`}>
                    <td
                      title={fact.code}
                      className="px-3 py-2 font-medium text-gray-700 dark:text-gray-300"
                    >
                      {formatTriggerFactValue(fact.code, localeCode)}
                    </td>
                    <td
                      title={fact.field}
                      className="px-3 py-2 text-gray-600 dark:text-gray-400"
                    >
                      {formatTriggerFactField(fact.field, localeCode)}
                    </td>
                    <td
                      title={String(fact.value)}
                      className="px-3 py-2 font-mono tabular-nums text-gray-900 dark:text-white"
                    >
                      {formatTriggerFactValue(fact.value, localeCode)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Evidence References */}
        {finding.evidenceRefs.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">
              {t("card.evidenceHeading")}
            </h3>
            <ul className="space-y-1.5 text-theme-xs">
              {finding.evidenceRefs.map((ref, idx) => (
                <li
                  key={`${ref.kind}-${ref.id}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-900"
                >
                  <span className="font-medium text-gray-800 dark:text-gray-200">
                    {ref.displayLabel || `${ref.kind} #${ref.id.slice(-6)}`}
                  </span>
                  <span className="tabular-nums text-gray-500 dark:text-gray-400">
                    {ref.version ? `v${ref.version}` : ""}
                    {ref.status
                      ? ` · ${formatTriggerFactValue(ref.status, localeCode)}`
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Optional AI Explanation */}
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.02]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">
              <ShootingStarIcon
                aria-hidden="true"
                className="size-4 text-brand-500"
              />
              {t("drawer.aiExplanationHeading")}
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={explainMutation.isPending}
              onClick={handleExplain}
              className="py-1.5 text-theme-xs"
            >
              {explainMutation.isPending
                ? t("drawer.generatingAiExplanation")
                : t("drawer.requestAiExplanation")}
            </Button>
          </div>
          <p className="mt-1 text-theme-xs text-gray-500 dark:text-gray-400">
            {t("drawer.aiExplanationAdvisory")}
          </p>

          {explanation && (
            <div className="mt-3 space-y-2.5 border-t border-gray-100 pt-3 text-sm dark:border-gray-800">
              {explanation.aiExplanationAvailable && explanation.aiExplanation ? (
                <AssistantMarkdownContent
                  content={explanation.aiExplanation}
                  compact
                />
              ) : (
                <div className="rounded-lg border border-warning-200 bg-warning-50 p-2.5 text-theme-xs text-warning-900 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-200">
                  {explanationFeatureEnabled
                    ? t("drawer.aiExplanationUnavailable")
                    : tShared("limitations.modelUnavailableDeterministicOnly")}
                </div>
              )}
              <div>
                <div className="text-theme-xs font-semibold text-gray-600 dark:text-gray-400">
                  {t("drawer.continuityImpactLabel")}
                </div>
                <p className="text-sm text-gray-800 dark:text-gray-200">
                  {explanation.continuityImpact}
                </p>
              </div>
              <div>
                <div className="text-theme-xs font-semibold text-gray-600 dark:text-gray-400">
                  {t("drawer.nextStepLabel")}
                </div>
                <p className="text-sm text-gray-800 dark:text-gray-200">
                  {explanation.recommendedNextStep}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Authorized Actions & Live Recheck */}
        <div className="space-y-3 border-t border-gray-200 pt-4 dark:border-gray-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              {t("drawer.authorizedActionsHeading")}
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<RefreshIcon aria-hidden="true" className="size-3.5" />}
              isLoading={recheckMutation.isPending}
              onClick={handleRecheck}
              className="py-1.5 text-theme-xs"
            >
              {recheckMutation.isPending
                ? t("drawer.rechecking")
                : t("drawer.recheck")}
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {navActions.map((action) => {
              const href = buildActionHref(projectId, action);
              if (!href) return null;
              return (
                <Link
                  key={`${action.kind}-${action.targetId}`}
                  href={href}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-theme-xs font-medium text-brand-700 transition hover:bg-brand-50 dark:border-gray-700 dark:bg-gray-900 dark:text-brand-300 dark:hover:bg-brand-500/10"
                >
                  <span>{t(action.labelKey as never)}</span>
                  <ArrowRightIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0 rtl:rotate-180"
                  />
                </Link>
              );
            })}

            {mutActions.map((action) => (
              <Button
                key={`${action.kind}-${action.targetId}`}
                type="button"
                variant={action.kind === "RETRY_INDEXING" ? "primary" : "outline"}
                size="sm"
                onClick={() => onTriggerMutationAction(finding, action)}
                className="py-2 text-theme-xs"
              >
                {t(action.labelKey as never)}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
