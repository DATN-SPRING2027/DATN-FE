import {
  ApiError,
  getApiBaseUrl,
  getCsrfToken,
  getExpectedOrganizationId,
  recoverAuthSession,
} from "@/lib/api-client";
import type {
  AiChatAnswerDisposition,
  AiChatClientStreamTelemetry,
  AiChatCompletedEventData,
  AiChatDeltaVerificationTier,
  AiChatFailedEventData,
  AiChatProgressPhase,
  AiChatRetrievalStep,
  AiChatStreamEvent,
  AiChatStreamTimings,
} from "./ai-chat.types";

const ALLOWED_PROGRESS_PHASES: ReadonlySet<string> =
  new Set<AiChatProgressPhase>([
    "searching_knowledge",
    "selecting_evidence",
    "generating_answer",
    "verifying_answer",
    "finalizing",
  ]);

const ALLOWED_ANSWER_DISPOSITIONS: ReadonlySet<string> =
  new Set<AiChatAnswerDisposition>([
    "answered",
    "partial_answered",
    "cited_abstention",
    "pure_abstention",
  ]);

const ALLOWED_VERIFICATION_TIERS: ReadonlySet<string> =
  new Set<AiChatDeltaVerificationTier>([
    "deterministic_sentence_block",
    "post_verification_buffered",
    "unverified_open_chat",
  ]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonNegativeInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : 0;
}

function nullableNonNegativeInt(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : null;
}

function parseStreamTimings(raw: unknown): AiChatStreamTimings | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const hasKnownKey =
    "retrievalMs" in raw ||
    "firstProgressMs" in raw ||
    "firstRawProviderTokenMs" in raw ||
    "firstVerifiedAnswerMs" in raw ||
    "e2eMs" in raw ||
    "cancellationMs" in raw;
  if (!hasKnownKey) return undefined;
  return {
    retrievalMs: nonNegativeInt(raw.retrievalMs),
    firstProgressMs: nullableNonNegativeInt(raw.firstProgressMs),
    firstRawProviderTokenMs: nullableNonNegativeInt(
      raw.firstRawProviderTokenMs,
    ),
    firstVerifiedAnswerMs: nullableNonNegativeInt(raw.firstVerifiedAnswerMs),
    e2eMs: nonNegativeInt(raw.e2eMs),
    cancellationMs: nullableNonNegativeInt(raw.cancellationMs),
  };
}

export function aiChatCsrfHeaders(): Record<string, string> {
  const token = getCsrfToken();
  return token ? { "X-CSRF-Token": token } : {};
}

export interface StreamAiChatAskInput {
  projectId: string;
  threadId: string;
  query: string;
  signal?: AbortSignal;
  onEvent: (event: AiChatStreamEvent) => void;
  onTelemetry?: (telemetry: AiChatClientStreamTelemetry) => void;
}

export interface StreamAiChatRegenerateInput {
  projectId: string;
  threadId: string;
  messageId: string;
  signal?: AbortSignal;
  onEvent: (event: AiChatStreamEvent) => void;
  onTelemetry?: (telemetry: AiChatClientStreamTelemetry) => void;
}

