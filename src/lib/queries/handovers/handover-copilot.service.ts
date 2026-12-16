import { apiClient, getCsrfToken } from "@/lib/api-client";
import {
  generateIdempotencyKey,
  type MutationResult,
} from "./handover.service";
import type {
  CopilotAskRequestDto,
  GenerateCopilotPlanRequestDto,
  HandoverCopilotAskResponseDto,
  HandoverCopilotClarificationSubmissionDto,
  HandoverCopilotPlanDto,
  HandoverCopilotPlanResponseDto,
  HandoverCopilotReadingProgressResponseDto,
  HandoverCopilotWorkspaceDto,
  ProjectAiFeatureAvailabilityDto,
  ReviewCopilotPlanRequestDto,
  SubmitCopilotClarificationRequestDto,
  UpdateReadingProgressRequestDto,
} from "./handover-copilot.types";

function copilotPath(
  projectId: string,
  handoverId: string,
  suffix = "",
): string {
  return `/handover/projects/${encodeURIComponent(projectId)}/handovers/${encodeURIComponent(handoverId)}/copilot${suffix}`;
}

function buildCopilotMutationHeaders(options: {
  etag?: string;
  idempotencyKey?: string;
  includeIdempotency?: boolean;
}): Headers {
  const headers = new Headers();
  if (options.includeIdempotency !== false) {
    headers.set(
      "Idempotency-Key",
      options.idempotencyKey ?? generateIdempotencyKey(),
    );
  }
  if (options.etag) {
    headers.set("If-Match", options.etag);
  }
  const csrf = getCsrfToken();
  if (csrf) {
    headers.set("X-CSRF-Token", csrf);
  }
  return headers;
}

async function runCopilotMutation<T>(
  endpoint: string,
  method: "POST" | "PUT",
  body: unknown,
  options: {
    etag?: string;
    idempotencyKey?: string;
    includeIdempotency?: boolean;
    signal?: AbortSignal;
  } = {},
): Promise<MutationResult<T>> {
  let responseEtag: string | null = null;
  let replayed = false;
  const data = await apiClient<T>(endpoint, {
    method,
    headers: buildCopilotMutationHeaders(options),
    body: JSON.stringify(body),
    cache: "no-store",
    signal: options.signal,
    onResponseHeaders: (headers) => {
      responseEtag = headers.get("etag");
      replayed = headers.get("idempotency-replayed") === "true";
    },
  });
  return { data, etag: responseEtag, replayed };
}

export async function getProjectAiFeatures(
  projectId: string,
  signal?: AbortSignal,
): Promise<ProjectAiFeatureAvailabilityDto> {
  return apiClient<ProjectAiFeatureAvailabilityDto>(
    `/ai-chat/projects/${encodeURIComponent(projectId)}/ai-features`,
    { cache: "no-store", signal },
  );
}

export async function getHandoverCopilotWorkspace(
  projectId: string,
  handoverId: string,
  signal?: AbortSignal,
): Promise<HandoverCopilotWorkspaceDto> {
  return apiClient<HandoverCopilotWorkspaceDto>(
    copilotPath(projectId, handoverId),
    { cache: "no-store", signal },
  );
}

export async function generateHandoverCopilotPlan(
  projectId: string,
  handoverId: string,
  input: GenerateCopilotPlanRequestDto,
  idempotencyKey?: string,
): Promise<MutationResult<HandoverCopilotPlanResponseDto>> {
  return runCopilotMutation<HandoverCopilotPlanResponseDto>(
    copilotPath(projectId, handoverId, "/plans"),
    "POST",
    input,
    { idempotencyKey },
  );
}

export async function reviewHandoverCopilotPlan(
  projectId: string,
  handoverId: string,
  planId: string,
  input: ReviewCopilotPlanRequestDto,
  idempotencyKey?: string,
): Promise<MutationResult<HandoverCopilotPlanDto>> {
  return runCopilotMutation<HandoverCopilotPlanDto>(
    copilotPath(
      projectId,
      handoverId,
      `/plans/${encodeURIComponent(planId)}/review`,
    ),
    "POST",
    input,
    { idempotencyKey },
  );
}

export async function updateHandoverCopilotReadingProgress(
  projectId: string,
  handoverId: string,
  planId: string,
  input: UpdateReadingProgressRequestDto,
): Promise<MutationResult<HandoverCopilotReadingProgressResponseDto>> {
  return runCopilotMutation<HandoverCopilotReadingProgressResponseDto>(
    copilotPath(
      projectId,
      handoverId,
      `/plans/${encodeURIComponent(planId)}/reading-progress`,
    ),
    "PUT",
    input,
    { includeIdempotency: false },
  );
}

export async function submitHandoverCopilotClarification(
  projectId: string,
  handoverId: string,
  etag: string,
  input: SubmitCopilotClarificationRequestDto,
  idempotencyKey?: string,
): Promise<MutationResult<HandoverCopilotClarificationSubmissionDto>> {
  return runCopilotMutation<HandoverCopilotClarificationSubmissionDto>(
    copilotPath(projectId, handoverId, "/clarifications"),
    "POST",
    input,
    { etag, idempotencyKey },
  );
}

export async function askHandoverCopilot(
  projectId: string,
  handoverId: string,
  input: CopilotAskRequestDto,
  signal?: AbortSignal,
): Promise<MutationResult<HandoverCopilotAskResponseDto>> {
  return runCopilotMutation<HandoverCopilotAskResponseDto>(
    copilotPath(projectId, handoverId, "/ask"),
    "POST",
    input,
    { includeIdempotency: false, signal },
  );
}
