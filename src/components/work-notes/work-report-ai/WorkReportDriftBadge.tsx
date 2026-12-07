"use client";

import { AlertTriangle, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import type { WorkReportVerificationSummary } from "@/lib/queries/work-notes/work-report-ai.api";

export default function WorkReportDriftBadge({
  summary,
}: Readonly<{
  summary?: WorkReportVerificationSummary;
}>) {
  const t = useTranslations("workNotes.reports.ai");

  if (!summary) return null;

  if (summary.status === "PENDING") {
    return (
      <span
        title={t("verifyingShort")}
        aria-label={t("verifyingShort")}
        className="inline-flex items-center text-brand-500"
      >
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
      </span>
    );
  }

  if (summary.status === "FAILED") {
    return (
      <span
        title={t("verificationFailedBadge")}
        aria-label={t("verificationFailedBadge")}
        className="inline-flex items-center text-rose-600 dark:text-rose-400"
      >
        <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      </span>
    );
  }

  if (summary.status === "EVIDENCE_UNAVAILABLE") {
    return (
      <span
        title={t("evidenceUnavailableBadge")}
        aria-label={t("evidenceUnavailableBadge")}
        className="inline-flex items-center text-amber-600 dark:text-amber-400"
      >
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      </span>
    );
  }

  const issueCount =
    (summary.counts?.statusConflict ?? 0) + (summary.counts?.hiddenBlocker ?? 0);

  if (issueCount > 0) {
    return (
      <span
        title={t("driftIssuesBadge", { count: issueCount })}
        aria-label={t("driftIssuesBadge", { count: issueCount })}
        className="inline-flex items-center gap-0.5 rounded border border-rose-200 bg-rose-50 px-1 py-0.2 font-mono text-[10px] font-semibold tabular-nums text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
      >
        <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        <span>{issueCount}</span>
      </span>
    );
  }

  if (summary.status === "COMPLETED" && summary.overallVerdict === "ALIGNED") {
    return (
      <span
        title={t("verdict.ALIGNED")}
        aria-label={t("verdict.ALIGNED")}
        className="inline-flex items-center text-emerald-600 dark:text-emerald-400"
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
      </span>
    );
  }

  return null;
}