function parseSseFrameBlock(rawBlock: string): AiChatStreamEvent | null {
  const lines = rawBlock.split(/\r?\n/);
  let eventName = "";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      eventName = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trimStart());
    }
  }

  if (!eventName || dataLines.length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(dataLines.join("\n"));
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed)) return null;

  switch (eventName) {
    case "started":
      if (
        typeof parsed.runId !== "string" ||
        typeof parsed.threadId !== "string"
      ) {
        return null;
      }
      return {
        event: "started",
        data: {
          runId: parsed.runId,
          threadId: parsed.threadId,
          ...(typeof parsed.userMessageId === "string"
            ? { userMessageId: parsed.userMessageId }
            : {}),
        },
      };
    case "progress": {
      const phase =
        typeof parsed.phase === "string" &&
        ALLOWED_PROGRESS_PHASES.has(parsed.phase)
          ? (parsed.phase as AiChatProgressPhase)
          : null;
      if (!phase) return null;
      const label =
        typeof parsed.label === "string" && parsed.label.trim()
          ? parsed.label.trim().slice(0, 160)
          : phase;
      return {
        event: "progress",
        data: {
          phase,
          label,
          elapsedMs: nonNegativeInt(parsed.elapsedMs),
        },
      };
    }
    case "step":
      if (
        typeof parsed.kind !== "string" ||
        typeof parsed.label !== "string"
      ) {
        return null;
      }
      return {
        event: "step",
        data: parsed as unknown as AiChatRetrievalStep,
      };
    case "thought":
      if (
        typeof parsed.stepId !== "string" ||
        typeof parsed.text !== "string"
      ) {
        return null;
      }
      return {
        event: "thought",
        data: {
          stepId: parsed.stepId,
          text: parsed.text,
        },
      };
    case "delta": {
      if (typeof parsed.text !== "string") return null;
      const verificationTier =
        typeof parsed.verificationTier === "string" &&
        ALLOWED_VERIFICATION_TIERS.has(parsed.verificationTier)
          ? (parsed.verificationTier as AiChatDeltaVerificationTier)
          : undefined;
      return {
        event: "delta",
        data: {
          text: parsed.text,
          ...(typeof parsed.verified === "boolean"
            ? { verified: parsed.verified }
            : {}),
          ...(verificationTier ? { verificationTier } : {}),
        },
      };
    }
    case "completed": {
      if (
        typeof parsed.messageId !== "string" ||
        typeof parsed.content !== "string"
      ) {
        return null;
      }
      const noAnswerReason =
        typeof parsed.noAnswerReason === "string"
          ? parsed.noAnswerReason
          : undefined;
      const revokedBySecurityGuard =
        parsed.revokedBySecurityGuard === true ||
        noAnswerReason === "source_revoked_in_flight" ||
        noAnswerReason === "membership_revoked_in_flight";
      const rawDisposition =
        typeof parsed.answerDisposition === "string" &&
        ALLOWED_ANSWER_DISPOSITIONS.has(parsed.answerDisposition)
          ? (parsed.answerDisposition as AiChatAnswerDisposition)
          : undefined;
      const answerDisposition: AiChatAnswerDisposition | undefined =
        revokedBySecurityGuard ? "pure_abstention" : rawDisposition;
      const answerStatus: "answered" | "no_answer" =
        revokedBySecurityGuard ||
        answerDisposition === "cited_abstention" ||
        answerDisposition === "pure_abstention" ||
        parsed.answerStatus === "no_answer"
          ? "no_answer"
          : "answered";
      const timings = parseStreamTimings(parsed.timings);
      const data: AiChatCompletedEventData = {
        messageId: parsed.messageId,
        content: parsed.content,
        answerStatus,
        ...(answerDisposition ? { answerDisposition } : {}),
        ...(!revokedBySecurityGuard &&
        typeof parsed.abstentionExplanation === "string" &&
        parsed.abstentionExplanation.trim()
          ? { abstentionExplanation: parsed.abstentionExplanation.trim() }
          : {}),
        ...(parsed.partial === true ? { partial: true } : {}),
        ...(noAnswerReason ? { noAnswerReason } : {}),
        ...(parsed.degraded === true ? { degraded: true } : {}),
        ...(typeof parsed.degradedReason === "string"
          ? { degradedReason: parsed.degradedReason }
          : {}),
        ...(revokedBySecurityGuard ? { revokedBySecurityGuard: true } : {}),
        citations: revokedBySecurityGuard
          ? []
          : Array.isArray(parsed.citations)
            ? (parsed.citations as AiChatCompletedEventData["citations"])
            : [],
        sessionCitations: revokedBySecurityGuard
          ? []
          : Array.isArray(parsed.sessionCitations)
            ? (parsed.sessionCitations as AiChatCompletedEventData["sessionCitations"])
            : [],
        retrievalSteps: Array.isArray(parsed.retrievalSteps)
          ? (parsed.retrievalSteps as AiChatCompletedEventData["retrievalSteps"])
          : [],
        ...(timings ? { timings } : {}),
        ...(typeof parsed.replyToMessageId === "string"
          ? { replyToMessageId: parsed.replyToMessageId }
          : {}),
        ...(typeof parsed.regeneratedFromMessageId === "string"
          ? { regeneratedFromMessageId: parsed.regeneratedFromMessageId }
          : {}),
      };
      return {
        event: "completed",
        data,
      };
    }
    case "failed": {
      if (
        typeof parsed.code !== "string" &&
        typeof parsed.message !== "string"
      ) {
        return null;
      }
      const code =
        typeof parsed.code === "string" && parsed.code.trim()
          ? parsed.code.trim()
          : "STREAM_ERROR";
      const revokedBySecurityGuard =
        parsed.revokedBySecurityGuard === true ||
        code === "SOURCE_REVOKED_IN_FLIGHT" ||
        code === "MEMBERSHIP_REVOKED_IN_FLIGHT";
      const timings = parseStreamTimings(parsed.timings);
      const data: AiChatFailedEventData = {
        code,
        message:
          typeof parsed.message === "string" && parsed.message.trim()
            ? parsed.message.trim()
            : "The AI response stream failed.",
        retryable:
          typeof parsed.retryable === "boolean"
            ? parsed.retryable
            : !revokedBySecurityGuard,
        ...(typeof parsed.messageId === "string"
          ? { messageId: parsed.messageId }
          : {}),
        ...(typeof parsed.replyToMessageId === "string"
          ? { replyToMessageId: parsed.replyToMessageId }
          : {}),
        ...(typeof parsed.regeneratedFromMessageId === "string"
          ? { regeneratedFromMessageId: parsed.regeneratedFromMessageId }
          : {}),
        ...(revokedBySecurityGuard ? { revokedBySecurityGuard: true } : {}),
        ...(timings ? { timings } : {}),
      };
      return {
        event: "failed",
        data,
      };
    }
    default:
      return null;
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function streamInterruptedError(): ApiError {
  return new ApiError(
    503,
    "STREAM_INTERRUPTED",
    "The AI response stream ended before a final result was received.",
  );
}

async function consumeAiChatSseStream(
  url: string,
  body: Record<string, unknown>,
  signal: AbortSignal | undefined,
  onEvent: (event: AiChatStreamEvent) => void,
  onTelemetry?: (telemetry: AiChatClientStreamTelemetry) => void,
): Promise<void> {
  const startedAtMs = Date.now();
  const perfStart =
    typeof performance !== "undefined" ? performance.now() : startedAtMs;
  const elapsedMsNow = () =>
    Math.max(
      0,
      Math.round(
        (typeof performance !== "undefined" ? performance.now() : Date.now()) -
          perfStart,
      ),
    );

  let firstProgressMs: number | null = null;
  let firstVerifiedAnswerMs: number | null = null;
  let completedMs: number | null = null;
  let cancelledMs: number | null = null;
  let telemetryEmitted = false;

  const emitTelemetry = () => {
    if (telemetryEmitted || !onTelemetry) return;
    telemetryEmitted = true;
    onTelemetry({
      startedAtMs,
      firstProgressMs,
      firstVerifiedAnswerMs,
      completedMs,
      cancelledMs,
    });
  };

  const buildHeaders = () => {
    const nextHeaders = new Headers({
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...aiChatCsrfHeaders(),
    });
    const expectedOrg = getExpectedOrganizationId();
    if (expectedOrg) {
      nextHeaders.set("X-Expected-Organization-Id", expectedOrg);
    }
    return nextHeaders;
  };

  const executeFetch = async () => {
    try {
      return await fetch(url, {
        method: "POST",
        headers: buildHeaders(),
        credentials: "include",
        cache: "no-store",
        signal,
        body: JSON.stringify(body),
      });
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) {
        if (cancelledMs === null) cancelledMs = elapsedMsNow();
        emitTelemetry();
        throw error;
      }
      emitTelemetry();
      throw streamInterruptedError();
    }
  };

  let response = await executeFetch();

  if (response.status === 401 && !signal?.aborted) {
    await recoverAuthSession();
    if (signal?.aborted) {
      throw (
        signal.reason ??
        new DOMException("The operation was aborted", "AbortError")
      );
    }
    response = await executeFetch();
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "Unknown error");
    let detail: {
      code?: string;
      message?: string;
      details?: Record<string, unknown>;
    } = {};
    try {
      detail = JSON.parse(errorBody) as typeof detail;
    } catch {
      // Keep raw fallback message when non-JSON.
    }
    const parsedDetails =
      typeof detail.details === "object" &&
      detail.details !== null &&
      !Array.isArray(detail.details)
        ? detail.details
        : undefined;
    emitTelemetry();
    throw new ApiError(
      response.status,
      detail.code,
      detail.message ??
        `AI Chat stream request failed (${response.status} ${response.statusText})`,
      undefined,
      false,
      parsedDetails,
    );
  }

  if (!response.body) {
    emitTelemetry();
    throw new ApiError(
      502,
      "SAG_STREAM_UNAVAILABLE",
      "Streaming response body is unavailable.",
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let streamDone = false;
  let receivedTerminalEvent = false;
  let readerCancelled = false;

  const cancelReaderSafely = () => {
    if (readerCancelled || streamDone) return;
    readerCancelled = true;
    void reader.cancel().catch(() => undefined);
  };

  const onAbort = () => {
    if (cancelledMs === null) {
      cancelledMs = elapsedMsNow();
    }
    cancelReaderSafely();
  };
  if (signal) {
    if (signal.aborted) {
      onAbort();
    } else {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  }

  const dispatchParsedEvent = (event: AiChatStreamEvent) => {
    if (receivedTerminalEvent) return;
    if (
      (event.event === "progress" || event.event === "step") &&
      firstProgressMs === null
    ) {
      firstProgressMs = elapsedMsNow();
    }
    if (
      event.event === "delta" &&
      event.data.text.length > 0 &&
      event.data.verified === true &&
      event.data.verificationTier !== "unverified_open_chat" &&
      firstVerifiedAnswerMs === null
    ) {
      firstVerifiedAnswerMs = elapsedMsNow();
    }
    if (event.event === "completed") {
      receivedTerminalEvent = true;
      completedMs = elapsedMsNow();
      const isPureAbstention =
        event.data.answerDisposition === "pure_abstention" ||
        (event.data.answerStatus === "no_answer" &&
          event.data.answerDisposition !== "cited_abstention");
      if (event.data.revokedBySecurityGuard) {
        firstVerifiedAnswerMs = null;
        cancelledMs = completedMs;
      } else if (isPureAbstention) {
        firstVerifiedAnswerMs = null;
      } else if (
        event.data.answerStatus === "answered" &&
        event.data.content.length > 0 &&
        firstVerifiedAnswerMs === null
      ) {
        firstVerifiedAnswerMs = completedMs;
      }
      onEvent(event);
      emitTelemetry();
      return;
    }
    if (event.event === "failed") {
      receivedTerminalEvent = true;
      completedMs = elapsedMsNow();
      if (event.data.revokedBySecurityGuard) {
        firstVerifiedAnswerMs = null;
        cancelledMs = completedMs;
      }
      onEvent(event);
      emitTelemetry();
      return;
    }
    onEvent(event);
  };

  try {
    while (!receivedTerminalEvent) {
      if (signal?.aborted) {
        throw new DOMException("The operation was aborted", "AbortError");
      }
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (error) {
        if (receivedTerminalEvent) break;
        if (signal?.aborted || isAbortError(error)) throw error;
        throw streamInterruptedError();
      }
      const { value, done } = chunk;
      if (done) {
        streamDone = true;
        break;
      }
      buffer += decoder.decode(value, { stream: true });

      let match = /\r?\n\r?\n/.exec(buffer);
      while (match && !receivedTerminalEvent) {
        const rawBlock = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        const event = parseSseFrameBlock(rawBlock);
        if (event) {
          dispatchParsedEvent(event);
        }
        if (receivedTerminalEvent) break;
        match = /\r?\n\r?\n/.exec(buffer);
      }
    }

    if (streamDone && !receivedTerminalEvent && !signal?.aborted) {
      buffer += decoder.decode();
      if (buffer.trim()) {
        const trailing = parseSseFrameBlock(buffer);
        if (trailing) {
          dispatchParsedEvent(trailing);
        }
      }
    }
    if (signal?.aborted && !receivedTerminalEvent) {
      throw new DOMException("The operation was aborted", "AbortError");
    }
    if (!receivedTerminalEvent) throw streamInterruptedError();
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) {
      if (cancelledMs === null) {
        cancelledMs = elapsedMsNow();
      }
    }
    emitTelemetry();
    throw error;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    if (!streamDone && !readerCancelled) {
      readerCancelled = true;
      await reader.cancel().catch(() => undefined);
    }
    reader.releaseLock();
    emitTelemetry();
  }
}

export async function streamAiChatAsk({
  projectId,
  threadId,
  query,
  signal,
  onEvent,
  onTelemetry,
}: StreamAiChatAskInput): Promise<void> {
  const url = `${getApiBaseUrl()}/ai-chat/projects/${encodeURIComponent(
    projectId,
  )}/threads/${encodeURIComponent(threadId)}/ask`;
  await consumeAiChatSseStream(url, { query }, signal, onEvent, onTelemetry);
}

export async function streamAiChatRegenerate({
  projectId,
  threadId,
  messageId,
  signal,
  onEvent,
  onTelemetry,
}: StreamAiChatRegenerateInput): Promise<void> {
  const url = `${getApiBaseUrl()}/ai-chat/projects/${encodeURIComponent(
    projectId,
  )}/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(
    messageId,
  )}/regenerate`;
  await consumeAiChatSseStream(url, {}, signal, onEvent, onTelemetry);
}
