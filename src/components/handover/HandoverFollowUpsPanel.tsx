"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import Badge from "@/components/ui/badge/Badge";
import { Modal } from "@/components/ui/modal";
import { BackgroundRefreshError } from "@/components/ui/loading/AsyncStatus";
import { AlertIcon, CheckCircleIcon } from "@/icons";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type {
  FollowUpDto,
  HandoverCapability,
  HandoverStatus,
} from "@/lib/queries/handovers/handover.types";
import { formatFollowUpEtag } from "@/lib/queries/handovers/handover.service";
import {
  useHandoverFollowUpsQuery,
  useResolveHandoverFollowUpMutation,
} from "@/lib/queries/handovers/useHandovers";
import {
  extractHandoverErrorMessage,
  formatUtcDate,
  formatUtcDateTime,
  resolveMemberName,
} from "./handover-ui.utils";

export default function HandoverFollowUpsPanel({
  projectId,
  handoverId,
  handoverStatus = "OPEN",
  capabilities,
  currentUserId,
  membersById,
  compact = false,
  titleOverride,
  resolveCtaOverride,
  enabled = true,
}: {
  projectId: string;
  handoverId: string;
  handoverStatus?: HandoverStatus;
  capabilities: readonly HandoverCapability[];
  currentUserId: string;
  membersById: ReadonlyMap<string, ProjectMembership>;
  compact?: boolean;
  titleOverride?: string;
  resolveCtaOverride?: string;
  enabled?: boolean;
}) {
  const t = useTranslations("handover.followUps");
  const tHandover = useTranslations("handover");
  const common = useTranslations("common");
  const localeCode = common("localeCode");
  const resolveModalTitleId = useId();
  const followUpsQuery = useHandoverFollowUpsQuery(projectId, handoverId, {
    enabled,
  });
  const resolveMutation = useResolveHandoverFollowUpMutation(
    projectId,
    handoverId,
  );

  const [resolvingTarget, setResolvingTarget] = useState<FollowUpDto | null>(
    null,
  );
  const [resolutionNote, setResolutionNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const canResolveFollowUp = (fu: FollowUpDto) =>
    fu.status === "OPEN" &&
    handoverStatus !== "CANCELLED" &&
    (capabilities.includes("MANAGE") ||
      (Boolean(currentUserId) &&
        fu.ownerUserId.toLowerCase() === currentUserId.toLowerCase()));

  const handleConfirmResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingTarget) return;
    setLocalError(null);
    if (!resolutionNote.trim()) {
      setLocalError(t("validationNoteRequired"));
      return;
    }

    try {
      await resolveMutation.mutateAsync({
        followupId: resolvingTarget.id,
        followupEtag: formatFollowUpEtag(
          resolvingTarget.id,
          resolvingTarget.version,
        ),
        input: {
          resolutionNote: resolutionNote.trim(),
          references: [],
        },
      });
      setResolvingTarget(null);
      setResolutionNote("");
    } catch (err) {
      setLocalError(
        extractHandoverErrorMessage(err, t("resolveErrorFallback")),
      );
    }
  };

  const items = followUpsQuery.data?.pages.flatMap((page) => page.data) ?? [];
  const openCount = items.filter((f) => f.status === "OPEN").length;
  const isAnswerMode = Boolean(resolveCtaOverride);

  return (
    <section
      className={
        compact
          ? "min-w-0 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
          : "rounded-2xl border border-gray-200 bg-white p-5 shadow-theme-xs sm:p-6 dark:border-gray-800 dark:bg-gray-900"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          {titleOverride ?? t("title")}
        </h2>
        {items.length > 0 &&
          (compact ? (
            <Badge color={openCount > 0 ? "warning" : "success"} size="sm">
              {openCount > 0
                ? t("compactOpenBadge", { count: String(openCount) })
                : t("compactResolvedBadge", { count: String(items.length) })}
            </Badge>
          ) : (
            <span className="text-xs font-medium tabular-nums text-gray-500 dark:text-gray-400">
              {openCount}/{items.length}
            </span>
          ))}
      </div>
      {!compact && (
        <p className="mt-1 text-xs leading-5 text-gray-600 dark:text-gray-400">
          {t("subtitle")}
        </p>
      )}

      {followUpsQuery.isRefetchError && followUpsQuery.data && (
        <div className="mt-3">
          <BackgroundRefreshError
            retryLabel={tHandover("retry")}
            onRetry={() => void followUpsQuery.refetch()}
          >
            {t("loadErrorBody")}
          </BackgroundRefreshError>
        </div>
      )}

      {!enabled ? (
        <p className="mt-2.5 rounded-xl border border-dashed border-gray-200 px-3.5 py-2.5 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
          {compact ? t("compactEmpty") : t("empty")}
        </p>
      ) : followUpsQuery.isPending ? (
        <div className="mt-3 h-16 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
      ) : followUpsQuery.isError && !followUpsQuery.data ? (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-error-200 bg-error-50/70 p-4 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <AlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="min-w-0 [overflow-wrap:anywhere]">
              {extractHandoverErrorMessage(
                followUpsQuery.error,
                t("loadErrorBody"),
              )}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void followUpsQuery.refetch()}
          >
            {tHandover("retry")}
          </Button>
        </div>
      ) : items.length === 0 && !followUpsQuery.hasNextPage ? (
        <p
          className={
            compact
              ? "mt-2.5 rounded-xl border border-dashed border-gray-200 px-3.5 py-2.5 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400"
              : "mt-4 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-800 dark:text-gray-400"
          }
        >
          {compact ? t("compactEmpty") : t("empty")}
        </p>
      ) : (
        <div className="mt-3 space-y-2.5">
          {items.map((fu) => (
            <article
              key={fu.id}
              className="flex flex-col gap-2.5 rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 sm:flex-row sm:items-start sm:justify-between dark:border-gray-800 dark:bg-gray-800/40"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    color={fu.status === "RESOLVED" ? "success" : "warning"}
                    size="sm"
                  >
                    {fu.status === "RESOLVED"
                      ? t("statusResolved")
                      : t("statusOpen")}
                  </Badge>
                  <span className="text-xs tabular-nums text-gray-600 dark:text-gray-400">
                    {resolveMemberName(fu.ownerUserId, membersById, "—")} ·{" "}
                    {formatUtcDate(fu.dueAt, localeCode)}
                  </span>
                </div>
                <p className="text-sm font-medium text-gray-900 [overflow-wrap:anywhere] dark:text-white">
                  {fu.reason}
                </p>
                {fu.status === "RESOLVED" && fu.resolutionNote && (
                  <div className="flex items-start gap-2 rounded-lg border border-success-200/80 bg-success-50/60 px-3 py-2 text-xs text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-200">
                    <CheckCircleIcon
                      className="mt-0.5 size-3.5 shrink-0 text-success-700 dark:text-success-300"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {fu.resolutionNote}
                    </span>
                  </div>
                )}
                {fu.resolvedAt && (
                  <p className="text-xs tabular-nums text-gray-500 dark:text-gray-400">
                    {t("resolvedAtPrefix", {
                      date: formatUtcDateTime(fu.resolvedAt, localeCode),
                    })}
                    {fu.resolvedBy
                      ? ` · ${resolveMemberName(fu.resolvedBy, membersById, "—")}`
                      : ""}
                  </p>
                )}
              </div>

              {canResolveFollowUp(fu) && (
                <div className="shrink-0">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setLocalError(null);
                      setResolutionNote("");
                      setResolvingTarget(fu);
                    }}
                  >
                    {resolveCtaOverride ?? t("resolveCta")}
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {enabled && followUpsQuery.hasNextPage && (
        <div className="mt-3">
          {followUpsQuery.isFetchNextPageError && (
            <p role="alert" className="mb-2 text-sm text-error-700 dark:text-error-300">
              {t("loadErrorBody")}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={followUpsQuery.isFetching}
            isLoading={followUpsQuery.isFetchingNextPage}
            onClick={() => void followUpsQuery.fetchNextPage({ cancelRefetch: false })}
          >
            {followUpsQuery.isFetchNextPageError ? tHandover("retry") : t("loadMore")}
          </Button>
        </div>
      )}

      <Modal
        isOpen={Boolean(resolvingTarget)}
        onClose={() => setResolvingTarget(null)}
        ariaLabelledBy={resolveModalTitleId}
        className="max-w-lg p-6 sm:p-8"
      >
        <div className="pe-8">
          <h3
            id={resolveModalTitleId}
            className="text-lg font-semibold text-gray-900 dark:text-white"
          >
            {isAnswerMode ? t("answerModalTitle") : t("resolveModalTitle")}
          </h3>
        </div>
        <form onSubmit={handleConfirmResolve} className="mt-5 space-y-4">
          {localError && (
            <div
              role="alert"
              className="rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
            >
              {localError}
            </div>
          )}
          <div>
            <label
              htmlFor="followup-resolution-note"
              className="block text-xs font-medium text-gray-700 dark:text-gray-300"
            >
              {isAnswerMode ? t("answerNoteLabel") : t("resolutionNoteLabel")}{" "}
              <span className="text-error-600 dark:text-error-400">*</span>
            </label>
            <textarea
              id="followup-resolution-note"
              rows={3}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder={
                isAnswerMode
                  ? t("answerNotePlaceholder")
                  : t("resolutionNotePlaceholder")
              }
              className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setResolvingTarget(null)}
            >
              {tHandover("createModal.cancel")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={resolveMutation.isPending}
            >
              {isAnswerMode ? t("confirmAnswerCta") : t("confirmResolveCta")}
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

