"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import {
  createKnowledgeGapRecord,
  explainKnowledgeGapFinding,
  fetchKnowledgeGapFindings,
  fetchKnowledgeGapRecords,
  fetchProjectAiFeatureAvailability,
  recheckKnowledgeGapFinding,
  remediateKnowledgeGapFinding,
  resolveKnowledgeGapRecord,
  triggerKnowledgeGapDetection,
  updateKnowledgeGapRecord,
} from "./knowledge-gap.service";
import type {
  Datn413GapReason,
  Datn413GapReferenceInput,
  Datn413GapStatus,
  KnowledgeGapFilters,
  KnowledgeGapRemediationActionType,
  KnowledgeGapSeverity,
} from "./knowledge-gap.types";

/**
 * Principal- and scope-isolated query keys (SHARED_AI_CONTRACT_V1 §9, C06).
 */
export const knowledgeGapQueryKeys = {
  all: ["knowledge-gap"] as const,
  availability: (userId: string, organizationId: string, projectId: string) =>
    ["knowledge-gap", "availability", userId, organizationId, projectId] as const,
  findings: (
    userId: string,
    organizationId: string,
    projectId: string,
    filters?: KnowledgeGapFilters,
  ) =>
    [
      "knowledge-gap",
      "findings",
      userId,
      organizationId,
      projectId,
      filters?.handoverId ?? null,
      filters?.ruleId ?? "",
      filters?.severity ?? "",
      filters?.statusClass ?? "",
      filters?.lifecycleState ?? "ALL",
    ] as const,
  records: (
    userId: string,
    organizationId: string,
    projectId: string,
    status?: Datn413GapStatus,
  ) =>
    [
      "knowledge-gap",
      "records",
      userId,
      organizationId,
      projectId,
      status ?? "ALL",
    ] as const,
};

function useScopeIdentity() {
  const userQuery = useCurrentUserQuery();
  return {
    userId: userQuery.data?.id ?? "anonymous",
    organizationId: userQuery.data?.organizationId ?? "none",
    authenticated: Boolean(userQuery.data?.id),
  };
}

export function useKnowledgeGapAvailabilityQuery(
  projectId: string,
  enabled = true,
) {
  const scope = useScopeIdentity();
  return useQuery({
    queryKey: knowledgeGapQueryKeys.availability(
      scope.userId,
      scope.organizationId,
      projectId,
    ),
    queryFn: ({ signal }) =>
      fetchProjectAiFeatureAvailability(projectId, signal),
    enabled: enabled && scope.authenticated && Boolean(projectId),
    staleTime: 30_000,
    retry: false,
  });
}

export function useKnowledgeGapFindingsQuery(
  projectId: string,
  filters?: KnowledgeGapFilters,
  enabled = true,
) {
  const scope = useScopeIdentity();
  return useQuery({
    queryKey: knowledgeGapQueryKeys.findings(
      scope.userId,
      scope.organizationId,
      projectId,
      filters,
    ),
    queryFn: ({ signal }) =>
      fetchKnowledgeGapFindings(projectId, filters, signal),
    enabled: enabled && scope.authenticated && Boolean(projectId),
    retry: false,
  });
}

export function useHandoverKnowledgeGapsQuery(
  projectId: string,
  handoverId: string,
  enabled = true,
) {
  return useKnowledgeGapFindingsQuery(
    projectId,
    { handoverId, lifecycleState: "ALL" },
    enabled && Boolean(handoverId),
  );
}

export function useKnowledgeGapRecordsQuery(
  projectId: string,
  status?: Datn413GapStatus,
  enabled = true,
) {
  const scope = useScopeIdentity();
  return useQuery({
    queryKey: knowledgeGapQueryKeys.records(
      scope.userId,
      scope.organizationId,
      projectId,
      status,
    ),
    queryFn: ({ signal }) =>
      fetchKnowledgeGapRecords(projectId, status ? { status } : undefined, signal),
    enabled: enabled && scope.authenticated && Boolean(projectId),
    retry: false,
  });
}

export function useRunKnowledgeGapDetectionMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload?: { handoverId?: string }) =>
      triggerKnowledgeGapDetection(projectId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: knowledgeGapQueryKeys.all,
      });
    },
  });
}

export function useRecheckKnowledgeGapFindingMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (findingId: string) =>
      recheckKnowledgeGapFinding(projectId, findingId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: knowledgeGapQueryKeys.all,
      });
    },
  });
}

export function useExplainKnowledgeGapFindingMutation(projectId: string) {
  return useMutation({
    mutationFn: (findingId: string) =>
      explainKnowledgeGapFinding(projectId, findingId),
  });
}

export function useRemediateKnowledgeGapFindingMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      findingId: string;
      action: KnowledgeGapRemediationActionType;
      expectedVersion: number;
      title?: string;
      description?: string;
      reason?: Datn413GapReason;
      assigneeId?: string;
      idempotencyKey?: string;
    }) =>
      remediateKnowledgeGapFinding(
        projectId,
        input.findingId,
        {
          action: input.action,
          expectedVersion: input.expectedVersion,
          title: input.title,
          description: input.description,
          reason: input.reason,
          assigneeId: input.assigneeId,
        },
        input.idempotencyKey,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: knowledgeGapQueryKeys.all,
      });
    },
  });
}

export function useCreateKnowledgeGapRecordMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      title: string;
      description: string;
      reason: Datn413GapReason;
      severity: KnowledgeGapSeverity;
      sourceFindingId?: string;
      references?: readonly Datn413GapReferenceInput[];
      idempotencyKey?: string;
    }) =>
      createKnowledgeGapRecord(
        projectId,
        {
          title: input.title,
          description: input.description,
          reason: input.reason,
          severity: input.severity,
          sourceFindingId: input.sourceFindingId,
          references: input.references,
        },
        input.idempotencyKey,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: knowledgeGapQueryKeys.all,
      });
    },
  });
}

export function useUpdateKnowledgeGapRecordMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      recordId: string;
      expectedVersion: number;
      title?: string;
      description?: string;
      status?: "OPEN" | "IN_PROGRESS";
      assignedToUserId?: string | null;
    }) =>
      updateKnowledgeGapRecord(projectId, input.recordId, {
        expectedVersion: input.expectedVersion,
        title: input.title,
        description: input.description,
        status: input.status,
        assignedToUserId: input.assignedToUserId,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: knowledgeGapQueryKeys.all,
      });
    },
  });
}

export function useResolveKnowledgeGapRecordMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      recordId: string;
      expectedVersion: number;
      resolutionNote: string;
      references?: readonly Datn413GapReferenceInput[];
    }) =>
      resolveKnowledgeGapRecord(projectId, input.recordId, {
        expectedVersion: input.expectedVersion,
        resolutionNote: input.resolutionNote,
        references: input.references,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: knowledgeGapQueryKeys.all,
      });
    },
  });
}
