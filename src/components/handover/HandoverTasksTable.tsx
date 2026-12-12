"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  buildHandoverHref,
  buildTaskHref,
} from "@/lib/navigation/context-links";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type {
  HandoverParticipantView,
  HandoverSummaryDto,
  PostAcceptanceWorkspaceTaskItemDto,
} from "@/lib/queries/handovers/handover.types";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  WorkIssueTypeBadge,
  WorkPriorityLabel,
  WorkStatusBadge,
} from "@/components/work/WorkStatusBadge";
import { PersonLabel } from "@/components/work/WorkPersonAvatar";
import type { WorkPriority, WorkStatus } from "@/components/work/work-types";
import {
  AlertIcon,
  ArrowUpRightIcon,
  ChatIcon,
  CheckCircleIcon,
  ChevronUpIcon,
  PencilIcon,
  SearchIcon,
} from "@/icons";
import { formatUtcDate, resolveMemberName } from "./handover-ui.utils";

type ParticipantTask = HandoverParticipantView["tasks"][number];

function resolveTaskTransferState(
  task: ParticipantTask,
  live?: PostAcceptanceWorkspaceTaskItemDto,
): PostAcceptanceWorkspaceTaskItemDto["transferState"] {
  if (live) return live.transferState;
  if (task.disposition === "DEPARTING") return "PENDING";
  return task.disposition === "TRANSFERRED" ? "COMMITTED" : "ALREADY_ASSIGNED";
}

const WORK_STATUS_SET = new Set<string>([
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "BLOCKED",
  "DONE",
]);

function toWorkStatus(raw: string): WorkStatus | null {
  const upper = raw.trim().toUpperCase();
  return WORK_STATUS_SET.has(upper) ? (upper as WorkStatus) : null;
}

