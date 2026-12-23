import { apiClient } from "@/lib/api-client";
import type {
  AiFeatureAvailabilityResponse,
  KnowledgeSearchRequest,
  KnowledgeSearchResolveSourceRequest,
  KnowledgeSearchResolveSourceResponse,
  KnowledgeSearchResponse,
} from "./knowledge-search.types";

export const knowledgeSearchApi = {
  getProjectAiFeatures(
    projectId: string,
    signal?: AbortSignal,
  ): Promise<AiFeatureAvailabilityResponse> {
    return apiClient<AiFeatureAvailabilityResponse>(
      `/ai-chat/projects/${encodeURIComponent(projectId)}/ai-features`,
      {
        method: "GET",
        signal,
        cache: "no-store",
      },
    );
  },

  search(
    projectId: string,
    payload: KnowledgeSearchRequest,
    signal?: AbortSignal,
  ): Promise<KnowledgeSearchResponse> {
    return apiClient<KnowledgeSearchResponse>(
      `/ai-chat/projects/${encodeURIComponent(projectId)}/knowledge-search`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        signal,
        cache: "no-store",
      },
    );
  },

  resolveSource(
    projectId: string,
    payload: KnowledgeSearchResolveSourceRequest,
    signal?: AbortSignal,
  ): Promise<KnowledgeSearchResolveSourceResponse> {
    return apiClient<KnowledgeSearchResolveSourceResponse>(
      `/ai-chat/projects/${encodeURIComponent(projectId)}/knowledge-search/resolve-source`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        signal,
        cache: "no-store",
      },
    );
  },
};
