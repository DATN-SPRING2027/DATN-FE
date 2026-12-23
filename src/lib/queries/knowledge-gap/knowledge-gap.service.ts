import { apiClient } from "@/lib/api-client";
import type {
  AiFeatureAvailabilityDto,
  Datn413GapReason,
  Datn413GapRecordDto,
  Datn413GapReferenceInput,
  Datn413GapStatus,
  KnowledgeGapDetectionRunResponseDto,
  KnowledgeGapExplanationResponseDto,
  KnowledgeGapFilters,
  KnowledgeGapFindingDto,
  KnowledgeGapListResponseDto,
  KnowledgeGapRecheckResponseDto,
  KnowledgeGapRemediationActionType,
  KnowledgeGapRemediationResponseDto,
  KnowledgeGapSeverity,
} from "./knowledge-gap.types";

function projectGapBase(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}/knowledge-gaps`;
}

export function fetchProjectAiFeatureAvailability(
  projectId: string,
  signal?: AbortSignal,
): Promise<AiFeatureAvailabilityDto> {
  return apiClient<AiFeatureAvailabilityDto>(
    `/ai-chat/projects/${encodeURIComponent(projectId)}/ai-features`,
    { signal },
  );
}

export function fetchKnowledgeGapFindings(
  projectId: string,
  filters?: KnowledgeGapFilters,
  signal?: AbortSignal,
): Promise<KnowledgeGapListResponseDto> {
  const params = new URLSearchParams();
  if (filters?.handoverId) params.set("handoverId", filters.handoverId);
  if (filters?.ruleId) params.set("ruleId", filters.ruleId);
  if (filters?.severity) params.set("severity", filters.severity);
  if (filters?.statusClass) params.set("statusClass", filters.statusClass);
  if (filters?.lifecycleState) {
    params.set("lifecycleState", filters.lifecycleState);
  }
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiClient<KnowledgeGapListResponseDto>(
    `${projectGapBase(projectId)}/findings${qs}`,
    { signal },
  );
}

export function triggerKnowledgeGapDetection(
  projectId: string,
  payload?: { handoverId?: string },
): Promise<KnowledgeGapDetectionRunResponseDto> {
  return apiClient<KnowledgeGapDetectionRunResponseDto>(
    `${projectGapBase(projectId)}/detect`,
    {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    },
  );
}

export function fetchKnowledgeGapFindingDetail(
  projectId: string,
  findingId: string,
  signal?: AbortSignal,
): Promise<KnowledgeGapFindingDto> {
  return apiClient<KnowledgeGapFindingDto>(
    `${projectGapBase(projectId)}/findings/${encodeURIComponent(findingId)}`,
    { signal },
  );
}

export function recheckKnowledgeGapFinding(
  projectId: string,
  findingId: string,
): Promise<KnowledgeGapRecheckResponseDto> {
  return apiClient<KnowledgeGapRecheckResponseDto>(
    `${projectGapBase(projectId)}/findings/${encodeURIComponent(findingId)}/recheck`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
  );
}

export function explainKnowledgeGapFinding(
  projectId: string,
  findingId: string,
): Promise<KnowledgeGapExplanationResponseDto> {
  return apiClient<KnowledgeGapExplanationResponseDto>(
    `${projectGapBase(projectId)}/findings/${encodeURIComponent(findingId)}/explain`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
  );
}

export function remediateKnowledgeGapFinding(
  projectId: string,
  findingId: string,
  payload: {
    action: KnowledgeGapRemediationActionType;
    expectedVersion: number;
    title?: string;
    description?: string;
    reason?: Datn413GapReason;
    assigneeId?: string;
  },
  idempotencyKey?: string,
): Promise<KnowledgeGapRemediationResponseDto> {
  return apiClient<KnowledgeGapRemediationResponseDto>(
    `${projectGapBase(projectId)}/findings/${encodeURIComponent(findingId)}/remediate`,
    {
      method: "POST",
      headers: idempotencyKey
        ? { "Idempotency-Key": idempotencyKey }
        : undefined,
      body: JSON.stringify(payload),
    },
  );
}

export function fetchKnowledgeGapRecords(
  projectId: string,
  filters?: { status?: Datn413GapStatus; sourceFindingId?: string },
  signal?: AbortSignal,
): Promise<{ data: Datn413GapRecordDto[] }> {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.sourceFindingId) {
    params.set("sourceFindingId", filters.sourceFindingId);
  }
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiClient<{ data: Datn413GapRecordDto[] }>(
    `${projectGapBase(projectId)}/records${qs}`,
    { signal },
  );
}

export function createKnowledgeGapRecord(
  projectId: string,
  payload: {
    title: string;
    description: string;
    reason: Datn413GapReason;
    severity: KnowledgeGapSeverity;
    sourceFindingId?: string;
    references?: readonly Datn413GapReferenceInput[];
  },
  idempotencyKey?: string,
): Promise<{ record: Datn413GapRecordDto; replayed: boolean }> {
  return apiClient<{ record: Datn413GapRecordDto; replayed: boolean }>(
    `${projectGapBase(projectId)}/records`,
    {
      method: "POST",
      headers: idempotencyKey
        ? { "Idempotency-Key": idempotencyKey }
        : undefined,
      body: JSON.stringify(payload),
    },
  );
}

export function updateKnowledgeGapRecord(
  projectId: string,
  recordId: string,
  payload: {
    expectedVersion: number;
    title?: string;
    description?: string;
    status?: "OPEN" | "IN_PROGRESS";
    assignedToUserId?: string | null;
  },
): Promise<Datn413GapRecordDto> {
  return apiClient<Datn413GapRecordDto>(
    `${projectGapBase(projectId)}/records/${encodeURIComponent(recordId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function resolveKnowledgeGapRecord(
  projectId: string,
  recordId: string,
  payload: {
    expectedVersion: number;
    resolutionNote: string;
    references?: readonly Datn413GapReferenceInput[];
  },
): Promise<Datn413GapRecordDto> {
  return apiClient<Datn413GapRecordDto>(
    `${projectGapBase(projectId)}/records/${encodeURIComponent(recordId)}/resolve`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}