function toInitials(name: string): string {
  const clean = name.trim();
  if (!clean || clean === "—") return "?";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export default function HandoverTasksTable({
  projectId,
  handover,
  isSuccessor,
  tasks,
  postAcceptanceTasks,
  membersById,
  localeCode,
  showTaskAiActions,
  onOpenNote,
  onAskTaskPrompt,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  isSuccessor: boolean;
  tasks: readonly ParticipantTask[];
  postAcceptanceTasks?: readonly PostAcceptanceWorkspaceTaskItemDto[];
  membersById: ReadonlyMap<string, ProjectMembership>;
  localeCode: string;
  showTaskAiActions: boolean;
  onOpenNote: (task: ParticipantTask) => void;
  onAskTaskPrompt?: (prompt: string) => void;
}) {
  const t = useTranslations("handover.participant");
  const tPost = useTranslations("handover.postAcceptance");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [secondaryFilter, setSecondaryFilter] = useState<string>("ALL");
  const tasksReturnUrl = buildHandoverHref({
    projectId,
    handoverId: handover.id,
    section: "tasks",
  });
  const liveTaskMap = useMemo(
    () =>
      new Map(
        (postAcceptanceTasks ?? []).map((item) => [item.taskId, item]),
      ),
    [postAcceptanceTasks],
  );

  const departingName = resolveMemberName(
    handover.departingUserId,
    membersById,
    "—",
  );
  const successorName = resolveMemberName(
    handover.successorUserId,
    membersById,
    t("unassignedSuccessor"),
  );

  const departingPerson = useMemo(
    () => ({
      id: handover.departingUserId,
      name: departingName,
      initials: toInitials(departingName),
    }),
    [handover.departingUserId, departingName],
  );

  const successorPerson = useMemo(
    () => ({
      id: handover.successorUserId ?? "unassigned",
      name: handover.successorUserId ? successorName : "Unassigned",
      initials: handover.successorUserId ? toInitials(successorName) : "UN",
    }),
    [handover.successorUserId, successorName],
  );

  const availableStatuses = useMemo(() => {
    const set = new Set<string>();
    for (const item of tasks) {
      set.add(item.status);
    }
    return Array.from(set);
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return tasks.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;

      const state = resolveTaskTransferState(item, liveTaskMap.get(item.id));
      if (secondaryFilter === "PENDING_TRANSFER" && state !== "PENDING") {
        return false;
      }
      if (
        secondaryFilter === "TRANSFERRED" &&
        state !== "COMMITTED" &&
        state !== "ALREADY_ASSIGNED"
      ) {
        return false;
      }
      if (secondaryFilter === "HAS_NOTE" && item.hasNote !== true) return false;
      if (secondaryFilter === "MISSING_NOTE" && item.hasNote !== false) {
        return false;
      }

      if (!normalized) return true;
      return (
        item.key.toLowerCase().includes(normalized) ||
        item.title.toLowerCase().includes(normalized)
      );
    });
  }, [tasks, statusFilter, secondaryFilter, query, liveTaskMap]);

  const isFiltered =
    query.trim().length > 0 ||
    statusFilter !== "ALL" ||
    secondaryFilter !== "ALL";

  return (
    <section
      aria-label={t(isSuccessor ? "tasksPageTitleB" : "tasksPageTitleA")}
      className="min-w-0 overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
    >
      {/* Work-Style Compact Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-gray-200/80 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-gray-900">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          <h2 className="sr-only">
            {t(isSuccessor ? "tasksPageTitleB" : "tasksPageTitleA")}
          </h2>

          {/* Search Box matching Work List Toolbar */}
          <div className="relative w-full sm:w-72">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 start-3 size-3.5 -translate-y-1/2 text-gray-400 dark:text-gray-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={t("tasksSearchAria")}
              placeholder={t("tasksSearchPlaceholder")}
              className="h-9 w-full rounded-lg border border-gray-200 bg-gray-50/60 ps-8.5 pe-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800/70 dark:text-white dark:placeholder:text-gray-500 dark:focus:border-brand-500 dark:focus:bg-gray-900"
            />
          </div>

          {/* Role-focused compact quick pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {isSuccessor ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setSecondaryFilter((prev) =>
                      prev === "PENDING_TRANSFER" ? "ALL" : "PENDING_TRANSFER",
                    )
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    secondaryFilter === "PENDING_TRANSFER"
                      ? "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                  }`}
                >
                  {t("disposition.PENDING_TRANSFER")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSecondaryFilter((prev) =>
                      prev === "TRANSFERRED" ? "ALL" : "TRANSFERRED",
                    )
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    secondaryFilter === "TRANSFERRED"
                      ? "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                  }`}
                >
                  {t("disposition.TRANSFERRED")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSecondaryFilter((prev) =>
                      prev === "HAS_NOTE" ? "ALL" : "HAS_NOTE",
                    )
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    secondaryFilter === "HAS_NOTE"
                      ? "border-success-300 bg-success-50 text-success-700 dark:border-success-500/40 dark:bg-success-500/15 dark:text-success-300"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                  }`}
                >
                  {t("noteReadyBadge")}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setSecondaryFilter((prev) =>
                      prev === "MISSING_NOTE" ? "ALL" : "MISSING_NOTE",
                    )
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    secondaryFilter === "MISSING_NOTE"
                      ? "border-warning-300 bg-warning-50 text-warning-700 dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-300"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                  }`}
                >
                  {t("noteMissingBadge")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSecondaryFilter((prev) =>
                      prev === "HAS_NOTE" ? "ALL" : "HAS_NOTE",
                    )
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    secondaryFilter === "HAS_NOTE"
                      ? "border-success-300 bg-success-50 text-success-700 dark:border-success-500/40 dark:bg-success-500/15 dark:text-success-300"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                  }`}
                >
                  {t("noteReadyBadge")}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Right: Status Dropdown matching Work Toolbar */}
        <div className="flex shrink-0 items-center gap-2">
          <label
            htmlFor="handover-tasks-status-filter"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-500 transition-colors focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-500/15 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
          >
            <span>{t("tasksTableStatusPrefix")}:</span>
            <select
              id="handover-tasks-status-filter"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label={t("tasksTableColStatus")}
              className="cursor-pointer bg-transparent py-0 text-xs leading-5 font-semibold text-gray-800 outline-none dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="ALL">{t("taskFilterAll")}</option>
              {availableStatuses.map((status) => (
                <option key={status} value={status}>
                  {t.has(`taskStatus.${status}`)
                    ? t(`taskStatus.${status}`)
                    : status}
                </option>
              ))}
            </select>
          </label>

          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStatusFilter("ALL");
                setSecondaryFilter("ALL");
              }}
              className="h-9 cursor-pointer rounded-lg border border-gray-200 bg-gray-50 px-2.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              {t("resetFilterCta")}
            </button>
          )}
        </div>
      </div>

      {/* Jira / Work List Dense Table */}
      {tasks.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-gray-500 dark:text-gray-400">
          {t(isSuccessor ? "noNextTasks" : "noDepartingTasks")}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 px-6 py-12 text-center">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {t("tasksNoMatches")}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setStatusFilter("ALL");
              setSecondaryFilter("ALL");
            }}
            className="cursor-pointer rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            {t("resetFilterCta")}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] table-fixed border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-gray-200/90 bg-gray-50/75 text-[11px] font-semibold text-gray-600 dark:border-gray-800 dark:bg-gray-800/50 dark:text-gray-400">
                <th scope="col" className="w-[29%] py-2.5 ps-4 pe-3 text-start">
                  {t("tasksTableColWork")}
                </th>
                <th scope="col" className="w-[11%] px-2.5 py-2.5 text-start">
                  {t("tasksTableColStatus")}
                </th>
                <th scope="col" className="w-[15%] px-2.5 py-2.5 text-start">
                  {t("tasksTableColAssignee")}
                </th>
                <th scope="col" className="w-[9%] px-2.5 py-2.5 text-start">
                  {t("tasksTableColPriority")}
                </th>
                <th scope="col" className="w-[11%] px-2.5 py-2.5 text-start">
                  {t("tasksTableColNote")}
                </th>
                <th scope="col" className="w-[11%] px-2.5 py-2.5 text-start">
                  {t("tasksTableColDue")}
                </th>
                <th scope="col" className="w-[14%] py-2.5 ps-2.5 pe-4 text-end">
                  {t("tasksTableColAction")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800/80">
              {filteredTasks.map((task) => {
                const workStatus = toWorkStatus(task.status);
                const priUpper = (task.priority ?? "MEDIUM").toUpperCase();
                const isUrgent =
                  priUpper === "URGENT" || priUpper === "CRITICAL";
                const normalizedWorkPriority: WorkPriority =
                  priUpper === "HIGH"
                    ? "HIGH"
                    : priUpper === "LOW"
                      ? "LOW"
                      : "MEDIUM";
                const isClosed =
                  task.status === "DONE" || task.status === "CANCELLED";
                const liveTask = liveTaskMap.get(task.id);
                const state = resolveTaskTransferState(task, liveTask);
                const liveConflict = state === "CONFLICT" || state === "DRIFTED";
                const ownedBySuccessorLive = liveTask
                  ? liveTask.ownedBySuccessor
                  : task.disposition !== "DEPARTING";
                const assigneePerson = ownedBySuccessorLive
                  ? successorPerson
                  : departingPerson;
                const taskHref = buildTaskHref({
                  projectId,
                  taskKey: task.key,
                  taskId: task.id,
                  returnUrl: tasksReturnUrl,
                });

                return (
                  <tr
                    key={task.id}
                    className="group transition-colors hover:bg-gray-50/80 dark:hover:bg-gray-800/40"
                  >
                    {/* Col 1: Issue Icon + Key + Title */}
                    <td className="py-3 ps-4 pe-3 align-middle">
                      <div className="flex min-w-0 items-center gap-2">
                        <WorkIssueTypeBadge type="TASK" size="md" />
                        <Link
                          href={taskHref}
                          title={`${task.key} ${task.title}`}
                          className="group/link flex min-w-0 flex-1 items-center gap-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                        >
                          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-brand-700 group-hover/link:underline dark:text-brand-300">
                            {task.key}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-medium text-gray-900 group-hover/link:text-brand-700 dark:text-gray-100 dark:group-hover/link:text-brand-300">
                            {task.title}
                          </span>
                        </Link>
                      </div>
                    </td>

                    {/* Col 2: Work Status Dot Pill */}
                    <td className="px-2.5 py-3 align-middle whitespace-nowrap">
                      {workStatus ? (
                        <WorkStatusBadge status={workStatus} />
                      ) : (
                        <Badge color="light" size="sm">
                          {t.has(`taskStatus.${task.status}`)
                            ? t(`taskStatus.${task.status}`)
                            : task.status}
                        </Badge>
                      )}
                    </td>

                    {/* Col 3: Assignee + Subtle Transfer State */}
                    <td className="px-2.5 py-3 align-middle">
                      <div className="min-w-0 space-y-0.5">
                        {liveConflict ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-error-50 px-2 py-0.5 text-[11px] font-medium text-error-700 dark:bg-error-500/15 dark:text-error-300">
                            <AlertIcon
                              className="size-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {tPost(`transferState.${state}`)}
                            </span>
                          </span>
                        ) : (
                          <>
                            <div className="min-w-0 truncate">
                              <PersonLabel person={assigneePerson} size="sm" />
                            </div>
                            {isSuccessor && (liveTask || state === "PENDING") && (
                              <span className="block truncate ps-8 text-[10px] font-medium text-brand-600 dark:text-brand-400">
                                {tPost(`transferState.${state}`)}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </td>

                    {/* Col 4: Priority */}
                    <td className="px-2.5 py-3 align-middle whitespace-nowrap">
                      {isUrgent ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-error-600 dark:text-error-400">
                          <ChevronUpIcon
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {t.has(`priority.${priUpper}`)
                              ? t(`priority.${priUpper}`)
                              : priUpper}
                          </span>
                        </span>
                      ) : (
                        <WorkPriorityLabel priority={normalizedWorkPriority} />
                      )}
                    </td>

                    {/* Col 5: Handover Note Status */}
                    <td className="px-2.5 py-3 align-middle whitespace-nowrap">
                      {task.hasNote === true ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-success-50 px-2 py-0.5 text-[11px] font-medium text-success-700 dark:bg-success-500/15 dark:text-success-300">
                          <CheckCircleIcon
                            className="size-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{t("noteReadyBadge")}</span>
                        </span>
                      ) : task.hasNote === false ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-warning-50 px-2 py-0.5 text-[11px] font-medium text-warning-700 dark:bg-warning-500/15 dark:text-warning-300">
                          <AlertIcon
                            className="size-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{t("noteMissingBadge")}</span>
                        </span>
                      ) : (
                        <span className="text-gray-400 dark:text-gray-500">
                          —
                        </span>
                      )}
                    </td>

                    {/* Col 6: Due Date */}
                    <td className="px-2.5 py-3 align-middle whitespace-nowrap tabular-nums text-gray-600 dark:text-gray-400">
                      {task.dueDate
                        ? formatUtcDate(task.dueDate, localeCode)
                        : "—"}
                    </td>

                    {/* Col 7: Quick Action */}
                    <td className="py-3 ps-2.5 pe-4 text-end align-middle whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        {task.canAddNote && (
                          <Button
                            type="button"
                            size="sm"
                            variant={task.hasNote ? "outline" : "primary"}
                            startIcon={<PencilIcon className="size-3" />}
                            className="!px-2 !py-1 !text-[11px]"
                            onClick={() => onOpenNote(task)}
                          >
                            {task.hasNote ? t("updateNote") : t("addNote")}
                          </Button>
                        )}
                        {showTaskAiActions &&
                          !isClosed &&
                          onAskTaskPrompt && (
                            <button
                              type="button"
                              onClick={() =>
                                onAskTaskPrompt(
                                  t("taskAiPromptProgress", {
                                    key: task.key,
                                    title: task.title,
                                  }),
                                )
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                            >
                              <ChatIcon
                                className="size-3 text-brand-500 dark:text-brand-400"
                                aria-hidden="true"
                              />
                              <span>{t("tasksTableAskAiCta")}</span>
                            </button>
                          )}
                        <Link
                          href={taskHref}
                          aria-label={t("tasksTableOpenAria", {
                            key: task.key,
                          })}
                          title={t("tasksTableOpenAria", { key: task.key })}
                          className="inline-flex size-7 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:text-gray-500 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                        >
                          <ArrowUpRightIcon
                            className="size-3.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Compact Footer Counter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 bg-gray-50/50 px-4 py-2.5 text-xs text-gray-500 tabular-nums dark:border-gray-800 dark:bg-gray-800/30 dark:text-gray-400">
        <span>
          {t("tasksTableFooterCount", {
            shown: String(filteredTasks.length),
            total: String(tasks.length),
          })}
        </span>
      </div>
    </section>
  );
}
