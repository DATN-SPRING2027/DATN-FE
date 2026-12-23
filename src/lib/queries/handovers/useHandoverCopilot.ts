"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  askHandoverCopilot,
  generateHandoverCopilotPlan,
  getHandoverCopilotWorkspace,
  getProjectAiFeatures,
  reviewHandoverCopilotPlan,
  submitHandoverCopilotClarification,
  updateHandoverCopilotReadingProgress,
} from "./handover-copilot.service";
import type {
  CopilotAskRequestDto,
  GenerateCopilotPlanRequestDto,
  ReviewCopilotPlanRequestDto,
  SubmitCopilotClarificationRequestDto,
  UpdateReadingProgressRequestDto,
} from "./handover-copilot.types";
import { handoverKeys } from "./useHandovers";

/**
 * Principal-, org-, project-, handover-, revision-, and assignment-scoped query keys
 * (SHARED_AI_CONTRACT_V1 §9.3 & T-ALL-06: zero cross-user / cross-epoch cache reuse).
 */
export const handoverCopilotKeys = {
  aiFeatures: (
    userId: string,
    organizationId: string,
    projectId: string,
  ) => ["ai-features", userId, organizationId, projectId] as const,
  workspaceRoot: (
    userId: string,
    organizationId: string,
    projectId: string,
    handoverId: string,
  ) =>
    [
      "handover-copilot",
      userId,
      organizationId,
      projectId,
      handoverId,
    ] as const,
  workspace: (params: {
    userId: string;
    organizationId: string;
    projectId: string;
    handoverId: string;
    revisionId: string | null;
    assignmentVersion: number;
  }) =>
    [
      "handover-copilot",
      params.userId,
      params.organizationId,
      params.projectId,
      params.handoverId,
      params.revisionId ?? "none",
      params.assignmentVersion,
    ] as const,
};

export function useProjectAiFeaturesQuery(
  projectId: string,
  options?: {
    userId?: string;
    organizationId?: string;
    enabled?: boolean;
  },
) {
  const userId = options?.userId?.trim() || "anonymous";
  const organizationId = options?.organizationId?.trim() || "unknown-org";
  return useQuery({
    queryKey: handoverCopilotKeys.aiFeatures(userId, organizationId, projectId),
    queryFn: ({ signal }) => getProjectAiFeatures(projectId, signal),
    enabled: Boolean(projectId) && (options?.enabled ?? true),
    staleTime: 60_000,
    retry: false,
  });
}

export function useHandoverCopilotWorkspaceQuery(params: {
  userId: string;
  organizationId: string;
  projectId: string;
  handoverId: string;
  revisionId: string | null;
  assignmentVersion: number;
  enabled: boolean;
}) {
  return useQuery({
    queryKey: handoverCopilotKeys.workspace(params),
    queryFn: ({ signal }) =>
      getHandoverCopilotWorkspace(params.projectId, params.handoverId, signal),
    enabled: Boolean(params.projectId && params.handoverId) && params.enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useGenerateHandoverCopilotPlanMutation(params: {
  userId: string;
  organizationId: string;
  projectId: string;
  handoverId: string;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: GenerateCopilotPlanRequestDto;
      idempotencyKey?: string;
    }) =>
      generateHandoverCopilotPlan(
        params.projectId,
        params.handoverId,
        input,
        idempotencyKey,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: handoverCopilotKeys.workspaceRoot(
          params.userId,
          params.organizationId,
          params.projectId,
          params.handoverId,
        ),
      });
    },
  });
}

export function useReviewHandoverCopilotPlanMutation(params: {
  userId: string;
  organizationId: string;
  projectId: string;
  handoverId: string;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      planId,
      input,
      idempotencyKey,
    }: {
      planId: string;
      input: ReviewCopilotPlanRequestDto;
      idempotencyKey?: string;
    }) =>
      reviewHandoverCopilotPlan(
        params.projectId,
        params.handoverId,
        planId,
        input,
        idempotencyKey,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: handoverCopilotKeys.workspaceRoot(
          params.userId,
          params.organizationId,
          params.projectId,
          params.handoverId,
        ),
      });
    },
  });
}

export function useUpdateCopilotReadingProgressMutation(params: {
  userId: string;
  organizationId: string;
  projectId: string;
  handoverId: string;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      planId,
      input,
    }: {
      planId: string;
      input: UpdateReadingProgressRequestDto;
    }) =>
      updateHandoverCopilotReadingProgress(
        params.projectId,
        params.handoverId,
        planId,
        input,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: handoverCopilotKeys.workspaceRoot(
          params.userId,
          params.organizationId,
          params.projectId,
          params.handoverId,
        ),
      });
    },
  });
}

export function useSubmitCopilotClarificationMutation(params: {
  userId: string;
  organizationId: string;
  projectId: string;
  handoverId: string;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      etag,
      input,
      idempotencyKey,
    }: {
      etag: string;
      input: SubmitCopilotClarificationRequestDto;
      idempotencyKey?: string;
    }) =>
      submitHandoverCopilotClarification(
        params.projectId,
        params.handoverId,
        etag,
        input,
        idempotencyKey,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: handoverCopilotKeys.workspaceRoot(
          params.userId,
          params.organizationId,
          params.projectId,
          params.handoverId,
        ),
      });
      void queryClient.invalidateQueries({
        queryKey: handoverKeys.detail(params.projectId, params.handoverId),
      });
      void queryClient.invalidateQueries({
        queryKey: handoverKeys.project(params.projectId),
      });
    },
  });
}

export function useAskHandoverCopilotMutation(
  projectId: string,
  handoverId: string,
) {
  return useMutation({
    mutationFn: ({
      input,
      signal,
    }: {
      input: CopilotAskRequestDto;
      signal?: AbortSignal;
    }) => askHandoverCopilot(projectId, handoverId, input, signal),
  });
}
