"use client";

import { useRef } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import {
  acceptHandoverPackage,
  acceptOptionalHandoverGap,
  acknowledgeHandoverItem,
  askHandoverQuestion,
  autoBundleHandover,
  cancelHandover,
  canonicalizeCommandIntent,
  completeHandover,
  createHandover,
  formatHandoverEtag,
  generateHandoverDraft,
  generateIdempotencyKey,
  getHandover,
  getHandoverCandidates,
  getHandoverDraft,
  getHandoverJob,
  getHandoverRevision,
  getHandoverTaskTransfer,
  type HandoverListFilter,
  listHandoverFollowUps,
  listHandoverItemEvidence,
  listHandovers,
  listHandoverTaskTransfers,
  preflightAutoBundleHandover,
  preflightDepartingPreview,
  previewDepartingMember,
  proposeHandoverSources,
  publishHandoverRevision,
  quickAcceptHandover,
  quickTransferHandoverTasks,
  reconcileHandoverTaskTransfer,
  replaceHandoverDraft,
  resolveHandoverFollowUp,
  retryHandoverJob,
  reviewHandoverEvidence,
  setHandoverCoordinator,
  setHandoverSuccessor,
  startHandoverTaskTransfer,
  submitHandoverEvidence,
  updateHandoverMetadata,
} from "./handover.service";
import type {
  AcceptRequestDto,
  AcknowledgeRequestDto,
  AutoBundleHandoverDto,
  AutoBundlePreflightRequestDto,
  CancelRequestDto,
  CompleteRequestDto,
  CreateHandoverDto,
  DepartingPreviewPreflightRequestDto,
  DraftRequestDto,
  GenerateRequestDto,
  HandoverResource,
  JobDto,
  OptionalExceptionDto,
  PublishRequestDto,
  QuestionRequestDto,
  QuickAcceptHandoverDto,
  QuickTransferTasksDto,
  ReconcileTransferDto,
  ResolveFollowUpDto,
  RetryJobDto,
  ReviewEvidenceDto,
  SetCoordinatorDto,
  SetSuccessorDto,
  SourceJobRequestDto,
  StartTransferDto,
  SubmitEvidenceDto,
  UpdateMetadataDto,
} from "./handover.types";

export const handoverKeys = {
  all: ["handovers"] as const,
  project: (projectId: string) => ["handovers", projectId] as const,
  list: (projectId: string, filter: HandoverListFilter) =>
    ["handovers", projectId, "list", filter] as const,
  detail: (projectId: string, handoverId: string) =>
    ["handovers", projectId, "detail", handoverId] as const,
  draft: (projectId: string, handoverId: string) =>
    ["handovers", projectId, "draft", handoverId] as const,
  revision: (projectId: string, handoverId: string, revisionId: string) =>
    ["handovers", projectId, "revision", handoverId, revisionId] as const,
  job: (projectId: string, handoverId: string, jobId: string) =>
    ["handovers", projectId, "job", handoverId, jobId] as const,
  candidates: (projectId: string, handoverId: string, jobId: string) =>
    ["handovers", projectId, "candidates", handoverId, jobId] as const,
  evidence: (projectId: string, handoverId: string, itemId: string) =>
    ["handovers", projectId, "evidence", handoverId, itemId] as const,
  transfers: (projectId: string, handoverId: string) =>
    ["handovers", projectId, "transfers", handoverId] as const,
  transfer: (projectId: string, handoverId: string, transferId: string) =>
    ["handovers", projectId, "transfer", handoverId, transferId] as const,
  followUps: (projectId: string, handoverId: string) =>
    ["handovers", projectId, "followUps", handoverId] as const,
};

export { canonicalizeCommandIntent };

function useCommandIdempotencyKey() {
  const pendingRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const getOrCreateKey = (intent: unknown): string => {
    const fingerprint = canonicalizeCommandIntent(intent);
    if (pendingRef.current && pendingRef.current.fingerprint === fingerprint) {
      return pendingRef.current.key;
    }
    const nextKey = generateIdempotencyKey();
    pendingRef.current = { fingerprint, key: nextKey };
    return nextKey;
  };
  const clearKey = () => {
    pendingRef.current = null;
  };
  return { getOrCreateKey, clearKey };
}

