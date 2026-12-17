"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import { knowledgeSearchApi } from "./knowledge-search.api";
import type {
  KnowledgeSearchFilters,
  KnowledgeSearchResolveSourceRequest,
  KnowledgeSearchResolveSourceResponse,
  KnowledgeSearchResponse,
} from "./knowledge-search.types";

export const knowledgeSearchKeys = {
  all: ["knowledge-search"] as const,
  features: (userId: string, organizationId: string, projectId: string) =>
    [
      "knowledge-search",
      "ai-features",
      userId || "anon",
      organizationId || "no-org",
      projectId,
    ] as const,
  search: (
    userId: string,
    organizationId: string,
    projectId: string,
    query: string,
    filters: KnowledgeSearchFilters,
    page: number,
    pageSize: number,
  ) =>
    [
      "knowledge-search",
      "query",
      userId || "anon",
      organizationId || "no-org",
      projectId,
      query,
      filters,
      page,
      pageSize,
    ] as const,
};

export function useProjectAiFeaturesQuery(
  userId: string,
  organizationId: string,
  projectId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: knowledgeSearchKeys.features(userId, organizationId, projectId),
    queryFn: ({ signal }) =>
      knowledgeSearchApi.getProjectAiFeatures(projectId, signal),
    enabled: Boolean(enabled && projectId && projectId !== "all"),
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export type KnowledgeSearchErrorKind =
  | "DISABLED"
  | "UNAUTHORIZED"
  | "AUTHZ_UNAVAILABLE"
  | "PROVIDER_UNAVAILABLE"
  | "INDEX_UNAVAILABLE"
  | "ENGINE_UNAVAILABLE"
  | "VALIDATION"
  | "GENERIC";

export type KnowledgeSearchErrorState = Readonly<{
  kind: KnowledgeSearchErrorKind;
  code: string | null;
  status: number | null;
}>;

export function classifyKnowledgeSearchError(
  error: unknown,
): KnowledgeSearchErrorState {
  if (error instanceof ApiError) {
    if (error.status === 404 && error.code === "AI_FEATURE_DISABLED") {
      return { kind: "DISABLED", code: error.code, status: error.status };
    }
    if (error.status === 401 || error.status === 403 || error.status === 404) {
      return {
        kind: "UNAUTHORIZED",
        code: error.code ?? null,
        status: error.status,
      };
    }
    if (error.code === "KNOWLEDGE_SOURCE_AUTHORIZATION_UNAVAILABLE") {
      return {
        kind: "AUTHZ_UNAVAILABLE",
        code: error.code,
        status: error.status,
      };
    }
    if (
      error.code === "SEARCH_INDEX_UNAVAILABLE" ||
      error.code === "AI_ENGINE_UNAVAILABLE" ||
      error.status === 503
    ) {
      return {
        kind: "INDEX_UNAVAILABLE",
        code: error.code ?? null,
        status: error.status,
      };
    }
    if (
      error.code === "AI_ENGINE_UPSTREAM_ERROR" ||
      error.status === 502 ||
      error.status === 504
    ) {
      return {
        kind: "PROVIDER_UNAVAILABLE",
        code: error.code ?? null,
        status: error.status,
      };
    }
    if (error.status === 400) {
      return {
        kind: "VALIDATION",
        code: error.code ?? null,
        status: error.status,
      };
    }
    return {
      kind: "GENERIC",
      code: error.code ?? null,
      status: error.status,
    };
  }
  return { kind: "GENERIC", code: null, status: null };
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

export type UseKnowledgeSearchScope = Readonly<{
  userId: string;
  organizationId: string;
  projectId: string;
}>;

export type KnowledgeSearchRunParams = Readonly<{
  query: string;
  filters?: KnowledgeSearchFilters;
  page?: number;
  pageSize?: number;
}>;

type ScopedSearchState = Readonly<{
  scopeKey: string;
  data: KnowledgeSearchResponse | null;
  isSearching: boolean;
  cancelled: boolean;
  error: KnowledgeSearchErrorState | null;
  hasExecuted: boolean;
}>;

function emptyScopedState(scopeKey: string): ScopedSearchState {
  return {
    scopeKey,
    data: null,
    isSearching: false,
    cancelled: false,
    error: null,
    hasExecuted: false,
  };
}

/**
 * Manages G06 search requests with strict cancellation (`AbortController`) and
 * stale-response protection across project, user, organization, query, and filter changes.
 */
export function useKnowledgeSearchController(scope: UseKnowledgeSearchScope) {
  const { userId, organizationId, projectId } = scope;
  const scopeKey = `${userId || "anon"}:${organizationId || "no-org"}:${projectId}`;

  const [state, setState] = useState<ScopedSearchState>(() =>
    emptyScopedState(scopeKey),
  );

  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const activeScopeRef = useRef(scopeKey);
  const activeProjectRef = useRef(projectId);

  // Abort in-flight request immediately whenever project/org/user changes.
  useEffect(() => {
    activeScopeRef.current = scopeKey;
    activeProjectRef.current = projectId;
    requestSeqRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, [scopeKey, projectId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  // Derive scoped view synchronously so switching project/org/user never flashes stale state.
  const activeState =
    state.scopeKey === scopeKey ? state : emptyScopedState(scopeKey);

  const cancel = useCallback(() => {
    requestSeqRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    const currentScope = activeScopeRef.current;
    setState((prev) => ({
      ...(prev.scopeKey === currentScope
        ? prev
        : emptyScopedState(currentScope)),
      isSearching: false,
      cancelled: true,
    }));
  }, []);

  const reset = useCallback(() => {
    requestSeqRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setState(emptyScopedState(activeScopeRef.current));
  }, []);

  const execute = useCallback(
    async (
      params: KnowledgeSearchRunParams,
    ): Promise<KnowledgeSearchResponse | null> => {
      const targetProjectId = activeProjectRef.current;
      const targetScopeKey = activeScopeRef.current;
      const trimmedQuery = params.query.trim();
      if (!targetProjectId || !trimmedQuery) {
        return null;
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      setState({
        scopeKey: targetScopeKey,
        data: null,
        isSearching: true,
        cancelled: false,
        error: null,
        hasExecuted: true,
      });

      try {
        const response = await knowledgeSearchApi.search(
          targetProjectId,
          {
            query: trimmedQuery,
            ...(params.filters ? { filters: params.filters } : {}),
            page: params.page ?? 1,
            pageSize: params.pageSize ?? 10,
          },
          controller.signal,
        );

        // Stale-response guard: drop if newer query fired OR scope/project switched OR context mismatches.
        if (
          controller.signal.aborted ||
          requestSeqRef.current !== seq ||
          activeScopeRef.current !== targetScopeKey ||
          response.context.projectId.toLowerCase() !==
            targetProjectId.toLowerCase()
        ) {
          return null;
        }

        setState({
          scopeKey: targetScopeKey,
          data: response,
          isSearching: false,
          cancelled: false,
          error: null,
          hasExecuted: true,
        });
        return response;
      } catch (err) {
        if (
          isAbortError(err) ||
          controller.signal.aborted ||
          requestSeqRef.current !== seq ||
          activeScopeRef.current !== targetScopeKey
        ) {
          return null;
        }
        setState({
          scopeKey: targetScopeKey,
          data: null,
          isSearching: false,
          cancelled: false,
          error: classifyKnowledgeSearchError(err),
          hasExecuted: true,
        });
        return null;
      }
    },
    [],
  );

  const resolveSourceLive = useCallback(
    async (
      request: KnowledgeSearchResolveSourceRequest,
      signal?: AbortSignal,
    ): Promise<KnowledgeSearchResolveSourceResponse> => {
      const targetProjectId = activeProjectRef.current;
      return knowledgeSearchApi.resolveSource(targetProjectId, request, signal);
    },
    [],
  );

  return {
    data: activeState.data,
    isSearching: activeState.isSearching,
    cancelled: activeState.cancelled,
    error: activeState.error,
    hasExecuted: activeState.hasExecuted,
    execute,
    cancel,
    reset,
    resolveSourceLive,
  };
}
