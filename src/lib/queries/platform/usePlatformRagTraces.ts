"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import { platformApiClient, platformKeys } from "./usePlatformConsole";
import type {
  RagTraceDetail,
  RagTraceSummary,
} from "@/components/platform/diagnostics/ragTrace.types";

export type PlatformRagRun = RagTraceSummary & {
  question?: string;
  threadId?: string;
};
const tracePath = "/platform/ai/diagnostics/traces";

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw invalid();
  return value as Record<string, unknown>;
}
function invalid() {
  return new ApiError(502, "INVALID_RESPONSE", "Invalid RAG trace response");
}
function text(value: unknown, limit = 128): string {
  if (typeof value !== "string" || value.length > limit) throw invalid();
  return value;
}
function timing(value: unknown): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    throw invalid();
  return value;
}
function count(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > 1000000
  )
    throw invalid();
  return value;
}
function member<T extends string>(value: unknown, values: readonly T[]): T {
  if (!values.includes(value as T)) throw invalid();
  return value as T;
}
const runtimeStates = [
  "running",
  "completed",
  "failed",
  "cancelled",
  "interrupted",
] as const;
const coverage = ["complete", "partial", "truncated", "not_recorded"] as const;
const stages = [
  "retrieval_candidates",
  "retrieval_selected",
  "tool_pack",
  "model_input",
  "final_citation",
] as const;
const reasons = [
  "insufficient_evidence",
  "empty_evidence",
  "weak_evidence",
  "context_budget",
  "context_window_trim",
  "timeout",
  "fallback",
  "provider_error",
  "citation_validation",
  "other",
] as const;
function array(value: unknown, limit: number): unknown[] {
  if (!Array.isArray(value) || value.length > limit) throw invalid();
  return value;
}

export function parsePlatformRagSummary(value: unknown): PlatformRagRun {
  const row = record(value);
  const startedAt = text(row.startedAt, 64);
  if (!Number.isFinite(Date.parse(startedAt))) throw invalid();
  return {
    traceId: text(row.traceId),
    requestId: text(row.requestId),
    runId: row.runId === null ? null : text(row.runId),
    startedAt,
    runtimeState: member(row.runtimeState, runtimeStates),
    answerStatus:
      row.answerStatus === null
        ? null
        : member(row.answerStatus, ["answered", "no_answer"] as const),
    captureState: member(row.captureState, [
      "recorded",
      "partial",
      "truncated",
    ]),
    durationMs: timing(row.durationMs),
    firstTextMs: timing(row.firstTextMs),
    ...(typeof row.question === "string"
      ? { question: text(row.question, 2000) }
      : {}),
    ...(typeof row.threadId === "string"
      ? { threadId: text(row.threadId) }
      : {}),
  };
}

