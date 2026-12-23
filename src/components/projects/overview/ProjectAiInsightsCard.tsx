"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import {
  AlertIcon,
  ChevronRightIcon,
  HandShakeIcon,
  LayersIcon,
  SparkleIcon,
} from "@/icons";

export type InsightRowState =
  | { status: "loading" }
  | { status: "ready"; count: number }
  | { status: "unavailable" };

export interface ProjectAiInsightsCardProps {
  projectId: string;
  atRiskTasks: InsightRowState;
  knowledgeGaps: InsightRowState;
  openHandovers: InsightRowState;
}

export default function ProjectAiInsightsCard({
  projectId,
  atRiskTasks,
  knowledgeGaps,
  openHandovers,
}: ProjectAiInsightsCardProps) {
  const t = useTranslations("projects");
  const encodedProjectId = encodeURIComponent(projectId);

  const renderAtRiskText = () => {
    if (atRiskTasks.status === "unavailable") {
      return t("overviewDashboard.insightAtRiskUnavailable");
    }
    if (atRiskTasks.status === "ready") {
      if (atRiskTasks.count === 0) {
        return t("overviewDashboard.insightAtRiskZero");
      }
      return t("overviewDashboard.insightAtRiskCount", {
        count: atRiskTasks.count,
      });
    }
    return "";
  };

  const renderKnowledgeGapsText = () => {
    if (knowledgeGaps.status === "unavailable") {
      return t("overviewDashboard.insightGapsUnavailable");
    }
    if (knowledgeGaps.status === "ready") {
      if (knowledgeGaps.count === 0) {
        return t("overviewDashboard.insightGapsZero");
      }
      return t("overviewDashboard.insightGapsCount", {
        count: knowledgeGaps.count,
      });
    }
    return "";
  };

  const renderHandoversText = () => {
    if (openHandovers.status === "unavailable") {
      return t("overviewDashboard.insightHandoversUnavailable");
    }
    if (openHandovers.status === "ready") {
      if (openHandovers.count === 0) {
        return t("overviewDashboard.insightHandoversZero");
      }
      return t("overviewDashboard.insightHandoversCount", {
        count: openHandovers.count,
      });
    }
    return "";
  };

  const rows = [
    {
      key: "at-risk",
      href: `/projects/${encodedProjectId}/work`,
      state: atRiskTasks,
      text: renderAtRiskText(),
      icon: (
        <AlertIcon
          aria-hidden="true"
          className={`size-4 shrink-0 ${
            atRiskTasks.status === "ready" && atRiskTasks.count > 0
              ? "text-error-600 dark:text-error-400"
              : "text-success-600 dark:text-success-400"
          }`}
        />
      ),
    },
    {
      key: "knowledge-gaps",
      href: `/projects/${encodedProjectId}/knowledge-gaps`,
      state: knowledgeGaps,
      text: renderKnowledgeGapsText(),
      icon: (
        <LayersIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-brand-600 dark:text-brand-400"
        />
      ),
    },
    {
      key: "open-handovers",
      href: `/projects/${encodedProjectId}/handover`,
      state: openHandovers,
      text: renderHandoversText(),
      icon: (
        <HandShakeIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-success-600 dark:text-success-400"
        />
      ),
    },
  ] as const;

  return (
    <section
      aria-labelledby="project-ai-insights-heading"
      data-testid="project-ai-insights-card"
      className="flex h-full min-w-0 flex-1 flex-col rounded-2xl border border-brand-200/75 bg-brand-25/85 p-5 sm:p-6 dark:border-brand-500/20 dark:bg-brand-500/[0.06]"
    >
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

      <ul className="mt-4 flex flex-1 flex-col justify-center gap-2.5">
        {rows.map((row) => (
          <li key={row.key}>
            <Link
              href={row.href}
              className="group flex min-h-12 items-center justify-between gap-3 rounded-xl border border-gray-200/85 bg-white px-4 py-3 text-sm font-medium text-gray-800 transition-colors hover:border-brand-300 hover:bg-brand-25/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-800 dark:bg-gray-900/90 dark:text-gray-100 dark:hover:border-brand-500/40 dark:hover:bg-gray-900"
            >
              <span className="flex min-w-0 items-center gap-3">
                {row.icon}
                {row.state.status === "loading" ? (
                  <span
                    aria-busy="true"
                    className="inline-block h-4 w-44 max-w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800"
                  />
                ) : (
                  <span
                    className={`truncate tabular-nums ${
                      row.state.status === "unavailable"
                        ? "font-normal text-gray-500 dark:text-gray-400"
                        : "text-gray-900 dark:text-white/95"
                    }`}
                  >
                    {row.text}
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