export function useHandoversQuery(
  projectId: string,
  filter: HandoverListFilter = {},
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: handoverKeys.list(projectId, filter),
    enabled: Boolean(projectId) && options.enabled !== false,
    retry: false,
    staleTime: 15_000,
    queryFn: ({ signal }) =>
      listHandovers(
        projectId,
        { ...filter, limit: filter.limit ?? 50 },
        signal,
      ),
  });
}

export function useHandoverDetailQuery(
  projectId: string,
  handoverId: string,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: handoverKeys.detail(projectId, handoverId),
    enabled: Boolean(projectId && handoverId) && options.enabled !== false,
    retry: false,
    staleTime: 15_000,
    queryFn: ({ signal }) => getHandover(projectId, handoverId, signal),
  });
}

export function useHandoverDraftQuery(
  projectId: string,
  handoverId: string,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: handoverKeys.draft(projectId, handoverId),
    enabled: Boolean(projectId && handoverId) && options.enabled !== false,
    retry: false,
    staleTime: 15_000,
    queryFn: ({ signal }) => getHandoverDraft(projectId, handoverId, signal),
  });
}

export function useHandoverRevisionQuery(
  projectId: string,
  handoverId: string,
  revisionId: string | null | undefined,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: handoverKeys.revision(projectId, handoverId, revisionId ?? ""),
    enabled:
      Boolean(projectId && handoverId && revisionId) &&
      options.enabled !== false,
    retry: false,
    staleTime: 15_000,
    queryFn: ({ signal }) =>
      getHandoverRevision(projectId, handoverId, revisionId!, signal),
  });
}

export function useHandoverJobQuery(
  projectId: string,
  handoverId: string,
  jobId: string | null | undefined,
  options: { enabled?: boolean; refetchIntervalMs?: number | false } = {},
) {
  return useQuery<JobDto>({
    queryKey: handoverKeys.job(projectId, handoverId, jobId ?? ""),
    enabled:
      Boolean(projectId && handoverId && jobId) && options.enabled !== false,
    retry: false,
    staleTime: 5_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      if (typeof document !== "undefined" && document.hidden) {
        return false;
      }
      const state = query.state.data?.state;
      if (state === "PENDING" || state === "RUNNING") {
        if (options.refetchIntervalMs !== undefined) {
          return options.refetchIntervalMs;
        }
        const pollCount = Math.max(0, query.state.dataUpdateCount - 1);
        return Math.min(10_000, 2_000 * Math.pow(1.5, Math.min(pollCount, 4)));
      }
      return false;
    },
    queryFn: ({ signal }) =>
      getHandoverJob(projectId, handoverId, jobId!, signal),
  });
}

export function useHandoverCandidatesQuery(
  projectId: string,
  handoverId: string,
  jobId: string | null | undefined,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: handoverKeys.candidates(projectId, handoverId, jobId ?? ""),
    enabled:
      Boolean(projectId && handoverId && jobId) && options.enabled !== false,
    retry: false,
    staleTime: 15_000,
    queryFn: ({ signal }) =>
      getHandoverCandidates(projectId, handoverId, jobId!, signal),
  });
}

export function useHandoverItemEvidenceQuery(
  projectId: string,
  handoverId: string,
  itemId: string | null | undefined,
  options: { enabled?: boolean } = {},
) {
  return useQuery<Awaited<ReturnType<typeof listHandoverItemEvidence>>>({
    queryKey: handoverKeys.evidence(projectId, handoverId, itemId ?? ""),
    enabled:
      Boolean(projectId && handoverId && itemId) && options.enabled !== false,
    retry: false,
    staleTime: (query) => (query.state.status === "error" ? 0 : 15_000),
    queryFn: ({ signal }) =>
      listHandoverItemEvidence(projectId, handoverId, itemId!, signal),
  });
}

export function useHandoverTransfersQuery(
  projectId: string,
  handoverId: string,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: handoverKeys.transfers(projectId, handoverId),
    enabled: Boolean(projectId && handoverId) && options.enabled !== false,
    retry: false,
    staleTime: 15_000,
    queryFn: ({ signal }) =>
      listHandoverTaskTransfers(projectId, handoverId, signal),
  });
}

