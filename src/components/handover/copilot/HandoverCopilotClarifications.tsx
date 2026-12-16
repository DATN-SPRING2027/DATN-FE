"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { ChatIcon, CheckCircleIcon, InfoIcon } from "@/icons";
import type {
  HandoverCopilotClarificationSuggestionDto,
  HandoverCopilotWorkspaceDto,
} from "@/lib/queries/handovers/handover-copilot.types";
import { useSubmitCopilotClarificationMutation } from "@/lib/queries/handovers/useHandoverCopilot";
import HandoverDialogShell from "../HandoverDialogShell";
import {
  extractHandoverErrorMessage,
  formatUtcDate,
} from "../handover-ui.utils";

export default function HandoverCopilotClarifications({
  userId,
  organizationId,
  projectId,
  workspace,
  localeCode,
}: {
  userId: string;
  organizationId: string;
  projectId: string;
  workspace: HandoverCopilotWorkspaceDto;
  localeCode: string;
}) {
  const t = useTranslations("handoverCopilot.clarifications");
  const tOverview = useTranslations("handoverCopilot.overview");
  const { context, clarifications } = workspace;

  const resolveLocalizedSuggestion = (
    suggestion: HandoverCopilotClarificationSuggestionDto,
  ): { question: string; rationale: string } => {
    const key = suggestion.templateKey;
    const rawParams = suggestion.templateParams;
    if (!key || !rawParams) {
      return {
        question: suggestion.question,
        rationale: suggestion.rationale,
      };
    }

    const qKey = `templates.${key}.question`;
    const rKey = `templates.${key}.rationale`;
    const params: Record<string, string> = { ...rawParams };

    if (rawParams.blockerCode) {
      const codeKey = `blockerCodes.${rawParams.blockerCode}`;
      params.blockerLabel = tOverview.has(codeKey)
        ? tOverview(codeKey)
        : rawParams.blockerCode;
    }
    if (rawParams.reviewStatus) {
      const statusKey = `evidenceReviewStatuses.${rawParams.reviewStatus}`;
      params.reviewStatusLabel = t.has(statusKey)
        ? t(statusKey)
        : rawParams.reviewStatus;
    }

    return {
      question: t.has(qKey) ? t(qKey, params) : suggestion.question,
      rationale: t.has(rKey) ? t(rKey, params) : suggestion.rationale,
    };
  };

  const [selectedSuggestion, setSelectedSuggestion] =
    useState<HandoverCopilotClarificationSuggestionDto | null>(null);
  const [questionDraft, setQuestionDraft] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const submitMutation = useSubmitCopilotClarificationMutation({
    userId,
    organizationId,
    projectId,
    handoverId: context.handoverId,
  });

  const openSubmitDialog = (
    suggestion: HandoverCopilotClarificationSuggestionDto,
  ) => {
    const localized = resolveLocalizedSuggestion(suggestion);
    setSelectedSuggestion(suggestion);
    setQuestionDraft(localized.question);
    setModalError(null);
    setSuccessBanner(null);
  };

  const handleConfirmSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (
      !selectedSuggestion ||
      !context.publishedRevisionId ||
      !selectedSuggestion.relatedItemId ||
      selectedSuggestion.relatedItemContentVersion === null
    ) {
      return;
    }
    const trimmed = questionDraft.trim();
    if (!trimmed) {
      setModalError(t("modalQuestionRequired"));
      return;
    }
    setModalError(null);
    try {
      await submitMutation.mutateAsync({
        etag: context.handoverEtag,
        input: {
          revisionId: context.publishedRevisionId,
          assignmentVersion: context.assignmentVersion,
          itemId: selectedSuggestion.relatedItemId,
          contentVersion: selectedSuggestion.relatedItemContentVersion,
          question: trimmed,
        },
      });
      setSelectedSuggestion(null);
      setQuestionDraft("");
      setSuccessBanner(t("submitSuccess"));
    } catch (err) {
      setModalError(
        extractHandoverErrorMessage(err, t("submitErrorFallback")),
      );
    }
  };

  return (
    <section
      aria-label={t("heading")}
      className="min-w-0 space-y-4 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <ChatIcon
            className="size-4.5 shrink-0 text-brand-600 dark:text-brand-400"
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            {t("heading")}
          </h2>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("subtitle")}
        </p>
      </div>

      {successBanner && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50/60 px-3.5 py-2.5 text-xs font-medium text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
        >
          <CheckCircleIcon className="size-4 shrink-0" aria-hidden="true" />
          <span>{successBanner}</span>
        </div>
      )}

      {/* Strictly Separated Columns: Existing Follow-Ups vs New AI Suggestions */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Existing Unresolved / Resolved Follow-Ups */}
        <div className="min-w-0 space-y-2.5 rounded-xl border border-gray-200/80 p-3.5 dark:border-gray-800">
          <h3 className="text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
            {t("existingHeading", {
              count: String(clarifications.existingFollowUps.length),
            })}
          </h3>
          {clarifications.existingFollowUps.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t("existingEmpty")}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {clarifications.existingFollowUps.map((fu) => (
                <li
                  key={fu.id}
                  className="rounded-lg border border-gray-200/80 bg-gray-50/50 p-3 dark:border-gray-800 dark:bg-gray-800/30"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      color={fu.status === "OPEN" ? "warning" : "success"}
                      size="sm"
                    >
                      {fu.status === "OPEN"
                        ? t("statusOpen")
                        : t("statusResolved")}
                    </Badge>
                    {fu.assignedToMe && (
                      <Badge color="primary" size="sm">
                        {t("assignedToMe")}
                      </Badge>
                    )}
                    {fu.itemTitle && (
                      <span className="truncate text-xs font-medium text-gray-700 dark:text-gray-300">
                        {fu.itemTitle}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-gray-800 [overflow-wrap:anywhere] dark:text-gray-200">
                    {fu.reason}
                  </p>
                  <p className="mt-1 text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                    {t("ownerLabel", {
                      name: fu.ownerName ?? fu.ownerUserId,
                    })}{" "}
                    · {formatUtcDate(fu.dueAt, localeCode)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* AI Suggested Clarification Questions */}
        <div className="min-w-0 space-y-2.5 rounded-xl border border-gray-200/80 p-3.5 dark:border-gray-800">
          <h3 className="text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
            {t("suggestionsHeading", {
              count: String(clarifications.suggestedQuestions.length),
            })}
          </h3>
          {clarifications.suggestedQuestions.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t("suggestionsEmpty")}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {clarifications.suggestedQuestions.map((s) => {
                const localized = resolveLocalizedSuggestion(s);
                return (
                <li
                  key={s.suggestionId}
                  className="space-y-2 rounded-lg border border-gray-200/80 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge color="info" size="sm">
                      {t("advisoryBadge")}
                    </Badge>
                    {s.relatedTaskKey && (
                      <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                        {s.relatedTaskKey}
                      </span>
                    )}
                    {s.relatedItemTitle && (
                      <span className="truncate text-xs font-medium text-gray-600 dark:text-gray-400">
                        {s.relatedItemTitle}
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-medium leading-5 text-gray-900 [overflow-wrap:anywhere] dark:text-white">
                    {localized.question}
                  </p>
                  <p className="text-[11px] text-gray-500 [overflow-wrap:anywhere] dark:text-gray-400">
                    {localized.rationale}
                  </p>

                  {s.canSubmitAsFollowUp ? (
                    <div className="pt-0.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openSubmitDialog(s)}
                      >
                        {t("submitCta")}
                      </Button>
                    </div>
                  ) : (
                    s.advisoryOnlyReason && (
                      <p className="flex items-start gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                        <InfoIcon
                          className="mt-0.5 size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {t(`advisoryReason.${s.advisoryOnlyReason}`)}
                        </span>
                      </p>
                    )
                  )}
                </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Explicit Human Confirmation Dialog for Submitting Follow-Up */}
      <HandoverDialogShell
        isOpen={Boolean(selectedSuggestion)}
        onClose={() => {
          if (!submitMutation.isPending) {
            setSelectedSuggestion(null);
            setModalError(null);
          }
        }}
        title={t("modalTitle")}
        description={t("modalDescription")}
        closeLabel={t("modalCancel")}
        size="md"
      >
        {selectedSuggestion && (
          <form
            onSubmit={(e) => void handleConfirmSubmit(e)}
            className="space-y-4"
          >
            {selectedSuggestion.relatedItemTitle && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs dark:border-gray-700 dark:bg-gray-800/50">
                <span className="font-medium text-gray-500 dark:text-gray-400">
                  {t("modalItemLabel")}:{" "}
                </span>
                <span className="font-semibold text-gray-900 dark:text-white">
                  {selectedSuggestion.relatedItemTitle}
                </span>
              </div>
            )}

            <div>
              <label
                htmlFor="copilot-clarification-question-input"
                className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-300"
              >
                {t("modalQuestionLabel")}
              </label>
              <textarea
                id="copilot-clarification-question-input"
                rows={4}
                value={questionDraft}
                onChange={(e) => setQuestionDraft(e.target.value)}
                disabled={submitMutation.isPending}
                maxLength={2000}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              />
            </div>

            {modalError && (
              <p
                role="alert"
                className="text-xs text-error-600 dark:text-error-400"
              >
                {modalError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitMutation.isPending}
                onClick={() => setSelectedSuggestion(null)}
              >
                {t("modalCancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={submitMutation.isPending}
                aria-busy={submitMutation.isPending ? "true" : undefined}
              >
                {submitMutation.isPending ? t("submitting") : t("modalConfirm")}
              </Button>
            </div>
          </form>
        )}
      </HandoverDialogShell>
    </section>
  );
}
