"use client";

import { useTranslations } from "next-intl";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { CheckCircleIcon, LockIcon } from "@/icons";
import type { Datn413GapRecordDto } from "@/lib/queries/knowledge-gap/knowledge-gap.types";
import {
  formatShortTimestamp,
  lifecycleBadgeColor,
  severityBadgeColor,
} from "./knowledge-gap-ui.utils";

interface KnowledgeGapRecordsPanelProps {
  readonly records: readonly Datn413GapRecordDto[];
  readonly busyRecordId: string | null;
  readonly onStartProgress: (record: Datn413GapRecordDto) => void;
  readonly onOpenResolve: (record: Datn413GapRecordDto) => void;
}

export default function KnowledgeGapRecordsPanel({
  records,
  busyRecordId,
  onStartProgress,
  onOpenResolve,
}: KnowledgeGapRecordsPanelProps) {
  const t = useTranslations("knowledgeGap");

  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-10 text-center dark:border-gray-700 dark:bg-white/[0.02]">
        <CheckCircleIcon
          aria-hidden="true"
          className="mx-auto size-8 text-gray-400 dark:text-gray-500"
        />
        <h3 className="mt-3 text-sm font-semibold text-gray-900 dark:text-white">
          {t("records.emptyTitle")}
        </h3>
        <p className="mx-auto mt-1 max-w-lg text-sm text-gray-600 dark:text-gray-400">
          {t("records.emptyDescription")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {records.map((record) => {
        const isBusy = busyRecordId === record.id;
        return (
          <article
            key={record.id}
            className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    size="sm"
                    color={lifecycleBadgeColor(record.status)}
                    variant="light"
                  >
                    {t(`lifecycle.${record.status}`)}
                  </Badge>
                  <Badge
                    size="sm"
                    color={severityBadgeColor(record.severity)}
                    variant="light"
                  >
                    {t(`severity.${record.severity}`)}
                  </Badge>
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-theme-xs text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                    {t(`records.reasons.${record.reason}`)}
                  </span>
                </div>
                <h3 className="break-words text-sm font-semibold text-gray-900 dark:text-white">
                  {record.title}
                </h3>
                <p className="break-words text-sm text-gray-700 dark:text-gray-300">
                  {record.description}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {record.status === "OPEN" && record.permissions.canUpdateProgress && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={isBusy}
                    onClick={() => onStartProgress(record)}
                    className="py-1.5 text-theme-xs"
                  >
                    {t("records.startProgress")}
                  </Button>
                )}
                {record.status !== "RESOLVED" && record.permissions.canResolve && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => onOpenResolve(record)}
                    className="py-1.5 text-theme-xs"
                  >
                    {t("records.resolve")}
                  </Button>
                )}
              </div>
            </div>

            {record.references.length > 0 && (
              <div className="mt-3 border-t border-gray-100 pt-2.5 dark:border-gray-800">
                <div className="mb-1 text-theme-xs font-medium text-gray-500 dark:text-gray-400">
                  {t("records.referencesHeading")}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {record.references.map((ref, idx) => (
                    <span
                      key={`${ref.kind}-${ref.id}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-theme-xs text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                    >
                      {ref.availability === "UNAVAILABLE" ? (
                        <>
                          <LockIcon aria-hidden="true" className="size-3" />
                          <span>{t("records.referenceUnavailable")}</span>
                        </>
                      ) : (
                        <span>
                          {ref.displayLabel ||
                            `${ref.kind} #${ref.id.slice(-6)}`}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {record.status === "RESOLVED" && record.resolutionNote && (
              <div className="mt-3 rounded-lg border border-success-200 bg-success-50/60 px-3 py-2 text-theme-xs text-success-900 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-200">
                <div className="font-semibold">
                  {t("records.resolutionNoteLabel")} ·{" "}
                  <span className="tabular-nums">
                    {t("records.resolvedBy", {
                      time: formatShortTimestamp(record.resolvedAt),
                    })}
                  </span>
                </div>
                <p className="mt-0.5">{record.resolutionNote}</p>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
