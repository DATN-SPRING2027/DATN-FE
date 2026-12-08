"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  buildHandoverHref,
  buildTaskHref,
} from "@/lib/navigation/context-links";
import type {
  HandoverSummaryDto,
  PostAcceptanceNextAction,
  PostAcceptanceWorkspaceDto,
  PostAcceptanceWorkspaceTaskItemDto,
} from "@/lib/queries/handovers/handover.types";
import RoleLabel from "@/components/common/RoleLabel";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  AlertIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BanCircleIcon,
  BookOpenIcon,
  ChatIcon,
  CheckCircleIcon,
  CheckLineIcon,
  DocsIcon,
  HandShakeIcon,
  InfoIcon,
  LockIcon,
  TaskIcon,
  TimeIcon,
} from "@/icons";
import type { HandoverParticipantSection } from "./handover-section-nav";
import {
  formatHandoverTaskStatus,
  formatUtcDate,
  formatUtcDateTime,
} from "./handover-ui.utils";

export interface SuccessorPostAcceptanceWorkspaceProps {
  projectId: string;
  handover: HandoverSummaryDto;
  workspace?: PostAcceptanceWorkspaceDto;
  packageAccepted: boolean;
  localeCode: string;
  onJumpSection: (section: HandoverParticipantSection) => void;
  onAccept?: () => void;
  canQuickAccept?: boolean;
  busy?: boolean;
}

function lifecycleBadgeColor(
  stage: PostAcceptanceWorkspaceDto["lifecycleStage"],
): "primary" | "success" | "warning" | "error" | "light" {
  switch (stage) {
    case "COMPLETED":
    case "READY_TO_COMPLETE":
      return "success";
    case "TRANSFER_ATTENTION_REQUIRED":
      return "error";
    case "ACCEPTED_PENDING_TRANSFER":
    case "IN_PROGRESS_FOLLOW_UPS":
      return "primary";
    case "AWAITING_ACCEPTANCE":
      return "warning";
    case "CANCELLED":
    default:
      return "light";
  }
}

function taskTransferStateColor(
  item: PostAcceptanceWorkspaceTaskItemDto,
): "success" | "primary" | "warning" | "error" | "light" {
  if (
    item.transferState === "CONFLICT" ||
    item.transferState === "DRIFTED" ||
    Boolean(item.safeConflictCode)
  ) {
    return "error";
  }
  if (item.transferState === "UNKNOWN") {
    return "warning";
  }
  if (item.ownedBySuccessor) {
    return "success";
  }
  if (item.transferState === "PENDING") {
    return "primary";
  }
  return "light";
}

