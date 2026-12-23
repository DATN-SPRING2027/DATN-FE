import { apiClient } from "@/lib/api-client";
import type {
  AiFeatureAvailabilityDto,
  AskTaskAssistantInput,
  TaskAssistantContextDto,
  TaskAssistantResponseDto,
} from "./task-assistant.types";

const OBJECT_ID_REGEX = /^[a-f0-9]{24}$/i;

export function isValidTaskAssistantId(value: string | null | undefined): boolean {
  return typeof value === "string" && OBJECT_ID_REGEX.test(value.trim());
}

export function fetchProjectAiFeatures(
  projectId: string,
  signal?: AbortSignal,
): Promise<AiFeatureAvailabilityDto> {
  return apiClient<AiFeatureAvailabilityDto>(
    `/ai-chat/projects/${encodeURIComponent(projectId.trim())}/ai-features`,
    {
      method: "GET",
      signal,
    },
  );
}

export function fetchTaskAssistantContext(
  projectId: string,
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskAssistantContextDto> {
  return apiClient<TaskAssistantContextDto>(
    `/ai-chat/projects/${encodeURIComponent(projectId.trim())}/tasks/${encodeURIComponent(taskId.trim())}/assistant/context`,
    {
      method: "GET",
      signal,
    },
  );
}

export function askTaskAssistant(
  projectId: string,
  taskId: string,
  input: AskTaskAssistantInput,
  signal?: AbortSignal,
): Promise<TaskAssistantResponseDto> {
  return apiClient<TaskAssistantResponseDto>(
    `/ai-chat/projects/${encodeURIComponent(projectId.trim())}/tasks/${encodeURIComponent(taskId.trim())}/assistant`,
    {
      method: "POST",
      body: JSON.stringify({
        question: input.question,
        ...(input.expectedContextRevision
          ? { expectedContextRevision: input.expectedContextRevision }
          : {}),
        ...(input.strictRevisionCheck ? { strictRevisionCheck: true } : {}),
      }),
      signal,
    },
  );
}
