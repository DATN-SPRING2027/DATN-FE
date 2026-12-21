"use client";

import { create } from "zustand";
import type { QueryClient } from "@tanstack/react-query";
import { ApiError, isAccessOrResourceUnavailableError } from "@/lib/api-client";
import { registerSessionCacheCleanup } from "@/lib/session-cleanup";
import {
  streamAiChatAsk,
  streamAiChatRegenerate,
} from "@/lib/queries/ai-chat/ai-chat-stream";
import type {
  AiChatClientStreamTelemetry,
  AiChatMessagePage,
  AiChatRetrievalStep,
} from "@/lib/queries/ai-chat/ai-chat.types";
import { aiChatKeys } from "@/lib/queries/ai-chat/useAiChat";
import { authKeys } from "@/lib/queries/auth/auth.keys";
import type { DisplayAiChatMessage } from "./AiChatMessageList";
import {
  createSmoothDeltaQueue,
  type SmoothDeltaQueue,
} from "./stream-smoother";

export interface ActiveThreadStreamMeta {
  threadId: string;
  projectId: string;
  organizationId: string;
  kind: "ask" | "regenerate";
  startedAt: number;
}

export type ThreadPermissionErrorKind = "session_expired" | "permission_denied";

export type RememberedAiChatAnswerMeta = Pick<
  DisplayAiChatMessage,
  | "answerDisposition"
  | "noAnswerReason"
  | "abstentionExplanation"
  | "revokedBySecurityGuard"
  | "streamTelemetry"
>;

export interface AiChatStreamStoreState {
  activeStreamsByThread: Readonly<Record<string, ActiveThreadStreamMeta>>;
  localTurnsByThread: Readonly<Record<string, readonly DisplayAiChatMessage[]>>;
  activityTimingsByMessageId: Readonly<
    Record<
      string,
      Pick<DisplayAiChatMessage, "activityStartedAt" | "activityFinishedAt">
    >
  >;
  answerStatusByMessageId: Readonly<Record<string, "answered" | "no_answer">>;
  answerMetaByMessageId: Readonly<Record<string, RememberedAiChatAnswerMeta>>;
  retrievalStepsByMessageId: Readonly<
    Record<string, readonly AiChatRetrievalStep[]>
  >;
  permissionErrorByThread: Readonly<
    Record<string, ThreadPermissionErrorKind>
  >;
  validationErrorByThread: Readonly<Record<string, string>>;
}

interface ActiveThreadStreamRuntime {
  controller: AbortController;
  deltaQueue: SmoothDeltaQueue | null;
  runToken: symbol;
}

const INITIAL_STATE: AiChatStreamStoreState = {
  activeStreamsByThread: {},
  localTurnsByThread: {},
  activityTimingsByMessageId: {},
  answerStatusByMessageId: {},
  answerMetaByMessageId: {},
  retrievalStepsByMessageId: {},
  permissionErrorByThread: {},
  validationErrorByThread: {},
};

const activeRuntimes = new Map<string, ActiveThreadStreamRuntime>();

export const useAiChatStreamStore = create<AiChatStreamStoreState>(
  () => INITIAL_STATE,
);

function isProjectOrAuthAccessError(error: unknown): error is ApiError {
  if (!isAccessOrResourceUnavailableError(error)) return false;
  if (error.status === 404 && error.code === "AI_CHAT_RESOURCE_NOT_FOUND") {
    return false;
  }
  return true;
}

function isAbortError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (error instanceof Error && error.name === "AbortError") return true;
  return false;
}

function revalidateCurrentUserSession(queryClient: QueryClient): void {
  void queryClient
    .invalidateQueries({
      queryKey: authKeys.currentUser(),
      exact: true,
    })
    .catch(() => undefined);
}

export function upsertRetrievalStep(
  steps: readonly AiChatRetrievalStep[],
  incoming: AiChatRetrievalStep,
): AiChatRetrievalStep[] {
  if (!incoming.id) {
    return [...steps, incoming];
  }
  const index = steps.findIndex((item) => item.id === incoming.id);
  if (index === -1) {
    return [...steps, incoming];
  }
  const next = [...steps];
  const previous = next[index]!;
  next[index] = {
    ...previous,
    ...incoming,
    label: incoming.label || previous.label,
    phase: incoming.phase ?? previous.phase,
    subTools: incoming.subTools ?? previous.subTools,
    refs: incoming.refs ?? previous.refs,
    retryReason: incoming.retryReason ?? previous.retryReason,
    verificationStatus:
      incoming.verificationStatus ?? previous.verificationStatus,
    thought: incoming.thought ?? previous.thought,
    resultSummary: incoming.resultSummary ?? previous.resultSummary,
  };
  return next;
}