export function useHandoverTransferQuery(
  projectId: string,
  handoverId: string,
  transferId: string | null | undefined,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: handoverKeys.transfer(projectId, handoverId, transferId ?? ""),
    enabled:
      Boolean(projectId && handoverId && transferId) &&
      options.enabled !== false,
    retry: false,
    staleTime: 15_000,
    queryFn: ({ signal }) =>
      getHandoverTaskTransfer(projectId, handoverId, transferId!, signal),
  });
}

export function useHandoverFollowUpsQuery(
  projectId: string,
  handoverId: string,
  options: { enabled?: boolean } = {},
) {
  return useInfiniteQuery({
    queryKey: handoverKeys.followUps(projectId, handoverId),
    enabled: Boolean(projectId && handoverId) && options.enabled !== false,
    retry: false,
    staleTime: 15_000,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      listHandoverFollowUps(
        projectId,
        handoverId,
        { cursor: pageParam, limit: 50 },
        signal,
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

function useInvalidateHandoverScope(projectId: string) {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({
      queryKey: handoverKeys.project(projectId),
    });
  };
}

export function useCreateHandoverMutation(projectId: string) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (input: CreateHandoverDto) =>
      createHandover(
        projectId,
        input,
        getOrCreateKey({ op: "createHandover", projectId, input }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useUpdateHandoverMetadataMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: UpdateMetadataDto }) =>
      updateHandoverMetadata(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "updateMetadata", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useSetHandoverSuccessorMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: SetSuccessorDto }) =>
      setHandoverSuccessor(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "setSuccessor", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useSetHandoverCoordinatorMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: SetCoordinatorDto }) =>
      setHandoverCoordinator(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "setCoordinator", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useReplaceHandoverDraftMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: DraftRequestDto }) =>
      replaceHandoverDraft(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "replaceDraft", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useProposeHandoverSourcesMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: SourceJobRequestDto }) =>
      proposeHandoverSources(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "proposeSources", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useGenerateHandoverDraftMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: GenerateRequestDto }) =>
      generateHandoverDraft(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "generateDraft", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useRetryHandoverJobMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      jobId: string;
      etag: string;
      input: RetryJobDto;
    }) =>
      retryHandoverJob(
        projectId,
        handoverId,
        vars.jobId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "retryJob", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function usePublishHandoverRevisionMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: PublishRequestDto }) =>
      publishHandoverRevision(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "publishRevision", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useAcceptHandoverPackageMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: AcceptRequestDto }) =>
      acceptHandoverPackage(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "acceptPackage", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useAskHandoverQuestionMutation(
  projectId: string,
  handoverId: string,
) {
  return useMutation({
    mutationFn: (input: QuestionRequestDto) =>
      askHandoverQuestion(projectId, handoverId, input),
  });
}

export function useAcknowledgeHandoverItemMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      itemId: string;
      etag: string;
      input: AcknowledgeRequestDto;
    }) =>
      acknowledgeHandoverItem(
        projectId,
        handoverId,
        vars.itemId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "acknowledgeItem", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useSubmitHandoverEvidenceMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      itemId: string;
      etag: string;
      input: SubmitEvidenceDto;
    }) =>
      submitHandoverEvidence(
        projectId,
        handoverId,
        vars.itemId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "submitEvidence", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useReviewHandoverEvidenceMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      itemId: string;
      evidenceId: string;
      etag: string;
      input: ReviewEvidenceDto;
    }) =>
      reviewHandoverEvidence(
        projectId,
        handoverId,
        vars.itemId,
        vars.evidenceId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "reviewEvidence", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useAcceptOptionalHandoverGapMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      itemId: string;
      etag: string;
      input: OptionalExceptionDto;
    }) =>
      acceptOptionalHandoverGap(
        projectId,
        handoverId,
        vars.itemId,
        vars.etag,
        vars.input,
        getOrCreateKey({
          op: "acceptOptionalGap",
          projectId,
          handoverId,
          vars,
        }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useStartHandoverTaskTransferMutation(
  projectId: string,
  handoverId: string,
) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: StartTransferDto }) =>
      startHandoverTaskTransfer(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "startTransfer", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
      await queryClient.invalidateQueries({
        queryKey: ["tasks", "project", projectId],
      });
    },
  });
}

