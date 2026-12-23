"use client";

import { Link } from "@/i18n/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRightIcon } from "@/icons";
import type {
  BackendTask,
  BackendTaskStatus,
} from "@/lib/queries/tasks/useTasks";
import { isTaskOverdue } from "./project-overview.utils";

export interface ProjectMyTasksCardProps {
  projectId: string;
  tasks: readonly BackendTask[];
  isLoading: boolean;
  isError: boolean;
}

const STATUS_BADGE_STYLES: Record<
  BackendTaskStatus,
  { pill: string; dot: string }
> = {
  DONE: {
    pill: "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300",
    dot: "bg-success-500",
  },
  IN_PROGRESS: {
    pill: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
    dot: "bg-brand-500",
  },
  IN_REVIEW: {
    pill: "bg-blue-light-50 text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-300",
    dot: "bg-blue-light-500",
  },
  BLOCKED: {
    pill: "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-300",
    dot: "bg-error-500",
  },
  TODO: {
    pill: "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-300",
    dot: "bg-warning-500",
  },
  CANCELLED: {
    pill: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
    dot: "bg-gray-400",
  },
};

export default function ProjectMyTasksCard({
  projectId,
  tasks,
  isLoading,
  isError,
}: ProjectMyTasksCardProps) {
  const t = useTranslations("projects");
  const format = useFormatter();
  const encodedProjectId = encodeURIComponent(projectId);
  const workHref = `/projects/${encodedProjectId}/work`;

  const getStatusLabel = (status: BackendTaskStatus): string => {
    switch (status) {
      case "DONE":
        return t("overviewDashboard.statusCompleted");
      case "IN_PROGRESS":
        return t("overviewDashboard.statusInProgress");
      case "IN_REVIEW":
        return t("overviewDashboard.statusInReview");
      case "BLOCKED":
        return t("overviewDashboard.statusBlocked");
      case "CANCELLED":
        return t("overviewDashboard.statusCancelled");
      case "TODO":
      default:
        return t("overviewDashboard.statusNotStarted");
    }
  };

  const formatDueDate = (value: string | null): string => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    return format.dateTime(parsed, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  return (
    <section
      aria-labelledby="project-my-tasks-heading"
      data-testid="project-my-tasks-card"
      className="flex h-full min-w-0 flex-1 flex-col rounded-2xl border border-gray-200/90 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="project-my-tasks-heading"
          className="text-base font-semibold tracking-tight text-gray-900 dark:text-white/95"
        >
          {t("overviewDashboard.myTasks")}
        </h2>
        <Link
          href={workHref}
          className="group inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg px-1.5 text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-brand-400 dark:hover:text-brand-300"
        >
          <span>{t("overviewDashboard.viewAll")}</span>
          <ChevronRightIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
          />
        </Link>
      </div>

      {isLoading ? (
        <div aria-busy="true" className="mt-4 space-y-3">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-4 border-b border-gray-100 py-2.5 last:border-b-0 dark:border-gray-800"
            >
              <div className="h-4 w-48 max-w-[60%] animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-gray-100 dark:bg-gray-800" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center dark:border-gray-800">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {t("taskDataUnavailable")}
          </p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center dark:border-gray-800">
          <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
            {t("overviewDashboard.myTasksEmptyTitle")}
          </p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-gray-500 dark:text-gray-400">
            {t("overviewDashboard.myTasksEmptyHint")}
          </p>
          <Link
            href={workHref}
            className="mt-3 inline-flex text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400"
          >
            {t("overviewDashboard.openWorkBoard")}
          </Link>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="project-my-tasks-heading"
          className="mt-3 overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          <table className="w-full border-collapse text-start">
            <caption className="sr-only">
              {t("overviewDashboard.myTasksCaption")}
            </caption>
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <th
                  scope="col"
                  className="w-full py-2.5 pe-4 text-start font-medium"
                >
                  {t("overviewDashboard.columnTask")}
                </th>
                <th
                  scope="col"
                  className="hidden w-[1%] py-2.5 pe-4 text-start font-medium whitespace-nowrap sm:table-cell"
                >
                  {t("overviewDashboard.columnDueDate")}
                </th>
                <th
                  scope="col"
                  className="w-[1%] py-2.5 text-end font-medium whitespace-nowrap"
                >
                  {t("overviewDashboard.columnStatus")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm dark:divide-gray-800/80">
              {tasks.map((task) => {
                const overdue = isTaskOverdue(task);
                const statusStyle =
                  STATUS_BADGE_STYLES[task.status] ?? STATUS_BADGE_STYLES.TODO;
                const formattedDue = formatDueDate(task.dueDate);
                const taskHref = `${workHref}?taskId=${encodeURIComponent(task.id)}`;

                return (
                  <tr
                    key={task.id}
                    className="group transition-colors hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <th
                      scope="row"
                      className="w-full max-w-0 py-3 pe-4 text-start font-normal"
                    >
                      <Link
                        href={taskHref}
                        className="block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                            {task.key}
                          </span>
                          <span className="truncate font-medium text-gray-900 group-hover:text-brand-600 dark:text-white/90 dark:group-hover:text-brand-400">
                            {task.title}
                          </span>
                        </div>
                        <span
                          className={`mt-0.5 block text-xs tabular-nums sm:hidden ${
                            overdue
                              ? "font-medium text-error-600 dark:text-error-400"
                              : "text-gray-500 dark:text-gray-400"
                          }`}
                        >
                          {formattedDue}
                        </span>
                      </Link>
                    </th>

                    <td
                      className={`hidden w-[1%] py-3 pe-4 text-xs tabular-nums whitespace-nowrap sm:table-cell ${
                        overdue
                          ? "font-medium text-error-600 dark:text-error-400"
                          : "text-gray-600 dark:text-gray-400"
                      }`}
                    >
                      {task.dueDate ? (
                        <time dateTime={task.dueDate}>{formattedDue}</time>
                      ) : (
                        "—"
                      )}
                    </td>

                    <td className="w-[1%] py-3 text-end whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${statusStyle.pill}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`size-1.5 rounded-full ${statusStyle.dot}`}
                        />
                        {getStatusLabel(task.status)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