export function appendStepThought(
  steps: readonly AiChatRetrievalStep[],
  stepId: string,
  text: string,
): AiChatRetrievalStep[] {
  if (!text) return [...steps];
  const index = steps.findIndex((item) => item.id === stepId);
  if (index === -1) {
    return [
      ...steps,
      {
        id: stepId,
        status: "running",
        kind: "thinking",
        label: "Reasoning",
        durationMs: 0,
        thought: text.slice(0, 16000),
      },
    ];
  }
  const next = [...steps];
  const previous = next[index]!;
  const combined = `${previous.thought ?? ""}${text}`.slice(0, 16000);
  next[index] = {
    ...previous,
    thought: combined,
  };
  return next;
}

export function settleRunningSteps(
  steps: readonly AiChatRetrievalStep[],
  terminalStatus: "completed" | "failed",
): AiChatRetrievalStep[] {
  if (!steps.some((step) => step.status === "running")) {
    return [...steps];
  }
  return steps.map((step) =>
    step.status === "running" ? { ...step, status: terminalStatus } : step,
  );
}

function updateLocalTurn(
  threadId: string,
  turnId: string,
  updater: (turn: DisplayAiChatMessage) => DisplayAiChatMessage,
): void {
  useAiChatStreamStore.setState((prev) => {
    const list = prev.localTurnsByThread[threadId];
    if (!list) return prev;
    let changed = false;
    const nextList = list.map((item) => {
      if (item.id !== turnId) return item;
      changed = true;
      return updater(item);
    });
    if (!changed) return prev;
    return {
      localTurnsByThread: {
        ...prev.localTurnsByThread,
        [threadId]: nextList,
      },
    };
  });
}

function setThreadPermissionError(
  threadId: string,
  kind: ThreadPermissionErrorKind,
): void {
  useAiChatStreamStore.setState((prev) => ({
    permissionErrorByThread: {
      ...prev.permissionErrorByThread,
      [threadId]: kind,
    },
  }));
}

export function clearThreadPermissionError(threadId: string): void {
  useAiChatStreamStore.setState((prev) => {
    if (!prev.permissionErrorByThread[threadId]) return prev;
    const next = { ...prev.permissionErrorByThread };
    delete next[threadId];
    return { permissionErrorByThread: next };
  });
}

function setThreadValidationError(threadId: string, message: string): void {
  useAiChatStreamStore.setState((prev) => ({
    validationErrorByThread: {
      ...prev.validationErrorByThread,
      [threadId]: message,
    },
  }));
}

export function clearThreadValidationError(threadId: string): void {
  useAiChatStreamStore.setState((prev) => {
    if (!prev.validationErrorByThread[threadId]) return prev;
    const next = { ...prev.validationErrorByThread };
    delete next[threadId];
    return { validationErrorByThread: next };
  });
}

export function pruneSyncedAiChatLocalTurns(
  threadId: string,
  serverMessageIds: ReadonlySet<string>,
): void {
  if (serverMessageIds.size === 0) return;
  useAiChatStreamStore.setState((prev) => {
    const existing = prev.localTurnsByThread[threadId];
    if (!existing || existing.length === 0) return prev;
    const filtered = existing.filter(
      (turn) =>
        turn.isStreaming ||
        turn.status !== "ok" ||
        !serverMessageIds.has(turn.id),
    );
    if (filtered.length === existing.length) return prev;
    if (filtered.length === 0) {
      const next = { ...prev.localTurnsByThread };
      delete next[threadId];
      return { localTurnsByThread: next };
    }
    return {
      localTurnsByThread: {
        ...prev.localTurnsByThread,
        [threadId]: filtered,
      },
    };
  });
}

async function reconcileAfterInterruptedStream(
  queryClient: QueryClient,
  organizationId: string,
  projectId: string,
  threadId: string,
  userMessageId: string,
  assistantMessageId: string,
): Promise<void> {
  const messagesKey = aiChatKeys.messages(organizationId, projectId, threadId);
  await Promise.allSettled([
    queryClient.invalidateQueries({
      queryKey: aiChatKeys.threads(organizationId, projectId),
    }),
    queryClient.invalidateQueries({ queryKey: messagesKey }),
  ]);

  if (typeof queryClient.getQueryData !== "function") return;
  const refreshed = queryClient.getQueryData<{
    pages?: readonly AiChatMessagePage[];
  }>(messagesKey);
  const messages = (refreshed?.pages ?? []).flatMap((page) => page.items);
  const persistedIds = new Set(messages.map((message) => message.id));
  const persistedAssistantReply = messages.some(
    (message) =>
      message.role === "assistant" &&
      message.replyToMessageId === userMessageId,
  );

  useAiChatStreamStore.setState((prev) => {
    const existing = prev.localTurnsByThread[threadId];
    if (!existing?.length) return prev;
    const filtered = existing.filter((turn) => {
      if (
        turn.role === "user" &&
        turn.id === userMessageId &&
        persistedIds.has(userMessageId)
      ) {
        return false;
      }
      if (
        turn.role === "assistant" &&
        turn.id === assistantMessageId &&
        persistedAssistantReply
      ) {
        return false;
      }
      return true;
    });
    if (filtered.length === existing.length) return prev;
    return {
      localTurnsByThread: {
        ...prev.localTurnsByThread,
        [threadId]: filtered,
      },
    };
  });
}

