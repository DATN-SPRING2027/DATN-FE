"use client";

import { useMemo } from "react";
import ProjectAiInsightsCard, {
  type AtRiskInsightState,
  type HandoverInsightState,
  type KnowledgeGapInsightState,
} from "./ProjectAiInsightsCard";
import ProjectMyTasksCard from "./ProjectMyTasksCard";
import ProjectOverviewKpiStrip from "./ProjectOverviewKpiStrip";
import ProjectProgressCard from "./ProjectProgressCard";
import ProjectRecentActivityCard from "./ProjectRecentActivityCard";
import {
  buildRecentActivityFeed,
  deriveTaskMetrics,
  selectMyTasks,
  type OverviewMemberInfo,
} from "./project-overview.utils";
import {
  RECENT_ACTIVITY_LIMIT,
  useProjectOverviewData,
} from "./useProjectOverviewData";

export interface ProjectOverviewDashboardProps {
  projectId: string;
  memberMap: ReadonlyMap<string, OverviewMemberInfo>;
}

export default function ProjectOverviewDashboard({
  projectId,
  memberMap,
}: ProjectOverviewDashboardProps) {
  const {
    currentUserQuery,
    taskSummaryQuery,
    myTasksQuery,
    documentsQuery,
    notesQuery,
    tasksQuery,
    gapAvailability,
    gapFeatureEnabled,
    gapFindings,
    openHandoversQuery,
    primaryDataSettled,
  } = useProjectOverviewData(projectId);

  const taskMetrics = useMemo(
    () => deriveTaskMetrics(taskSummaryQuery.data),
    [taskSummaryQuery.data],
  );

  const myTasks = useMemo(
    () => selectMyTasks(myTasksQuery.data?.items, currentUserQuery.data?.id, 5),
    [myTasksQuery.data?.items, currentUserQuery.data?.id],
  );

  const recentActivity = useMemo(
    () =>
      buildRecentActivityFeed({
        projectId,
        tasks: tasksQuery.data?.items ?? myTasksQuery.data?.items,
        documents: documentsQuery.data?.data,
        notes: notesQuery.data?.data,
        memberMap,
        limit: RECENT_ACTIVITY_LIMIT,
      }),
    [
      projectId,
      tasksQuery.data?.items,
      myTasksQuery.data?.items,
      documentsQuery.data?.data,
      notesQuery.data?.data,
      memberMap,
    ],
  );

  const atRiskTasksInsight: AtRiskInsightState = taskSummaryQuery.isLoading
    ? { status: "loading" }
    : taskSummaryQuery.isError || !taskMetrics
      ? { status: "unavailable" }
      : {
          status: "ready",
          count: taskMetrics.atRisk,
          overdue: taskMetrics.overdue,
          upcoming: taskMetrics.dueNext7Days,
        };

  const knowledgeGapsInsight: KnowledgeGapInsightState =
    gapAvailability.isLoading || (gapFeatureEnabled && gapFindings.isLoading)
      ? { status: "loading" }
      : !gapFeatureEnabled ||
          gapAvailability.isError ||
          gapFindings.isError ||
          !gapFindings.data
        ? { status: "unavailable" }
        : {
            status: "ready",
            count:
              gapFindings.data.visibleSummary.active +
              gapFindings.data.visibleSummary.reopened,
          };

  const openHandoversInsight: HandoverInsightState = openHandoversQuery.isLoading
    ? { status: "loading" }
    : openHandoversQuery.isError || !openHandoversQuery.data
      ? { status: "unavailable" }
      : {
          status: "ready",
          count:
            openHandoversQuery.data.summary?.open ??
            openHandoversQuery.data.data.filter(
              (handover) => handover.status === "OPEN",
            ).length,
          overdueCount:
            openHandoversQuery.data.summary?.overdue ??
            openHandoversQuery.data.data.filter(
              (handover) => handover.status === "OPEN" && handover.overdue,
            ).length,
        };

  // Show the first items as soon as any source has them; never flash "empty"
  // while another source may still add some.
  const activityLoading =
    recentActivity.length === 0 && (!primaryDataSettled || tasksQuery.isLoading);
  const activityError =
    tasksQuery.isError && documentsQuery.isError && notesQuery.isError;

  return (
    <div className="space-y-4 sm:space-y-5">
      <ProjectOverviewKpiStrip
        projectId={projectId}
        metrics={taskMetrics}
        isLoading={taskSummaryQuery.isLoading}
        isError={taskSummaryQuery.isError}
      />

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-12">
        <div className="flex min-w-0 flex-col @4xl:col-span-7">
          <ProjectProgressCard
            projectId={projectId}
            metrics={taskMetrics}
            isLoading={taskSummaryQuery.isLoading}
            isError={taskSummaryQuery.isError}
          />
        </div>
        <div className="flex min-w-0 flex-col @4xl:col-span-5">
          <ProjectAiInsightsCard
            projectId={projectId}
            asOf={taskSummaryQuery.data?.asOf}
            atRiskTasks={atRiskTasksInsight}
            knowledgeGaps={knowledgeGapsInsight}
            openHandovers={openHandoversInsight}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-12">
        <div className="flex min-w-0 flex-col @4xl:col-span-7">
          <ProjectMyTasksCard
            projectId={projectId}
            tasks={myTasks}
            isLoading={myTasksQuery.isLoading || currentUserQuery.isLoading}
            isError={myTasksQuery.isError}
          />
        </div>
        <div className="flex min-w-0 flex-col @4xl:col-span-5">
          <ProjectRecentActivityCard
            items={recentActivity}
            isLoading={activityLoading}
            isError={activityError}
          />
        </div>
      </div>
    </div>
  );
}
