"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { CheckCircleIcon, InfoIcon } from "@/icons";
import type {
  CopilotPlanReviewOutcome,
  HandoverCopilotPlanDto,
} from "@/lib/queries/handovers/handover-copilot.types";
import { useReviewHandoverCopilotPlanMutation } from "@/lib/queries/handovers/useHandoverCopilot";
import {
  extractHandoverErrorMessage,
  formatUtcDateTime,
} from "../handover-ui.utils";

export default function HandoverCopilotCoordinatorReview({
  userId,
  organizationId,
  projectId,
  handoverId,
  plan,
  canReviewPlan,
  localeCode,
}: {
  userId: string;
  organizationId: string;
  projectId: string;
  handoverId: string;
  plan: HandoverCopilotPlanDto;
  canReviewPlan: boolean;
  localeCode: string;
}) {
  const t = useTranslations("handoverCopilot.coordinatorReview");
  const [outcome, setOutcome] = useState<CopilotPlanReviewOutcome>("APPROVED");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const reviewMutation = useReviewHandoverCopilotPlanMutation({
    userId,
    organizationId,
    projectId,
    handoverId,
  });

  const statusColor =
    plan.review.status === "APPROVED"
      ? "success"
      : plan.review.status === "REJECTED"
        ? "error"
        : plan.review.status === "CHANGES_REQUESTED"
          ? "warning"
          : "light";

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = note.trim();
    if (!trimmed) {
      setLocalError(t("noteRequired"));
      return;
    }
    setLocalError(null);
    try {
      await reviewMutation.mutateAsync({
        planId: plan.planId,
        input: {
          expectedPlanVersion: plan.planVersion,
          expectedRevisionId: plan.revisionId,
          expectedAssignmentVersion: plan.assignmentVersion,
          outcome,
          note: trimmed,
        },
      });
      setNote("");
    } catch (err) {
      setLocalError(extractHandoverErrorMessage(err, t("errorFallback")));
    }
  };

  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-gray-200/80 bg-gray-50/50 p-4 dark:border-gray-800 dark:bg-gray-800/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CheckCircleIcon
            className="size-4 shrink-0 text-brand-600 dark:text-brand-400"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
            {t("heading")}
          </h3>
          <Badge color="light" size="sm">
            {t("advisoryBadge")}
          </Badge>
        </div>
        <Badge color={statusColor} size="sm">
          {t(`statuses.${plan.review.status}`)}
        </Badge>
      </div>

      <p className="flex items-start gap-1.5 text-xs text-gray-600 dark:text-gray-400">
        <InfoIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>{t("advisoryHint")}</span>
      </p>

      {plan.review.status !== "NOT_REVIEWED" && plan.review.reviewNote && (
        <div className="rounded-lg border border-gray-200/80 bg-white px-3 py-2.5 text-xs dark:border-gray-700 dark:bg-gray-900">
          <p className="font-medium text-gray-800 [overflow-wrap:anywhere] dark:text-gray-200">
            {plan.review.reviewNote}
          </p>
          <p className="mt-1 text-[11px] text-gray-500 tabular-nums dark:text-gray-400">
            {plan.review.reviewedByName
              ? t("reviewedBy", { name: plan.review.reviewedByName })
              : ""}
            {plan.review.reviewedAt
              ? ` · ${formatUtcDateTime(plan.review.reviewedAt, localeCode)}`
              : ""}
          </p>
        </div>
      )}

      {canReviewPlan && !plan.isStale && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`copilot-review-outcome-${plan.planId}`}
                className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
              >
                {t("outcomeLabel")}
              </label>
              <select
                id={`copilot-review-outcome-${plan.planId}`}
                value={outcome}
                onChange={(e) =>
                  setOutcome(e.target.value as CopilotPlanReviewOutcome)
                }
                disabled={reviewMutation.isPending}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              >
                <option value="APPROVED">{t("statuses.APPROVED")}</option>
                <option value="CHANGES_REQUESTED">
                  {t("statuses.CHANGES_REQUESTED")}
                </option>
                <option value="REJECTED">{t("statuses.REJECTED")}</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor={`copilot-review-note-${plan.planId}`}
                className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
              >
                {t("noteLabel")}
              </label>
              <input
                id={`copilot-review-note-${plan.planId}`}
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("notePlaceholder")}
                disabled={reviewMutation.isPending}
                maxLength={2000}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              />
            </div>
          </div>

          {localError && (
            <p role="alert" className="text-xs text-error-600 dark:text-error-400">
              {localError}
            </p>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={reviewMutation.isPending}
              aria-busy={reviewMutation.isPending ? "true" : undefined}
            >
              {reviewMutation.isPending ? t("submitting") : t("submitCta")}
            </Button>
          </div>
        </form>
      )}

      {plan.review.history.length > 0 && (
        <details className="text-xs text-gray-600 dark:text-gray-400">
          <summary className="cursor-pointer font-medium tabular-nums">
            {t("historyHeading", { count: String(plan.review.history.length) })}
          </summary>
          <ul className="mt-2 space-y-1.5 border-s-2 border-gray-200 ps-3 dark:border-gray-700">
            {plan.review.history.map((entry) => (
              <li key={entry.reviewId} className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    {t(`statuses.${entry.outcome}`)}
                  </span>
                  <span className="tabular-nums text-[11px]">
                    v{entry.planVersion} ·{" "}
                    {formatUtcDateTime(entry.reviewedAt, localeCode)}
                  </span>
                </div>
                <p className="[overflow-wrap:anywhere]">{entry.note}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
