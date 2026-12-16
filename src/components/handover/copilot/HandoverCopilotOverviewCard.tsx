"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  AlertIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CalenderIcon,
  CheckCircleIcon,
  HandShakeIcon,
  InfoIcon,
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
  onJumpToAccept,
  onJumpToTasks,
  onJumpToChecklist,
  onJumpToFollowUps,
}: {
  projectId: string;
  workspace: HandoverCopilotWorkspaceDto;
  localeCode: string;
  onJumpToAccept?: () => void;
  onJumpToTasks?: () => void;
  onJumpToChecklist?: () => void;
  onJumpToFollowUps?: () => void;
}) {
  const t = useTranslations("handoverCopilot");
  const { overview, capabilities, context } = workspace;
  const { operational, publishedRevision, tasks, knownBlockers } = overview;

  const translateEnum = (namespace: string, code: string): string => {
    const key = `overview.${namespace}.${code}`;
    return t.has(key) ? t(key) : code;
  };

  return (
    <section
      aria-label={t("overview.heading")}
      className="min-w-0 space-y-4 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      {/* Header + Provenance Distinction Badges */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
              {t("overview.heading")}
            </h2>
            <Badge color={statusBadgeColor(operational.handoverStatus)} size="sm">
              {translateEnum("handoverStatuses", operational.handoverStatus)}
            </Badge>
            <Badge color="info" size="sm">
              {t("badgeOperational")}
            </Badge>
            {publishedRevision && (
              <Badge color="light" size="sm">
                <span className="tabular-nums">
                  {t("overview.revisionLabel", {
                    number: String(publishedRevision.revisionNumber),
                  })}
                </span>
              </Badge>
            )}
            <Badge color="light" size="sm">
              <span className="tabular-nums">
                {t("overview.assignmentLabel", {
                  version: String(context.assignmentVersion),
                })}
              </span>
            </Badge>
          </div>
          <p className="text-sm font-medium text-gray-800 [overflow-wrap:anywhere] dark:text-gray-200">
            {operational.handoverTitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <CalenderIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t("overview.targetDateLabel")}:{" "}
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

      {/* Live Operational KPI Strip (OPERATIONAL_FACT — strictly separate from historical revision) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200/80 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/40">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {t("overview.departingLabel")} / {t("overview.successorLabel")}
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-gray-900 dark:text-white">
            {operational.departing.displayName ?? operational.departing.userId}
          </p>
          <p className="mt-0.5 truncate text-xs text-gray-600 dark:text-gray-300">
            →{" "}
            {operational.successor
              ? (operational.successor.displayName ??
                operational.successor.userId)
              : t("overview.unassigned")}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200/80 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/40">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {t("overview.acceptanceLabel")}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">
            <CheckCircleIcon
              className={`size-4 shrink-0 ${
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
                : t("overview.acceptedNo")}
            </span>
          </p>
          <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
            {translateEnum("lifecycleStages", operational.lifecycleStage)}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200/80 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/40">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {t("overview.transferLabel")}
          </p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
            {t("overview.transferSummary", {
              transferred: String(operational.taskTransfer.transferredCount),
              selected: String(operational.taskTransfer.selectedCount),
            })}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-gray-500 dark:text-gray-400">
            {t("overview.coordinatorLabel")}:{" "}
            {operational.coordinator.displayName ??
              operational.coordinator.userId}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200/80 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-gray-800/40">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {t("overview.completionLabel")}
          </p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
            {operational.completion.canComplete
              ? t("overview.canCompleteYes")
              : t("overview.canCompleteNo", {
                  count: String(operational.completion.requiredPendingCount),
                })}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-gray-500 dark:text-gray-400">
            {t("overview.blockersHeading", {
              count: String(knownBlockers.length),
            })}
          </p>
        </div>
      </div>

      {/* Authoritative Workflow Jump Strip (Never hides real controls behind AI) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200/70 bg-brand-50/40 px-3.5 py-2.5 dark:border-brand-500/25 dark:bg-brand-500/10">
        <div className="flex min-w-0 items-center gap-2 text-xs text-brand-900 dark:text-brand-200">
          <InfoIcon className="size-4 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          <span className="[overflow-wrap:anywhere]">
            {t("overview.authoritativeNotice")}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {capabilities.canAcceptHandover && onJumpToAccept && (
            <Button size="sm" variant="primary" onClick={onJumpToAccept}>
              <span>{t("overview.jumpAccept")}</span>
              <ArrowRightIcon className="size-3.5 rtl:rotate-180" aria-hidden="true" />
            </Button>
          )}
          {onJumpToChecklist && context.copilotRole === "SUCCESSOR" && (
            <Button size="sm" variant="outline" onClick={onJumpToChecklist}>
              {t("overview.jumpChecklist")}
            </Button>
          )}
          {onJumpToTasks && (
            <Button size="sm" variant="outline" onClick={onJumpToTasks}>
              {t("overview.jumpTasks")}
            </Button>
          )}
          {onJumpToFollowUps && (
            <Button size="sm" variant="outline" onClick={onJumpToFollowUps}>
              {t("overview.jumpFollowUps")}
            </Button>
          )}
        </div>
      </div>

      {/* Two-Column Split: Related Tasks (OPERATIONAL_FACT) & Key Revision Decisions (HISTORICAL REVISION) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Related Tasks */}
        <div className="min-w-0 space-y-2.5 rounded-xl border border-gray-200/80 p-3.5 dark:border-gray-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
              <TaskIcon className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
              <span className="tabular-nums">
                {t("overview.tasksHeading", { count: String(tasks.length) })}
              </span>
            </h3>
            <Badge color="info" size="sm">
              <span className="whitespace-nowrap">{t("badgeOperational")}</span>
            </Badge>
          </div>
          {tasks.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t("overview.tasksEmpty")}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {tasks.slice(0, 8).map((task) => (
                <li
                  key={task.taskId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/projects/${encodeURIComponent(projectId)}/work?taskId=${encodeURIComponent(task.taskId)}`}
                      className="block truncate text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"
                    >
                      <span className="me-1.5 font-mono tabular-nums">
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

        {/* Published Revision Items & Key Decisions */}
        <div className="min-w-0 space-y-2.5 rounded-xl border border-gray-200/80 p-3.5 dark:border-gray-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
              <BookOpenIcon className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
              <span className="tabular-nums">
                {t("overview.keyDecisionsHeading", {
                  count: String(publishedRevision?.keyDecisions.length ?? 0),
                })}
              </span>
            </h3>
            <Badge color="light" size="sm">
              <span className="whitespace-nowrap">
                {t("badgeHistoricalRevision")}
              </span>
            </Badge>
          </div>
          {!publishedRevision || publishedRevision.keyDecisions.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t("overview.keyDecisionsEmpty")}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {publishedRevision.keyDecisions.slice(0, 8).map((item) => (
                <li
                  key={item.itemId}
                  className="space-y-1 py-2 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-gray-900 dark:text-white">
                      {item.title}
                    </span>
                    <div className="flex shrink-0 flex-wrap items-center gap-1">
                      <Badge
                        color={item.isRequired ? "primary" : "light"}
                        size="sm"
                      >
                        {item.isRequired
                          ? t("overview.itemRequired")
                          : t("overview.itemOptional")}
                      </Badge>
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

      {/* Known Blockers */}
      {knownBlockers.length > 0 && (
        <div className="rounded-xl border border-warning-200/80 bg-warning-50/50 p-3.5 dark:border-warning-500/30 dark:bg-warning-500/10">
          <div className="flex items-center gap-2 text-xs font-semibold text-warning-900 dark:text-warning-200">
            <AlertIcon className="size-4 shrink-0 text-warning-600 dark:text-warning-400" aria-hidden="true" />
            <span className="tabular-nums">
              {t("overview.blockersHeading", {
                count: String(knownBlockers.length),
              })}
            </span>
          </div>
          <ul className="mt-2 space-y-1 text-xs text-warning-900/90 dark:text-warning-200/90">
            {knownBlockers.slice(0, 6).map((blocker, idx) => {
              const translatedCode = translateEnum("blockerCodes", blocker.code);
              const showDetail =
                Boolean(blocker.label) &&
                blocker.label !== blocker.code &&
                blocker.label !== translatedCode;
              return (
                <li
                  key={`${blocker.source}-${blocker.entityId}-${idx}`}
                  className="flex items-start gap-2"
                >
                  <HandShakeIcon className="mt-0.5 size-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="[overflow-wrap:anywhere]">
                    <span className="font-semibold">{translatedCode}</span>
                    {showDetail && (
                      <span className="ms-1.5">{blocker.label}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
