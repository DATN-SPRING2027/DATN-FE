"use client";

import { Link } from "@/i18n/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  AlertIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  HandShakeIcon,
  LayersIcon,
  SparkleIcon,
} from "@/icons";

export type AtRiskInsightState =
  | { status: "loading" }
  | { status: "ready"; count: number; overdue: number; upcoming: number }
  | { status: "unavailable" };

export type KnowledgeGapInsightState =
  | { status: "loading" }
  | { status: "ready"; count: number }
  | { status: "unavailable" };

export type HandoverInsightState =
  | { status: "loading" }
  | { status: "ready"; count: number; overdueCount: number }
  | { status: "unavailable" };

export interface ProjectAiInsightsCardProps {
  projectId: string;
  asOf?: string | null;
  atRiskTasks: AtRiskInsightState;
  knowledgeGaps: KnowledgeGapInsightState;
  openHandovers: HandoverInsightState;
}

type RenderedInsightRow = Readonly<{
  key: string;
  href: string;
  priority: number; // 0 = active warning, 1 = healthy quiet, 2 = unavailable/loading
  isLoading: boolean;
  isHealthyQuiet: boolean;
  isUnavailable: boolean;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
}>;

export default function ProjectAiInsightsCard({
  projectId,
  asOf,
  atRiskTasks,
  knowledgeGaps,
  openHandovers,
}: ProjectAiInsightsCardProps) {
  const t = useTranslations("projects");
  const format = useFormatter();
  const encodedProjectId = encodeURIComponent(projectId);

  const formattedAsOf = (() => {
    if (!asOf) return null;
    const parsed = new Date(asOf);
    if (Number.isNaN(parsed.getTime())) return null;
    return format.dateTime(parsed, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
      timeZoneName: "short",
    });
  })();

  const buildAtRiskRow = (): RenderedInsightRow => {
    const href = `/projects/${encodedProjectId}/work`;
    if (atRiskTasks.status === "loading") {
      return {
        key: "at-risk",
        href,
        priority: 0,
        isLoading: true,
        isHealthyQuiet: false,
        isUnavailable: false,
        title: "",
        icon: (
          <AlertIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-gray-400"
          />
        ),
      };
    }
    if (atRiskTasks.status === "unavailable") {
      return {
        key: "at-risk",
        href,
        priority: 2,
        isLoading: false,
        isHealthyQuiet: false,
        isUnavailable: true,
        title: t("overviewDashboard.insightAtRiskUnavailable"),
        icon: (
          <AlertIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-gray-400 dark:text-gray-500"
          />
        ),
      };
    }
    if (atRiskTasks.count === 0) {
      return {
        key: "at-risk",
        href,
        priority: 1,
        isLoading: false,
        isHealthyQuiet: true,
        isUnavailable: false,
        title: t("overviewDashboard.insightAtRiskZero"),
        icon: (
          <CheckCircleIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-success-600 dark:text-success-400"
          />
        ),
      };
    }

    const subtitle =
      atRiskTasks.overdue > 0 && atRiskTasks.upcoming > 0
        ? t("overviewDashboard.insightAtRiskSplit", {
            overdue: atRiskTasks.overdue,
            upcoming: atRiskTasks.upcoming,
          })
        : atRiskTasks.overdue > 0
          ? t("overviewDashboard.insightAtRiskOverdueOnly", {
              count: atRiskTasks.overdue,
            })
          : t("overviewDashboard.insightAtRiskUpcomingOnly", {
              count: atRiskTasks.upcoming,
            });

    return {
      key: "at-risk",
      href,
      priority: 0,
      isLoading: false,
      isHealthyQuiet: false,
      isUnavailable: false,
      title: t("overviewDashboard.insightAtRiskCount", {
        count: atRiskTasks.count,
      }),
      subtitle,
      icon: (
        <AlertIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-error-600 dark:text-error-400"
        />
      ),
    };
  };

  const buildHandoversRow = (): RenderedInsightRow => {
    const href = `/projects/${encodedProjectId}/handover`;
    if (openHandovers.status === "loading") {
      return {
        key: "open-handovers",
        href,
        priority: 0,
        isLoading: true,
        isHealthyQuiet: false,
        isUnavailable: false,
        title: "",
        icon: (
          <HandShakeIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-gray-400"
          />
        ),
      };
    }
    if (openHandovers.status === "unavailable") {
      return {
        key: "open-handovers",
        href,
        priority: 2,
        isLoading: false,
        isHealthyQuiet: false,
        isUnavailable: true,
        title: t("overviewDashboard.insightHandoversUnavailable"),
        icon: (
          <HandShakeIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-gray-400 dark:text-gray-500"
          />
        ),
      };
    }
    if (openHandovers.count === 0) {
      return {
        key: "open-handovers",
        href,
        priority: 1,
        isLoading: false,
        isHealthyQuiet: true,
        isUnavailable: false,
        title: t("overviewDashboard.insightHandoversZero"),
        icon: (
          <CheckCircleIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-success-600 dark:text-success-400"
          />
        ),
      };
    }

    const subtitle =
      openHandovers.overdueCount > 0
        ? t("overviewDashboard.insightHandoversOverdueSubtitle", {
            count: openHandovers.overdueCount,
          })
        : t("overviewDashboard.insightHandoversSubtitle");

    return {
      key: "open-handovers",
      href,
      priority: 0,
      isLoading: false,
      isHealthyQuiet: false,
      isUnavailable: false,
      title: t("overviewDashboard.insightHandoversCount", {
        count: openHandovers.count,
      }),
      subtitle,
      icon: (
        <HandShakeIcon
          aria-hidden="true"
          className={`size-4 shrink-0 ${
            openHandovers.overdueCount > 0
              ? "text-warning-600 dark:text-warning-400"
              : "text-brand-600 dark:text-brand-400"
          }`}
        />
      ),
    };
  };

  const buildGapsRow = (): RenderedInsightRow => {
    const href = `/projects/${encodedProjectId}/knowledge-gaps`;
    if (knowledgeGaps.status === "loading") {
      return {
        key: "knowledge-gaps",
        href,
        priority: 0,
        isLoading: true,
        isHealthyQuiet: false,
        isUnavailable: false,
        title: "",
        icon: (
          <LayersIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-gray-400"
          />
        ),
      };
    }
    if (knowledgeGaps.status === "unavailable") {
      return {
        key: "knowledge-gaps",
        href,
        priority: 2,
        isLoading: false,
        isHealthyQuiet: false,
        isUnavailable: true,
        title: t("overviewDashboard.insightGapsUnavailable"),
        icon: (
          <LayersIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-gray-400 dark:text-gray-500"
          />
        ),
      };
    }
    if (knowledgeGaps.count === 0) {
      return {
        key: "knowledge-gaps",
        href,
        priority: 1,
        isLoading: false,
        isHealthyQuiet: true,
        isUnavailable: false,
        title: t("overviewDashboard.insightGapsZero"),
        icon: (
          <CheckCircleIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-success-600 dark:text-success-400"
          />
        ),
      };
    }

    return {
      key: "knowledge-gaps",
      href,
      priority: 0,
      isLoading: false,
      isHealthyQuiet: false,
      isUnavailable: false,
      title: t("overviewDashboard.insightGapsCount", {
        count: knowledgeGaps.count,
      }),
      subtitle: t("overviewDashboard.insightGapsSubtitle"),
      icon: (
        <LayersIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-brand-600 dark:text-brand-400"
        />
      ),
    };
  };

  const rows = [
    buildAtRiskRow(),
    buildGapsRow(),
    buildHandoversRow(),
  ].sort((a, b) => a.priority - b.priority);

  return (
    <section
      aria-labelledby="project-ai-insights-heading"
      data-testid="project-ai-insights-card"
      className="flex h-full min-w-0 flex-1 flex-col rounded-xl border border-brand-200/75 bg-brand-25/85 p-5 dark:border-brand-500/20 dark:bg-brand-500/[0.06]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SparkleIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-brand-600 dark:text-brand-400"
          />
          <h2
            id="project-ai-insights-heading"
            className="text-base font-semibold tracking-tight text-gray-900 dark:text-white/95"
          >
            {t("overviewDashboard.aiInsights")}
          </h2>
        </div>

        {formattedAsOf && (
          <span className="shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400">
            {t("overviewDashboard.insightsUpdatedAt", { time: formattedAsOf })}
          </span>
        )}
      </div>

      <ul className="mt-3.5 flex flex-1 flex-col justify-center gap-2">
        {rows.map((row) => (
          <li key={row.key}>
            <Link
              href={row.href}
              className={
                row.isHealthyQuiet
                  ? "group flex items-center justify-between gap-3 rounded-lg border border-transparent bg-white/60 px-3.5 py-2 text-[13px] font-medium text-gray-600 transition-colors hover:border-brand-200/80 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:bg-gray-900/45 dark:text-gray-300 dark:hover:border-brand-500/30 dark:hover:bg-gray-900/80"
                  : "group flex items-center justify-between gap-3 rounded-lg border border-gray-200/85 bg-white px-3.5 py-2.5 transition-colors hover:border-brand-300 hover:bg-brand-25/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-800 dark:bg-gray-900/90 dark:hover:border-brand-500/40 dark:hover:bg-gray-900"
              }
            >
              <span className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 shrink-0">{row.icon}</span>
                {row.isLoading ? (
                  <span
                    aria-busy="true"
                    className="my-0.5 inline-block h-4 w-44 max-w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800"
                  />
                ) : (
                  <span className="min-w-0">
                    <span
                      className={`block truncate tabular-nums ${
                        row.isHealthyQuiet
                          ? "text-[13px] font-medium text-gray-700 dark:text-gray-300"
                          : row.isUnavailable
                            ? "text-sm font-normal text-gray-500 dark:text-gray-400"
                            : "text-sm font-medium text-gray-900 dark:text-white/95"
                      }`}
                    >
                      {row.title}
                    </span>
                    {row.subtitle && (
                      <span className="mt-0.5 block truncate text-xs text-gray-500 tabular-nums dark:text-gray-400">
                        {row.subtitle}
                      </span>
                    )}
                  </span>
                )}
              </span>

              <ChevronRightIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 dark:text-gray-500"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
