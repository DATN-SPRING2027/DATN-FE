"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Badge from "@/components/ui/badge/Badge";
import {
  AlertIcon,
  BookOpenIcon,
  CalenderIcon,
  CheckCircleIcon,
  TaskIcon,
} from "@/icons";
import type { HandoverCopilotWorkspaceDto } from "@/lib/queries/handovers/handover-copilot.types";
import {
  formatHandoverTaskPriority,
  formatHandoverTaskStatus,
  formatUtcDate,
  statusBadgeColor,
} from "../handover-ui.utils";

export default function HandoverCopilotOverviewCard({
  projectId,
  workspace,
  localeCode,
}: {
  projectId: string;
  workspace: HandoverCopilotWorkspaceDto;
  localeCode: string;
}) {
  const t = useTranslations("handoverCopilot");
  const { overview } = workspace;
  const { operational, publishedRevision, tasks, knownBlockers } = overview;
  const [showAllBlockers, setShowAllBlockers] = useState(false);

  const translateEnum = (namespace: string, code: string): string => {
    const key = `overview.${namespace}.${code}`;
    return t.has(key) ? t(key) : code;
  };

  const visibleBlockers = showAllBlockers
    ? knownBlockers
    : knownBlockers.slice(0, 3);
  const hiddenBlockerCount = Math.max(0, knownBlockers.length - 3);

  return (
    <section
      aria-label={t("overview.heading")}
      className="min-w-0 space-y-3.5"
    >
      {/* Unified 4-cell KPI Strip + Title Bar */}
      <div className="overflow-hidden rounded-xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2.5 dark:border-gray-800">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-gray-900 dark:text-white">
              {operational.handoverTitle}
            </h2>
            <Badge color={statusBadgeColor(operational.handoverStatus)} size="sm">
              {translateEnum("handoverStatuses", operational.handoverStatus)}
            </Badge>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <CalenderIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {formatUtcDate(operational.targetCompletionDate, localeCode)}
              </span>
            </span>
            {operational.overdue && (
              <Badge color="error" size="sm">
                {t("overview.overdueBadge")}
              </Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px bg-gray-200/80 lg:grid-cols-4 dark:bg-gray-800">
          <div className="bg-white px-4 py-2.5 dark:bg-gray-900">
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
              {t("overview.departingLabel")} → {t("overview.successorLabel")}
            </p>
            <p className="mt-0.5 truncate text-xs font-semibold text-gray-900 dark:text-white">
              {operational.departing.displayName ?? operational.departing.userId}
              {" → "}
              {operational.successor
                ? (operational.successor.displayName ??
                  operational.successor.userId)
                : t("overview.unassigned")}
            </p>
          </div>

          <div className="bg-white px-4 py-2.5 dark:bg-gray-900">
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
              {t("overview.acceptanceLabel")}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-gray-900 dark:text-white">
              <CheckCircleIcon
                className={`size-3.5 shrink-0 ${
                  operational.acceptance.accepted
                    ? "text-success-600 dark:text-success-400"
                    : "text-gray-400 dark:text-gray-500"
                }`}
                aria-hidden="true"
              />
              <span className="truncate tabular-nums">
                {operational.acceptance.accepted
                  ? t("overview.acceptedYes", {
                      number: String(
                        operational.acceptance.revisionNumber ??
                          publishedRevision?.revisionNumber ??
                          1,
                      ),
                    })
                  : translateEnum("lifecycleStages", operational.lifecycleStage)}
              </span>
            </p>
          </div>

          <div className="bg-white px-4 py-2.5 dark:bg-gray-900">
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
              {t("overview.transferLabel")}
            </p>
            <p className="mt-0.5 text-xs font-semibold tabular-nums text-gray-900 dark:text-white">
              {t("overview.transferSummary", {
                transferred: String(operational.taskTransfer.transferredCount),
                selected: String(operational.taskTransfer.selectedCount),
              })}
            </p>
          </div>

          <div className="bg-white px-4 py-2.5 dark:bg-gray-900">
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
              {t("overview.completionLabel")}
            </p>
            <p className="mt-0.5 text-xs font-semibold tabular-nums text-gray-900 dark:text-white">
              {operational.completion.canComplete
                ? t("overview.canCompleteYes")
                : t("overview.canCompleteNo", {
                    count: String(operational.completion.requiredPendingCount),
                  })}
            </p>
          </div>
        </div>
      </div>

      {/* Compact Known Blockers Strip (top 3 by default, expandable) */}
      {knownBlockers.length > 0 && (
        <div className="rounded-xl border border-warning-200/80 bg-warning-50/50 px-4 py-2.5 dark:border-warning-500/30 dark:bg-warning-500/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-warning-900 dark:text-warning-200">
              <AlertIcon
                className="size-3.5 shrink-0 text-warning-600 dark:text-warning-400"
                aria-hidden="true"
              />
              <span className="tabular-nums">
                {t("overview.blockersHeading", {
                  count: String(knownBlockers.length),
                })}
              </span>
            </div>
            {knownBlockers.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllBlockers((prev) => !prev)}
                className="cursor-pointer text-xs font-medium text-warning-800 underline-offset-2 hover:underline dark:text-warning-300"
              >
                {showAllBlockers ? "−" : `+${hiddenBlockerCount}`}
              </button>
            )}
          </div>
          <ul className="mt-1.5 space-y-1 text-xs text-warning-900/90 dark:text-warning-200/90">
            {visibleBlockers.map((blocker, idx) => {
              const translatedCode = translateEnum("blockerCodes", blocker.code);
              const showDetail =
                Boolean(blocker.label) &&
                blocker.label !== blocker.code &&
                blocker.label !== translatedCode;
              return (
                <li
                  key={`${blocker.source}-${blocker.entityId}-${idx}`}
                  className="flex items-baseline gap-2"
                >
                  <span
                    aria-hidden="true"
                    className="size-1 shrink-0 rounded-full bg-warning-500"
                  />
                  <span className="[overflow-wrap:anywhere]">
                    <span className="font-medium">{translatedCode}</span>
                    {showDetail && (
                      <span className="ms-1.5 text-warning-800/85 dark:text-warning-300/85">
                        {blocker.label}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Two-Column Split: Related Tasks & Published Revision Items (no noisy internal tags) */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-gray-200/90 bg-white px-4 py-3 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <TaskIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              {t("overview.tasksHeading", { count: String(tasks.length) })}
            </span>
          </h3>
          {tasks.length === 0 ? (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {t("overview.tasksEmpty")}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800">
              {tasks.slice(0, 6).map((task) => (
                <li
                  key={task.taskId}
                  className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/projects/${encodeURIComponent(projectId)}/work?taskId=${encodeURIComponent(task.taskId)}`}
                      className="block truncate text-xs font-semibold text-gray-900 hover:text-brand-700 dark:text-white dark:hover:text-brand-300"
                    >
                      <span className="me-1.5 font-mono text-[11px] font-medium tabular-nums text-gray-500 dark:text-gray-400">
                        {task.key}
                      </span>
                      <span>{task.title}</span>
                    </Link>
                    <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                      {formatHandoverTaskStatus(task.liveStatus, localeCode)}
                      {task.priority
                        ? ` · ${formatHandoverTaskPriority(task.priority, localeCode)}`
                        : ""}
                      {" · "}
                      {translateEnum("transferStates", task.transferState)}
                    </p>
                  </div>
                  <Badge
                    color={task.hasNote ? "success" : "warning"}
                    size="sm"
                  >
                    {task.hasNote
                      ? t("overview.taskHasNote")
                      : t("overview.taskMissingNote")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 rounded-xl border border-gray-200/90 bg-white px-4 py-3 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <BookOpenIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              {t("overview.keyDecisionsHeading", {
                count: String(publishedRevision?.keyDecisions.length ?? 0),
              })}
            </span>
          </h3>
          {!publishedRevision || publishedRevision.keyDecisions.length === 0 ? (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {t("overview.keyDecisionsEmpty")}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800">
              {publishedRevision.keyDecisions.slice(0, 6).map((item) => (
                <li
                  key={item.itemId}
                  className="space-y-0.5 py-2 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-gray-900 dark:text-white">
                      {item.title}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.isRequired && (
                        <Badge color="primary" size="sm">
                          {t("overview.itemRequired")}
                        </Badge>
                      )}
                      {item.contentReview === "GAP_REMAINS" && (
                        <Badge color="warning" size="sm">
                          {t("overview.itemGapRemains")}
                        </Badge>
                      )}
                      {item.sourceState === "CHANGED" && (
                        <Badge color="warning" size="sm">
                          {t("overview.itemSourceChanged")}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {item.requirement && (
                    <p className="line-clamp-2 text-[11px] text-gray-600 dark:text-gray-400">
                      {item.requirement}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
