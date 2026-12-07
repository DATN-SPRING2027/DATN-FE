"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { csrfHeaders, workNoteKeys } from "./useWorkNotes";

export type WorkReportAiMode = "LLM_HYBRID" | "SYMBOLIC_FALLBACK";
export type WorkReportAiLanguage = "vi" | "en";

export type DriftClaimVerdict =
  | "VERIFIED"
  | "STATUS_CONFLICT"
  | "HIDDEN_BLOCKER"
  | "LOW_EVIDENCE";

export type WorkReportVerificationStatus =
  | "PENDING"
  | "COMPLETED"
  | "BLOCKED_SENSITIVE_DATA"
  | "EVIDENCE_UNAVAILABLE"
  | "FAILED";

export type WorkReportOverallVerdict =
  | "PENDING"
  | "ALIGNED"
  | "NEEDS_ATTENTION"
  | "HIGH_DRIFT";

export type DriftVerificationCounts = Readonly<{
  verified: number;
  statusConflict: number;
  hiddenBlocker: number;
  lowEvidence: number;
}>;

export type WorkReportVerificationSummary = Readonly<{
  verificationId?: string;
  reportVersion: number;
  status: WorkReportVerificationStatus;
  overallVerdict: WorkReportOverallVerdict;
  mode?: WorkReportAiMode;
  counts: DriftVerificationCounts;
  verifiedTaskIds: readonly string[];
  queuedAt?: string;
  completedAt?: string;
  errorCode?: string;
}>;

export type WorkReportDraftCitation = Readonly<{
  code: string;
  kind: "TASK" | "NOTE";
  refId: string;
  label: string;
  status?: string;
}>;

export type WorkReportEvidenceSummary = Readonly<{
  tasksTouchedCount: number;
  tasksCompletedCount: number;
  tasksInProgressCount: number;
  tasksBlockedCount: number;
  tasksOverdueCount: number;
  eventsCount: number;
  worklogsCount: number;
  totalLoggedMinutes: number;
  taskNotesCount: number;
}>;

export type WorkReportAutoDraftResult = Readonly<{
  reportId: string;
  projectId: string;
  periodStart: string;
  periodEnd: string;
  title: string;
  contentMarkdown: string;
  citations: readonly WorkReportDraftCitation[];
  evidenceSummary: WorkReportEvidenceSummary;
  mode: WorkReportAiMode;
  language: WorkReportAiLanguage;
  generatedAt: string;
}>;

export type DriftClaimItem = Readonly<{
  id: string;
  claimText: string;
  section: string;
  verdict: Exclude<DriftClaimVerdict, "HIDDEN_BLOCKER">;
  confidence: number;
  explanation: string;
  matchedTaskId?: string;
  matchedTaskKey?: string;
  matchedTaskTitle?: string;
  matchedTaskStatus?: string;
  matchedNoteCode?: string;
  similarityScore?: number;
}>;

export type HiddenBlockerItem = Readonly<{
  taskId: string;
  taskKey: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  isBlocked: boolean;
  isOverdue: boolean;
  reason: string;
}>;

export type WorkReportVerificationRecord = WorkReportVerificationSummary &
  Readonly<{
    id: string;
    organizationId: string;
    projectId: string;
    reportId: string;
    memberUserId: string;
    claims: readonly DriftClaimItem[];
    hiddenBlockers: readonly HiddenBlockerItem[];
    evidenceSummary: WorkReportEvidenceSummary;
    embeddingBackend: "REMOTE_API" | "LOCAL_HASHED_NGRAM";
    createdAt: string;
    updatedAt: string;
  }>;

export type PeriodPulseBlockerCluster = Readonly<{
  id: string;
  clusterTitle: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  memberCount: number;
  affectedMembers: readonly Readonly<{
    memberId: string;
    memberName: string;
    reportId: string;
    snippet: string;
  }>[];
  relatedTasks: readonly Readonly<{
    taskId: string;
    taskKey: string;
    title: string;
    status: string;
  }>[];
  similarityScore: number;
}>;

export type PeriodPulseDriftHighlight = Readonly<{
  reportId: string;
  memberId: string;
  memberName: string;
  overallVerdict: WorkReportOverallVerdict;
  statusConflictCount: number;
  hiddenBlockerCount: number;
  topIssue: string;
}>;

export type PeriodPulseResult = Readonly<{
  projectId: string;
  periodStart: string;
  periodEnd: string;
  mode: WorkReportAiMode;
  embeddingBackend: "REMOTE_API" | "LOCAL_HASHED_NGRAM";
  coverage: Readonly<{
    totalReports: number;
    submittedCount: number;
    approvedCount: number;
    pendingReviewCount: number;
    overdueOrDraftCount: number;
    verifiedReportsCount: number;
  }>;
  blockerClusters: readonly PeriodPulseBlockerCluster[];
  driftHighlights: readonly PeriodPulseDriftHighlight[];
  summaryMarkdown: string;
  leaderDraftSeed: Readonly<{
    title: string;
    contentMarkdown: string;
  }>;
  generatedAt: string;
}>;

function baseReportsPath(projectId: string): string {
  return `/capture/projects/${encodeURIComponent(projectId)}/work-reports`;
}

export const workReportAiKeys = {
  verification: (projectId: string, reportId: string) =>
    [...workNoteKeys.project(projectId), "report", reportId, "ai-verification"] as const,
  periodPulse: (
    projectId: string,
    periodStart: string | undefined,
    language: WorkReportAiLanguage,
  ) =>
    [
      ...workNoteKeys.project(projectId),
      "period-pulse",
      periodStart ?? "CURRENT",
      language,
    ] as const,
};

