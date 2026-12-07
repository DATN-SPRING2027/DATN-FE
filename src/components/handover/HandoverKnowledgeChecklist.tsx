"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { MarkdownDocumentView } from "@/components/work-notes/MarkdownArtifactStrip";
import {
  AlertIcon,
  BookOpenIcon,
  CheckCircleIcon,
  ChevronDownIcon,
} from "@/icons";
import type {
  AvailableItemDto,
  HandoverCapability,
  HandoverSummaryDto,
  RevisionProjectionDto,
} from "@/lib/queries/handovers/handover.types";
import { useAcknowledgeHandoverItemMutation } from "@/lib/queries/handovers/useHandovers";
import { extractHandoverErrorMessage } from "./handover-ui.utils";

export default function HandoverKnowledgeChecklist({
  projectId,
  handover,
  publishedRevision,
  etag,
  capabilities,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  publishedRevision: RevisionProjectionDto | null;
  etag: string;
  capabilities: readonly HandoverCapability[];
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

  const canReceive =
    capabilities.includes("RECEIVE") && handover.status === "OPEN";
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
            </li>
          );
        })}
      </ul>
    </section>
  );
}