export function parsePlatformRagDetail(value: unknown): RagTraceDetail {
  const row = record(value);
  if (row.schemaVersion !== 1) throw invalid();
  const detail: RagTraceDetail = {
    schemaVersion: 1,
    trace: parsePlatformRagSummary(row.trace),
    spans: array(row.spans, 500).map((value) => {
      const span = record(value);
      if (!Number.isSafeInteger(span.sequence) || Number(span.sequence) < 0)
        throw invalid();
      return {
        spanId: text(span.spanId),
        parentSpanId:
          span.parentSpanId === null ? null : text(span.parentSpanId),
        sequence: Number(span.sequence),
        kind: member(span.kind, [
          "request",
          "authorization",
          "routing",
          "retrieval",
          "ranking",
          "tool",
          "evidence_pack",
          "model_input",
          "generation",
          "citation",
        ]),
        startOffsetMs: timing(span.startOffsetMs),
        durationMs: timing(span.durationMs),
        status: member(span.status, runtimeStates),
        ...(span.reason ? { reason: member(span.reason, reasons) } : {}),
      };
    }),
    checkpoints: array(row.checkpoints, 500).map((value) => {
      const point = record(value);
      return {
        spanId: text(point.spanId),
        stage: member(point.stage, stages),
        coverage: member(point.coverage, coverage),
        items: array(point.items, 1000).map((value) => {
          const item = record(value);
          const common = {
            unitRef: text(item.unitRef),
            ...(item.rank != null ? { rank: timing(item.rank)! } : {}),
            ...(item.citationNumber != null
              ? { citationNumber: timing(item.citationNumber)! }
              : {}),
          };
          return item.disposition === "removed"
            ? {
                ...common,
                disposition: "removed" as const,
                reason: member(item.reason, reasons),
              }
            : {
                ...common,
                disposition: member(item.disposition, ["present"]),
                ...(item.reason
                  ? { reason: member(item.reason, reasons) }
                  : {}),
              };
        }),
      };
    }),
  };
  if (row.content == null) return detail;
  const content = record(row.content);
  const context = record(content.modelContext);
  const generation =
    context.generation === undefined ? undefined : record(context.generation);
  if (generation && typeof generation.groundingRequired !== "boolean")
    throw invalid();
  const retrieval =
    context.retrieval === undefined ? undefined : record(context.retrieval);
  const source = (value: unknown) => {
    const item = record(value);
    return {
      unitRef: text(item.unitRef),
      title: text(item.title, 1000),
      excerpt: text(item.excerpt, 32000),
    };
  };
  return {
    ...detail,
    content: {
      question:
        content.question === null ? null : text(content.question, 100000),
      answer: content.answer === null ? null : text(content.answer, 128000),
      messages: array(content.messages, 200).map((value) => {
        const message = record(value);
        if (typeof message.traced !== "boolean") throw invalid();
        return {
          messageId: text(message.messageId),
          role: member(message.role, ["user", "assistant", "system", "tool"]),
          content: text(message.content, 128000),
          traced: message.traced,
          ...(message.createdAt
            ? { createdAt: text(message.createdAt, 64) }
            : {}),
        };
      }),
      ...(content.conversationCoverage !== undefined
        ? {
            conversationCoverage: member(content.conversationCoverage, [
              "complete",
              "partial",
              "not_recorded",
            ] as const),
          }
        : {}),
      modelContext: {
        coverage: member(context.coverage, coverage),
        ...(generation
          ? {
              generation: {
                answerStatus: member(generation.answerStatus, [
                  "answered",
                  "no_answer",
                ]),
                groundingRequired: generation.groundingRequired as boolean,
                gate: member(generation.gate, [
                  "accepted",
                  "no_claim_citations",
                ]),
                reason:
                  generation.reason === null
                    ? null
                    : text(generation.reason, 128),
                draftCharacters: count(generation.draftCharacters),
                citationMarkerCount: count(generation.citationMarkerCount),
                traceableCitationCount: count(
                  generation.traceableCitationCount,
                ),
                mappedCitationCount: count(generation.mappedCitationCount),
              },
            }
          : {}),
        ...(retrieval
          ? {
              retrieval: {
                sourceCount: timing(retrieval.sourceCount),
                searches: array(retrieval.searches, 16).map((value) => {
                  const search = record(value);
                  const resultCount = timing(search.resultCount);
                  if (resultCount === null) throw invalid();
                  return {
                    query: text(search.query, 4000),
                    resultCount,
                    reason:
                      search.reason === null ? null : text(search.reason, 64),
                  };
                }),
              },
            }
          : {}),
        messages: array(context.messages, 200).map((value) => {
          const item = record(value);
          return {
            role: text(item.role, 32),
            content: text(item.content, 128000),
          };
        }),
        sources: array(context.sources, 1000).map(source),
      },
      sources: array(content.sources, 1000).map(source),
    },
  };
}

export function usePlatformRagRuns(requestId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...platformKeys.all, "rag-traces", requestId],
    initialPageParam: "",
    queryFn: async ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (requestId) params.set("requestId", requestId);
      if (pageParam) params.set("cursor", pageParam);
      const row = record(
        await platformApiClient<unknown>(`${tracePath}?${params}`, {
          signal,
          cache: "no-store",
        }),
      );
      return {
        data: array(row.data, 100).map(parsePlatformRagSummary),
        nextCursor: row.nextCursor === null ? null : text(row.nextCursor, 1024),
      };
    },
    getNextPageParam: (page) => page.nextCursor || undefined,
    enabled,
    retry: false,
    staleTime: 15000,
  });
}

export function usePlatformRagDetail(traceId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...platformKeys.all, "rag-trace", traceId],
    queryFn: async ({ signal }) => {
      const detail = parsePlatformRagDetail(
        await platformApiClient<unknown>(
          `${tracePath}/${encodeURIComponent(traceId)}`,
          { signal, cache: "no-store" },
        ),
      );
      if (detail.trace.traceId !== traceId) throw invalid();
      return detail;
    },
    enabled: enabled && /^[A-Za-z0-9._:-]{1,128}$/.test(traceId),
    retry: false,
  });
}
