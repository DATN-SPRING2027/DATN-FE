"use client";

import { Link } from "@/i18n/navigation";
import { useFormatter, useTranslations } from "next-intl";
import UserAvatar from "@/components/common/UserAvatar";
import {
  getMemberAvatarTone,
  type OverviewActivityItem,
  type OverviewActivityKind,
} from "./project-overview.utils";

export interface ProjectRecentActivityCardProps {
  items: readonly OverviewActivityItem[];
  isLoading: boolean;
  isError: boolean;
}

function isSameUtcDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

export default function ProjectRecentActivityCard({
  items,
  isLoading,
  isError,
}: ProjectRecentActivityCardProps) {
  const t = useTranslations("projects");
  const format = useFormatter();

  const getActionLabel = (kind: OverviewActivityKind): string => {
    switch (kind) {
      case "task_completed":
        return t("overviewDashboard.activityCompletedTask");
      case "task_updated":
        return t("overviewDashboard.activityUpdatedTask");
      case "document_updated":
        return t("overviewDashboard.activityUpdatedDocument");
      case "note_added":
        return t("overviewDashboard.activityAddedNote");
    }
  };

  const formatTimestamp = (value: string): string => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const now = new Date();
    if (isSameUtcDay(date, now)) {
      return format.dateTime(date, {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      });
    }
    return format.dateTime(date, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  };

  return (
    <section
      aria-labelledby="project-recent-activity-heading"
      data-testid="project-recent-activity-card"
      className="flex h-full min-w-0 flex-1 flex-col rounded-2xl border border-gray-200/90 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-gray-900"
    >
      <h2
        id="project-recent-activity-heading"
        className="text-base font-semibold tracking-tight text-gray-900 dark:text-white/95"
      >
        {t("overviewDashboard.recentActivity")}
      </h2>

      {isLoading ? (
        <div aria-busy="true" className="mt-4 space-y-3.5">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-start gap-3">
              <div className="size-9 shrink-0 animate-pulse rounded-full bg-gray-100 dark:bg-gray-800" />
              <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center dark:border-gray-800">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {t("overviewDashboard.activityUnavailable")}
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center dark:border-gray-800">
          <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
            {t("overviewDashboard.activityEmptyTitle")}
          </p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-gray-500 dark:text-gray-400">
            {t("overviewDashboard.activityEmptyHint")}
          </p>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-800/80">
          {items.map((item) => {
            const actorLabel =
              item.actorName ?? t("overviewDashboard.activityTeamMember");
            const timeLabel = formatTimestamp(item.timestamp);

            return (
              <li key={item.id} className="py-1 first:pt-0 last:pb-0">
                <Link
                  href={item.href}
                  className="group -mx-2 flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-gray-50/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:hover:bg-white/[0.03]"
                >
                  <UserAvatar
                    name={actorLabel}
                    avatarUrl={item.actorAvatarUrl}
                    alt=""
                    className={`size-9 text-xs ${getMemberAvatarTone(item.actorId ?? actorLabel)}`}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug text-gray-700 dark:text-gray-300">
                      <span className="font-semibold text-gray-900 dark:text-white/95">
                        {actorLabel}
                      </span>{" "}
                      <span>{getActionLabel(item.kind)}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-gray-500 group-hover:text-brand-600 dark:text-gray-400 dark:group-hover:text-brand-400">
                      {item.subject}
                    </p>
                  </div>

                  {timeLabel && (
                    <time
                      dateTime={item.timestamp}
                      className="shrink-0 pt-0.5 text-xs tabular-nums whitespace-nowrap text-gray-500 dark:text-gray-400"
                    >
                      {timeLabel}
                    </time>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
