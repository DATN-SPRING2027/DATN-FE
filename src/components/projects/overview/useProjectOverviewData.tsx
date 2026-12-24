"use client";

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

export const RECENT_ACTIVITY_LIMIT = 5;
// Documents are listed by updatedAt, so one feed's worth is always enough. Notes
// are listed by createdAt; the margin keeps recently edited older notes visible.
const RECENT_DOCUMENTS_PAGE_SIZE = RECENT_ACTIVITY_LIMIT;
const RECENT_NOTES_PAGE_SIZE = 20;
const MY_TASKS_FILTER = { assigneeId: "me" };

/** Every request the Overview needs from the project id alone. */
export function useProjectOverviewData(projectId: string) {
  const currentUserQuery = useCurrentUserQuery();
  const taskSummaryQuery = useProjectTaskSummaryQuery(projectId);
  const myTasksQuery = useProjectTasksQuery(projectId, MY_TASKS_FILTER);
  const documentsQuery = useDocumentsQuery(
    projectId,
    "ALL",
    1,
    RECENT_DOCUMENTS_PAGE_SIZE,
  );
  const notesQuery = useProjectTaskNotesQuery(
    projectId,
    1,
    "ALL",
    undefined,
    RECENT_NOTES_PAGE_SIZE,
  );
  // The full task list spans several sequential pages and only feeds recent
  // activity, so it waits until the visible cards have their own data.
  const primaryDataSettled =
    !taskSummaryQuery.isLoading &&
    !myTasksQuery.isLoading &&
    !documentsQuery.isLoading &&
    !notesQuery.isLoading;
  const tasksQuery = useProjectTasksQuery(projectId, undefined, {
    enabled: primaryDataSettled,
  });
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

  return {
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
  };
}

/**
 * Starts the Overview requests while the Project itself is still loading. Keep it
 * mounted next to the page: unmounting the last observer cancels its request.
 * Each endpoint authorizes the Project on its own.
 */
export function ProjectOverviewPreload({ projectId }: { projectId: string }) {
  useProjectOverviewData(projectId);
  return null;
}
