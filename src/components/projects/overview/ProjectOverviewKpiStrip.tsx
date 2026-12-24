"use client";

import { Link } from "@/i18n/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  AlertIcon,
  CheckCircleIcon,
  LayersIcon,
  TimeIcon,
} from "@/icons";
import type { OverviewTaskMetrics } from "./project-overview.utils";

export interface ProjectOverviewKpiStripProps {
  projectId: string;
  metrics: OverviewTaskMetrics | null;
  isLoading: boolean;
  isError: boolean;
}

export default function ProjectOverviewKpiStrip({
  projectId,
  metrics,
  isLoading,
  isError,
}: ProjectOverviewKpiStripProps) {
  const t = useTranslations("projects");
  const format = useFormatter();
  const workHref = `/projects/${encodeURIComponent(projectId)}/work`;

  const cards = [
    {
      key: "total",
      label: t("overviewDashboard.kpiTotalTasks"),
      value: metrics ? format.number(metrics.total) : null,
      icon: (
        <LayersIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-brand-600 dark:text-brand-400"
        />
      ),
      valueClass: "text-gray-900 dark:text-white/95",
    },
    {
      key: "completed",
      label: t("overviewDashboard.kpiCompleted"),
      value: metrics ? format.number(metrics.completed) : null,
      icon: (
        <CheckCircleIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-success-600 dark:text-success-400"
        />
      ),
      valueClass: "text-gray-900 dark:text-white/95",
    },
    {
      key: "inProgress",
      label: t("overviewDashboard.kpiInProgress"),
      value: metrics ? format.number(metrics.inProgress) : null,
      icon: (
        <TimeIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-brand-600 dark:text-brand-400"
        />
      ),
      valueClass: "text-gray-900 dark:text-white/95",
    },
    {
      key: "overdue",
      label: t("overviewDashboard.kpiOverdue"),
      value: metrics ? format.number(metrics.overdue) : null,
      icon: (
        <AlertIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-error-600 dark:text-error-400"
        />
      ),
      valueClass:
        metrics && metrics.overdue > 0
          ? "text-error-600 dark:text-error-400"
          : "text-gray-900 dark:text-white/95",
    },
  ] as const;

  return (
    <div
      data-testid="project-overview-kpi-strip"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 @3xl:grid-cols-4"
    >
      {cards.map((card) => (
        <Link
          key={card.key}
          href={workHref}
          className="group min-w-0 rounded-xl border border-gray-200/90 bg-white px-4 py-3.5 transition-colors hover:border-brand-300/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:px-5 sm:py-4 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-medium text-gray-600 dark:text-gray-400">
              {card.label}
            </span>
            {card.icon}
          </div>

          <div className="mt-2.5 min-h-[36px]">
            {isLoading ? (
              <div
                aria-busy="true"
                className="h-9 w-16 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800"
              />
            ) : card.value !== null && !isError ? (
              <p
                className={`text-[30px] leading-9 font-semibold tracking-tight tabular-nums ${card.valueClass}`}
              >
                {card.value}
              </p>
            ) : (
              <p
                aria-label={t("taskDataUnavailable")}
                className="text-2xl font-semibold text-gray-400 dark:text-gray-500"
              >
                —
              </p>
            )}
          </div>
        </Link>
      ))}
    </div>
  );
}
