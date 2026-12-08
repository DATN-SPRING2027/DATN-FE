"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { isAccessOrResourceUnavailableError } from "@/lib/api-client";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { MarkdownDocumentView } from "@/components/work-notes/MarkdownArtifactStrip";
import {
  AlertIcon,
  BookOpenIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ShieldCheckIcon,
} from "@/icons";
import type {
  AvailableItemDto,
  HandoverCapability,
  HandoverSummaryDto,
  RevisionProjectionDto,
} from "@/lib/queries/handovers/handover.types";
import {
  useAcknowledgeHandoverItemMutation,
  useHandoverItemEvidenceQuery,
  useSubmitHandoverEvidenceMutation,
} from "@/lib/queries/handovers/useHandovers";
import {
  extractHandoverErrorMessage,
  formatUtcDateTime,
} from "./handover-ui.utils";

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function ChecklistItemEvidenceSection({
  projectId,
  handover,
  publishedRevision,
  item,
  etag,
  canReceive,
  canViewEvidence,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  publishedRevision: RevisionProjectionDto;
  item: AvailableItemDto;
  etag: string;
  canReceive: boolean;
  canViewEvidence: boolean;
}) {
  const t = useTranslations("handover.participant");
  const tPub = useTranslations("handover.published");
  const tHandover = useTranslations("handover");
  const common = useTranslations("common");
  const localeCode = common("localeCode");

  const resultInputId = useId();
  const linksInputId = useId();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [showEvidenceHistory, setShowEvidenceHistory] = useState(false);
  const [resultText, setResultText] = useState("");
  const [linksRaw, setLinksRaw] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  const evidenceQuery = useHandoverItemEvidenceQuery(
    projectId,
    handover.id,
    item.itemId,
    { enabled: canViewEvidence && showEvidenceHistory },
  );
  const submitEvMutation = useSubmitHandoverEvidenceMutation(
    projectId,
    handover.id,
  );

  const evidenceScopeKey = `${projectId}:${handover.id}:${item.itemId}`;
  const rawAccessRevoked = isAccessOrResourceUnavailableError(
    evidenceQuery.error,
  );
  const [revokedHoldScope, setRevokedHoldScope] = useState<string | null>(() =>
    rawAccessRevoked ? evidenceScopeKey : null,
  );
  const isHoldingRevokedAccess = revokedHoldScope === evidenceScopeKey;

  if (rawAccessRevoked && !isHoldingRevokedAccess) {
    setRevokedHoldScope(evidenceScopeKey);
  } else if (
    isHoldingRevokedAccess &&
    !rawAccessRevoked &&
    !evidenceQuery.isError &&
    !evidenceQuery.isFetching &&
    !evidenceQuery.isPending &&
    evidenceQuery.data !== undefined
  ) {
    setRevokedHoldScope(null);
  }

  const evidenceAccessRevoked = rawAccessRevoked || isHoldingRevokedAccess;
  const evidenceUnavailable =
    !canViewEvidence || evidenceQuery.isError || evidenceAccessRevoked;
  const canSubmitHere = canReceive && !evidenceAccessRevoked;

  if (!canSubmitHere && (isFormOpen || formError !== null)) {
    setIsFormOpen(false);
    setFormError(null);
  }

  const evidenceList = evidenceUnavailable
    ? []
    : (evidenceQuery.data?.data ?? []);

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitHere || submitEvMutation.isPending) return;
    setFormError(null);
    setSubmittedSuccess(false);

    const trimmedResult = resultText.trim();
    if (!trimmedResult) {
      setFormError(tPub("evidenceValidationResult"));
      return;
    }

    const links = linksRaw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    for (const url of links) {
      if (!isValidHttpsUrl(url)) {
        setFormError(tPub("evidenceHttpsError"));
        return;
      }
    }

    try {
      await submitEvMutation.mutateAsync({
        itemId: item.itemId,
        etag,
        input: {
          revisionId: publishedRevision.id,
          contentVersion: item.contentVersion,
          assignmentVersion: handover.assignmentVersion,
          resultText: trimmedResult,
          links,
        },
      });
      setResultText("");
      setLinksRaw("");
      setIsFormOpen(false);
      setShowEvidenceHistory(true);
      setSubmittedSuccess(true);
    } catch (err) {
      setFormError(
        extractHandoverErrorMessage(err, tPub("evidenceSubmitErrorFallback")),
      );
    }
  };

  return (
    <div
      data-testid={`checklist-evidence-${item.itemId}`}
      className="mt-3 ms-11 space-y-3 rounded-xl border border-gray-200/85 bg-gray-50/60 p-3.5 dark:border-gray-800 dark:bg-gray-800/35"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheckIcon
            className="size-4 shrink-0 text-brand-600 dark:text-brand-400"
            aria-hidden="true"
          />
          <h3 className="text-xs font-semibold text-gray-800 dark:text-gray-200">
            {tPub("evidenceSectionHeading")}
          </h3>
          {showEvidenceHistory && !evidenceUnavailable && evidenceQuery.data && (
            <span className="inline-flex items-center rounded-full bg-gray-200/80 px-2 py-0.5 text-[11px] font-medium tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
              {t("evidenceCountBadge", {
                count: String(evidenceList.length),
              })}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canViewEvidence && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={showEvidenceHistory}
              onClick={() => setShowEvidenceHistory((prev) => !prev)}
            >
              {showEvidenceHistory
                ? t("evidenceHideHistory")
                : tPub("loadEvidenceCta")}
            </Button>
          )}
          {canSubmitHere && (
            <Button
              type="button"
              size="sm"
              variant={isFormOpen ? "outline" : "primary"}
              aria-expanded={isFormOpen}
              onClick={() => {
                setFormError(null);
                setIsFormOpen((prev) => !prev);
              }}
            >
              {isFormOpen ? t("evidenceHideForm") : tPub("submitEvidenceCta")}
            </Button>
          )}
        </div>
      </div>

      {item.requirement && (
        <p className="text-xs leading-5 text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">
          <span className="font-semibold text-gray-700 dark:text-gray-200">
            {tPub("requirementHeading")}:
          </span>{" "}
          {item.requirement}
        </p>
      )}

      {submittedSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-success-200 bg-success-50 px-3 py-2 text-xs font-medium text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300"
        >
          <CheckCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("evidenceSubmittedSuccess")}</span>
        </div>
      )}

      {canSubmitHere && isFormOpen && (
        <form
          onSubmit={handleSubmitEvidence}
          className="space-y-2.5 rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-900"
        >
          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
            >
              <AlertIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {formError}
              </span>
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor={resultInputId}
              className="block text-xs font-medium text-gray-700 dark:text-gray-300"
            >
              {t("evidenceResultLabel")}
            </label>
            <textarea
              id={resultInputId}
              rows={2}
              value={resultText}
              onChange={(e) => setResultText(e.target.value)}
              placeholder={tPub("evidenceResultPlaceholder")}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-400"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={linksInputId}
              className="block text-xs font-medium text-gray-700 dark:text-gray-300"
            >
              {t("evidenceLinksLabel")}
            </label>
            <textarea
              id={linksInputId}
              rows={2}
              value={linksRaw}
              onChange={(e) => setLinksRaw(e.target.value)}
              placeholder={tPub("evidenceLinksPlaceholder")}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-xs text-gray-900 placeholder:text-gray-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-400"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={submitEvMutation.isPending}
              onClick={() => {
                setIsFormOpen(false);
                setFormError(null);
              }}
            >
              {tPub("cancelCta")}
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="primary"
              isLoading={submitEvMutation.isPending}
              aria-busy={submitEvMutation.isPending}
              disabled={submitEvMutation.isPending}
            >
              {tPub("submitEvidenceCta")}
            </Button>
          </div>
        </form>
      )}

      {canViewEvidence && showEvidenceHistory && evidenceQuery.isPending && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("evidenceLoading")}
        </p>
      )}

      {canViewEvidence && showEvidenceHistory && evidenceQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {extractHandoverErrorMessage(
              evidenceQuery.error,
              t("evidenceLoadError"),
            )}
          </span>
          {!rawAccessRevoked && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={evidenceQuery.isFetching}
              aria-busy={evidenceQuery.isFetching}
              onClick={() => void evidenceQuery.refetch()}
            >
              {tHandover("retry")}
            </Button>
          )}
        </div>
      )}

      {canViewEvidence &&
        showEvidenceHistory &&
        !evidenceQuery.isPending &&
        !evidenceQuery.isError &&
        evidenceList.length === 0 && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t("evidenceEmpty")}
          </p>
        )}

      {showEvidenceHistory && !evidenceUnavailable && evidenceList.length > 0 && (
        <ul className="space-y-2">
          {evidenceList.map((ev) => (
            <li
              key={ev.id}
              className="rounded-lg border border-gray-200 bg-white p-2.5 text-xs dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="tabular-nums text-gray-500 dark:text-gray-400">
                  {formatUtcDateTime(ev.createdAt, localeCode)} ·{" "}
                  {tPub("epochLabel", { epoch: String(ev.assignmentVersion) })}
                </span>
                <Badge
                  color={
                    ev.review === "ACCEPTED"
                      ? "success"
                      : ev.review === "CHANGES_REQUESTED"
                        ? "error"
                        : "warning"
                  }
                  size="sm"
                >
                  {tPub(`evStatus_${ev.review}`)}
                </Badge>
              </div>
              <p className="mt-1.5 text-gray-900 [overflow-wrap:anywhere] dark:text-white">
                {ev.resultText}
              </p>
              {ev.links.length > 0 && (
                <ul className="mt-1.5 space-y-1">
                  {ev.links.map((url) =>
                    isValidHttpsUrl(url) ? (
                      <li key={url}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-brand-600 underline [overflow-wrap:anywhere] dark:text-brand-400"
                        >
                          {url}
                        </a>
                      </li>
                    ) : (
                      <li
                        key={url}
                        className="font-mono text-gray-600 [overflow-wrap:anywhere] dark:text-gray-400"
                      >
                        {url}
                      </li>
                    ),
                  )}
                </ul>
              )}
              {ev.reviewNote && (
                <p className="mt-1.5 italic text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">
                  {tPub("reviewNotePrefix", { note: ev.reviewNote })}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function HandoverKnowledgeChecklist({
  projectId,
  handover,
  publishedRevision,
  etag,
  capabilities,
  currentUserId,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  publishedRevision: RevisionProjectionDto | null;
  etag: string;
  capabilities: readonly HandoverCapability[];
  currentUserId?: string;
}) {
  const t = useTranslations("handover.participant");
  const tPub = useTranslations("handover.published");
  const ackMutation = useAcknowledgeHandoverItemMutation(
    projectId,
    handover.id,
  );

  const [clarifyItemId, setClarifyItemId] = useState<string | null>(null);
  const [clarifyText, setClarifyText] = useState("");
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    {},
  );
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!publishedRevision) return null;
  const availableItems = publishedRevision.items.filter(
    (item): item is AvailableItemDto => item.access === "AVAILABLE",
  );
  if (availableItems.length === 0) return null;

  const isCurrentSuccessor =
    !currentUserId ||
    (typeof handover.successorUserId === "string" &&
      handover.successorUserId.length > 0 &&
      handover.successorUserId.toLowerCase() === currentUserId.toLowerCase());
  const canReceive =
    capabilities.includes("RECEIVE") &&
    handover.status === "OPEN" &&
    publishedRevision.isCurrent &&
    handover.publishedRevisionId === publishedRevision.id &&
    isCurrentSuccessor;
  const canViewEvidence =
    capabilities.includes("RECEIVE") ||
    capabilities.includes("REVIEW") ||
    capabilities.includes("MANAGE");
  const understoodCount = availableItems.filter(
    (item) => item.acknowledgement === "UNDERSTOOD",
  ).length;
  const percent = Math.round((understoodCount / availableItems.length) * 100);

  const submitDecision = async (
    item: AvailableItemDto,
    decision: "UNDERSTOOD" | "NEEDS_CLARIFICATION",
    noteText?: string,
  ) => {
    setLocalError(null);
    const trimmed = (noteText ?? "").trim();
    if (decision === "NEEDS_CLARIFICATION" && !trimmed) {
      setLocalError(t("clarifyValidationRequired"));
      return;
    }
    setBusyItemId(item.itemId);
    try {
      await ackMutation.mutateAsync({
        itemId: item.itemId,
        etag,
        input: {
          revisionId: publishedRevision.id,
          contentVersion: item.contentVersion,
          assignmentVersion: handover.assignmentVersion,
          decision,
          note: trimmed || tPub("ackDefaultUnderstood"),
        },
      });
      if (decision === "NEEDS_CLARIFICATION") {
        setClarifyItemId(null);
        setClarifyText("");
      }
    } catch (err) {
      setLocalError(
        extractHandoverErrorMessage(err, tPub("ackErrorFallback")),
      );
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <section
      id="handover-knowledge-checklist"
      className="min-w-0 scroll-mt-24 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${
              percent === 100
                ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400"
                : "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
            }`}
          >
            <BookOpenIcon className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
              {t("checklistTitle")}
            </h2>
            <p className="mt-0.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
              {t("checklistSubtitle")}
            </p>
          </div>
        </div>

        <Badge color={percent === 100 ? "success" : "primary"} size="sm">
          <span className="tabular-nums">
            {t("checklistProgress", {
              done: String(understoodCount),
              total: String(availableItems.length),
              percent: String(percent),
            })}
          </span>
        </Badge>
      </div>

      {/* Progress Bar */}
      <div
        className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t("checklistTitle")}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            percent === 100 ? "bg-success-500" : "bg-brand-500"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {localError && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <AlertIcon className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{localError}</span>
        </div>
      )}

      <ul className="mt-4 divide-y divide-gray-100 border-t border-gray-100 dark:divide-gray-800/80 dark:border-gray-800">
        {availableItems.map((item) => {
          const isThisBusy = busyItemId === item.itemId;
          const isAnyBusy = busyItemId !== null;
          const isClarifying = clarifyItemId === item.itemId;
          const isExpanded = Boolean(expandedItems[item.itemId]);
          const isUnderstood = item.acknowledgement === "UNDERSTOOD";
          const needsClarify = item.acknowledgement === "NEEDS_CLARIFICATION";

          const statusLabel = isUnderstood
            ? t("checklistStatusUnderstood")
            : needsClarify
              ? t("checklistStatusClarify")
              : t("checklistStatusPending");

          return (
            <li
              key={item.itemId}
              className="py-3.5 first:pt-3 last:pb-1"
            >
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${
                      isUnderstood
                        ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400"
                        : needsClarify
                          ? "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-400"
                          : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                    }`}
                  >
                    {isUnderstood ? (
                      <CheckCircleIcon className="size-4" />
                    ) : needsClarify ? (
                      <AlertIcon className="size-4" />
                    ) : (
                      <BookOpenIcon className="size-4" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="min-w-0 leading-snug">
                      <span className="align-middle text-sm font-semibold text-gray-900 [overflow-wrap:anywhere] dark:text-white">
                        {item.title}
                      </span>
                      <span className="ms-2 inline-flex align-middle rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                        v{item.contentVersion}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        color={
                          isUnderstood
                            ? "success"
                            : needsClarify
                              ? "error"
                              : "light"
                        }
                        size="sm"
                      >
                        {statusLabel}
                      </Badge>
                      {item.evidenceRequired && (
                        <Badge color="info" size="sm">
                          {tPub("evidenceReqBadge")}
                        </Badge>
                      )}
                      {(item.evidenceRequired ||
                        item.evidenceReview !== "NOT_REQUIRED") && (
                        <Badge
                          color={
                            item.evidenceReview === "ACCEPTED"
                              ? "success"
                              : item.evidenceReview === "CHANGES_REQUESTED"
                                ? "error"
                                : "warning"
                          }
                          size="sm"
                        >
                          {tPub(`evStatus_${item.evidenceReview}`)}
                        </Badge>
                      )}
                      {item.sourceState === "CHANGED" && (
                        <Badge color="warning" size="sm">
                          {t("sourceDriftedBadge")}
                        </Badge>
                      )}
                      {item.body && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedItems((prev) => ({
                              ...prev,
                              [item.itemId]: !prev[item.itemId],
                            }))
                          }
                          aria-expanded={isExpanded}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-brand-50/70 px-2 py-0.5 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25"
                        >
                          <span>
                            {isExpanded ? t("hideContent") : t("viewContent")}
                          </span>
                          <ChevronDownIcon
                            className={`size-3.5 transition-transform duration-200 ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {canReceive && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2 ps-11 sm:ps-0">
                    <Button
                      type="button"
                      size="sm"
                      variant={isUnderstood ? "primary" : "outline"}
                      isLoading={isThisBusy}
                      aria-busy={isThisBusy}
                      disabled={isAnyBusy}
                      onClick={() => void submitDecision(item, "UNDERSTOOD")}
                    >
                      <CheckCircleIcon
                        className="me-1 size-3.5"
                        aria-hidden="true"
                      />
                      {t("markUnderstood")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-busy="false"
                      disabled={isAnyBusy}
                      onClick={() => {
                        setLocalError(null);
                        if (isClarifying) {
                          setClarifyItemId(null);
                          setClarifyText("");
                        } else {
                          setClarifyItemId(item.itemId);
                          setClarifyText(
                            needsClarify ? (item.acknowledgementNote ?? "") : "",
                          );
                        }
                      }}
                    >
                      {t("markClarify")}
                    </Button>
                  </div>
                )}
              </div>

              {needsClarify && item.acknowledgementNote && !isClarifying && (
                <p className="mt-2.5 ms-11 rounded-lg border border-warning-200/80 bg-warning-50/70 px-3 py-2 text-xs text-warning-800 [overflow-wrap:anywhere] dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-200">
                  {item.acknowledgementNote}
                </p>
              )}

              {isClarifying && canReceive && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitDecision(
                      item,
                      "NEEDS_CLARIFICATION",
                      clarifyText,
                    );
                  }}
                  className="mt-3 ms-11 flex flex-wrap items-center gap-2"
                >
                  <label
                    htmlFor={`clarify-${item.itemId}`}
                    className="sr-only"
                  >
                    {t("clarifyInputPlaceholder")}
                  </label>
                  <input
                    id={`clarify-${item.itemId}`}
                    type="text"
                    value={clarifyText}
                    onChange={(e) => setClarifyText(e.target.value)}
                    placeholder={t("clarifyInputPlaceholder")}
                    className="min-w-0 flex-1 basis-52 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-400"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    isLoading={isThisBusy}
                    aria-busy={isThisBusy}
                    disabled={isAnyBusy}
                  >
                    {t("sendClarify")}
                  </Button>
                </form>
              )}

              {isExpanded && item.body && (
                <div className="mt-3 ms-11 rounded-xl border border-gray-200/80 bg-gray-50/70 p-3.5 text-xs dark:border-gray-800 dark:bg-gray-800/40">
                  <MarkdownDocumentView markdown={item.body} compact />
                </div>
              )}

              {(item.evidenceRequired ||
                item.evidenceReview !== "NOT_REQUIRED" ||
                canReceive) && (
                <ChecklistItemEvidenceSection
                  projectId={projectId}
                  handover={handover}
                  publishedRevision={publishedRevision}
                  item={item}
                  etag={etag}
                  canReceive={canReceive}
                  canViewEvidence={canViewEvidence}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
