import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import { ApiError } from "@/lib/api-client";
import LiveRagTraceExplorer from "./LiveRagTraceExplorer";
import { answeredTrace } from "./ragTrace.testFixtures";

const state = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn() }));
vi.mock("@/lib/queries/platform/usePlatformRagTraces", () => ({
  usePlatformRagRuns: state.list,
  usePlatformRagDetail: state.detail,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props} />
  ),
}));

function page(traceId = "") {
  return (
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <LiveRagTraceExplorer traceId={traceId} enabled />
    </NextIntlClientProvider>
  );
}

describe("LiveRagTraceExplorer", () => {
  beforeEach(() => {
    state.list.mockReturnValue({
      data: {
        pages: [
          {
            data: [{ ...answeredTrace.trace, question: "A recorded question" }],
            nextCursor: null,
          },
        ],
      },
      refetch: vi.fn(),
      isPending: false,
    });
    state.detail.mockReturnValue({ refetch: vi.fn(), isPending: false });
  });

  it("keeps loaded requests visible after a transient refresh failure", () => {
    state.list.mockReturnValue({
      ...state.list(),
      error: new ApiError(503, "SERVICE_UNAVAILABLE", "unavailable"),
    });
    render(page());
    expect(screen.getByRole("status")).toHaveTextContent(
      "Previously loaded data",
    );
    expect(
      screen.getByRole("link", { name: /^A recorded question · / }),
    ).toHaveAttribute(
      "href",
      expect.stringContaining("view=requests&traceId="),
    );
  });

  it("removes loaded content when access is lost", () => {
    state.list.mockReturnValue({
      ...state.list(),
      error: new ApiError(403, "FORBIDDEN", "forbidden"),
    });
    render(page());
    expect(screen.getByRole("alert")).toBeVisible();
    expect(screen.queryByText("A recorded question")).toBeNull();
  });

  it("distinguishes an absent trace from service unavailability", () => {
    state.detail.mockReturnValue({
      error: new ApiError(404, "RAG_TRACE_NOT_FOUND", "missing"),
      refetch: vi.fn(),
    });
    render(page("missing-trace"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Trace record not found",
    );
    expect(screen.queryByText("RAG capture is unavailable")).toBeNull();
  });

  it("shows an invalid ID instead of an indefinite loading indicator", () => {
    state.detail.mockReturnValue({ isPending: true });
    render(page("invalid/id"));
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid trace ID");
    expect(screen.queryByText("Loading captured requests…")).toBeNull();
  });
});
