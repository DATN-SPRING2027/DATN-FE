import { getServerApiBaseUrl } from "@/lib/api-client";
import {
  buildBackendUrl,
  createForwardHeaders,
  trustedEdgeHops,
} from "@/lib/bff-proxy";
import type { NextRequest } from "next/server";
import { isTeamPath } from "@/lib/teams-development";

export async function forwardBackendRequest(
  request: NextRequest,
  path: readonly string[],
  options: {
    redirect?: RequestRedirect;
    requestId?: string;
  } = {},
): Promise<Response> {
  let headers: Headers;
  try {
    const trustedAuthMutation =
      request.method === "POST" &&
      [
        "auth/login",
        "auth/platform/login",
        "auth/password-reset/request",
        "auth/password-reset/confirm",
        "auth/registrations",
        "auth/registrations/verify",
      ].includes(path.join("/"));
    const edgeHops = trustedAuthMutation
      ? trustedEdgeHops(process.env.CONTINUUM_TRUSTED_EDGE_HOPS)
      : 0;
    if (
      trustedAuthMutation &&
      process.env.NODE_ENV === "production" &&
      edgeHops === 0
    ) {
      throw new Error("Trusted client IP is required in production");
    }
    headers = createForwardHeaders(request.headers, edgeHops);
    if (options.requestId) headers.set("x-request-id", options.requestId);
  } catch {
    return Response.json(
      {
        code: "SOURCE_IP_UNAVAILABLE",
        message: "Trusted client IP is unavailable.",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const isAiChatRequest =
    path[0] === "ai-chat" || (path[0] === "platform" && path[1] === "ai");
  const isMcpRequest = path[0] === "mcp";
  const isHandoverLongRunningRequest =
    (path[0] === "handover" ||
      (path[0] === "projects" && path[2] === "handovers")) &&
    (path.includes("assist") ||
      path.includes("questions") ||
      path.includes("generations") ||
      path.includes("source-proposals") ||
      path.includes("auto-bundle") ||
      (path.includes("jobs") && path.includes("retry")));
  const isLongRunningRequest =
    isAiChatRequest ||
    isMcpRequest ||
    isHandoverLongRunningRequest ||
    path.includes("file") ||
    path.includes("content") ||
    path.includes("uploads");
  const contentLength = request.headers.get("content-length");
  const streamBody =
    !["GET", "HEAD"].includes(request.method) &&
    (request.method !== "DELETE" ||
      Boolean(contentLength && contentLength !== "0")) &&
    request.body !== null;
  let body: BodyInit | undefined;
  let usesReadableStream = false;
  if (streamBody) {
    if (isMcpRequest || isAiChatRequest) {
      // Buffer small JSON payloads (MCP & AI Chat) as Uint8Array without `duplex: "half"`
      // so Node undici handles early 401/403/409 rejections cleanly instead of throwing
      // a socket reset error (which mapped to 503 BACKEND_UNAVAILABLE).
      body = new Uint8Array(await request.arrayBuffer());
      headers.delete("content-length");
    } else {
      body = request.body;
      usesReadableStream = true;
    }
  }
  const timeoutMs = isLongRunningRequest ? 120_000 : 30_000;
  let fetchSignal: AbortSignal | undefined = request.signal;
  if (
    !isAiChatRequest &&
    !isMcpRequest &&
    typeof AbortSignal?.timeout === "function"
  ) {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    fetchSignal =
      request.signal && typeof AbortSignal.any === "function"
        ? AbortSignal.any([request.signal, timeoutSignal])
        : timeoutSignal;
  }
  let backendResponse: Response;
  try {
    backendResponse = await fetch(
      buildBackendUrl(getServerApiBaseUrl(), path, request.nextUrl.search),
      {
        method: request.method,
        headers,
        body,
        ...(usesReadableStream ? { duplex: "half" } : {}),
        ...(fetchSignal ? { signal: fetchSignal } : {}),
        cache: "no-store",
        redirect: options.redirect ?? "manual",
      },
    );
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" ||
        (!request.signal?.aborted && Boolean(fetchSignal?.aborted)));
    const isAborted =
      !isTimeout &&
      (Boolean(request.signal?.aborted) ||
        (error instanceof Error &&
          (error.name === "AbortError" || error.name === "ResponseAborted")));
    if (isAborted) {
      return Response.json(
        {
          code: "REQUEST_ABORTED",
          message: isAiChatRequest
            ? "AI Chat request was cancelled."
            : "Backend request was cancelled.",
          details: {},
          requestId: headers.get("x-request-id"),
        },
        { status: 499, headers: { "cache-control": "no-store" } },
      );
    }
    if (isTimeout) {
      return Response.json(
        {
          code: "BACKEND_TIMEOUT",
          message: "Backend request timed out.",
          details: {},
          requestId: headers.get("x-request-id"),
        },
        { status: 504, headers: { "cache-control": "no-store" } },
      );
    }
    if (isAiChatRequest) {
      return Response.json(
        {
          code: "BACKEND_UNAVAILABLE",
          message: "AI Chat service is temporarily unavailable.",
          details: {},
          requestId: headers.get("x-request-id"),
        },
        { status: 503, headers: { "cache-control": "no-store" } },
      );
    }
    if (isMcpRequest) {
      return Response.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: {
            code: -32000,
            message: "Continuum MCP backend is temporarily unavailable.",
          },
        },
        { status: 503, headers: { "cache-control": "no-store" } },
      );
    }
    if (isTeamPath(path)) {
      return Response.json(
        {
          code: "RETRY_LATER",
          message: "Team service is unavailable.",
          details: {},
          requestId: headers.get("x-request-id"),
        },
        { status: 503, headers: { "cache-control": "no-store" } },
      );
    }
    return Response.json(
      {
        code: "BACKEND_UNAVAILABLE",
        message: "Backend service is temporarily unavailable.",
        details: {},
        requestId: headers.get("x-request-id"),
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  const responseHeaders = new Headers();
  const requestId =
    backendResponse.headers.get("x-request-id") ?? headers.get("x-request-id");
  if (requestId) responseHeaders.set("x-request-id", requestId);
  for (const name of [
    "cache-control",
    "content-type",
    "content-disposition",
    "location",
    "referrer-policy",
    "x-accel-buffering",
    "x-content-type-options",
    "x-csrf-token",
    "etag",
    "idempotency-replayed",
    "retry-after",
    "x-ratelimit-limit",
    "x-ratelimit-reset",
    "mcp-session-id",
    "mcp-protocol-version",
    "allow",
    "www-authenticate",
  ]) {
    const value = backendResponse.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  for (const cookie of backendResponse.headers.getSetCookie()) {
    responseHeaders.append("set-cookie", cookie);
  }
  if (isTeamPath(path) || isAiChatRequest || isMcpRequest) {
    responseHeaders.set("cache-control", "no-store");
  }
  const responseBody = [204, 205, 304].includes(backendResponse.status)
    ? null
    : backendResponse.body;
  return new Response(responseBody, {
    status: backendResponse.status,
    headers: responseHeaders,
  });
}