async function syncCompletedStreamQueries(
  queryClient: QueryClient,
  organizationId: string,
  projectId: string,
  threadId: string,
): Promise<void> {
  const messagesKey = aiChatKeys.messages(organizationId, projectId, threadId);
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: aiChatKeys.threads(organizationId, projectId),
    }),
    queryClient.invalidateQueries({
      queryKey: messagesKey,
    }),
  ]);

  if (typeof queryClient.getQueryData === "function") {
    const refreshed = queryClient.getQueryData<{
      pages?: readonly AiChatMessagePage[];
    }>(messagesKey);
    const refreshedIds = new Set<string>();
    for (const page of refreshed?.pages ?? []) {
      for (const item of page.items) {
        refreshedIds.add(item.id);
      }
    }
    if (refreshedIds.size > 0) {
      pruneSyncedAiChatLocalTurns(threadId, refreshedIds);
    }
  }
}

export function abortAiChatThreadStream(threadId: string): void {
  const runtime = activeRuntimes.get(threadId);
  if (runtime) {
    activeRuntimes.delete(threadId);
    runtime.deltaQueue?.cancel();
    runtime.controller.abort();
  }
  useAiChatStreamStore.setState((prev) => {
    const hasActiveMeta = Boolean(prev.activeStreamsByThread[threadId]);
    const existingTurns = prev.localTurnsByThread[threadId];
    const hasStreamingTurn = Boolean(
      existingTurns?.some((turn) => turn.isStreaming),
    );
    if (!hasActiveMeta && !hasStreamingTurn) return prev;

    const nextActive = hasActiveMeta
      ? (() => {
          const copy = { ...prev.activeStreamsByThread };
          delete copy[threadId];
          return copy;
        })()
      : prev.activeStreamsByThread;

    const nextTurns =
      hasStreamingTurn && existingTurns
        ? {
            ...prev.localTurnsByThread,
            [threadId]: existingTurns.map((turn) =>
              turn.isStreaming
                ? {
                    ...turn,
                    status: "cancelled" as const,
                    isStreaming: false,
                    liveProgressPhase: undefined,
                    activityFinishedAt: Date.now(),
                  }
                : turn,
            ),
          }
        : prev.localTurnsByThread;

    return {
      activeStreamsByThread: nextActive,
      localTurnsByThread: nextTurns,
    };
  });
}

export function cleanupDeletedAiChatThread(threadId: string): void {
  const runtime = activeRuntimes.get(threadId);
  if (runtime) {
    activeRuntimes.delete(threadId);
    runtime.deltaQueue?.cancel();
    runtime.controller.abort();
  }
  useAiChatStreamStore.setState((prev) => {
    const nextActive = { ...prev.activeStreamsByThread };
    delete nextActive[threadId];
    const nextTurns = { ...prev.localTurnsByThread };
    delete nextTurns[threadId];
    const nextPermission = { ...prev.permissionErrorByThread };
    delete nextPermission[threadId];
    const nextValidation = { ...prev.validationErrorByThread };
    delete nextValidation[threadId];
    return {
      activeStreamsByThread: nextActive,
      localTurnsByThread: nextTurns,
      permissionErrorByThread: nextPermission,
      validationErrorByThread: nextValidation,
    };
  });
}

export function resetAiChatStreamStore(): void {
  for (const runtime of activeRuntimes.values()) {
    runtime.deltaQueue?.cancel();
    runtime.controller.abort();
  }
  activeRuntimes.clear();
  useAiChatStreamStore.setState(INITIAL_STATE);
}

registerSessionCacheCleanup(resetAiChatStreamStore);

export interface StartAiChatAskStreamInput {
  organizationId: string;
  projectId: string;
  threadId: string;
  query: string;
  existingServerMessageIds: ReadonlySet<string>;
  queryClient: QueryClient;
  defaultErrorMessage: string;
  permissionDeniedMessage: string;
}

