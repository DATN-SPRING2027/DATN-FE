"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { MarkdownDocumentView } from "@/components/work-notes/MarkdownArtifactStrip";
import { AlertIcon, CheckCircleIcon, ChevronDownIcon } from "@/icons";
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
    <section className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          {t("checklistTitle")}
        </h2>
        <span className="text-xs font-semibold tabular-nums text-gray-700 dark:text-gray-300">
          {t("checklistProgress", {
            done: String(understoodCount),
            total: String(availableItems.length),
            percent: String(percent),
          })}
        </span>
      </div>

      {/* Progress Bar */}
      <div
        className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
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
          className="mt-3 flex items-center gap-2 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <AlertIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{localError}</span>
        </div>
      )}

      <ul className="mt-3 divide-y divide-gray-200 dark:divide-gray-800">
        {availableItems.map((item) => {
          const isThisBusy = busyItemId === item.itemId;
          const isAnyBusy = busyItemId !== null;
          const isClarifying = clarifyItemId === item.itemId;
          const isExpanded = Boolean(expandedItems[item.itemId]);

          return (
            <li key={item.itemId} className="py-3 first:pt-1 last:pb-0">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2.5">
                <div className="min-w-0 flex-1 basis-52 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium text-gray-900 [overflow-wrap:anywhere] dark:text-white">
                      {item.title}
                    </span>
                    <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400">
                      v{item.contentVersion}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      color={
                        item.acknowledgement === "UNDERSTOOD"
                          ? "success"
                          : item.acknowledgement === "NEEDS_CLARIFICATION"
                            ? "error"
                            : "light"
                      }
                      size="sm"
                    >
                      {tPub(`ackStatus_${item.acknowledgement}`)}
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
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300"
                      >
                        <span>
                          {isExpanded ? t("hideContent") : t("viewContent")}
                        </span>
                        <ChevronDownIcon
                          className={`size-3.5 transition-transform ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                </div>

                {canReceive && (
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        item.acknowledgement === "UNDERSTOOD"
                          ? "primary"
                          : "outline"
                      }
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
                            item.acknowledgement === "NEEDS_CLARIFICATION"
                              ? (item.acknowledgementNote ?? "")
                              : "",
                          );
                        }
                      }}
                    >
                      {t("markClarify")}
                    </Button>
                  </div>
                )}
              </div>

              {item.acknowledgement === "NEEDS_CLARIFICATION" &&
                item.acknowledgementNote &&
                !isClarifying && (
                  <p className="mt-2 rounded-lg border border-warning-200/80 bg-warning-50/70 px-3 py-1.5 text-xs text-warning-800 [overflow-wrap:anywhere] dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-200">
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
                  className="mt-2.5 flex flex-wrap items-center gap-2"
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
                    className="min-w-0 flex-1 basis-52 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-500 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-400"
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
                <div className="mt-2.5 rounded-lg border border-gray-200 bg-gray-50/70 p-3 text-xs dark:border-gray-800 dark:bg-gray-800/40">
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
