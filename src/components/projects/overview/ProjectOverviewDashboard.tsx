"use client";

import { useMemo } from "react";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import { useHandoversQuery } from "@/lib/queries/handovers/useHandovers";
import {
  useKnowledgeGapAvailabilityQuery,
  useKnowledgeGapFindingsQuery,
} from "@/lib/queries/knowledge-gap/useKnowledgeGaps";
import {
  useProjectTasksQuery,
  useProjectTaskSummaryQuery,
} from "@/lib/queries/tasks/useTasks";
import {
  useDocumentsQuery,
  useProjectTaskNotesQuery,
} from "@/lib/queries/work-notes/useWorkNotes";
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

export interface ProjectOverviewDashboardProps {
  projectId: string;
  memberMap: ReadonlyMap<string, OverviewMemberInfo>;
}

export default function ProjectOverviewDashboard({
  projectId,
  memberMap,
}: ProjectOverviewDashboardProps) {
  const currentUserQuery = useCurrentUserQuery();
  const taskSummaryQuery = useProjectTaskSummaryQuery(projectId);
  const tasksQuery = useProjectTasksQuery(projectId);
  const documentsQuery = useDocumentsQuery(projectId, "ALL", 1);
  const notesQuery = useProjectTaskNotesQuery(projectId, 1, "ALL");
  const gapAvailability = useKnowledgeGapAvailabilityQuery(projectId, true);
  const gapFeatureEnabled =
    gapAvailability.data?.features?.KNOWLEDGE_GAP === true;
  const gapFindings = useKnowledgeGapFindingsQuery(
    projectId,
    undefined,
    gapFeatureEnabled,
  );
  const openHandoversQuery = useHandoversQuery(
    projectId,
    { status: "OPEN", limit: 20 },
    { enabled: true },
  );

  const taskMetrics = useMemo(
    () => deriveTaskMetrics(taskSummaryQuery.data),
    [taskSummaryQuery.data],
  );

  const myTasks = useMemo(
    () => selectMyTasks(tasksQuery.data?.items, currentUserQuery.data?.id, 5),
    [tasksQuery.data?.items, currentUserQuery.data?.id],
  );

  const recentActivity = useMemo(
    () =>
      buildRecentActivityFeed({
        projectId,
        tasks: tasksQuery.data?.items,
        documents: documentsQuery.data?.data,
        notes: notesQuery.data?.data,
        memberMap,
        limit: 5,
      }),
    [
      projectId,
      tasksQuery.data?.items,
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

  const activityLoading =
    tasksQuery.isLoading && documentsQuery.isLoading && notesQuery.isLoading;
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
            isLoading={tasksQuery.isLoading || currentUserQuery.isLoading}
            isError={tasksQuery.isError}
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