export const workReportAiApi = {
  generateAutoDraft(
    projectId: string,
    reportId: string,
    language: WorkReportAiLanguage,
  ) {
    return apiClient<WorkReportAutoDraftResult>(
      `${baseReportsPath(projectId)}/${encodeURIComponent(reportId)}/ai/auto-draft`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({ language }),
      },
    );
  },

  async getVerification(
    projectId: string,
    reportId: string,
    signal?: AbortSignal,
  ): Promise<WorkReportVerificationRecord | null> {
    const res = await apiClient<{
      verification: WorkReportVerificationRecord | null;
    }>(
      `${baseReportsPath(projectId)}/${encodeURIComponent(reportId)}/ai/verification`,
      { signal, cache: "no-store" },
    );
    return res.verification ?? null;
  },

  async runVerification(
    projectId: string,
    reportId: string,
    language?: WorkReportAiLanguage,
  ): Promise<WorkReportVerificationRecord> {
    const res = await apiClient<{
      verification: WorkReportVerificationRecord;
    }>(
      `${baseReportsPath(projectId)}/${encodeURIComponent(reportId)}/ai/verification/run`,
      {
        method: "POST",
        headers: csrfHeaders(),
        ...(language ? { body: JSON.stringify({ language }) } : {}),
      },
    );
    return res.verification;
  },

  getPeriodPulse(
    projectId: string,
    options: Readonly<{
      periodStart?: string;
      language?: WorkReportAiLanguage;
      signal?: AbortSignal;
    }> = {},
  ) {
    const params = new URLSearchParams();
    if (options.periodStart) {
      params.set("periodStart", options.periodStart);
    }
    if (options.language) {
      params.set("language", options.language);
    }
    const qs = params.size > 0 ? `?${params.toString()}` : "";
    return apiClient<PeriodPulseResult>(
      `${baseReportsPath(projectId)}/ai/period-pulse${qs}`,
      { signal: options.signal, cache: "no-store" },
    );
  },

  refreshPeriodPulse(
    projectId: string,
    options: Readonly<{
      periodStart?: string;
      language?: WorkReportAiLanguage;
    }> = {},
  ) {
    return apiClient<PeriodPulseResult>(
      `${baseReportsPath(projectId)}/ai/period-pulse/refresh`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({
          ...(options.periodStart ? { periodStart: options.periodStart } : {}),
          ...(options.language ? { language: options.language } : {}),
        }),
      },
    );
  },
};

export function useWorkReportAutoDraftMutation(projectId: string) {
  return useMutation({
    mutationFn: (input: Readonly<{ reportId: string; language: WorkReportAiLanguage }>) =>
      workReportAiApi.generateAutoDraft(projectId, input.reportId, input.language),
  });
}

export function useWorkReportVerificationQuery(
  projectId: string,
  reportId: string,
  enabled: boolean,
  isPendingHint = false,
) {
  return useQuery({
    queryKey: workReportAiKeys.verification(projectId, reportId),
    queryFn: ({ signal }) =>
      workReportAiApi.getVerification(projectId, reportId, signal),
    enabled: Boolean(projectId && reportId && enabled),
    staleTime: 10_000,
    refetchInterval: (query) => {
      const currentStatus = query.state.data?.status;
      if (currentStatus === "PENDING" || (isPendingHint && !currentStatus)) {
        return 2500;
      }
      return false;
    },
  });
}

export function useRunWorkReportVerificationMutation(
  projectId: string,
  reportId: string,
  language?: WorkReportAiLanguage,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      workReportAiApi.runVerification(projectId, reportId, language),
    onSuccess: (record) => {
      queryClient.setQueryData(
        workReportAiKeys.verification(projectId, reportId),
        record,
      );
      void queryClient.invalidateQueries({
        queryKey: workNoteKeys.project(projectId),
      });
    },
  });
}

export function useWorkReportPeriodPulseQuery(
  projectId: string,
  periodStart: string | undefined,
  language: WorkReportAiLanguage,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workReportAiKeys.periodPulse(projectId, periodStart, language),
    queryFn: ({ signal }) =>
      workReportAiApi.getPeriodPulse(projectId, {
        periodStart,
        language,
        signal,
      }),
    enabled: Boolean(projectId && enabled),
    staleTime: 30_000,
  });
}

export function useRefreshWorkReportPeriodPulseMutation(
  projectId: string,
  periodStart: string | undefined,
  language: WorkReportAiLanguage,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      override?: Readonly<{
        periodStart?: string;
        language?: WorkReportAiLanguage;
      }>,
    ) => {
      const targetPeriodStart =
        override && "periodStart" in override
          ? override.periodStart
          : periodStart;
      const targetLanguage = override?.language ?? language;
      return workReportAiApi.refreshPeriodPulse(projectId, {
        periodStart: targetPeriodStart,
        language: targetLanguage,
      });
    },
    onSuccess: (data, variables) => {
      const targetPeriodStart =
        variables && "periodStart" in variables
          ? variables.periodStart
          : periodStart;
      const targetLanguage = variables?.language ?? language;
      queryClient.setQueryData(
        workReportAiKeys.periodPulse(
          projectId,
          targetPeriodStart,
          targetLanguage,
        ),
        data,
      );
    },
  });
}