export default function SuccessorPostAcceptanceWorkspace({
  projectId,
  handover,
  workspace,
  packageAccepted,
  localeCode,
  onJumpSection,
  onAccept,
  canQuickAccept = false,
  busy = false,
}: SuccessorPostAcceptanceWorkspaceProps) {
  const t = useTranslations("handover.postAcceptance");

  // Graceful partial/unavailable state for historical packages lacking Wave 2 projection
  if (!workspace) {
    if (!packageAccepted) return null;
    return (
      <section
        aria-label={t("sectionAria")}
        data-testid="successor-post-acceptance-unavailable"
        className="min-w-0 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
            >
              <InfoIcon className="size-4.5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                {t("unavailableTitle")}
              </h2>
              <p className="text-xs leading-5 text-gray-600 dark:text-gray-400">
                {t("unavailableBody")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onJumpSection("tasks")}
            >
              {t("jumpTasksCta")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onJumpSection("sources")}
            >
              {t("jumpSourcesCta")}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const {
    acceptance,
    lifecycleStage,
    taskSummary,
    taskItems,
    sourceHealth,
    followUpSummary,
    blockers,
    nextActions,
  } = workspace;

  const isAccepted = acceptance.accepted;
  const hasTransferConflictOrUnknown =
    taskSummary.conflictCount > 0 || taskSummary.unknownCount > 0;
  const tasksTransferredDone =
    isAccepted &&
    !hasTransferConflictOrUnknown &&
    (taskSummary.selectedCount === 0 || taskSummary.pendingCount === 0);
  const followUpsDone =
    isAccepted && followUpSummary.openCount === 0 && tasksTransferredDone;
  const handoverCompleted = lifecycleStage === "COMPLETED";

  const lifecycleStages = [
    {
      key: "accepted",
      label: t("stageAccepted"),
      done: isAccepted,
      alert: false,
      active: !isAccepted && lifecycleStage !== "CANCELLED",
    },
    {
      key: "transferred",
      label: t("stageTasksTransferred"),
      done: tasksTransferredDone,
      alert: hasTransferConflictOrUnknown,
      active:
        isAccepted &&
        !tasksTransferredDone &&
        lifecycleStage !== "CANCELLED",
    },
    {
      key: "followups",
      label: t("stageFollowUps"),
      done: handoverCompleted || followUpsDone,
      alert: false,
      active:
        isAccepted &&
        tasksTransferredDone &&
        !handoverCompleted &&
        followUpSummary.openCount > 0,
    },
    {
      key: "completed",
      label: t("stageCompleted"),
      done: handoverCompleted,
      alert: false,
      active: lifecycleStage === "READY_TO_COMPLETE",
    },
  ];

  const overviewReturnUrl = buildHandoverHref({
    projectId,
    handoverId: handover.id,
  });

  const handleNextAction = (action: PostAcceptanceNextAction) => {
    switch (action) {
      case "ACCEPT_PACKAGE":
        if (canQuickAccept && onAccept) {
          onAccept();
        }
        break;
      case "REVIEW_CHECKLIST":
        onJumpSection("notes");
        break;
      case "REVIEW_TRANSFERRED_TASKS":
      case "RECONCILE_CONFLICT":
      case "REQUEST_LEADER_TRANSFER":
        onJumpSection("tasks");
        break;
      case "RESOLVE_FOLLOW_UPS":
      case "ASK_CLARIFICATION":
        onJumpSection("qa");
        break;
      case "COMPLETE_HANDOVER":
        break;
    }
  };

  return (
    <section
      aria-label={t("sectionAria")}
      data-testid="successor-post-acceptance-workspace"
      className="min-w-0 space-y-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
    >
      {/* SECTION A: Acceptance Receipt & Explicit Lifecycle Stepper */}
      <div className="space-y-3 border-b border-gray-100 pb-4 dark:border-gray-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("workspaceTitle")}
              </h2>
              <Badge color={lifecycleBadgeColor(lifecycleStage)} size="sm">
                {t(`lifecycleStage.${lifecycleStage}`)}
              </Badge>
            </div>
            <p
              data-testid="post-acceptance-receipt-meta"
              className="text-xs text-gray-600 tabular-nums dark:text-gray-400"
            >
              {isAccepted
                ? t("acceptanceReceiptLine", {
                    revision: String(acceptance.revisionNumber),
                    epoch: String(acceptance.assignmentVersion),
                    acceptedAt: formatUtcDateTime(
                      acceptance.acceptedAt,
                      localeCode,
                    ),
                  })
                : t("acceptancePendingLine", {
                    revision: String(acceptance.revisionNumber),
                    epoch: String(acceptance.assignmentVersion),
                  })}
            </p>
          </div>

          <Badge color={isAccepted ? "success" : "warning"} size="sm">
            {isAccepted ? t("acceptedBadge") : t("awaitingAcceptanceBadge")}
          </Badge>
        </div>

        {/* Explicit Separation Stepper: Accepted != Tasks Transferred != Completed */}
        <ol
          aria-label={t("lifecycleStepperAria")}
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          {lifecycleStages.map((stage, index) => (
            <li
              key={stage.key}
              aria-current={stage.active ? "step" : undefined}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                stage.alert
                  ? "border-error-200 bg-error-50/70 text-error-800 dark:border-error-500/35 dark:bg-error-500/10 dark:text-error-200"
                  : stage.done
                    ? "border-success-200/80 bg-success-50/60 text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-200"
                    : stage.active
                      ? "border-brand-300 bg-brand-50/60 text-brand-800 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-200"
                      : "border-gray-200/80 bg-gray-50/60 text-gray-500 dark:border-gray-800 dark:bg-gray-800/30 dark:text-gray-400"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                  stage.alert
                    ? "bg-error-600 text-white"
                    : stage.done
                      ? "bg-success-600 text-white"
                      : stage.active
                        ? "bg-brand-600 text-white"
                        : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                }`}
              >
                {stage.alert ? (
                  <AlertIcon className="size-3" />
                ) : stage.done ? (
                  <CheckLineIcon className="size-3" />
                ) : (
                  index + 1
                )}
              </span>
              <span className="min-w-0 truncate font-medium">
                {stage.label}
              </span>
            </li>
          ))}
        </ol>

        {isAccepted && !handoverCompleted && (
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {t("separationInvariantNote")}
          </p>
        )}

        {/* Safe Allowlisted Completion Blockers */}
        {blockers.length > 0 && lifecycleStage !== "COMPLETED" && (
          <div
            data-testid="post-acceptance-blockers"
            className="flex flex-wrap items-center gap-1.5 pt-1"
          >
            <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-400">
              {t("blockersLabel")}
            </span>
            {blockers.map((code) => (
              <Badge
                key={code}
                color={
                  code.includes("CONFLICT") ||
                  code.includes("DRIFTED") ||
                  code.includes("NOT_FOUND")
                    ? "error"
                    : "warning"
                }
                size="sm"
              >
                {t.has(`blocker.${code}`)
                  ? t(`blocker.${code}`)
                  : t("blocker.GENERIC")}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* SECTION B: Task Transfer & Live Ownership */}
      <div className="space-y-3 border-b border-gray-100 pb-4 dark:border-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TaskIcon
              className="size-4 text-brand-600 dark:text-brand-400"
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              {t("tasksSectionTitle")}
            </h3>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
              {taskSummary.selectedCount}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onJumpSection("tasks")}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300"
          >
            <span>{t("jumpTasksCta")}</span>
            <ArrowRightIcon
              className="size-3.5 rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Task Ownership Count Strip */}
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-2.5 py-2 dark:border-gray-800 dark:bg-gray-800/40">
            <dt className="text-[11px] text-gray-500 dark:text-gray-400">
              {t("taskStatTransferred")}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-success-700 dark:text-success-300">
              {taskSummary.transferredCount}
            </dd>
          </div>
          <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-2.5 py-2 dark:border-gray-800 dark:bg-gray-800/40">
            <dt className="text-[11px] text-gray-500 dark:text-gray-400">
              {t("taskStatAlreadyAssigned")}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
              {taskSummary.alreadyAssignedCount}
            </dd>
          </div>
          <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-2.5 py-2 dark:border-gray-800 dark:bg-gray-800/40">
            <dt className="text-[11px] text-gray-500 dark:text-gray-400">
              {t("taskStatPending")}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-brand-700 dark:text-brand-300">
              {taskSummary.pendingCount}
            </dd>
          </div>
          <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-2.5 py-2 dark:border-gray-800 dark:bg-gray-800/40">
            <dt className="text-[11px] text-gray-500 dark:text-gray-400">
              {t("taskStatConflict")}
            </dt>
            <dd
              className={`mt-0.5 text-sm font-semibold tabular-nums ${
                taskSummary.conflictCount > 0
                  ? "text-error-700 dark:text-error-300"
                  : "text-gray-900 dark:text-white"
              }`}
            >
              {taskSummary.conflictCount}
            </dd>
          </div>
          <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-2.5 py-2 dark:border-gray-800 dark:bg-gray-800/40">
            <dt className="text-[11px] text-gray-500 dark:text-gray-400">
              {t("taskStatUnknown")}
            </dt>
            <dd
              className={`mt-0.5 text-sm font-semibold tabular-nums ${
                taskSummary.unknownCount > 0
                  ? "text-warning-700 dark:text-warning-300"
                  : "text-gray-900 dark:text-white"
              }`}
            >
              {taskSummary.unknownCount}
            </dd>
          </div>
          <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-2.5 py-2 dark:border-gray-800 dark:bg-gray-800/40">
            <dt className="text-[11px] text-gray-500 dark:text-gray-400">
              {t("taskStatLiveTerminal")}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
              {taskSummary.liveTerminalCount}
            </dd>
          </div>
        </dl>

        {/* Per-Task Authoritative Live Ownership List (ul/li — never duplicates table role on Overview) */}
        {taskItems.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 px-3.5 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {t("noSelectedTasks")}
          </p>
        ) : (
          <ul
            data-testid="post-acceptance-task-list"
            className="divide-y divide-gray-100 rounded-xl border border-gray-200/80 bg-gray-50/40 dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-800/20"
          >
            {taskItems.map((item) => {
              const isConflict =
                item.transferState === "CONFLICT" ||
                item.transferState === "DRIFTED" ||
                Boolean(item.safeConflictCode);
              const isRedactedThirdParty =
                item.liveAssigneeScope === "THIRD_PARTY" ||
                item.liveAssigneeScope === "UNAVAILABLE";
              const canOpenLiveTask =
                Boolean(item.title.trim()) &&
                !isRedactedThirdParty &&
                item.safeConflictCode !== "TASK_NOT_FOUND";
              const liveTaskHref = canOpenLiveTask
                ? buildTaskHref({
                    projectId,
                    taskKey: item.key,
                    taskId: item.taskId,
                    returnUrl: overviewReturnUrl,
                  })
                : null;

              return (
                <li
                  key={item.taskId}
                  data-testid={`post-acceptance-task-${item.taskId}`}
                  className="space-y-1.5 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      {isRedactedThirdParty ? (
                        <LockIcon
                          className="size-3.5 shrink-0 text-error-600 dark:text-error-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <TaskIcon
                          className="size-3.5 shrink-0 text-brand-600 dark:text-brand-400"
                          aria-hidden="true"
                        />
                      )}
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-gray-700 dark:text-gray-300">
                        {isRedactedThirdParty ? `#${item.key}` : item.key}
                      </span>
                      {liveTaskHref ? (
                        <Link
                          href={liveTaskHref}
                          className="inline-flex min-w-0 items-center gap-1 font-medium text-gray-900 hover:text-brand-700 hover:underline dark:text-white dark:hover:text-brand-300"
                        >
                          <span className="truncate">{item.title}</span>
                          <ArrowUpRightIcon
                            className="size-3 shrink-0"
                            aria-hidden="true"
                          />
                        </Link>
                      ) : (
                        <span className="min-w-0 truncate font-medium text-gray-700 dark:text-gray-300">
                          {item.title.trim() ||
                            t(`redactedTaskTitle.${item.liveAssigneeScope}`)}
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {item.liveStatus && (
                        <Badge color="light" size="sm">
                          {formatHandoverTaskStatus(
                            item.liveStatus,
                            localeCode,
                          )}
                        </Badge>
                      )}
                      <Badge color="light" size="sm">
                        {t(`assigneeScope.${item.liveAssigneeScope}`)}
                      </Badge>
                      {/* Invariant: NEVER claim "Transferred to you" unless ownedBySuccessor === true */}
                      {item.ownedBySuccessor ? (
                        <Badge color="success" size="sm">
                          {t("ownedByYouBadge")}
                        </Badge>
                      ) : (
                        <Badge color={taskTransferStateColor(item)} size="sm">
                          {t(`transferState.${item.transferState}`)}
                        </Badge>
                      )}
                      {item.noteCount > 0 && (
                        <span className="font-mono text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                          {t("taskNotesCount", {
                            count: String(item.noteCount),
                          })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* A10 Conflict / Drift Safe Callout (Zero unauthorized third-party leak, Zero D-only buttons) */}
                  {isConflict && (
                    <div
                      role="alert"
                      data-testid={`post-acceptance-conflict-${item.taskId}`}
                      className="flex items-start gap-2 rounded-lg border border-error-200/90 bg-error-50/75 px-3 py-2 text-[11px] text-error-800 dark:border-error-500/35 dark:bg-error-500/10 dark:text-error-200"
                    >
                      <AlertIcon
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {item.safeConflictCode &&
                        t.has(`conflictCode.${item.safeConflictCode}`)
                          ? t(`conflictCode.${item.safeConflictCode}`)
                          : t("conflictCode.GENERIC")}
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* SECTION C & D: Knowledge Sources Health + Open Follow-ups */}
      <div className="grid grid-cols-1 gap-4 border-b border-gray-100 pb-4 lg:grid-cols-2 dark:border-gray-800">
        {/* Section C: Knowledge Sources Health */}
        <div
          data-testid="post-acceptance-source-health"
          className="space-y-2.5 rounded-xl border border-gray-200/80 bg-gray-50/50 p-3.5 dark:border-gray-800 dark:bg-gray-800/30"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <DocsIcon
                className="size-4 text-gray-600 dark:text-gray-300"
                aria-hidden="true"
              />
              <h3 className="text-xs font-semibold text-gray-900 dark:text-white">
                {t("sourcesHealthTitle")}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onJumpSection("sources")}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300"
            >
              <span>{t("jumpSourcesCta")}</span>
              <ArrowRightIcon
                className="size-3 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
          </div>

          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-gray-200/80 dark:bg-gray-900 dark:ring-gray-800">
              <dt className="text-[11px] text-gray-500 dark:text-gray-400">
                {t("sourceStatCurrent")}
              </dt>
              <dd className="font-semibold tabular-nums text-gray-900 dark:text-white">
                {sourceHealth.readableCurrentCount}/
                {sourceHealth.totalPinnedCount}
              </dd>
            </div>
            <div className="rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-gray-200/80 dark:bg-gray-900 dark:ring-gray-800">
              <dt className="text-[11px] text-gray-500 dark:text-gray-400">
                {t("sourceStatDrifted")}
              </dt>
              <dd
                className={`font-semibold tabular-nums ${
                  sourceHealth.driftedCount > 0
                    ? "text-warning-700 dark:text-warning-300"
                    : "text-gray-900 dark:text-white"
                }`}
              >
                {sourceHealth.driftedCount}
              </dd>
            </div>
            <div className="rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-gray-200/80 dark:bg-gray-900 dark:ring-gray-800">
              <dt className="text-[11px] text-gray-500 dark:text-gray-400">
                {t("sourceStatIndexed")}
              </dt>
              <dd className="font-semibold tabular-nums text-success-700 dark:text-success-300">
                {sourceHealth.indexedCount}
              </dd>
            </div>
            <div className="rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-gray-200/80 dark:bg-gray-900 dark:ring-gray-800">
              <dt className="text-[11px] text-gray-500 dark:text-gray-400">
                {t("sourceStatPendingIndex")}
              </dt>
              <dd className="font-semibold tabular-nums text-brand-700 dark:text-brand-300">
                {sourceHealth.pendingIndexCount}
              </dd>
            </div>
          </dl>

          {/* Strictly opaque count-only revoked source notice (ZERO title/content leak) */}
          {sourceHealth.revokedCount > 0 && (
            <div
              role="status"
              data-testid="post-acceptance-revoked-notice"
              className="flex items-start gap-2 rounded-lg border border-error-200/90 bg-error-50/75 px-3 py-2 text-[11px] text-error-800 tabular-nums dark:border-error-500/35 dark:bg-error-500/10 dark:text-error-200"
            >
              <BanCircleIcon
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                {t("revokedSourcesOpaqueNotice", {
                  count: String(sourceHealth.revokedCount),
                })}
              </span>
            </div>
          )}
        </div>

        {/* Section D: Open Follow-ups */}
        <div
          data-testid="post-acceptance-followups"
          className="space-y-2.5 rounded-xl border border-gray-200/80 bg-gray-50/50 p-3.5 dark:border-gray-800 dark:bg-gray-800/30"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HandShakeIcon
                className="size-4 text-gray-600 dark:text-gray-300"
                aria-hidden="true"
              />
              <h3 className="text-xs font-semibold text-gray-900 dark:text-white">
                {t("followUpsTitle")}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onJumpSection("qa")}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300"
            >
              <span>{t("jumpFollowUpsCta")}</span>
              <ArrowRightIcon
                className="size-3 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
            <Badge
              color={followUpSummary.openCount > 0 ? "warning" : "success"}
              size="sm"
            >
              {t("followUpStatOpen", {
                count: String(followUpSummary.openCount),
              })}
            </Badge>
            <Badge
              color={followUpSummary.myOpenCount > 0 ? "primary" : "light"}
              size="sm"
            >
              {t("followUpStatMine", {
                count: String(followUpSummary.myOpenCount),
              })}
            </Badge>
            <Badge color="light" size="sm">
              {t("followUpStatResolved", {
                count: String(followUpSummary.resolvedCount),
              })}
            </Badge>
          </div>

          {followUpSummary.items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-gray-200 bg-white/70 px-3 py-2 text-[11px] text-gray-500 dark:border-gray-700 dark:bg-gray-900/50 dark:text-gray-400">
              {t("followUpsEmpty")}
            </p>
          ) : (
            <ul className="max-h-36 space-y-1.5 overflow-y-auto pe-1">
              {followUpSummary.items.map((fu) => (
                <li
                  key={fu.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-xs ring-1 ring-gray-200/80 dark:bg-gray-900 dark:ring-gray-800"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-gray-900 dark:text-white">
                      {fu.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 tabular-nums dark:text-gray-400">
                      <span>
                        {fu.ownerRole === "LEADER" ? (
                          <RoleLabel roleCode="TEAM_LEADER" />
                        ) : (
                          t(`ownerRole.${fu.ownerRole}`)
                        )}
                      </span>
                      {fu.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t("followUpDueDate", {
                              date: formatUtcDate(fu.dueDate, localeCode),
                            })}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {fu.assignedToMe && (
                      <Badge color="primary" size="sm">
                        {t("assignedToMeBadge")}
                      </Badge>
                    )}
                    <Badge
                      color={fu.status === "OPEN" ? "warning" : "success"}
                      size="sm"
                    >
                      {t(`followUpStatus.${fu.status}`)}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* SECTION E: Deterministic Recommended Next Actions (Zero LLM) */}
      {nextActions.length > 0 && (
        <div
          data-testid="post-acceptance-next-actions"
          className="space-y-2"
        >
          <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300">
            {t("nextActionsHeading")}
          </h3>
          <div className="flex flex-wrap gap-2">
            {nextActions.map((action) => {
              const isActionableButton =
                action === "REVIEW_CHECKLIST" ||
                action === "REVIEW_TRANSFERRED_TASKS" ||
                action === "RESOLVE_FOLLOW_UPS" ||
                action === "ASK_CLARIFICATION" ||
                action === "REQUEST_LEADER_TRANSFER" ||
                action === "RECONCILE_CONFLICT" ||
                (action === "ACCEPT_PACKAGE" &&
                  canQuickAccept &&
                  Boolean(onAccept));

              const icon =
                action === "ACCEPT_PACKAGE" ? (
                  <CheckCircleIcon className="size-3.5" aria-hidden="true" />
                ) : action === "REVIEW_CHECKLIST" ? (
                  <BookOpenIcon className="size-3.5" aria-hidden="true" />
                ) : action === "RECONCILE_CONFLICT" ? (
                  <AlertIcon className="size-3.5" aria-hidden="true" />
                ) : action === "ASK_CLARIFICATION" ? (
                  <ChatIcon className="size-3.5" aria-hidden="true" />
                ) : action === "REQUEST_LEADER_TRANSFER" ? (
                  <TimeIcon className="size-3.5" aria-hidden="true" />
                ) : (
                  <ArrowRightIcon
                    className="size-3.5 rtl:rotate-180"
                    aria-hidden="true"
                  />
                );

              const toneClass =
                action === "RECONCILE_CONFLICT"
                  ? "border-error-200 bg-error-50/70 text-error-800 hover:bg-error-100/70 dark:border-error-500/35 dark:bg-error-500/10 dark:text-error-200"
                  : action === "ACCEPT_PACKAGE"
                    ? "border-brand-300 bg-brand-50 text-brand-800 hover:bg-brand-100/80 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200"
                    : "border-gray-200 bg-gray-50/80 text-gray-800 hover:border-brand-300 hover:bg-brand-50/60 hover:text-brand-800 dark:border-gray-700 dark:bg-gray-800/70 dark:text-gray-200 dark:hover:border-brand-500/40";

              if (!isActionableButton) {
                return (
                  <span
                    key={action}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${toneClass}`}
                  >
                    {icon}
                    <span>{t(`nextAction.${action}`)}</span>
                  </span>
                );
              }

              return (
                <button
                  key={action}
                  type="button"
                  disabled={action === "ACCEPT_PACKAGE" && busy}
                  onClick={() => handleNextAction(action)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-60 ${toneClass}`}
                >
                  {icon}
                  <span>{t(`nextAction.${action}`)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
