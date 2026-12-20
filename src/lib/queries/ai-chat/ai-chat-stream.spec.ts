import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import { streamAiChatAsk } from "./ai-chat-stream";
import type { AiChatStreamEvent } from "./ai-chat.types";

function streamFromChunks(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(chunks[index]!);
        index += 1;
      } else {
        controller.close();
      }
    },
  });
}

describe("streamAiChatAsk", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    if (typeof document !== "undefined") {
      document.cookie = "continuum_csrf=; Max-Age=0; path=/";
    }
  });

  it("sends X-CSRF-Token cookie header and parses split UTF-8 SSE frames end-to-end", async () => {
    if (typeof document !== "undefined") {
      document.cookie = "continuum_csrf=csrf-token-abc; path=/";
    }
    const encoder = new TextEncoder();
    const rawSse =
      'event: started\r\ndata: {"runId":"r1","threadId":"t1","userMessageId":"u1"}\r\n\r\n' +
      'event: step\r\ndata: {"kind":"tool","label":"Search Knowledge","durationMs":110,"count":2}\r\n\r\n' +
      'event: delta\r\ndata: {"text":"Tổng hợp kiến trúc [1, S1]."}\r\n\r\n' +
      'event: completed\r\ndata: {"messageId":"a1","content":"Tổng hợp kiến trúc [1, S1].","answerStatus":"answered","citations":[{"number":1,"sourceId":"s1","documentId":"d1","documentName":"Spec"}],"sessionCitations":[{"ref":"S1","source":"selected_group","groupId":"g1","turnIds":["u0"],"summaryExcerpt":"Context"}],"retrievalSteps":[{"kind":"tool","label":"Search Knowledge","durationMs":110,"count":2}]}\r\n\r\n';

    const bytes = encoder.encode(rawSse);
    const split: Uint8Array[] = [];
    for (let i = 0; i < bytes.length; i += 9) {
      split.push(bytes.subarray(i, i + 9));
    }

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(streamFromChunks(split), {
        status: 200,
        headers: { "content-type": "text/event-stream; charset=utf-8" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const events: AiChatStreamEvent[] = [];
    await streamAiChatAsk({
      projectId: "proj-1",
      threadId: "t1",
      query: "Tổng hợp kiến trúc?",
      onEvent: (ev) => events.push(ev),
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const sentHeaders = new Headers(init.headers);
    if (typeof document !== "undefined") {
      expect(sentHeaders.get("X-CSRF-Token")).toBe("csrf-token-abc");
    }
    expect(events.map((e) => e.event)).toEqual([
      "started",
      "step",
      "delta",
      "completed",
    ]);
    const completed = events[3];
    expect(completed?.event).toBe("completed");
    if (completed?.event === "completed") {
      expect(completed.data.content).toBe("Tổng hợp kiến trúc [1, S1].");
      expect(completed.data.citations[0]?.documentName).toBe("Spec");
      expect(completed.data.sessionCitations[0]?.ref).toBe("S1");
    }
  });

  it("throws structured ApiError when pre-stream response is non-200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json(
          {
            code: "PROJECT_NOT_FOUND",
            message: "Project is inaccessible.",
            details: {},
            requestId: "req-404",
          },
          { status: 404 },
        ),
      ),
    );

    await expect(
      streamAiChatAsk({
        projectId: "proj-missing",
        threadId: "t1",
        query: "Hello",
        onEvent: () => undefined,
      }),
    ).rejects.toMatchObject({
      status: 404,
      code: "PROJECT_NOT_FOUND",
    } satisfies Partial<ApiError>);
  });

  it("rejects a clean EOF before a completed or failed event", async () => {
    const encoder = new TextEncoder();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          streamFromChunks([
            encoder.encode(
              'event: started\ndata: {"runId":"r1","threadId":"t1","userMessageId":"u1"}\n\n' +
                'event: delta\ndata: {"text":"partial answer"}\n\n',
            ),
          ]),
          {
            status: 200,
            headers: { "content-type": "text/event-stream; charset=utf-8" },
          },
        ),
      ),
    );

    await expect(
      streamAiChatAsk({
        projectId: "proj-1",
        threadId: "t1",
        query: "Hello",
        onEvent: () => undefined,
      }),
    ).rejects.toMatchObject({
      status: 503,
      code: "STREAM_INTERRUPTED",
    } satisfies Partial<ApiError>);
  });

  it("normalizes a network failure while reading SSE into a retryable stream error", async () => {
    const encoder = new TextEncoder();
    const brokenStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'event: started\ndata: {"runId":"r1","threadId":"t1","userMessageId":"u1"}\n\n',
          ),
        );
        controller.error(new TypeError("network error"));
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(brokenStream, {
          status: 200,
          headers: { "content-type": "text/event-stream; charset=utf-8" },
        }),
      ),
    );

    await expect(
      streamAiChatAsk({
        projectId: "proj-1",
        threadId: "t1",
        query: "Hello",
        onEvent: () => undefined,
      }),
    ).rejects.toMatchObject({
      status: 503,
      code: "STREAM_INTERRUPTED",
    } satisfies Partial<ApiError>);
  });

  it("cancels the ReadableStream reader when consumption terminates before EOF", async () => {
    const cancelSpy = vi.fn();
    const encoder = new TextEncoder();
    const infiniteStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode('event: delta\ndata: {"text":"chunk-1"}\n\n'),
        );
      },
      cancel: cancelSpy,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(infiniteStream, {
          status: 200,
          headers: { "content-type": "text/event-stream; charset=utf-8" },
        }),
      ),
    );

    await expect(
      streamAiChatAsk({
        projectId: "proj-1",
        threadId: "t1",
        query: "Stop test",
        onEvent: () => {
          throw new DOMException("The operation was aborted", "AbortError");
        },
      }),
    ).rejects.toThrow("The operation was aborted");

    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });

  it("W35-07/W35-08: parses progress events, ignores malformed frames, drops duplicate terminal frames in one chunk, normalizes answerDisposition, and reports telemetry", async () => {
    const encoder = new TextEncoder();
    const rawSse =
      'event: progress\ndata: {"phase":"searching_knowledge","label":"Searching project knowledge","elapsedMs":25}\n\n' +
      'event: progress\ndata: {"phase":"invalid_phase","label":"drop"}\n\n' +
      "event: delta\ndata: {broken-json\n\n" +
      'event: progress\ndata: {"phase":"verifying_answer","label":"Verifying","elapsedMs":90}\n\n' +
      'event: delta\ndata: {"text":"Grounded claim [1].","verified":true,"verificationTier":"deterministic_sentence_block"}\n\n' +
      'event: completed\ndata: {"messageId":"a-w35","content":"Grounded claim [1].","answerStatus":"answered","answerDisposition":"cited_abstention","noAnswerReason":"insufficient_evidence","abstentionExplanation":"Only partial docs exist.","citations":[],"sessionCitations":[],"retrievalSteps":[],"timings":{"retrievalMs":30,"firstProgressMs":25,"firstRawProviderTokenMs":60,"firstVerifiedAnswerMs":100,"e2eMs":120,"cancellationMs":null}}\n\n' +
      'event: completed\ndata: {"messageId":"a-dup","content":"DUPLICATE_MUST_DROP","answerStatus":"answered","citations":[],"sessionCitations":[],"retrievalSteps":[]}\n\n' +
      'event: failed\ndata: {"code":"STREAM_ERROR","message":"TRAILING_FAIL_MUST_DROP","retryable":true}\n\n';

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(streamFromChunks([encoder.encode(rawSse)]), {
          status: 200,
          headers: { "content-type": "text/event-stream; charset=utf-8" },
        }),
      ),
    );

    const events: AiChatStreamEvent[] = [];
    const telemetrySpy = vi.fn();
    await streamAiChatAsk({
      projectId: "proj-1",
      threadId: "t1",
      query: "Check abstention contract",
      onEvent: (ev) => events.push(ev),
      onTelemetry: telemetrySpy,
    });

    expect(events.map((e) => e.event)).toEqual([
      "progress",
      "progress",
      "delta",
      "completed",
    ]);
    const completed = events[3];
    expect(completed?.event).toBe("completed");
    if (completed?.event === "completed") {
      expect(completed.data.messageId).toBe("a-w35");
      // cited_abstention MUST enforce answerStatus === "no_answer"
      expect(completed.data.answerStatus).toBe("no_answer");
      expect(completed.data.answerDisposition).toBe("cited_abstention");
      expect(completed.data.abstentionExplanation).toBe(
        "Only partial docs exist.",
      );
      expect(completed.data.timings?.retrievalMs).toBe(30);
    }
    expect(telemetrySpy).toHaveBeenCalledTimes(1);
    const telemetry = telemetrySpy.mock.calls[0]?.[0] as {
      firstProgressMs: number | null;
      firstVerifiedAnswerMs: number | null;
      completedMs: number | null;
      cancelledMs: number | null;
    };
    expect(telemetry.firstProgressMs).toBeTypeOf("number");
    expect(telemetry.firstVerifiedAnswerMs).toBeTypeOf("number");
    expect(telemetry.completedMs).toBeTypeOf("number");
    expect(telemetry.cancelledMs).toBeNull();
  });

  it("W35-08: normalizes revokedBySecurityGuard fail-closed and cancels promptly on AbortController abort", async () => {
    const encoder = new TextEncoder();
    const revokedSse =
      'event: progress\ndata: {"phase":"verifying_answer","label":"Verifying","elapsedMs":20}\n\n' +
      'event: completed\ndata: {"messageId":"a-rev","content":"Withheld","answerStatus":"answered","revokedBySecurityGuard":true,"noAnswerReason":"source_revoked_in_flight","abstentionExplanation":"SECRET_MUST_BE_OMITTED","citations":[{"number":1,"sourceId":"s1","documentId":"d1"}],"sessionCitations":[],"retrievalSteps":[]}\n\n';

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(streamFromChunks([encoder.encode(revokedSse)]), {
          status: 200,
          headers: { "content-type": "text/event-stream; charset=utf-8" },
        }),
      ),
    );

    const events: AiChatStreamEvent[] = [];
    const telemetrySpy = vi.fn();
    await streamAiChatAsk({
      projectId: "proj-1",
      threadId: "t1",
      query: "Revoked check",
      onEvent: (ev) => events.push(ev),
      onTelemetry: telemetrySpy,
    });
    const completed = events.find((e) => e.event === "completed");
    expect(completed?.event).toBe("completed");
    if (completed?.event === "completed") {
      expect(completed.data.revokedBySecurityGuard).toBe(true);
      expect(completed.data.answerStatus).toBe("no_answer");
      expect(completed.data.answerDisposition).toBe("pure_abstention");
      expect(completed.data.citations).toEqual([]);
      expect(completed.data.abstentionExplanation).toBeUndefined();
    }
    expect(telemetrySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        firstVerifiedAnswerMs: null,
        cancelledMs: expect.any(Number),
      }),
    );

    // AbortController clean abort cancels blocked reader and emits cancelledMs telemetry
    const cancelSpy = vi.fn();
    const abortController = new AbortController();
    const abortTelemetry = vi.fn();
    const stalledStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'event: progress\ndata: {"phase":"searching_knowledge","label":"Searching","elapsedMs":10}\n\n',
          ),
        );
      },
      cancel: cancelSpy,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(stalledStream, {
          status: 200,
          headers: { "content-type": "text/event-stream; charset=utf-8" },
        }),
      ),
    );

    await expect(
      streamAiChatAsk({
        projectId: "proj-1",
        threadId: "t1",
        query: "Abort check",
        signal: abortController.signal,
        onEvent: (ev) => {
          if (ev.event === "progress") {
            abortController.abort();
          }
        },
        onTelemetry: abortTelemetry,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(abortTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        cancelledMs: expect.any(Number),
      }),
    );
  });

  it("FE-02: never counts unverified or open-chat deltas as firstVerifiedAnswerMs and clears it on pure_abstention", async () => {
    const encoder = new TextEncoder();
    const unverifiedSse =
      'event: progress\ndata: {"phase":"generating_answer","label":"Generating","elapsedMs":15}\n\n' +
      'event: delta\ndata: {"text":"Unverified prose chunk","verified":false,"verificationTier":"unverified_open_chat"}\n\n' +
      'event: completed\ndata: {"messageId":"a-fe02","content":"Not enough verified evidence.","answerStatus":"no_answer","answerDisposition":"pure_abstention","citations":[],"sessionCitations":[],"retrievalSteps":[]}\n\n';

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(streamFromChunks([encoder.encode(unverifiedSse)]), {
          status: 200,
          headers: { "content-type": "text/event-stream; charset=utf-8" },
        }),
      ),
    );

    const telemetrySpy = vi.fn();
    await streamAiChatAsk({
      projectId: "proj-1",
      threadId: "t1",
      query: "Unverified delta check",
      onEvent: () => undefined,
      onTelemetry: telemetrySpy,
    });

    expect(telemetrySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        firstProgressMs: expect.any(Number),
        firstVerifiedAnswerMs: null,
        completedMs: expect.any(Number),
        cancelledMs: null,
      }),
    );
  });

  it("refreshes an expired access session on pre-stream 401 and retries the AI Chat SSE request once with the rotated CSRF token", async () => {
    if (typeof document !== "undefined") {
      document.cookie = "continuum_csrf=stale-csrf; path=/";
    }
    const encoder = new TextEncoder();
    const rawSse =
      'event: started\ndata: {"runId":"r-ref","threadId":"t1","userMessageId":"u-ref"}\n\n' +
      'event: delta\ndata: {"text":"Phiên đã được làm mới thành công."}\n\n' +
      'event: completed\ndata: {"messageId":"a-ref","content":"Phiên đã được làm mới thành công.","answerStatus":"answered","citations":[],"sessionCitations":[],"retrievalSteps":[]}\n\n';

    const fetchMock = vi
      .fn()
      // 1) Initial /ask fails with 401 (expired access JWT)
      .mockResolvedValueOnce(
        Response.json(
          { code: "UNAUTHORIZED", message: "Access token expired." },
          { status: 401 },
        ),
      )
      // 2) Cross-tab recoverAuthSession calls POST /api/v1/auth/refresh -> 200 OK
      .mockImplementationOnce(async () => {
        if (typeof document !== "undefined") {
          document.cookie = "continuum_csrf=fresh-csrf; path=/";
        }
        return Response.json({ ok: true }, { status: 200 });
      })
      // 3) Retried /ask succeeds with 200 SSE stream
      .mockResolvedValueOnce(
        new Response(streamFromChunks([encoder.encode(rawSse)]), {
          status: 200,
          headers: { "content-type": "text/event-stream; charset=utf-8" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const events: AiChatStreamEvent[] = [];
    await streamAiChatAsk({
      projectId: "proj-1",
      threadId: "t1",
      query: "Kiểm tra tự làm mới JWT",
      onEvent: (ev) => events.push(ev),
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("/api/v1/auth/refresh");
    const retryInit = fetchMock.mock.calls[2]?.[1] as RequestInit;
    const retryHeaders = new Headers(retryInit.headers);
    if (typeof document !== "undefined") {
      expect(retryHeaders.get("X-CSRF-Token")).toBe("fresh-csrf");
    }
    expect(events.map((e) => e.event)).toEqual(["started", "delta", "completed"]);
  });
});
