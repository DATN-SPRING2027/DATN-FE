"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import {
  askTaskAssistant,
  fetchProjectAiFeatures,
  fetchTaskAssistantContext,
  isValidTaskAssistantId,
} from "./task-assistant.api";
import {
  buildTaskAssistantConversationKey,
  clearTaskAssistantConversation,
  ensureTaskAssistantCleanupRegistered,
  getTaskAssistantTurns,
  setTaskAssistantTurns,
  subscribeTaskAssistantStore,
} from "./task-assistant-store";
import type {
  AiFeatureAvailabilityDto,
  TaskAssistantContextDto,
  TaskAssistantTurn,
} from "./task-assistant.types";

export const taskAssistantQueryKeys = {
  aiFeatures: (
    userId: string,
    organizationId: string,
    projectId: string,
  ) =>
    [
      "ai-features",
      userId.toLowerCase(),
      organizationId.toLowerCase(),
      projectId.toLowerCase(),
    ] as const,
  context: (
    userId: string,
    organizationId: string,
    projectId: string,
    taskId: string,
    clientTaskVersionHint: string,
  ) =>
    [
      "TASK_ASSISTANT",
      userId.toLowerCase(),
      organizationId.toLowerCase(),
      projectId.toLowerCase(),
      "TASK",
      taskId.toLowerCase(),
      clientTaskVersionHint,
    ] as const,
};

function resolveUserScope(user: ReturnType<typeof useCurrentUserQuery>["data"]) {
  if (!user || !("organizationId" in user) || !user.organizationId) {
    return null;
  }
  return {
    userId: user.id,
    organizationId: user.organizationId,
  };
}

/**
 * Discovers whether Wave 4 AI features (incl. TASK_ASSISTANT) are enabled for this
 * authenticated principal & project via BE (SHARED_AI_CONTRACT_V1 §7, #142/#145).
 * Non-member Manager / Platform Operator receive 404 → treated as unavailable.
 */