export async function startAiChatAskStream({
  organizationId,
  projectId,
  threadId,
  query,
  existingServerMessageIds,
  queryClient,
  defaultErrorMessage,
  permissionDeniedMessage,
}: StartAiChatAskStreamInput): Promise<void> {
  if (activeRuntimes.has(threadId)) return;

  const controller = new AbortController();
  const runToken = Symbol(threadId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const tempUserTurnId = `local-user-${nowMs}`;
  const tempAssistantTurnId = `local-assistant-${nowMs}`;

  const optimisticUserTurn: DisplayAiChatMessage = {
    id: tempUserTurnId,
    role: "user",
    content: query,
    status: "ok",
    citations: [],
    sessionCitations: [],
    retrievalSteps: [],
    createdAt: nowIso,
  };
  const optimisticAssistantTurn: DisplayAiChatMessage = {
    id: tempAssistantTurnId,
    role: "assistant",
    content: "",
    status: "ok",
    citations: [],
    sessionCitations: [],
    retrievalSteps: [],
    createdAt: nowIso,
    replyToMessageId: tempUserTurnId,
    isStreaming: true,
    activityStartedAt: Date.parse(nowIso),
    retryQuery: query,
  };

  let activeUserTurnId = tempUserTurnId;
  let activeAssistantTurnId = tempAssistantTurnId;
  let collectedSteps: AiChatRetrievalStep[] = [];
  let latestTelemetry: AiChatClientStreamTelemetry | undefined;
  let revokedInStream = false;

  const deltaQueue = createSmoothDeltaQueue({
    shouldContinue: () =>
      !controller.signal.aborted &&
      activeRuntimes.get(threadId)?.runToken === runToken,
    onEmit: (chunk) => {
      updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
        ...turn,
        content: `${turn.content}${chunk}`,
      }));
    },
  });

  activeRuntimes.set(threadId, { controller, deltaQueue, runToken });

  useAiChatStreamStore.setState((prev) => {
    const retained = (prev.localTurnsByThread[threadId] ?? []).filter(
      (turn) =>
        turn.isStreaming ||
        turn.status !== "ok" ||
        !existingServerMessageIds.has(turn.id),
    );
    const nextPermission = { ...prev.permissionErrorByThread };
    delete nextPermission[threadId];
    const nextValidation = { ...prev.validationErrorByThread };
    delete nextValidation[threadId];
    return {
      activeStreamsByThread: {
        ...prev.activeStreamsByThread,
        [threadId]: {
          threadId,
          projectId,
          organizationId,
          kind: "ask",
          startedAt: nowMs,
        },
      },
      localTurnsByThread: {
        ...prev.localTurnsByThread,
        [threadId]: [...retained, optimisticUserTurn, optimisticAssistantTurn],
      },
      permissionErrorByThread: nextPermission,
      validationErrorByThread: nextValidation,
    };
  });

  try {
    await streamAiChatAsk({
      projectId,
      threadId,
      query,
      signal: controller.signal,
      onTelemetry: (telemetry) => {
        latestTelemetry = telemetry;
      },
      onEvent: (event) => {
        if (event.event === "started") {
          const realUserMessageId = event.data.userMessageId;
          if (realUserMessageId) {
            updateLocalTurn(threadId, activeUserTurnId, (turn) => ({
              ...turn,
              id: realUserMessageId,
            }));
            activeUserTurnId = realUserMessageId;
            updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
              ...turn,
              replyToMessageId: realUserMessageId,
            }));
          }
          return;
        }

        if (event.event === "progress") {
          updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
            ...turn,
            liveProgressPhase: event.data.phase,
            liveProgressElapsedMs: event.data.elapsedMs,
          }));
          return;
        }

        if (event.event === "step") {
          collectedSteps = upsertRetrievalStep(collectedSteps, event.data);
          const snapshot = collectedSteps;
          updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
            ...turn,
            retrievalSteps: snapshot,
          }));
          return;
        }

        if (event.event === "thought") {
          collectedSteps = appendStepThought(
            collectedSteps,
            event.data.stepId,
            event.data.text,
          );
          const snapshot = collectedSteps;
          updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
            ...turn,
            retrievalSteps: snapshot,
          }));
          return;
        }

        if (event.event === "delta") {
          deltaQueue.enqueue(event.data.text);
          return;
        }

        if (event.event === "completed") {
          const isSecurityRevoked =
            Boolean(event.data.revokedBySecurityGuard) ||
            event.data.noAnswerReason === "source_revoked_in_flight" ||
            event.data.noAnswerReason === "membership_revoked_in_flight" ||
            event.data.noAnswerReason === "source_authorization_unavailable";
          if (isSecurityRevoked) {
            revokedInStream = true;
            deltaQueue.cancel();
          } else {
            deltaQueue.flushNow();
          }
          const finalId = event.data.messageId || activeAssistantTurnId;
          const finishedAt = Date.now();
          const resolvedSteps =
            event.data.retrievalSteps.length > 0
              ? event.data.retrievalSteps
              : settleRunningSteps(
                  collectedSteps,
                  isSecurityRevoked ? "failed" : "completed",
                );

          useAiChatStreamStore.setState((prev) => ({
            activityTimingsByMessageId: {
              ...prev.activityTimingsByMessageId,
              [finalId]: {
                activityStartedAt: Date.parse(nowIso),
                activityFinishedAt: finishedAt,
              },
            },
            answerStatusByMessageId: {
              ...prev.answerStatusByMessageId,
              [finalId]: isSecurityRevoked
                ? "no_answer"
                : event.data.answerStatus,
            },
            answerMetaByMessageId: {
              ...prev.answerMetaByMessageId,
              [finalId]: {
                answerDisposition: isSecurityRevoked
                  ? "pure_abstention"
                  : event.data.answerDisposition,
                noAnswerReason:
                  event.data.noAnswerReason ??
                  (isSecurityRevoked ? "source_revoked_in_flight" : undefined),
                abstentionExplanation: isSecurityRevoked
                  ? undefined
                  : event.data.abstentionExplanation,
                ...(isSecurityRevoked ? { revokedBySecurityGuard: true } : {}),
                ...(latestTelemetry
                  ? { streamTelemetry: latestTelemetry }
                  : {}),
              },
            },
            ...(resolvedSteps.length > 0
              ? {
                  retrievalStepsByMessageId: {
                    ...prev.retrievalStepsByMessageId,
                    [finalId]: resolvedSteps,
                  },
                }
              : {}),
          }));

          if (event.data.noAnswerReason === "membership_revoked_in_flight") {
            setThreadPermissionError(threadId, "permission_denied");
          }

          updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
            ...turn,
            id: finalId,
            content: isSecurityRevoked
              ? ""
              : event.data.content || turn.content,
            status: "ok",
            isStreaming: false,
            liveProgressPhase: undefined,
            activityFinishedAt: finishedAt,
            answerStatus: isSecurityRevoked
              ? "no_answer"
              : event.data.answerStatus,
            answerDisposition: isSecurityRevoked
              ? "pure_abstention"
              : event.data.answerDisposition,
            noAnswerReason:
              event.data.noAnswerReason ??
              (isSecurityRevoked ? "source_revoked_in_flight" : undefined),
            abstentionExplanation: isSecurityRevoked
              ? undefined
              : event.data.abstentionExplanation,
            ...(isSecurityRevoked ? { revokedBySecurityGuard: true } : {}),
            ...(latestTelemetry ? { streamTelemetry: latestTelemetry } : {}),
            ...(event.data.replyToMessageId
              ? { replyToMessageId: event.data.replyToMessageId }
              : {}),
            citations: isSecurityRevoked ? [] : event.data.citations,
            sessionCitations: isSecurityRevoked
              ? []
              : event.data.sessionCitations,
            retrievalSteps:
              resolvedSteps.length > 0
                ? resolvedSteps
                : settleRunningSteps(
                    turn.retrievalSteps,
                    isSecurityRevoked ? "failed" : "completed",
                  ),
          }));

          if (!isSecurityRevoked && typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("continuum:ai-chat-completed", {
                detail: {
                  projectId,
                  threadId,
                  messageId: finalId,
                },
              }),
            );
          }
          activeAssistantTurnId = finalId;
          return;
        }

        if (event.event === "failed") {
          const isSecurityRevokedFailure =
            Boolean(event.data.revokedBySecurityGuard) ||
            event.data.code === "SOURCE_REVOKED_IN_FLIGHT" ||
            event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT";
          if (isSecurityRevokedFailure) {
            revokedInStream = true;
            deltaQueue.cancel();
          } else {
            deltaQueue.flushNow();
          }
          const failedId = event.data.messageId || activeAssistantTurnId;
          if (event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT") {
            setThreadPermissionError(threadId, "permission_denied");
          }
          updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
            ...turn,
            id: failedId,
            ...(isSecurityRevokedFailure
              ? {
                  content: "",
                  citations: [],
                  sessionCitations: [],
                  answerStatus: "no_answer" as const,
                  answerDisposition: "pure_abstention" as const,
                  noAnswerReason:
                    event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT"
                      ? "membership_revoked_in_flight"
                      : "source_revoked_in_flight",
                  abstentionExplanation: undefined,
                  revokedBySecurityGuard: true,
                }
              : {}),
            status: "failed",
            isStreaming: false,
            liveProgressPhase: undefined,
            activityFinishedAt: Date.now(),
            ...(latestTelemetry ? { streamTelemetry: latestTelemetry } : {}),
            retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
            errorCode: event.data.code,
            errorMessage: event.data.message || defaultErrorMessage,
          }));
          activeAssistantTurnId = failedId;
        }
      },
    });

    if (!revokedInStream) {
      deltaQueue.flushNow();
    }
    await syncCompletedStreamQueries(
      queryClient,
      organizationId,
      projectId,
      threadId,
    );
  } catch (error) {
    if (!revokedInStream) {
      deltaQueue.flushNow();
    }
    if (isAbortError(error) || controller.signal.aborted) {
      updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
        ...turn,
        status: "cancelled",
        isStreaming: false,
        liveProgressPhase: undefined,
        activityFinishedAt: Date.now(),
        ...(latestTelemetry ? { streamTelemetry: latestTelemetry } : {}),
      }));
    } else if (isProjectOrAuthAccessError(error)) {
      if (error.status === 401) {
        revalidateCurrentUserSession(queryClient);
      }
      setThreadPermissionError(
        threadId,
        error.status === 401 ? "session_expired" : "permission_denied",
      );
      updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
        ...turn,
        status: "failed",
        isStreaming: false,
        activityFinishedAt: Date.now(),
        retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
        errorCode: error.code,
        errorMessage:
          error instanceof ApiError ? error.message : permissionDeniedMessage,
      }));
    } else {
      if (error instanceof ApiError && error.status >= 500) {
        void reconcileAfterInterruptedStream(
          queryClient,
          organizationId,
          projectId,
          threadId,
          activeUserTurnId,
          activeAssistantTurnId,
        );
      }
      updateLocalTurn(threadId, activeAssistantTurnId, (turn) => ({
        ...turn,
        status: "failed",
        isStreaming: false,
        activityFinishedAt: Date.now(),
        retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
        errorCode: error instanceof ApiError ? error.code : undefined,
        errorMessage:
          error instanceof Error ? error.message : defaultErrorMessage,
      }));
    }
  } finally {
    deltaQueue.cancel();
    if (activeRuntimes.get(threadId)?.runToken === runToken) {
      activeRuntimes.delete(threadId);
      useAiChatStreamStore.setState((prev) => {
        if (!prev.activeStreamsByThread[threadId]) return prev;
        const next = { ...prev.activeStreamsByThread };
        delete next[threadId];
        return { activeStreamsByThread: next };
      });
    }
  }
}

