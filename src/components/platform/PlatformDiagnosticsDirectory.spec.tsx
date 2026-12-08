import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import PlatformDiagnosticsDirectory from "./PlatformDiagnosticsDirectory";
import type { PlatformOperationsViewModel } from "./usePlatformOperationsViewModel";

const state = vi.hoisted(() => ({
  search: "",
  lookup: vi.fn(),
  audit: vi.fn(),
  navigate: vi.fn(),
  ragRuns: vi.fn(),
  ragDetail: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(state.search),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: React.ComponentProps<"a">) => <a href={href} {...props} />,
  useRouter: () => ({ push: state.navigate }),
}));
vi.mock("@/lib/queries/platform/usePlatformOperations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries/platform/usePlatformOperations")>()),
  usePlatformAuditEventsQuery: state.audit,
  usePlatformRequestTraceQuery: state.lookup,
}));
vi.mock("@/lib/queries/platform/usePlatformRagTraces", () => ({
  usePlatformRagRuns: state.ragRuns,
  usePlatformRagDetail: state.ragDetail,
}));

const event = {
  eventId: "event-1",
  requestId: "request-1",
  action: "organization.create",
  occurredAt: "2026-11-25T06:30:00.000Z",
  resourceType: "ORGANIZATION",
  resourceId: "org-1",
  scope: "PLATFORM",
  result: "SUCCESS",
};

function directory() {
  const model = {
    canReadDiagnostics: true,
    canReadServices: true,
    permissions: ["platform.audit.read"],
    services: { data: [{ readiness: "READY" }, { readiness: "DEGRADED" }] },
  } as unknown as PlatformOperationsViewModel;
  return (
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <PlatformDiagnosticsDirectory model={model} />
    </NextIntlClientProvider>
  );
}

describe("PlatformDiagnosticsDirectory", () => {
  beforeEach(() => {
    state.search = "";
    state.lookup.mockReset();
    state.audit.mockReset();
    state.navigate.mockReset();
    state.ragRuns.mockReset();
    state.ragDetail.mockReset();
    state.ragRuns.mockReturnValue({
      data: { pages: [{ data: [], nextCursor: null }] },
      isPending: false,
      isFetching: false,
      error: null,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      refetch: vi.fn(),
    });
    state.ragDetail.mockReturnValue({
      data: undefined,
      isPending: false,
      isFetching: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  it("defaults to live operational RAG traces when no view or requestId is specified, keeping live tabs ahead of static snapshots", () => {
    state.search = "";
    state.lookup.mockReturnValue({});
    render(directory());

    const nav = screen.getByRole("navigation", { name: "Tracing data source" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "RAG requests",
      "Operational audit",
      "RAG quality",
      "Sample data",
    ]);
    expect(links[0]).toHaveAttribute("aria-current", "page");
    expect(links[2]).toHaveAttribute("href", "/platform/diagnostics?view=quality");

    // LiveRagTraceExplorer renders honest empty state instead of static benchmark charts
    expect(state.ragRuns).toHaveBeenCalledWith("", true);
    expect(screen.getByText("No captured RAG requests yet")).toBeVisible();
    expect(screen.queryAllByRole("figure")).toHaveLength(0);
    expect(state.lookup).toHaveBeenLastCalledWith("", false);
  });

  it("preserves honest unavailable error state when live RAG traces fail on default view", () => {
    state.search = "";
    state.lookup.mockReturnValue({});
    state.ragRuns.mockReturnValue({
      data: undefined,
      isPending: false,
      isFetching: false,
      error: new Error("Upstream trace store unavailable"),
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      refetch: vi.fn(),
    });

    render(directory());

    expect(screen.getByRole("alert")).toBeVisible();
    expect(screen.queryAllByRole("figure")).toHaveLength(0);
  });

  it("lists distinct audit requests and opens a request URL at its event sequence", () => {
    state.search = "view=live";
    state.lookup.mockReturnValue({});
    state.audit.mockReturnValue({ data: { data: [event, { ...event, eventId: "event-2" }] } });
    const view = render(directory());

    expect(screen.getByRole("region", { name: "Service readiness" })).toHaveTextContent("1 / 2");
    const recent = within(screen.getByRole("region", { name: "Recent requests" }));
    expect(recent.getAllByRole("link", { name: /request-1/ })).toHaveLength(1);
    expect(recent.getByRole("link", { name: /request-1/ })).toHaveAttribute(
      "href",
      "/platform/diagnostics?requestId=request-1",
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Request ID" }), { target: { value: "request-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Look up request" }));
    expect(state.navigate).toHaveBeenCalledWith("/platform/diagnostics?requestId=request-1");

    state.search = "requestId=request-1";
    state.lookup.mockReturnValue({ data: { requestId: "request-1", events: [event], truncated: false } });
    view.rerender(directory());
    expect(state.lookup).toHaveBeenLastCalledWith("request-1", true);
    expect(screen.getByRole("heading", { name: "Audit event sequence" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Back to recent requests" })).toHaveAttribute("href", "/platform/diagnostics?view=live");

    state.search = "requestId=bad%2Fid";
    state.lookup.mockReturnValue({});
    view.rerender(directory());
    expect(state.lookup).toHaveBeenLastCalledWith("", true);
    expect(screen.getByRole("alert")).toHaveTextContent("invalid request ID");
    expect(screen.getByRole("region", { name: "Recent requests" })).toBeVisible();
  });

  it("shows the same RAG explorer as the preview on the main route in sample mode", async () => {
    state.search = "view=sample";
    state.lookup.mockReturnValue({});
    render(directory());

    expect(await screen.findByRole("heading", { name: "Observations" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Chart view" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Sample data" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("region", { name: "Recent requests" })).toBeNull();
    expect(state.lookup).toHaveBeenLastCalledWith("", false);
  });

  it("renders static benchmark charts with an explicit static snapshot badge only when view=quality is explicitly selected", () => {
    state.search = "view=quality";
    state.lookup.mockReturnValue({});
    render(directory());

    expect(screen.getByText("Static benchmark snapshot")).toBeVisible();
    expect(screen.getAllByRole("figure")).toHaveLength(4);
    const recall = within(screen.getByRole("figure", { name: "Recall@5" }));
    const citationRecall = within(screen.getByRole("figure", { name: "Citation recall" }));
    fireEvent.click(recall.getByRole("button", { name: "VN-MTEB 83%" }));
    expect(citationRecall.getByRole("button", { name: "VN-MTEB 78%" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/50 evaluated queries · Run /)).toBeVisible();
    expect(screen.getByRole("link", { name: "Operational audit" })).toHaveAttribute("href", "/platform/diagnostics?view=live");
  });
});