export function useReconcileHandoverTaskTransferMutation(
  projectId: string,
  handoverId: string,
) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      transferId: string;
      etag: string;
      input: ReconcileTransferDto;
    }) =>
      reconcileHandoverTaskTransfer(
        projectId,
        handoverId,
        vars.transferId,
        vars.etag,
        vars.input,
        getOrCreateKey({
          op: "reconcileTransfer",
          projectId,
          handoverId,
          vars,
        }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
      await queryClient.invalidateQueries({
        queryKey: ["tasks", "project", projectId],
      });
    },
  });
}

export function useCompleteHandoverMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: CompleteRequestDto }) =>
      completeHandover(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "completeHandover", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useCancelHandoverMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: { etag: string; input: CancelRequestDto }) =>
      cancelHandover(
        projectId,
        handoverId,
        vars.etag,
        vars.input,
        getOrCreateKey({ op: "cancelHandover", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}

export function useResolveHandoverFollowUpMutation(
  projectId: string,
  handoverId: string,
) {
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      followupId: string;
      followupEtag: string;
      input: ResolveFollowUpDto;
    }) =>
      resolveHandoverFollowUp(
        projectId,
        handoverId,
        vars.followupId,
        vars.followupEtag,
        vars.input,
        getOrCreateKey({ op: "resolveFollowUp", projectId, handoverId, vars }),
      ),
    onSuccess: async () => {
      clearKey();
      await invalidate();
    },
  });
}


export function useDepartingMemberPreviewQuery(
  projectId: string,
  departingUserId: string | null | undefined,
  options?: {
    enabled?: boolean;
    successorUserId?: string | null;
    handoverId?: string | null;
  },
) {
  const cleanId = departingUserId?.trim() ?? "";
  const cleanSuccessorId = options?.successorUserId?.trim() ?? "";
  const cleanHandoverId = options?.handoverId?.trim() ?? "";
  return useQuery({
    queryKey: [
      ...handoverKeys.project(projectId),
      "departingPreview",
      cleanId,
      cleanSuccessorId,
      cleanHandoverId,
    ] as const,
    queryFn: ({ signal }) =>
      cleanSuccessorId || cleanHandoverId
        ? previewDepartingMember(
            projectId,
            cleanId,
            {
              ...(cleanSuccessorId ? { successorUserId: cleanSuccessorId } : {}),
              ...(cleanHandoverId ? { handoverId: cleanHandoverId } : {}),
            },
            signal,
          )
        : previewDepartingMember(projectId, cleanId, signal),
    enabled: Boolean(
      projectId && /^[a-f0-9]{24}$/i.test(cleanId) && (options?.enabled ?? true),
    ),
    retry: false,
    staleTime: 30_000,
  });
}

export function useDepartingPreviewPreflightQuery(
  projectId: string,
  input: DepartingPreviewPreflightRequestDto | null | undefined,
  options?: {
    enabled?: boolean;
  },
) {
  const cleanDepartingId = input?.departingUserId?.trim() ?? "";
  const cleanSuccessorId = input?.successorUserId?.trim() ?? "";
  const canonicalTaskIds =
    input?.taskIds !== undefined ? [...input.taskIds].sort() : null;
  const canonicalSources =
    input?.selectedSources !== undefined
      ? [...input.selectedSources]
          .map((src) => ({
            kind: src.kind,
            id: src.id,
            version: String(src.version),
          }))
          .sort((a, b) =>
            `${a.kind}:${a.id}:${a.version}`.localeCompare(
              `${b.kind}:${b.id}:${b.version}`,
            ),
          )
      : null;

  return useQuery({
    queryKey: [
      ...handoverKeys.project(projectId),
      "departingPreviewPreflight",
      cleanDepartingId,
      cleanSuccessorId,
      canonicalTaskIds,
      canonicalSources,
    ] as const,
    queryFn: ({ signal }) =>
      preflightDepartingPreview(
        projectId,
        {
          departingUserId: cleanDepartingId,
          successorUserId: cleanSuccessorId || null,
          ...(input?.taskIds !== undefined ? { taskIds: input.taskIds } : {}),
          ...(input?.selectedSources !== undefined
            ? { selectedSources: input.selectedSources }
            : {}),
        },
        signal,
      ),
    enabled: Boolean(
      projectId &&
        /^[a-f0-9]{24}$/i.test(cleanDepartingId) &&
        (options?.enabled ?? true),
    ),
    retry: false,
    staleTime: 0,
  });
}