export interface StartAiChatRegenerateStreamInput {
  organizationId: string;
  projectId: string;
  threadId: string;
  targetMessage: DisplayAiChatMessage;
  questionMessage?: DisplayAiChatMessage;
  existingServerMessageIds: ReadonlySet<string>;
  queryClient: QueryClient;
  defaultErrorMessage: string;
  permissionDeniedMessage: string;
  regenerateConflictMessage: string;
}

export async function startAiChatRegenerateStream({
  organizationId,
  projectId,
  threadId,
  targetMessage,
  questionMessage,
  existingServerMessageIds,
  queryClient,
  defaultErrorMessage,
  permissionDeniedMessage,
  regenerateConflictMessage,
}: StartAiChatRegenerateStreamInput): Promise<void> {
  if (activeRuntimes.has(threadId)) return;

  const controller = new AbortController();
  const runToken = Symbol(threadId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const tempRegenId = `local-assistant-regen-${nowMs}`;

  const optimisticRegenTurn: DisplayAiChatMessage = {
    id: tempRegenId,
    role: "assistant",
    content: "",
    status: "ok",
    citations: [],
    sessionCitations: [],
    retrievalSteps: [],
    createdAt: nowIso,
    ...((targetMessage.replyToMessageId ?? questionMessage?.id)
      ? {
          replyToMessageId:
            targetMessage.replyToMessageId ?? questionMessage?.id,
        }
      : {}),
    regeneratedFromMessageId: targetMessage.id,
    isStreaming: true,
    activityStartedAt: Date.parse(nowIso),
  };

  let activeRegenTurnId = tempRegenId;
  let collectedSteps: AiChatRetrievalStep[] = [];
  let latestTelemetry: AiChatClientStreamTelemetry | undefined;
  let revokedInStream = false;

  const deltaQueue = createSmoothDeltaQueue({
    shouldContinue: () =>
      !controller.signal.aborted &&
      activeRuntimes.get(threadId)?.runToken === runToken,
    onEmit: (chunk) => {
      updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
        ...turn,
        content: `${turn.content}${chunk}`,
      }));
    },
  });

  activeRuntimes.set(threadId, { controller, deltaQueue, runToken });

  useAiChatStreamStore.setState((prev) => {
    const retained = (prev.localTurnsByThread[threadId] ?? []).filter(
      (turn) =>
        turn.isStreaming ||
        turn.status !== "ok" ||
        !existingServerMessageIds.has(turn.id),
    );
    const nextPermission = { ...prev.permissionErrorByThread };
    delete nextPermission[threadId];
    const nextValidation = { ...prev.validationErrorByThread };
    delete nextValidation[threadId];
    return {
      activeStreamsByThread: {
        ...prev.activeStreamsByThread,
        [threadId]: {
          threadId,
          projectId,
          organizationId,
          kind: "regenerate",
          startedAt: nowMs,
        },
      },
      localTurnsByThread: {
        ...prev.localTurnsByThread,
        [threadId]: [...retained, optimisticRegenTurn],
      },
      permissionErrorByThread: nextPermission,
      validationErrorByThread: nextValidation,
    };
  });

  try {
    await streamAiChatRegenerate({
      projectId,
      threadId,
      messageId: targetMessage.id,
      signal: controller.signal,
      onTelemetry: (telemetry) => {
        latestTelemetry = telemetry;
      },
      onEvent: (event) => {
        if (event.event === "started") {
          if (event.data.userMessageId) {
            updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
              ...turn,
              replyToMessageId: event.data.userMessageId,
            }));
          }
          return;
        }

        if (event.event === "progress") {
          updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
            ...turn,
            liveProgressPhase: event.data.phase,
            liveProgressElapsedMs: event.data.elapsedMs,
          }));
          return;
        }

        if (event.event === "step") {
          collectedSteps = upsertRetrievalStep(collectedSteps, event.data);
          const snapshot = collectedSteps;
          updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
            ...turn,
            retrievalSteps: snapshot,
          }));
          return;
        }

        if (event.event === "thought") {
          collectedSteps = appendStepThought(
            collectedSteps,
            event.data.stepId,
            event.data.text,
          );
          const snapshot = collectedSteps;
          updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
            ...turn,
            retrievalSteps: snapshot,
          }));
          return;
        }

        if (event.event === "delta") {
          deltaQueue.enqueue(event.data.text);
          return;
        }

        if (event.event === "completed") {
          const isSecurityRevoked =
            Boolean(event.data.revokedBySecurityGuard) ||
            event.data.noAnswerReason === "source_revoked_in_flight" ||
            event.data.noAnswerReason === "membership_revoked_in_flight" ||
            event.data.noAnswerReason === "source_authorization_unavailable";
          if (isSecurityRevoked) {
            revokedInStream = true;
            deltaQueue.cancel();
          } else {
            deltaQueue.flushNow();
          }
          const finalId = event.data.messageId || activeRegenTurnId;
          const finishedAt = Date.now();
          const resolvedSteps =
            event.data.retrievalSteps.length > 0
              ? event.data.retrievalSteps
              : settleRunningSteps(
                  collectedSteps,
                  isSecurityRevoked ? "failed" : "completed",
                );

          useAiChatStreamStore.setState((prev) => ({
            activityTimingsByMessageId: {
              ...prev.activityTimingsByMessageId,
              [finalId]: {
                activityStartedAt: Date.parse(nowIso),
                activityFinishedAt: finishedAt,
              },
            },
            answerStatusByMessageId: {
              ...prev.answerStatusByMessageId,
              [finalId]: isSecurityRevoked
                ? "no_answer"
                : event.data.answerStatus,
            },
            answerMetaByMessageId: {
              ...prev.answerMetaByMessageId,
              [finalId]: {
                answerDisposition: isSecurityRevoked
                  ? "pure_abstention"
                  : event.data.answerDisposition,
                noAnswerReason:
                  event.data.noAnswerReason ??
                  (isSecurityRevoked ? "source_revoked_in_flight" : undefined),
                abstentionExplanation: isSecurityRevoked
                  ? undefined
                  : event.data.abstentionExplanation,
                ...(isSecurityRevoked ? { revokedBySecurityGuard: true } : {}),
                ...(latestTelemetry
                  ? { streamTelemetry: latestTelemetry }
                  : {}),
              },
            },
            ...(resolvedSteps.length > 0
              ? {
                  retrievalStepsByMessageId: {
                    ...prev.retrievalStepsByMessageId,
                    [finalId]: resolvedSteps,
                  },
                }
              : {}),
          }));

          if (event.data.noAnswerReason === "membership_revoked_in_flight") {
            setThreadPermissionError(threadId, "permission_denied");
          }

          updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
            ...turn,
            id: finalId,
            content: isSecurityRevoked
              ? ""
              : event.data.content || turn.content,
            status: "ok",
            isStreaming: false,
            liveProgressPhase: undefined,
            activityFinishedAt: finishedAt,
            answerStatus: isSecurityRevoked
              ? "no_answer"
              : event.data.answerStatus,
            answerDisposition: isSecurityRevoked
              ? "pure_abstention"
              : event.data.answerDisposition,
            noAnswerReason:
              event.data.noAnswerReason ??
              (isSecurityRevoked ? "source_revoked_in_flight" : undefined),
            abstentionExplanation: isSecurityRevoked
              ? undefined
              : event.data.abstentionExplanation,
            ...(isSecurityRevoked ? { revokedBySecurityGuard: true } : {}),
            ...(latestTelemetry ? { streamTelemetry: latestTelemetry } : {}),
            citations: isSecurityRevoked ? [] : event.data.citations,
            sessionCitations: isSecurityRevoked
              ? []
              : event.data.sessionCitations,
            retrievalSteps:
              resolvedSteps.length > 0
                ? resolvedSteps
                : settleRunningSteps(
                    turn.retrievalSteps,
                    isSecurityRevoked ? "failed" : "completed",
                  ),
            ...(event.data.replyToMessageId
              ? { replyToMessageId: event.data.replyToMessageId }
              : {}),
            ...(event.data.regeneratedFromMessageId
              ? {
                  regeneratedFromMessageId:
                    event.data.regeneratedFromMessageId,
                }
              : {}),
          }));
          activeRegenTurnId = finalId;
          return;
        }

        if (event.event === "failed") {
          const isSecurityRevokedFailure =
            Boolean(event.data.revokedBySecurityGuard) ||
            event.data.code === "SOURCE_REVOKED_IN_FLIGHT" ||
            event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT";
          if (isSecurityRevokedFailure) {
            revokedInStream = true;
            deltaQueue.cancel();
          } else {
            deltaQueue.flushNow();
          }
          const failedId = event.data.messageId || activeRegenTurnId;
          if (event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT") {
            setThreadPermissionError(threadId, "permission_denied");
          }
          updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
            ...turn,
            id: failedId,
            ...(isSecurityRevokedFailure
              ? {
                  content: "",
                  citations: [],
                  sessionCitations: [],
                  answerStatus: "no_answer" as const,
                  answerDisposition: "pure_abstention" as const,
                  noAnswerReason:
                    event.data.code === "MEMBERSHIP_REVOKED_IN_FLIGHT"
                      ? "membership_revoked_in_flight"
                      : "source_revoked_in_flight",
                  abstentionExplanation: undefined,
                  revokedBySecurityGuard: true,
                }
              : {}),
            status: "failed",
            isStreaming: false,
            liveProgressPhase: undefined,
            activityFinishedAt: Date.now(),
            ...(latestTelemetry ? { streamTelemetry: latestTelemetry } : {}),
            retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
            errorCode: event.data.code,
            errorMessage: event.data.message || defaultErrorMessage,
            ...(event.data.replyToMessageId
              ? { replyToMessageId: event.data.replyToMessageId }
              : {}),
            ...(event.data.regeneratedFromMessageId
              ? {
                  regeneratedFromMessageId:
                    event.data.regeneratedFromMessageId,
                }
              : {}),
          }));
          activeRegenTurnId = failedId;
        }
      },
    });

    if (!revokedInStream) {
      deltaQueue.flushNow();
    }
    await syncCompletedStreamQueries(
      queryClient,
      organizationId,
      projectId,
      threadId,
    );
  } catch (error) {
    if (!revokedInStream) {
      deltaQueue.flushNow();
    }
    if (error instanceof ApiError && error.status === 409) {
      useAiChatStreamStore.setState((prev) => ({
        localTurnsByThread: {
          ...prev.localTurnsByThread,
          [threadId]: (prev.localTurnsByThread[threadId] ?? []).filter(
            (turn) => turn.id !== activeRegenTurnId,
          ),
        },
      }));
      setThreadValidationError(threadId, regenerateConflictMessage);
    } else if (isAbortError(error) || controller.signal.aborted) {
      updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
        ...turn,
        status: "cancelled",
        isStreaming: false,
        liveProgressPhase: undefined,
        activityFinishedAt: Date.now(),
        ...(latestTelemetry ? { streamTelemetry: latestTelemetry } : {}),
      }));
    } else if (isProjectOrAuthAccessError(error)) {
      if (error.status === 401) {
        revalidateCurrentUserSession(queryClient);
      }
      setThreadPermissionError(
        threadId,
        error.status === 401 ? "session_expired" : "permission_denied",
      );
      updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
        ...turn,
        status: "failed",
        isStreaming: false,
        activityFinishedAt: Date.now(),
        retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
        errorCode: error.code,
        errorMessage:
          error instanceof ApiError ? error.message : permissionDeniedMessage,
      }));
    } else {
      const replyToMessageId =
        targetMessage.replyToMessageId ?? questionMessage?.id;
      if (
        error instanceof ApiError &&
        error.status >= 500 &&
        replyToMessageId
      ) {
        void reconcileAfterInterruptedStream(
          queryClient,
          organizationId,
          projectId,
          threadId,
          replyToMessageId,
          activeRegenTurnId,
        );
      }
      updateLocalTurn(threadId, activeRegenTurnId, (turn) => ({
        ...turn,
        status: "failed",
        isStreaming: false,
        activityFinishedAt: Date.now(),
        retrievalSteps: settleRunningSteps(turn.retrievalSteps, "failed"),
        errorCode: error instanceof ApiError ? error.code : undefined,
        errorMessage:
          error instanceof Error ? error.message : defaultErrorMessage,
      }));
    }
  } finally {
    deltaQueue.cancel();
    if (activeRuntimes.get(threadId)?.runToken === runToken) {
      activeRuntimes.delete(threadId);
      useAiChatStreamStore.setState((prev) => {
        if (!prev.activeStreamsByThread[threadId]) return prev;
        const next = { ...prev.activeStreamsByThread };
        delete next[threadId];
        return { activeStreamsByThread: next };
      });
    }
  }
}
