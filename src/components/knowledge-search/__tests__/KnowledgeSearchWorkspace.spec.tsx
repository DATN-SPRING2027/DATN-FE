import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import type { KnowledgeSearchResponse } from "@/lib/queries/knowledge-search/knowledge-search.types";
import KnowledgeSearchWorkspace from "../KnowledgeSearchWorkspace";

const { pushMock, searchMock, resolveSourceMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  searchMock: vi.fn(),
  resolveSourceMock: vi.fn(),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
  usePathname: () => "/knowledge",
}));

vi.mock("next-intl", () => ({
  useTranslations: () => {
    const fn = (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key;
    fn.has = () => true;
    return fn;
  },
}));

vi.mock("@/lib/queries/knowledge-search/knowledge-search.api", () => ({
  knowledgeSearchApi: {
    getProjectAiFeatures: vi.fn(),
    search: searchMock,
    resolveSource: resolveSourceMock,
  },
}));

vi.mock("@/lib/queries/tasks/useTasks", () => ({
  useProjectTasksQuery: () => ({
    data: {
      items: [
        {
          id: "69e923c77859fd1c702d4d11",
          projectId: "69e923c77859fd1c702d4c21",
          key: "PAY-42",
          title: "Implement revocation policy",
        },
      ],
    },
    isLoading: false,
  }),
}));

const PROJECT_A = "69e923c77859fd1c702d4c21";
const PROJECT_B = "69e923c77859fd1c702d4c99";

function makeSearchResponse(
  overrides: Partial<KnowledgeSearchResponse> = {},
): KnowledgeSearchResponse {
  return {
    requestId: "req-fe-1",
    context: {
      feature: "KNOWLEDGE_SEARCH",
      projectId: PROJECT_A,
      contextType: "PROJECT",
      contextId: null,
      contextRevision: null,
      assignmentVersion: null,
      resolvedAt: "2026-12-16T06:40:00.000Z",
    },
    query: "thu hồi quyền",
    appliedFilters: {
      sourceTypes: [],
      taskId: null,
      versionNo: null,
    },
    items: [
      {
        rank: 1,
        provenance: "VERIFIED_KNOWLEDGE",
        sourceType: "PROJECT_DOCUMENT",
        title: "Secret Revocation Policy",
        sagSourceId: "sag-src-1",
        sagDocumentId: "sag-doc-1",
        documentVersionId: "sag-ver-2",
        versionNo: 2,
        heading: "Emergency Revocation",
        sectionPath: "Security > Emergency Revocation",
        pageFrom: 4,
        pageTo: 5,
        chunkId: "chunk-1",
        searchUnitId: "unit-1",
        snippet: "Chính sách thu hồi quyền truy cập có hiệu lực ngay lập tức.",
        continuumSource: {
          kind: "PROJECT_DOCUMENT",
          id: "69f000000000000000000001",
          version: 2,
          title: "Secret Revocation Policy",
          taskId: "69e923c77859fd1c702d4d11",
          status: "APPROVED",
        },
        relatedTaskId: "69e923c77859fd1c702d4d11",
        taskLinked: true,
        navigation: {
          canOpenSource: true,
          canOpenSection: true,
          canOpenTask: true,
          canOpenInAiChat: true,
          aiChatContextRef: {
            projectId: PROJECT_A,
            sourceRef: "sag-doc-1",
            documentVersionId: "sag-ver-2",
            sourceType: "PROJECT_DOCUMENT",
            versionNo: 2,
          },
        },
      },
    ],
    pagination: {
      page: 1,
      pageSize: 10,
      total: 1,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
      boundedMaxResults: 20,
    },
    disposition: "EVIDENCE_FOUND",
    reasonCode: null,
    limitations: [],
    revokedBySecurityGuard: false,
    degraded: false,
    generationCalls: 0,
    ...overrides,
  };
}

describe("KnowledgeSearchWorkspace (G06)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders disabled state without issuing search calls when feature is off", () => {
    const switchFn = vi.fn();
    render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        projectName="PayGW"
        featureEnabled={false}
        featureUnauthorized={false}
        onSwitchToUniverse={switchFn}
      />,
    );

    expect(screen.getByTestId("knowledge-search-disabled")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("knowledge-search-switch-universe"));
    expect(switchFn).toHaveBeenCalledTimes(1);
    expect(searchMock).not.toHaveBeenCalled();
  });

  it("renders unauthorized state when user lacks active member access", () => {
    render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        featureEnabled={true}
        featureUnauthorized={true}
        onSwitchToUniverse={vi.fn()}
      />,
    );

    expect(screen.getByTestId("knowledge-search-unauthorized")).toBeInTheDocument();
  });

  it("validates empty query, searches Vietnamese terms, highlights snippet safely, and keeps URLs opaque", async () => {
    searchMock.mockResolvedValueOnce(makeSearchResponse());

    render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        projectName="PayGW"
        featureEnabled={true}
        featureUnauthorized={false}
        onSwitchToUniverse={vi.fn()}
      />,
    );

    expect(screen.getByTestId("knowledge-search-idle")).toBeInTheDocument();

    // Empty submit triggers validation error
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));
    expect(
      screen.getByTestId("knowledge-search-validation-error"),
    ).toBeInTheDocument();
    expect(searchMock).not.toHaveBeenCalled();

    // Enter query and submit
    const input = screen.getByTestId("knowledge-search-input");
    fireEvent.change(input, { target: { value: "thu hồi quyền" } });
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("knowledge-search-results")).toBeInTheDocument();
    });

    const card = screen.getByTestId("knowledge-search-result-1");
    expect(card).toHaveTextContent("Secret Revocation Policy");
    expect(card).toHaveTextContent("Security > Emergency Revocation");

    // Open in AI Chat href must contain ONLY opaque IDs — NEVER snippet or title text (T-G06-06)
    const aiChatLink = screen.getByTestId("knowledge-search-open-ai-chat-1");
    const aiHref = aiChatLink.getAttribute("href") ?? "";
    expect(aiHref).toContain(`projectId=${PROJECT_A}`);
    expect(aiHref).toContain("sourceRef=sag-doc-1");
    expect(aiHref).toContain("docVersionId=sag-ver-2");
    expect(aiHref).toContain("versionNo=2");
    expect(aiHref).not.toContain("Secret");
    expect(aiHref).not.toContain("hiệu lực");

    // Open related task link uses opaque taskId
    const taskLink = screen.getByTestId("knowledge-search-open-task-1");
    expect(taskLink.getAttribute("href")).toContain("69e923c77859fd1c702d4d11");
  });

  it("revalidates live access on Open source and surfaces revocation inline without navigating (G06-AC12)", async () => {
    searchMock.mockResolvedValueOnce(makeSearchResponse());

    render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        featureEnabled={true}
        featureUnauthorized={false}
        onSwitchToUniverse={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByTestId("knowledge-search-input"), {
      target: { value: "thu hồi quyền" },
    });
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("knowledge-search-open-source-1")).toBeInTheDocument();
    });

    // First click: revoked after search -> inline error, no navigation
    resolveSourceMock.mockRejectedValueOnce(
      new ApiError(404, "SOURCE_NOT_AVAILABLE", "Revoked"),
    );
    fireEvent.click(screen.getByTestId("knowledge-search-open-source-1"));

    await waitFor(() => {
      expect(
        screen.getByTestId("knowledge-search-result-error-1"),
      ).toHaveTextContent("results.sourceRevokedError");
    });
    expect(pushMock).not.toHaveBeenCalled();

    // Second click: authorized -> navigates to opaque document URL
    resolveSourceMock.mockResolvedValueOnce({
      authorized: true,
      projectId: PROJECT_A,
      source: {
        kind: "PROJECT_DOCUMENT",
        id: "69f000000000000000000001",
        version: 2,
        title: "Secret Revocation Policy",
        taskId: null,
        status: "APPROVED",
      },
      navigation: {
        targetKind: "PROJECT_DOCUMENT",
        projectId: PROJECT_A,
        entityId: "69f000000000000000000001",
        versionNo: 2,
        taskId: null,
      },
      resolvedAt: "2026-12-16T06:41:00.000Z",
    });

    fireEvent.click(screen.getByTestId("knowledge-search-open-source-1"));
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith(
        expect.stringContaining(
          `/projects/${PROJECT_A}/documents?documentId=69f000000000000000000001&version=2`,
        ),
      );
    });
  });

  it("applies real filters (sourceType, taskId, versionNo) and opens section preview modal", async () => {
    searchMock.mockResolvedValue(makeSearchResponse());

    render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        featureEnabled={true}
        featureUnauthorized={false}
        onSwitchToUniverse={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("knowledge-search-filters-toggle"));
    fireEvent.click(
      screen.getByTestId("knowledge-search-filter-source-PROJECT_DOCUMENT"),
    );
    fireEvent.change(screen.getByTestId("knowledge-search-task-filter"), {
      target: { value: "69e923c77859fd1c702d4d11" },
    });
    fireEvent.change(screen.getByTestId("knowledge-search-version-filter"), {
      target: { value: "2" },
    });

    fireEvent.change(screen.getByTestId("knowledge-search-input"), {
      target: { value: "revocation" },
    });
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));

    await waitFor(() => {
      expect(searchMock).toHaveBeenCalledWith(
        PROJECT_A,
        {
          query: "revocation",
          filters: {
            sourceTypes: ["PROJECT_DOCUMENT"],
            taskId: "69e923c77859fd1c702d4d11",
            versionNo: 2,
          },
          page: 1,
          pageSize: 10,
        },
        expect.any(AbortSignal),
      );
    });

    // Open section preview modal and close with Escape
    fireEvent.click(screen.getByTestId("knowledge-search-inspect-section-1"));
    expect(
      screen.getByTestId("knowledge-search-section-modal"),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("knowledge-search-section-modal"),
      ).not.toBeInTheDocument();
    });
  });

  it("renders empty, withheld, and error states cleanly and supports retry", async () => {
    searchMock.mockResolvedValueOnce(
      makeSearchResponse({
        items: [],
        disposition: "NO_EVIDENCE",
        reasonCode: "NO_AUTHORIZED_EVIDENCE",
        pagination: {
          page: 1,
          pageSize: 10,
          total: 0,
          totalPages: 0,
          hasNext: false,
          hasPrevious: false,
          boundedMaxResults: 20,
        },
      }),
    );

    render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        featureEnabled={true}
        featureUnauthorized={false}
        onSwitchToUniverse={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByTestId("knowledge-search-input"), {
      target: { value: "nonexistent" },
    });
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("knowledge-search-empty")).toBeInTheDocument();
    });

    // Revoked in flight
    searchMock.mockResolvedValueOnce(
      makeSearchResponse({
        items: [],
        disposition: "WITHHELD",
        reasonCode: "SOURCE_REVOKED",
        revokedBySecurityGuard: true,
        degraded: true,
      }),
    );
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("knowledge-search-revoked")).toBeInTheDocument();
    });

    // Provider failure (502) -> distinct providerUnavailable message + Retry
    searchMock.mockRejectedValueOnce(
      new ApiError(502, "AI_ENGINE_UPSTREAM_ERROR", "Upstream provider error"),
    );
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));
    await waitFor(() => {
      const errBanner = screen.getByTestId("knowledge-search-error");
      expect(errBanner).toHaveAttribute("data-error-kind", "PROVIDER_UNAVAILABLE");
      expect(errBanner).toHaveTextContent("errors.providerUnavailable");
    });
    expect(screen.getByTestId("knowledge-search-retry")).toBeInTheDocument();

    // Index unavailable (503) -> distinct indexUnavailable message + Retry
    searchMock.mockRejectedValueOnce(
      new ApiError(503, "SEARCH_INDEX_UNAVAILABLE", "Index unavailable"),
    );
    fireEvent.click(screen.getByTestId("knowledge-search-retry"));
    await waitFor(() => {
      const errBanner = screen.getByTestId("knowledge-search-error");
      expect(errBanner).toHaveAttribute("data-error-kind", "INDEX_UNAVAILABLE");
      expect(errBanner).toHaveTextContent("errors.indexUnavailable");
    });

    // Authorization unavailable (503 fail-closed) -> distinct authzUnavailable message
    searchMock.mockRejectedValueOnce(
      new ApiError(
        503,
        "KNOWLEDGE_SOURCE_AUTHORIZATION_UNAVAILABLE",
        "Authz resolver unavailable",
      ),
    );
    fireEvent.click(screen.getByTestId("knowledge-search-retry"));
    await waitFor(() => {
      const errBanner = screen.getByTestId("knowledge-search-error");
      expect(errBanner).toHaveAttribute("data-error-kind", "AUTHZ_UNAVAILABLE");
      expect(errBanner).toHaveTextContent("states.authzUnavailable");
    });
  });

  it("renders focused < Top-K state without existence oracle and drops stale rapid-query responses", async () => {
    let resolveSlowFirst: ((value: KnowledgeSearchResponse) => void) | null =
      null;
    searchMock
      .mockImplementationOnce(
        () =>
          new Promise<KnowledgeSearchResponse>((resolve) => {
            resolveSlowFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(
        makeSearchResponse({
          query: "focused query",
          pagination: {
            page: 1,
            pageSize: 10,
            total: 1,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
            boundedMaxResults: 20,
          },
        }),
      );

    render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        featureEnabled={true}
        featureUnauthorized={false}
        onSwitchToUniverse={vi.fn()}
      />,
    );

    const input = screen.getByTestId("knowledge-search-input");
    fireEvent.change(input, { target: { value: "slow stale query" } });
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));

    // Fire a second query before the first resolves (Enter via form submit)
    fireEvent.change(input, { target: { value: "focused query" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(screen.getByTestId("knowledge-search-results")).toBeInTheDocument();
    });
    expect(screen.getByTestId("knowledge-search-focused-hint")).toHaveTextContent(
      "results.focusedHint",
    );

    // Late resolution of query #1 must NEVER overwrite query #2's results
    await act(async () => {
      resolveSlowFirst?.(
        makeSearchResponse({
          query: "slow stale query",
          items: [
            {
              ...makeSearchResponse().items[0],
              title: "STALE DOC MUST NOT RENDER",
            },
          ],
        }),
      );
    });

    expect(screen.getByTestId("knowledge-search-result-1")).toHaveTextContent(
      "Secret Revocation Policy",
    );
    expect(
      screen.queryByText("STALE DOC MUST NOT RENDER"),
    ).not.toBeInTheDocument();
  });

  it("aborts in-flight search and drops stale response when project switches (G06-R12)", async () => {
    let capturedSignal: AbortSignal | undefined;
    let resolvePending: ((value: KnowledgeSearchResponse) => void) | null = null;
    searchMock.mockImplementationOnce(
      (_projectId: string, _payload: unknown, signal?: AbortSignal) => {
        capturedSignal = signal;
        return new Promise<KnowledgeSearchResponse>((resolve) => {
          resolvePending = resolve;
        });
      },
    );

    const { rerender } = render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        featureEnabled={true}
        featureUnauthorized={false}
        onSwitchToUniverse={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByTestId("knowledge-search-input"), {
      target: { value: "project A secret" },
    });
    fireEvent.click(screen.getByTestId("knowledge-search-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("knowledge-search-loading")).toBeInTheDocument();
    });

    // Switch project while request A is still in flight
    rerender(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_B}
        featureEnabled={true}
        featureUnauthorized={false}
        onSwitchToUniverse={vi.fn()}
      />,
    );

    expect(capturedSignal?.aborted).toBe(true);

    // Even if promise A resolves late, results from Project A must NEVER appear under Project B
    await act(async () => {
      resolvePending?.(makeSearchResponse());
    });

    expect(
      screen.queryByTestId("knowledge-search-results"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("knowledge-search-idle")).toBeInTheDocument();
  });

  it("F03: uses WCAG >= 4.5:1 placeholder contrast tokens in both light and dark themes", () => {
    render(
      <KnowledgeSearchWorkspace
        userId="user-1"
        organizationId="org-1"
        projectId={PROJECT_A}
        featureEnabled={true}
        featureUnauthorized={false}
        onSwitchToUniverse={vi.fn()}
      />,
    );
    const input = screen.getByTestId("knowledge-search-input");
    const inputClasses = input.className.split(/\s+/);
    expect(inputClasses).toContain("placeholder:text-gray-500");
    expect(inputClasses).toContain("dark:placeholder:text-gray-400");
    expect(inputClasses).not.toContain("placeholder:text-gray-400");
    expect(inputClasses).not.toContain("dark:placeholder:text-gray-500");
  });
});
