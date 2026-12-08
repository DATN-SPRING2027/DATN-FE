"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  buildTaskHref,
  buildWorkReportHref,
} from "@/lib/navigation/context-links";
import { cn } from "@/utils";
import {
  useRunWorkReportVerificationMutation,
  useWorkReportVerificationQuery,
  type DriftClaimItem,
  type WorkReportAiLanguage,
  type WorkReportVerificationSummary,
} from "@/lib/queries/work-notes/work-report-ai.api";

export interface WorkReportDriftPanelProps {
  projectId: string;
  reportId: string;
  reportStatus: string;
  summary?: WorkReportVerificationSummary;
  returnUrl?: string;
}

function verdictPillClass(verdict: DriftClaimItem["verdict"] | "HIDDEN_BLOCKER") {
  switch (verdict) {
    case "VERIFIED":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300";
    case "STATUS_CONFLICT":
    case "HIDDEN_BLOCKER":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300";
    case "LOW_EVIDENCE":
    default:
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300";
  }
}

export default function WorkReportDriftPanel({
  projectId,
  reportId,
  reportStatus,
  summary,
  returnUrl,
}: Readonly<WorkReportDriftPanelProps>) {
  const t = useTranslations("workNotes.reports.ai");
  const locale = useLocale();
  const language: WorkReportAiLanguage = locale.startsWith("en") ? "en" : "vi";
  const resolvedReturnUrl =
    returnUrl ?? buildWorkReportHref({ projectId, reportId });
  const [userRequestedLoad, setUserRequestedLoad] = useState(false);
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null);

  const shouldFetch = Boolean(summary || userRequestedLoad);
  const query = useWorkReportVerificationQuery(
    projectId,
    reportId,
    shouldFetch,
    summary?.status === "PENDING",
  );
  const runMutation = useRunWorkReportVerificationMutation(
    projectId,
    reportId,
    language,
  );

  const record = query.data ?? null;
  const effectiveStatus = record?.status ?? summary?.status ?? null;
  const effectiveVerdict =
    record?.overallVerdict ?? summary?.overallVerdict ?? null;
  const effectiveErrorCode = record?.errorCode ?? summary?.errorCode ?? null;
  const counts = record?.counts ?? summary?.counts ?? null;

  const isVerifiableStatus =
    reportStatus === "PENDING_REVIEW" ||
    reportStatus === "APPROVED" ||
    reportStatus === "CHANGES_REQUESTED";

  if (!isVerifiableStatus && !summary && !record) {
    return null;
  }

  const isFailedStatus =
    effectiveStatus === "FAILED" || runMutation.isError || query.isError;
  const isEvidenceUnavailable = effectiveStatus === "EVIDENCE_UNAVAILABLE";
  const isPending = effectiveStatus === "PENDING" || runMutation.isPending;
  const hasIssues =
    (counts?.statusConflict ?? 0) > 0 || (counts?.hiddenBlocker ?? 0) > 0;
  const isExpanded = expandedOverride ?? hasIssues;

  const handleRunVerify = () => {
    setUserRequestedLoad(true);
    setExpandedOverride(true);
    runMutation.mutate();
  };

  // Minimal on-demand strip ONLY when no verification record exists AND no failure occurred.
  if (
    !effectiveStatus &&
    !query.isFetching &&
    !runMutation.isPending &&
    !runMutation.isError &&
    !query.isError
  ) {
    return (
      <div
        data-testid="work-report-drift-empty-strip"
        className="flex max-w-[72ch] flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50/50 px-3.5 py-2.5 text-xs dark:border-gray-800 dark:bg-gray-950/40"
      >
        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          <span>{t("verificationNotRun")}</span>
        </div>
        <button
          type="button"
          onClick={handleRunVerify}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-800 transition-colors hover:border-brand-300 hover:text-brand-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:text-brand-300"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("runVerification")}</span>
        </button>
      </div>
    );
  }

  const flaggedClaims = (record?.claims ?? []).filter(
    (c) => c.verdict === "STATUS_CONFLICT" || c.verdict === "LOW_EVIDENCE",
  );
  const verifiedClaims = (record?.claims ?? []).filter(
    (c) => c.verdict === "VERIFIED",
  );
  const hiddenBlockers = record?.hiddenBlockers ?? [];

  const errorMessage = runMutation.isError
    ? runMutation.error instanceof Error && runMutation.error.message
      ? runMutation.error.message
      : t("verificationFailed")
    : query.isError
      ? query.error instanceof Error && query.error.message
        ? query.error.message
        : t("verificationFailed")
      : t("verificationFailed");

  return (
    <section
      aria-label={t("verificationPanelTitle")}
      data-testid="work-report-drift-panel"
      className={cn(
        "max-w-[72ch] rounded-xl border bg-white text-xs dark:bg-gray-900",
        isFailedStatus || hasIssues
          ? "border-rose-200/90 dark:border-rose-500/30"
          : isEvidenceUnavailable || effectiveStatus === "BLOCKED_SENSITIVE_DATA"
            ? "border-amber-200/90 dark:border-amber-500/30"
            : "border-gray-200 dark:border-gray-800",
      )}
    >
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {isPending ? (
            <Loader2
              className="h-4 w-4 shrink-0 animate-spin text-brand-500"
              aria-hidden="true"
            />
          ) : effectiveStatus === "BLOCKED_SENSITIVE_DATA" ? (
            <ShieldAlert
              className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
          ) : isFailedStatus ? (
            <XCircle
              data-testid="work-report-drift-failed-icon"
              className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden="true"
            />
          ) : isEvidenceUnavailable ? (
            <AlertTriangle
              data-testid="work-report-drift-unavailable-icon"
              className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
          ) : hasIssues ? (
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              data-testid="work-report-drift-aligned-icon"
              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
          )}

          <span className="font-semibold text-gray-900 dark:text-white">
            {t("verificationPanelTitle")}
          </span>

          {isFailedStatus && !isPending ? (
            <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {t("statusFailed")}
            </span>
          ) : isEvidenceUnavailable && !isPending ? (
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
              {t("statusEvidenceUnavailable")}
            </span>
          ) : effectiveVerdict &&
            (effectiveStatus === "COMPLETED" || effectiveStatus === "PENDING") ? (
            <span
              className={cn(
                "rounded-md border px-2 py-0.5 text-[11px] font-medium",
                effectiveVerdict === "ALIGNED"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : effectiveVerdict === "PENDING"
                    ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300"
                    : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300",
              )}
            >
              {t(`verdict.${effectiveVerdict}`)}
            </span>
          ) : null}

          {counts && effectiveStatus === "COMPLETED" && !runMutation.isError && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400">
                {counts.verified} {t("shortVerified")}
              </span>
              {counts.statusConflict > 0 && (
                <span className="font-semibold text-rose-700 dark:text-rose-400">
                  · {counts.statusConflict} {t("shortConflict")}
                </span>
              )}
              {counts.hiddenBlocker > 0 && (
                <span className="font-semibold text-rose-700 dark:text-rose-400">
                  · {counts.hiddenBlocker} {t("shortHiddenBlocker")}
                </span>
              )}
              {counts.lowEvidence > 0 && (
                <span className="text-amber-700 dark:text-amber-400">
                  · {counts.lowEvidence} {t("shortLowEvidence")}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={runMutation.isPending}
            onClick={handleRunVerify}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-gray-200 bg-white px-2 text-[11px] font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <RefreshCw
              className={cn(
                "h-3 w-3",
                runMutation.isPending && "animate-spin",
              )}
              aria-hidden="true"
            />
            <span>
              {isFailedStatus || isEvidenceUnavailable
                ? t("retryVerification")
                : t("reverify")}
            </span>
          </button>

          {effectiveStatus === "COMPLETED" && (
            <button
              type="button"
              onClick={() => setExpandedOverride((prev) => !(prev ?? hasIssues))}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? t("collapseDetails") : t("expandDetails")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
            >
              {isExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Blocked sensitive data notice */}
      {effectiveStatus === "BLOCKED_SENSITIVE_DATA" && (
        <div
          role="alert"
          className="border-t border-amber-100 px-4 py-2.5 text-amber-800 dark:border-amber-500/20 dark:text-amber-300"
        >
          {t("sensitiveDataBlockedNotice")}
        </div>
      )}

      {/* Task evidence unavailable notice */}
      {isEvidenceUnavailable && !isPending && (
        <div
          role="alert"
          data-testid="work-report-drift-evidence-unavailable"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-100 px-4 py-2.5 text-amber-800 dark:border-amber-500/20 dark:text-amber-300"
        >
          <span>
            {t("evidenceUnavailableNotice")}
            {effectiveErrorCode ? ` (${effectiveErrorCode})` : ""}
          </span>
          <button
            type="button"
            disabled={runMutation.isPending}
            onClick={handleRunVerify}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-amber-200 bg-white px-2 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-50 disabled:opacity-50 dark:border-amber-500/30 dark:bg-gray-900 dark:text-amber-300"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>{t("retryVerification")}</span>
          </button>
        </div>
      )}

      {/* Explicit FAILED record or mutation/query error state */}
      {isFailedStatus && !isPending && (
        <div
          role="alert"
          data-testid="work-report-drift-error-alert"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-100 px-4 py-2.5 text-rose-700 dark:border-rose-500/20 dark:text-rose-300"
        >
          <span>
            {errorMessage}
            {!runMutation.isError && !query.isError && effectiveErrorCode
              ? ` (${effectiveErrorCode})`
              : ""}
          </span>
          <button
            type="button"
            disabled={runMutation.isPending}
            onClick={handleRunVerify}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-rose-200 bg-white px-2 text-[11px] font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50 dark:border-rose-500/30 dark:bg-gray-900 dark:text-rose-300"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>{t("retryVerification")}</span>
          </button>
        </div>
      )}

      {/* Expanded claim-by-claim & hidden blocker breakdown */}
      {isExpanded && effectiveStatus === "COMPLETED" && record && (
        <div className="space-y-3 border-t border-gray-100 px-4 py-3 dark:border-gray-800">
          {/* Hidden Blockers first */}
          {hiddenBlockers.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="font-mono text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                {t("hiddenBlockersHeading", { count: hiddenBlockers.length })}
              </h4>
              <div className="space-y-1.5">
                {hiddenBlockers.map((hb) => (
                  <div
                    key={hb.taskId}
                    className="rounded-lg border border-rose-200/80 bg-rose-50/40 px-3 py-2 dark:border-rose-500/25 dark:bg-rose-500/10"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.2 font-mono text-[10px] font-semibold",
                          verdictPillClass("HIDDEN_BLOCKER"),
                        )}
                      >
                        {t("claimVerdict.HIDDEN_BLOCKER")}
                      </span>
                      <Link
                        href={buildTaskHref({
                          projectId,
                          taskKey: hb.taskKey,
                          taskId: hb.taskId,
                          returnUrl: resolvedReturnUrl,
                        })}
                        className="font-mono text-[11px] font-semibold text-brand-700 underline decoration-brand-400/60 underline-offset-2 transition-colors hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:text-brand-300 dark:hover:text-brand-200"
                      >
                        [{hb.taskKey}]
                      </Link>
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        {hb.title}
                      </span>
                      <span className="ms-auto rounded bg-gray-100 px-1.5 py-0.2 font-mono text-[10px] text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                        {hb.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-gray-600 dark:text-gray-300">
                      {hb.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Flagged claims (STATUS_CONFLICT + LOW_EVIDENCE) */}
          {flaggedClaims.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="font-mono text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                {t("flaggedClaimsHeading", { count: flaggedClaims.length })}
              </h4>
              <div className="space-y-1.5">
                {flaggedClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="rounded-lg border border-gray-200 bg-gray-50/50 px-3 py-2 dark:border-gray-800 dark:bg-gray-950/40"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.2 font-mono text-[10px] font-semibold",
                          verdictPillClass(claim.verdict),
                        )}
                      >
                        {t(`claimVerdict.${claim.verdict}`)}
                      </span>
                      {(claim.matchedTaskKey || claim.matchedTaskId) && (
                        <Link
                          href={buildTaskHref({
                            projectId,
                            taskKey: claim.matchedTaskKey,
                            taskId: claim.matchedTaskId,
                            returnUrl: resolvedReturnUrl,
                          })}
                          className="rounded border border-brand-200/80 bg-white px-1.5 py-0.2 font-mono text-[10.5px] font-medium text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-brand-500/35 dark:bg-gray-900 dark:text-brand-300 dark:hover:bg-brand-500/15"
                        >
                          [{claim.matchedTaskKey ?? claim.matchedTaskId}]{" "}
                          {claim.matchedTaskStatus}
                        </Link>
                      )}
                      {typeof claim.similarityScore === "number" && (
                        <span className="ms-auto font-mono text-[10px] tabular-nums text-gray-400">
                          {Math.round(claim.similarityScore * 100)}%
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-medium text-gray-800 dark:text-gray-200">
                      “{claim.claimText}”
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-gray-600 dark:text-gray-400">
                      {claim.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Verified claims */}
          {verifiedClaims.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {t("verifiedClaimsHeading", { count: verifiedClaims.length })}
              </h4>
              <div className="space-y-1">
                {verifiedClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-gray-100 bg-white px-3 py-1.5 dark:border-gray-800 dark:bg-gray-950/30"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-gray-800 dark:text-gray-200">
                        {claim.claimText}
                      </p>
                      <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                        {claim.explanation}
                      </p>
                    </div>
                    {(claim.matchedTaskKey || claim.matchedTaskId) && (
                      <Link
                        href={buildTaskHref({
                          projectId,
                          taskKey: claim.matchedTaskKey,
                          taskId: claim.matchedTaskId,
                          returnUrl: resolvedReturnUrl,
                        })}
                        className="shrink-0 rounded border border-emerald-200 bg-emerald-50/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-100/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                      >
                        [{claim.matchedTaskKey ?? claim.matchedTaskId}]
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {hiddenBlockers.length === 0 &&
            flaggedClaims.length === 0 &&
            verifiedClaims.length === 0 && (
              <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("noClaimsExtracted")}</span>
              </div>
            )}
        </div>
      )}
    </section>
  );
}
