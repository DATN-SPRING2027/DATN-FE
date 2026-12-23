"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useFormatter, useTranslations } from "next-intl";
import type { ApexOptions } from "apexcharts";
import { Link } from "@/i18n/navigation";
import type { OverviewTaskMetrics } from "./project-overview.utils";

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
  loading: () => (
    <div
      aria-busy="true"
      className="size-[156px] animate-pulse rounded-full border-[14px] border-gray-100 dark:border-gray-800"
    />
  ),
});

export interface ProjectProgressCardProps {
  projectId: string;
  metrics: OverviewTaskMetrics | null;
  isLoading: boolean;
  isError: boolean;
}

type ProgressSegment = Readonly<{
  key: string;
  label: string;
  count: number;
  dotClass: string;
  chartColor: string;
}>;

export default function ProjectProgressCard({
  projectId,
  metrics,
  isLoading,
  isError,
}: ProjectProgressCardProps) {
  const t = useTranslations("projects");
  const format = useFormatter();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const segments = useMemo<readonly ProgressSegment[]>(() => {
    if (!metrics) return [];
    const base: ProgressSegment[] = [
      {
        key: "completed",
        label: t("overviewDashboard.statusCompleted"),
        count: metrics.completed,
        dotClass: "bg-success-500",
        chartColor: "#12b76a",
      },
      {
        key: "inProgress",
        label: t("overviewDashboard.statusInProgress"),
        count: metrics.inProgress,
        dotClass: "bg-brand-500",
        chartColor: "#465fff",
      },
      {
        key: "notStarted",
        label: t("overviewDashboard.statusNotStarted"),
        count: metrics.notStarted,
        dotClass: "bg-gray-400 dark:bg-gray-500",
        chartColor: isDark ? "#475467" : "#d0d5dd",
      },
    ];

    if (metrics.inReview > 0) {
      base.push({
        key: "inReview",
        label: t("overviewDashboard.statusInReview"),
        count: metrics.inReview,
        dotClass: "bg-warning-500",
        chartColor: "#f79009",
      });
    }
    if (metrics.blocked > 0) {
      base.push({
        key: "blocked",
        label: t("overviewDashboard.statusBlocked"),
        count: metrics.blocked,
        dotClass: "bg-error-500",
        chartColor: "#f04438",
      });
    }
    if (metrics.cancelled > 0) {
      base.push({
        key: "cancelled",
        label: t("overviewDashboard.statusCancelled"),
        count: metrics.cancelled,
        dotClass: "bg-gray-300 dark:bg-gray-600",
        chartColor: "#98a2b3",
      });
    }
    return base;
  }, [metrics, isDark, t]);

  const nonZeroSegments = useMemo(
    () => segments.filter((segment) => segment.count > 0),
    [segments],
  );

  const series = useMemo(
    () => nonZeroSegments.map((segment) => segment.count),
    [nonZeroSegments],
  );

  const options = useMemo<ApexOptions>(
    () => ({
      chart: {
        type: "donut",
        background: "transparent",
        fontFamily: "inherit",
        toolbar: { show: false },
        animations: { enabled: true, speed: 320 },
      },
      labels: nonZeroSegments.map((segment) => segment.label),
      colors: nonZeroSegments.map((segment) => segment.chartColor),
      theme: { mode: isDark ? "dark" : "light" },
      stroke: {
        width: nonZeroSegments.length > 1 ? 3 : 0,
        colors: [isDark ? "#101828" : "#ffffff"],
      },
      dataLabels: { enabled: false },
      legend: { show: false },
      plotOptions: {
        pie: {
          expandOnClick: false,
          donut: {
            size: "74%",
            labels: { show: false },
          },
        },
      },
      tooltip: {
        enabled: true,
        y: {
          formatter: (val: number) => format.number(Math.round(val)),
        },
      },
      states: {
        hover: { filter: { type: "darken" } },
        active: { filter: { type: "none" } },
      },
    }),
    [nonZeroSegments, isDark, format],
  );

  const formattedPercent = metrics
    ? format.number(metrics.completionRate / 100, {
        style: "percent",
        maximumFractionDigits: 1,
      })
    : "0%";

  return (
    <section
      aria-labelledby="project-progress-heading"
      className="flex h-full min-w-0 flex-1 flex-col rounded-xl border border-gray-200/90 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h2
        id="project-progress-heading"
        className="text-base font-semibold tracking-tight text-gray-900 dark:text-white/95"
      >
        {t("projectProgress")}
      </h2>

      {isLoading ? (
        <div
          aria-busy="true"
          className="mt-4 flex flex-col items-center justify-center gap-6 sm:flex-row sm:gap-9"
        >
          <div className="size-[156px] shrink-0 animate-pulse rounded-full border-[14px] border-gray-100 dark:border-gray-800" />
          <div className="w-full max-w-[260px] space-y-3">
            <div className="h-5 animate-pulse rounded-md bg-gray-100 dark:bg-gray-800" />
            <div className="h-5 animate-pulse rounded-md bg-gray-100 dark:bg-gray-800" />
            <div className="h-5 animate-pulse rounded-md bg-gray-100 dark:bg-gray-800" />
          </div>
        </div>
      ) : isError || !metrics ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 px-4 py-6 text-center dark:border-gray-800">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {t("taskDataUnavailable")}
          </p>
          <Link
            href={`/projects/${encodeURIComponent(projectId)}/work`}
            className="mt-2 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
          >
            {t("overviewDashboard.openWorkBoard")}
          </Link>
        </div>
      ) : metrics.total === 0 ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-5 sm:flex-row sm:gap-8">
          <div className="relative flex size-[148px] shrink-0 flex-col items-center justify-center rounded-full border-[14px] border-gray-100 dark:border-gray-800">
            <span className="text-2xl font-semibold tracking-tight tabular-nums text-gray-500 dark:text-gray-400">
              {format.number(0, { style: "percent" })}
            </span>
            <span className="mt-0.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
              {t("overviewDashboard.donutCenterLabel")}
            </span>
          </div>
          <div className="max-w-[240px] text-center sm:text-start">
            <p className="text-sm font-medium text-gray-900 dark:text-white/90">
              {t("overviewDashboard.progressEmptyTitle")}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              {t("overviewDashboard.progressEmptyHint")}
            </p>
            <Link
              href={`/projects/${encodeURIComponent(projectId)}/work`}
              className="mt-3 inline-flex text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
            >
              {t("overviewDashboard.openWorkBoard")}
            </Link>
          </div>
        </div>
      ) : (
        <figure className="mt-3 flex flex-1 flex-col items-center justify-center gap-6 sm:flex-row sm:gap-9">
          <figcaption className="sr-only">
            {t("overviewDashboard.progressChartSummary", {
              percent: formattedPercent,
              completed: metrics.completed,
              total: metrics.total,
            })}
          </figcaption>

          <div
            data-testid="project-progress-donut"
            className="relative flex size-[156px] shrink-0 items-center justify-center"
          >
            <ReactApexChart
              options={options}
              series={series}
              type="donut"
              width={156}
              height={156}
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[22px] leading-tight font-semibold tracking-tight tabular-nums text-gray-900 dark:text-white/95">
                {formattedPercent}
              </span>
              <span className="mt-0.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                {t("overviewDashboard.donutCenterLabel")}
              </span>
            </div>
          </div>

          <dl className="w-full min-w-0 flex-1 space-y-2.5 sm:max-w-[270px]">
            {segments.map((segment) => {
              const share =
                metrics.total > 0 ? segment.count / metrics.total : 0;
              return (
                <div
                  key={segment.key}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <dt className="flex min-w-0 items-center gap-2.5 text-gray-600 dark:text-gray-300">
                    <span
                      aria-hidden="true"
                      className={`size-2.5 shrink-0 rounded-full ${segment.dotClass}`}
                    />
                    <span className="truncate">{segment.label}</span>
                  </dt>
                  <dd className="flex shrink-0 items-baseline gap-2 tabular-nums">
                    <span className="font-semibold text-gray-900 dark:text-white/95">
                      {format.number(segment.count)}
                    </span>
                    <span className="min-w-[40px] text-end text-xs text-gray-500 dark:text-gray-400">
                      {format.number(share, {
                        style: "percent",
                        maximumFractionDigits: 0,
                      })}
                    </span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </figure>
      )}
    </section>
  );
}
