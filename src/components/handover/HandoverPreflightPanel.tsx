"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  buildTaskHref,
  buildWorkNotesHref,
} from "@/lib/navigation/context-links";
import type {
  AutoBundlePreflightDto,
  PreflightIssueDto,
} from "@/lib/queries/handovers/handover.types";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  AlertIcon,
  ArrowUpRightIcon,
  BanCircleIcon,
  CheckCircleIcon,
  DocsIcon,
  InfoIcon,
  LockIcon,
  PencilIcon,
  RefreshIcon,
  TaskIcon,
} from "@/icons";
import {
  formatHandoverSourceKind,
  formatHandoverTaskPriority,
  formatHandoverTaskStatus,
  formatShortId,
} from "./handover-ui.utils";

export interface HandoverPreflightPanelProps {
  projectId: string;
  preflight: AutoBundlePreflightDto | null;
  isLoading?: boolean;
  errorMessage?: string | null;
  isStaleError?: boolean;
  warningsAcknowledged: boolean;
  onWarningsAcknowledgedChange: (acknowledged: boolean) => void;
  onRerunPreflight?: () => void;
  onOpenFullDraft?: () => void;
  returnUrl?: string | null;
  isHistoricalUnavailable?: boolean;
}

export default function HandoverPreflightPanel({
  projectId,
  preflight,
  isLoading = false,
  errorMessage = null,
  isStaleError = false,
  warningsAcknowledged,
  onWarningsAcknowledgedChange,
  onRerunPreflight,
  onOpenFullDraft,
  returnUrl = null,
  isHistoricalUnavailable = false,
}: HandoverPreflightPanelProps) {
  const t = useTranslations("handover.preflight");
  const common = useTranslations("common");
  const localeCode = common("localeCode");
  const ackCheckboxId = useId();

  const renderIssueText = (issue: PreflightIssueDto): string => {
    const codeKey = `issueCode.${issue.code}`;
    if (t.has(codeKey)) {
      return t(codeKey, { count: String(issue.count ?? 0) });
    }
    return issue.message;
  };

  if (isLoading && !preflight) {
    return (
      <section
        role="status"
        aria-live="polite"
        data-testid="handover-preflight-loading"
        className="space-y-3 rounded-xl border border-gray-200/90 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-gray-900/60"
      >
        <div className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-300">
          <RefreshIcon
            className="size-4 shrink-0 animate-spin text-brand-500"
            aria-hidden="true"
          />
          <span>{t("loading")}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="h-12 animate-pulse rounded-lg bg-gray-200/70 dark:bg-gray-800" />
          <div className="h-12 animate-pulse rounded-lg bg-gray-200/70 dark:bg-gray-800" />
          <div className="h-12 animate-pulse rounded-lg bg-gray-200/70 dark:bg-gray-800" />
          <div className="h-12 animate-pulse rounded-lg bg-gray-200/70 dark:bg-gray-800" />
        </div>
      </section>
    );
  }

  if (!preflight) {
    if (errorMessage) {
      return (
        <section
          role="alert"
          data-testid="handover-preflight-error"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-error-200 bg-error-50/80 p-4 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <AlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 space-y-1">
              <p className="font-semibold">{t("errorTitle")}</p>
              <p className="[overflow-wrap:anywhere]">{errorMessage}</p>
            </div>
          </div>
          {onRerunPreflight && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={isLoading}
              disabled={isLoading}
              onClick={onRerunPreflight}
            >
              {t("rerunCta")}
            </Button>
          )}
        </section>
      );
    }

    if (isHistoricalUnavailable) {
      return (
        <section
          data-testid="handover-preflight-historical"
          className="flex items-start gap-2.5 rounded-xl border border-gray-200 bg-gray-50/80 p-3.5 text-xs text-gray-600 dark:border-gray-800 dark:bg-gray-900/60 dark:text-gray-400"
        >
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            <p className="font-semibold text-gray-800 dark:text-gray-200">
              {t("historicalUnavailableTitle")}
            </p>
            <p>{t("historicalUnavailableBody")}</p>
          </div>
        </section>
      );
    }

    return null;
  }

  const hasHardBlockers = preflight.hardBlockers.length > 0;
  const hasWarnings = !hasHardBlockers && preflight.warnings.length > 0;
  const hasPreflightHash = Boolean(preflight.preflightHash?.trim());
  const isAckDisabled = isLoading || !hasPreflightHash;
  const isCleanReady =
    !hasHardBlockers && !hasWarnings && preflight.readyToPublish;

  const statusToneClass = hasHardBlockers
    ? "border-error-200 bg-error-50/80 text-error-800 dark:border-error-500/35 dark:bg-error-500/10 dark:text-error-200"
    : hasWarnings
      ? "border-warning-200 bg-warning-50/80 text-warning-900 dark:border-warning-500/35 dark:bg-warning-500/10 dark:text-warning-200"
      : "border-success-200 bg-success-50/80 text-success-800 dark:border-success-500/35 dark:bg-success-500/10 dark:text-success-200";

  return (
    <section
      aria-label={t("sectionAria")}
      data-testid="handover-preflight-panel"
      className="min-w-0 space-y-3.5 rounded-xl border border-gray-200/90 bg-white p-4 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
    >
      {/* Stale Preflight Recovery Banner (409 PREFLIGHT_STALE) */}
      {isStaleError && (
        <div
          role="alert"
          data-testid="handover-preflight-stale-banner"
          className="flex flex-wrap items-start justify-between gap-2.5 rounded-lg border border-warning-300 bg-warning-50 px-3.5 py-2.5 text-xs text-warning-900 dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-200"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <AlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold">{t("staleTitle")}</p>
              <p>{t("staleBody")}</p>
            </div>
          </div>
          {onRerunPreflight && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={isLoading}
              onClick={onRerunPreflight}
            >
              {t("rerunCta")}
            </Button>
          )}
        </div>
      )}

      {/* Primary Readiness Status Header */}
      <div
        className={`flex flex-wrap items-start justify-between gap-3 rounded-lg border px-3.5 py-3 ${statusToneClass}`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {hasHardBlockers ? (
            <BanCircleIcon
              className="mt-0.5 size-4.5 shrink-0"
              aria-hidden="true"
            />
          ) : hasWarnings ? (
            <AlertIcon
              className="mt-0.5 size-4.5 shrink-0"
              aria-hidden="true"
            />
          ) : (
            <CheckCircleIcon
              className="mt-0.5 size-4.5 shrink-0"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-semibold">
              {hasHardBlockers
                ? t("statusBlockedTitle")
                : hasWarnings
                  ? t("statusWarningsTitle")
                  : isCleanReady
                    ? t("statusReadyTitle")
                    : t("statusReviewTitle")}
            </h3>
            <p className="text-xs leading-5 opacity-90">
              {hasHardBlockers
                ? t("statusBlockedDesc")
                : hasWarnings
                  ? t("statusWarningsDesc")
                  : t("statusReadyDesc")}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {onRerunPreflight && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={isLoading}
              startIcon={<RefreshIcon className="size-3.5" />}
              onClick={onRerunPreflight}
            >
              {t("recheckCta")}
            </Button>
          )}
          {onOpenFullDraft &&
            (hasHardBlockers || preflight.requiresFullDraftHint) && (
              <Button
                type="button"
                size="sm"
                variant={hasHardBlockers ? "primary" : "outline"}
                onClick={onOpenFullDraft}
              >
                {t("openFullDraftCta")}
              </Button>
            )}
        </div>
      </div>

      {/* Compact Counts Strip */}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-3 py-2 dark:border-gray-800 dark:bg-gray-800/40">
          <dt className="text-[11px] text-gray-500 dark:text-gray-400">
            {t("countTasksLabel")}
          </dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
            {preflight.counts.selectedTaskCount}
          </dd>
        </div>
        <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-3 py-2 dark:border-gray-800 dark:bg-gray-800/40">
          <dt className="text-[11px] text-gray-500 dark:text-gray-400">
            {t("countNotesLabel")}
          </dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
            {preflight.counts.tasksWithNotesCount}/
            {preflight.counts.selectedTaskCount}
          </dd>
        </div>
        <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-3 py-2 dark:border-gray-800 dark:bg-gray-800/40">
          <dt className="text-[11px] text-gray-500 dark:text-gray-400">
            {t("countReadableSourcesLabel")}
          </dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
            {preflight.counts.recipientReadableSourceCount}/
            {preflight.counts.selectedSourceCount}
          </dd>
        </div>
        <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-3 py-2 dark:border-gray-800 dark:bg-gray-800/40">
          <dt className="text-[11px] text-gray-500 dark:text-gray-400">
            {t("countExcludedSourcesLabel")}
          </dt>
          <dd
            className={`mt-0.5 text-sm font-semibold tabular-nums ${
              preflight.counts.excludedSourceCount > 0
                ? "text-warning-700 dark:text-warning-300"
                : "text-gray-900 dark:text-white"
            }`}
          >
            {preflight.counts.excludedSourceCount}
          </dd>
        </div>
      </dl>

      {/* Hard Blockers (Non-bypassable) */}
      {hasHardBlockers && (
        <div
          data-testid="handover-preflight-blockers"
          className="space-y-2 rounded-lg border border-error-200/90 bg-error-50/50 p-3 dark:border-error-500/30 dark:bg-error-500/10"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-error-800 dark:text-error-200">
              {t("hardBlockersHeading", {
                count: String(preflight.hardBlockers.length),
              })}
            </h4>
            <Badge color="error" size="sm">
              {t("nonBypassableBadge")}
            </Badge>
          </div>
          <ul className="space-y-1.5 text-xs text-error-700 dark:text-error-300">
            {preflight.hardBlockers.map((issue, idx) => (
              <li
                key={`${issue.code}-${issue.taskId ?? issue.sourceId ?? idx}`}
                className="flex items-start gap-2"
              >
                <BanCircleIcon
                  className="mt-0.5 size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {renderIssueText(issue)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Warnings + Explicit Acknowledgment Checkbox */}
      {preflight.warnings.length > 0 && (
        <div
          data-testid="handover-preflight-warnings"
          className="space-y-2.5 rounded-lg border border-warning-200/90 bg-warning-50/50 p-3 dark:border-warning-500/30 dark:bg-warning-500/10"
        >
          <h4 className="text-xs font-semibold text-warning-900 dark:text-warning-200">
            {t("warningsHeading", {
              count: String(preflight.warnings.length),
            })}
          </h4>
          <ul className="space-y-1.5 text-xs text-warning-800 dark:text-warning-300">
            {preflight.warnings.map((issue, idx) => (
              <li
                key={`${issue.code}-${issue.taskId ?? issue.sourceId ?? idx}`}
                className="flex items-start gap-2"
              >
                <AlertIcon
                  className="mt-0.5 size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {renderIssueText(issue)}
                </span>
              </li>
            ))}
          </ul>

          {!hasHardBlockers && (
            <label
              htmlFor={ackCheckboxId}
              className={`flex items-start gap-2.5 rounded-lg border border-warning-300/80 bg-white/90 px-3 py-2 text-xs font-medium text-gray-900 dark:border-warning-500/35 dark:bg-gray-900/80 dark:text-gray-100 ${
                isAckDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
              }`}
            >
              <input
                id={ackCheckboxId}
                type="checkbox"
                checked={warningsAcknowledged && hasPreflightHash}
                disabled={isAckDisabled}
                onChange={(event) => {
                  if (isAckDisabled) return;
                  onWarningsAcknowledgedChange(event.target.checked);
                }}
                className="mt-0.5 size-4 shrink-0 rounded border-gray-300 text-brand-600 focus:ring-brand-500 disabled:cursor-not-allowed dark:border-gray-600 dark:bg-gray-800"
              />
              <span>{t("acknowledgeWarningsLabel")}</span>
            </label>
          )}
        </div>
      )}

      {/* Missing-Note Tasks */}
      {preflight.missingNoteTasks.length > 0 && (
        <div
          data-testid="handover-preflight-missing-notes"
          className="space-y-2 rounded-lg border border-gray-200/80 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-gray-800 dark:text-gray-200">
              {t("missingNotesHeading", {
                count: String(preflight.missingNoteTasks.length),
              })}
            </h4>
            {preflight.counts.criticalOrHighMissingNotesCount > 0 && (
              <Badge color="error" size="sm">
                {t("criticalMissingBadge", {
                  count: String(
                    preflight.counts.criticalOrHighMissingNotesCount,
                  ),
                })}
              </Badge>
            )}
          </div>
          <ul className="max-h-40 space-y-1.5 overflow-y-auto pe-1">
            {preflight.missingNoteTasks.map((task) => {
              const taskHref = buildTaskHref({
                projectId,
                taskKey: task.key,
                taskId: task.taskId,
                returnUrl,
              });
              const noteHref = buildWorkNotesHref({
                projectId,
                taskId: task.taskId,
                returnUrl,
              });
              return (
                <li
                  key={task.taskId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200/80 bg-white px-3 py-2 text-xs dark:border-gray-800 dark:bg-gray-900"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <TaskIcon
                      className={`size-3.5 shrink-0 ${
                        task.isCriticalOrHigh
                          ? "text-error-600 dark:text-error-400"
                          : "text-warning-600 dark:text-warning-400"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-gray-800 dark:text-gray-200">
                      {task.key}
                    </span>
                    <span className="min-w-0 truncate font-medium text-gray-900 dark:text-white">
                      {task.title}
                    </span>
                    {task.isCriticalOrHigh && task.priority && (
                      <Badge color="error" size="sm">
                        {formatHandoverTaskPriority(task.priority, localeCode)}
                      </Badge>
                    )}
                    <span className="hidden text-[11px] text-gray-500 sm:inline dark:text-gray-400">
                      {formatHandoverTaskStatus(task.status, localeCode)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      href={noteHref}
                      className="inline-flex items-center gap-1 rounded-md border border-brand-200 bg-brand-50/70 px-2 py-1 text-[11px] font-medium text-brand-700 transition-colors hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300"
                    >
                      <PencilIcon className="size-3" aria-hidden="true" />
                      <span>{t("addNoteLinkCta")}</span>
                    </Link>
                    <Link
                      href={taskHref}
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-[11px] font-medium text-gray-700 transition-colors hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                    >
                      <span>{t("openTaskLinkCta")}</span>
                      <ArrowUpRightIcon className="size-3" aria-hidden="true" />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Excluded Sources (Safe Reason Badges; Never Leaks Revoked Titles) */}
      {preflight.excludedSources.length > 0 && (
        <div
          data-testid="handover-preflight-excluded-sources"
          className="space-y-2 rounded-lg border border-gray-200/80 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/30"
        >
          <h4 className="text-xs font-semibold text-gray-800 dark:text-gray-200">
            {t("excludedSourcesHeading", {
              count: String(preflight.excludedSources.length),
            })}
          </h4>
          <ul className="max-h-36 space-y-1.5 overflow-y-auto pe-1">
            {preflight.excludedSources.map((src) => {
              const isRevoked = src.reason === "SOURCE_REVOKED";
              const safeDisplayTitle = isRevoked
                ? t("revokedSourceOpaqueLabel")
                : src.title?.trim() ||
                  `${formatHandoverSourceKind(src.kind, localeCode)} ${formatShortId(src.id)}`;
              return (
                <li
                  key={`${src.kind}:${src.id}:${src.version}:${src.reason}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200/80 bg-white px-3 py-2 text-xs dark:border-gray-800 dark:bg-gray-900"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {isRevoked ? (
                      <LockIcon
                        className="size-3.5 shrink-0 text-error-600 dark:text-error-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <DocsIcon
                        className="size-3.5 shrink-0 text-gray-500 dark:text-gray-400"
                        aria-hidden="true"
                      />
                    )}
                    <span className="min-w-0 truncate font-medium text-gray-900 dark:text-white">
                      {safeDisplayTitle}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                      {formatHandoverSourceKind(src.kind, localeCode)} · v
                      {src.version}
                    </span>
                  </div>
                  <Badge color={isRevoked ? "error" : "warning"} size="sm">
                    {t(`exclusionReason.${src.reason}`)}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