export function usePreflightAutoBundleMutation(
  projectId: string,
  handoverId: string,
) {
  return useMutation({
    mutationFn: (vars?: {
      input?: AutoBundlePreflightRequestDto;
      overrideHandoverId?: string;
    }) => {
      const targetId = vars?.overrideHandoverId ?? handoverId;
      return preflightAutoBundleHandover(projectId, targetId, vars?.input ?? {});
    },
  });
}

function isDefinitiveClientMutationError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    ![408, 425, 429].includes(error.status)
  );
}

export function useAutoBundleHandoverMutation(
  projectId: string,
  handoverId: string,
) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      etag: string;
      input?: AutoBundleHandoverDto;
      overrideHandoverId?: string;
      idempotencyKey?: string;
    }) => {
      const targetId = vars.overrideHandoverId ?? handoverId;
      const key =
        vars.idempotencyKey ??
        getOrCreateKey({
          op: "autoBundle",
          projectId,
          handoverId: targetId,
          input: vars.input ?? {},
          etag: vars.etag,
        });
      return autoBundleHandover(
        projectId,
        targetId,
        vars.etag,
        vars.input ?? {},
        key,
      );
    },
    onError: (error) => {
      if (isDefinitiveClientMutationError(error)) {
        clearKey();
      }
    },
    onSuccess: async (result, vars) => {
      clearKey();
      const targetId = vars.overrideHandoverId ?? handoverId;
      if (result.data?.handover) {
        const resource: HandoverResource = {
          detail: result.data,
          etag:
            result.etag ??
            formatHandoverEtag(
              result.data.handover.id,
              result.data.handover.version,
            ),
        };
        queryClient.setQueryData(
          handoverKeys.detail(projectId, targetId),
          resource,
        );
        await queryClient.invalidateQueries({
          queryKey: handoverKeys.project(projectId),
          predicate: (query) =>
            query.queryKey[2] !== "detail" || query.queryKey[3] !== targetId,
        });
      } else {
        await invalidate();
      }
    },
  });
}

export function useQuickAcceptHandoverMutation(
  projectId: string,
  handoverId: string,
) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      etag: string;
      input?: QuickAcceptHandoverDto;
      idempotencyKey?: string;
    }) => {
      const key =
        vars.idempotencyKey ??
        getOrCreateKey({
          op: "quickAccept",
          projectId,
          handoverId,
          input: vars.input ?? {},
          etag: vars.etag,
        });
      return quickAcceptHandover(
        projectId,
        handoverId,
        vars.etag,
        vars.input ?? {},
        key,
      );
    },
    onError: (error) => {
      if (isDefinitiveClientMutationError(error)) {
        clearKey();
      }
    },
    onSuccess: async (result) => {
      clearKey();
      if (result.data?.handover) {
        const resource: HandoverResource = {
          detail: result.data,
          etag:
            result.etag ??
            formatHandoverEtag(
              result.data.handover.id,
              result.data.handover.version,
            ),
        };
        queryClient.setQueryData(
          handoverKeys.detail(projectId, handoverId),
          resource,
        );
        await queryClient.invalidateQueries({
          queryKey: handoverKeys.project(projectId),
          predicate: (query) =>
            query.queryKey[2] !== "detail" || query.queryKey[3] !== handoverId,
        });
      } else {
        await invalidate();
      }
    },
  });
}

export function useQuickTransferHandoverTasksMutation(
  projectId: string,
  handoverId: string,
) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateHandoverScope(projectId);
  const { getOrCreateKey, clearKey } = useCommandIdempotencyKey();
  return useMutation({
    mutationFn: (vars: {
      etag: string;
      input?: QuickTransferTasksDto;
      idempotencyKey?: string;
    }) => {
      const key =
        vars.idempotencyKey ??
        getOrCreateKey({
          op: "quickTransfer",
          projectId,
          handoverId,
          input: vars.input ?? {},
          etag: vars.etag,
        });
      return quickTransferHandoverTasks(
        projectId,
        handoverId,
        vars.etag,
        vars.input ?? {},
        key,
      );
    },
    onError: (error) => {
      if (isDefinitiveClientMutationError(error)) {
        clearKey();
      }
    },
    onSuccess: async () => {
      clearKey();
      await invalidate();
      await queryClient.invalidateQueries({
        queryKey: ["tasks", "project", projectId],
      });
    },
  });
}