export function useProjectAiFeaturesQuery(
  projectId: string | undefined,
  options?: { enabled?: boolean },
) {
  const userQuery = useCurrentUserQuery();
  const scope = resolveUserScope(userQuery.data);
  const validProject = isValidTaskAssistantId(projectId);
  const enabled =
    Boolean(options?.enabled ?? true) && Boolean(scope) && validProject;

  return useQuery<AiFeatureAvailabilityDto>({
    queryKey: taskAssistantQueryKeys.aiFeatures(
      scope?.userId ?? "anonymous",
      scope?.organizationId ?? "no-org",
      projectId ?? "no-project",
    ),
    queryFn: ({ signal }) => fetchProjectAiFeatures(projectId!, signal),
    enabled,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useTaskAssistantContextQuery(
  projectId: string | undefined,
  taskId: string | undefined,
  clientTaskVersionHint: string,
  options?: { enabled?: boolean },
) {
  const userQuery = useCurrentUserQuery();
  const scope = resolveUserScope(userQuery.data);
  const validIds =
    isValidTaskAssistantId(projectId) && isValidTaskAssistantId(taskId);
  const enabled =
    Boolean(options?.enabled ?? true) && Boolean(scope) && validIds;

  return useQuery<TaskAssistantContextDto>({
    queryKey: taskAssistantQueryKeys.context(
      scope?.userId ?? "anonymous",
      scope?.organizationId ?? "no-org",
      projectId ?? "no-project",
      taskId ?? "no-task",
      clientTaskVersionHint,
    ),
    queryFn: ({ signal }) =>
      fetchTaskAssistantContext(projectId!, taskId!, signal),
    enabled,
    retry: false,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
}

const EMPTY_TURNS: readonly TaskAssistantTurn[] = [];

export function useTaskAssistantSession(params: {
  projectId: string;
  taskId: string;
  isOpen: boolean;
  /** Live FE task fingerprint (e.g. `${status}|${assigneeId}|${updatedAt}`) so task edits refresh context. */
  clientTaskVersionHint: string;
}) {
  const { projectId, taskId, isOpen, clientTaskVersionHint } = params;
  const queryClient = useQueryClient();
  const userQuery = useCurrentUserQuery();
  const userScope = resolveUserScope(userQuery.data);

  useEffect(() => {
    ensureTaskAssistantCleanupRegistered();
  }, []);

  const contextQuery = useTaskAssistantContextQuery(
    projectId,
    taskId,
    clientTaskVersionHint,
    { enabled: isOpen },
  );

  const conversationKey = useMemo(() => {
    if (!userScope || !isValidTaskAssistantId(projectId) || !isValidTaskAssistantId(taskId)) {
      return null;
    }
    return buildTaskAssistantConversationKey({
      userId: userScope.userId,
      organizationId: userScope.organizationId,
      projectId,
      taskId,
    });
  }, [userScope, projectId, taskId]);

  const turns = useSyncExternalStore(
    subscribeTaskAssistantStore,
    () => (conversationKey ? getTaskAssistantTurns(conversationKey) : EMPTY_TURNS),
    () => EMPTY_TURNS,
  );

  const abortRef = useRef<AbortController | null>(null);
  const activeKeyRef = useRef<string | null>(conversationKey);
  const activeTurnIdRef = useRef<string | null>(null);

  const cancelInFlight = useCallback(() => {
    const controller = abortRef.current;
    const key = activeKeyRef.current;
    const turnId = activeTurnIdRef.current;
    abortRef.current = null;
    activeTurnIdRef.current = null;
    if (controller) {
      controller.abort();
    }
    if (key && turnId) {
      const current = getTaskAssistantTurns(key);
      const updated = current.map((turn) =>
        turn.id === turnId && turn.status === "loading"
          ? { ...turn, status: "cancelled" as const }
          : turn,
      );
      setTaskAssistantTurns(key, updated);
    }
  }, []);

  // Cancel any in-flight request immediately whenever Task, Project, or User changes, or panel unmounts.
  useEffect(() => {
    const previousKey = activeKeyRef.current;
    if (previousKey && previousKey !== conversationKey && abortRef.current) {
      cancelInFlight();
    }
    activeKeyRef.current = conversationKey;
    return () => {
      if (abortRef.current) {
        cancelInFlight();
      }
    };
  }, [conversationKey, cancelInFlight]);

  useEffect(() => {
    if (!isOpen && abortRef.current) {
      cancelInFlight();
    }
  }, [isOpen, cancelInFlight]);

  const currentContextRevision =
    contextQuery.data?.context.contextRevision ?? null;

  const isGenerating = turns.some((t) => t.status === "loading");

  const hasStaleTurns = useMemo(() => {
    if (!currentContextRevision) return false;
    return turns.some(
      (t) =>
        t.status === "completed" &&
        t.contextRevision !== null &&
        t.contextRevision !== currentContextRevision,
    );
  }, [turns, currentContextRevision]);

  const ask = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question || !conversationKey || !userScope) return;

      // Cancel any previous in-flight question on this panel
      if (abortRef.current) {
        cancelInFlight();
      }

      const controller = new AbortController();
      const turnId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const expectedRev = contextQuery.data?.context.contextRevision ?? null;
      const requestScopeKey = conversationKey;
      const requestProjectId = projectId.trim().toLowerCase();
      const requestTaskId = taskId.trim().toLowerCase();

      abortRef.current = controller;
      activeKeyRef.current = requestScopeKey;
      activeTurnIdRef.current = turnId;

      const pendingTurn: TaskAssistantTurn = {
        id: turnId,
        question,
        askedAt: new Date().toISOString(),
        status: "loading",
        contextRevision: expectedRev,
        response: null,
        errorCode: null,
        errorStatus: null,
      };
      setTaskAssistantTurns(requestScopeKey, [
        ...getTaskAssistantTurns(requestScopeKey),
        pendingTurn,
      ]);

      try {
        const response = await askTaskAssistant(
          projectId,
          taskId,
          {
            question,
            expectedContextRevision: expectedRev,
          },
          controller.signal,
        );

        // Context identity guard (SHARED_AI_CONTRACT_V1 §9 rule 3, T-G12-05):
        // Drop late or mismatched responses if user switched Task/Project/User.
        const responseMatchesScope =
          activeKeyRef.current === requestScopeKey &&
          !controller.signal.aborted &&
          response.context.projectId.toLowerCase() === requestProjectId &&
          response.context.contextId?.toLowerCase() === requestTaskId;

        if (!responseMatchesScope) {
          return;
        }

        const current = getTaskAssistantTurns(requestScopeKey);
        setTaskAssistantTurns(
          requestScopeKey,
          current.map((turn) =>
            turn.id === turnId
              ? {
                  ...turn,
                  status: "completed" as const,
                  contextRevision: response.context.contextRevision,
                  response,
                  errorCode: null,
                  errorStatus: null,
                }
              : turn,
          ),
        );

        if (response.contextRefreshed) {
          void queryClient.invalidateQueries({
            queryKey: [
              "TASK_ASSISTANT",
              userScope.userId.toLowerCase(),
              userScope.organizationId.toLowerCase(),
              requestProjectId,
              "TASK",
              requestTaskId,
            ],
          });
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          const current = getTaskAssistantTurns(requestScopeKey);
          setTaskAssistantTurns(
            requestScopeKey,
            current.map((turn) =>
              turn.id === turnId && turn.status === "loading"
                ? { ...turn, status: "cancelled" as const }
                : turn,
            ),
          );
          return;
        }

        if (activeKeyRef.current !== requestScopeKey) {
          return;
        }

        const errorCode =
          err instanceof ApiError ? (err.code ?? null) : "INTERNAL_ERROR";
        const errorStatus = err instanceof ApiError ? err.status : null;

        const current = getTaskAssistantTurns(requestScopeKey);
        setTaskAssistantTurns(
          requestScopeKey,
          current.map((turn) =>
            turn.id === turnId
              ? {
                  ...turn,
                  status: "error" as const,
                  errorCode,
                  errorStatus,
                }
              : turn,
          ),
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          activeTurnIdRef.current = null;
        }
      }
    },
    [
      conversationKey,
      userScope,
      cancelInFlight,
      contextQuery.data?.context.contextRevision,
      projectId,
      taskId,
      queryClient,
    ],
  );

  const clearConversation = useCallback(() => {
    if (abortRef.current) {
      cancelInFlight();
    }
    if (conversationKey) {
      clearTaskAssistantConversation(conversationKey);
    }
  }, [cancelInFlight, conversationKey]);

  return {
    contextQuery,
    turns,
    isGenerating,
    currentContextRevision,
    hasStaleTurns,
    ask,
    cancelInFlight,
    clearConversation,
    refreshContext: contextQuery.refetch,
  };
}
