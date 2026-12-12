import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import KnowledgeUniverseWorkspace from "../KnowledgeUniverseWorkspace";
import { useClientStateStore } from "@/stores/client-state";

const {
  replace,
  routerMock,
  overviewMock,
  clusterMock,
  detailMock,
  searchMock,
  navState,
  projectsState,
} = vi.hoisted(() => {
  const replaceFn = vi.fn();
  return {
    replace: replaceFn,
    routerMock: { replace: replaceFn },
    overviewMock: vi.fn(),
    clusterMock: vi.fn(),
    detailMock: vi.fn(),
    searchMock: vi.fn(),
    navState: {
      pathname: "/knowledge",
      search: "",
    },
    projectsState: {
      isLoading: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      isComplete: true,
      projects: [
        {
          id: "69e923c77859fd1c702d4c21",
          organizationId: "org-1",
          name: "Continuum Workspace Core",
          code: "CNTM",
          visibility: "PRIVATE" as const,
          status: "ACTIVE" as const,
          createdBy: "user-1",
          createdAt: "2026-10-01T00:00:00Z",
          updatedAt: "2026-10-01T00:00:00Z",
        },
        {
          id: "69e923c77859fd1c702d4c99",
          organizationId: "org-1",
          name: "AI Knowledge Engine",
          code: "AIKE",
          visibility: "PUBLIC" as const,
          status: "ACTIVE" as const,
          createdBy: "user-1",
          createdAt: "2026-10-02T00:00:00Z",
          updatedAt: "2026-10-02T00:00:00Z",
        },
      ],
    },
  };
});

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navState.search),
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
  usePathname: () => navState.pathname,
  useRouter: () => routerMock,
}));

const translate = (key: string) => key;

vi.mock("next-intl", () => ({
  useTranslations: () => translate,
}));

vi.mock("@/lib/queries/auth/useAuth", () => ({
  useCurrentUserQuery: () => ({
    data: {
      id: "user-1",
      name: "Minh Anh",
      email: "minh@example.test",
      organizationId: "org-1",
      roles: ["ADMIN"],
    },
  }),
}));

vi.mock("@/lib/queries/projects/useActiveOrganizationProjects", () => ({
  useActiveOrganizationProjects: () => projectsState,
}));

vi.mock("@/lib/queries/knowledge-universe/knowledge-universe.api", () => ({
  knowledgeUniverseApi: {
    overview: overviewMock,
    cluster: clusterMock,
    unit: detailMock,
    detail: detailMock,
    search: searchMock,
  },
}));

vi.mock("../neural-atlas-scene", () => ({
  NeuralAtlasScene: () => <div data-testid="neural-atlas-scene" />,
}));

vi.mock("../orbital-graph-3d", () => ({
  OrbitalEventEntityGraph: () => <div data-testid="orbital-graph-3d" />,
}));

vi.mock("../universe-webgl-capability", () => ({
  detectUniverseWebGLCapability: () => "available",
}));

describe("KnowledgeUniverseWorkspace project synchronization", () => {
  beforeEach(() => {
    useClientStateStore.setState({
      activeProjectId: null,
      selectedProjectByOrg: {},
    });
    navState.pathname = "/knowledge";
    navState.search = "";
    replace.mockReset();
    overviewMock.mockReset().mockImplementation(async (projectId: string) => ({
      project_id: projectId,
      trees: [],
    }));
    clusterMock.mockReset().mockImplementation(
      async (
        projectId: string,
        params: { tree_version: string; node_id: string },
      ) => ({
        project_id: projectId,
        tree_version: params.tree_version,
        node_id: params.node_id,
        total: 0,
        units: [],
        edges: [],
      }),
    );
    detailMock.mockReset();
    searchMock.mockReset();
  });

  it("preserves the remembered active project from client state when opening /knowledge without query params instead of resetting to projects[0]", async () => {
    useClientStateStore
      .getState()
      .setSelectedProjectForOrg("org-1", "69e923c77859fd1c702d4c99");
    const syncListener = vi.fn();
    window.addEventListener("continuum:workspace-project-sync", syncListener);

    try {
      render(<KnowledgeUniverseWorkspace />);

      await waitFor(() => {
        expect(overviewMock).toHaveBeenCalledWith(
          "69e923c77859fd1c702d4c99",
          expect.any(AbortSignal),
        );
      });
      expect(overviewMock).not.toHaveBeenCalledWith(
        "69e923c77859fd1c702d4c21",
        expect.anything(),
      );
      expect(replace).toHaveBeenCalledWith(
        "/knowledge?projectId=69e923c77859fd1c702d4c99",
      );
      expect(
        useClientStateStore.getState().selectedProjectByOrg["org-1"],
      ).toBe("69e923c77859fd1c702d4c99");
      expect(
        syncListener.mock.calls.map(
          (call) => (call[0] as CustomEvent<{ projectId: string }>).detail.projectId,
        ),
      ).toEqual(["69e923c77859fd1c702d4c99"]);
    } finally {
      window.removeEventListener(
        "continuum:workspace-project-sync",
        syncListener,
      );
    }
  });

  it("prioritizes continuum:workspace-project-switch immediately even before ?projectId in the URL updates, and still honors subsequent popstate navigation", async () => {
    navState.search = "projectId=69e923c77859fd1c702d4c21";
    const view = render(<KnowledgeUniverseWorkspace />);

    await waitFor(() => {
      expect(overviewMock).toHaveBeenCalledWith(
        "69e923c77859fd1c702d4c21",
        expect.any(AbortSignal),
      );
    });

    // Switch project via sidebar event while URL query still holds the old projectId
    act(() => {
      window.dispatchEvent(
        new CustomEvent("continuum:workspace-project-switch", {
          detail: { projectId: "69e923c77859fd1c702d4c99" },
        }),
      );
    });

    await waitFor(() => {
      expect(overviewMock).toHaveBeenCalledWith(
        "69e923c77859fd1c702d4c99",
        expect.any(AbortSignal),
      );
    });
    expect(replace).toHaveBeenCalledWith(
      "/knowledge?projectId=69e923c77859fd1c702d4c99",
    );

    // Simulate URL catching up and then user pressing Browser Back to the original project
    navState.search = "projectId=69e923c77859fd1c702d4c99";
    view.rerender(<KnowledgeUniverseWorkspace />);

    overviewMock.mockClear();
    navState.search = "projectId=69e923c77859fd1c702d4c21";
    act(() => {
      fireEvent(window, new PopStateEvent("popstate"));
    });
    view.rerender(<KnowledgeUniverseWorkspace />);

    await waitFor(() => {
      expect(overviewMock).toHaveBeenCalledWith(
        "69e923c77859fd1c702d4c21",
        expect.any(AbortSignal),
      );
    });
  });

  it("does not cover the 3D scene with the centered stale overlay when SAG returns source-snapshot trees while status is stale", async () => {
    overviewMock.mockResolvedValueOnce({
      version: null,
      status: "stale",
      stale: true,
      trees: [
        {
          project_id: "69e923c77859fd1c702d4c21",
          tree_version: "source-1234",
          projection: "source",
          node_count: 1,
          unit_count: 14,
          source_count: 1,
          nodes: [
            {
              id: "node-doc-1",
              parent_id: null,
              depth: 0,
              label: "NHÓM 11 · Xây dựng hệ thống",
              is_leaf: true,
              unit_count: 14,
              source_count: 1,
              document_count: 1,
              top_entities: [],
            },
          ],
        },
      ],
    });

    render(<KnowledgeUniverseWorkspace />);

    await waitFor(() => {
      expect(screen.getByTestId("neural-atlas-scene")).toBeInTheDocument();
    });

    expect(screen.queryByText("staleTitle")).not.toBeInTheDocument();
    expect(screen.queryByText("staleHint")).not.toBeInTheDocument();
    expect(screen.queryByText("openDocuments")).not.toBeInTheDocument();
    expect(screen.getByText("sourceSnapshotBadge")).toBeInTheDocument();
    expect(screen.getByLabelText("sourceNotice")).toBeInTheDocument();
  });

  it("still renders the centered stale empty state when status is stale and no trees are available", async () => {
    overviewMock.mockResolvedValueOnce({
      version: null,
      status: "stale",
      stale: true,
      trees: [],
    });

    render(<KnowledgeUniverseWorkspace />);

    await waitFor(() => {
      expect(screen.getByText("staleTitle")).toBeInTheDocument();
    });

    expect(screen.getByText("staleHint")).toBeInTheDocument();
    expect(screen.getByText("openDocuments")).toBeInTheDocument();
    expect(screen.queryByTestId("neural-atlas-scene")).not.toBeInTheDocument();
  });

  it("debounces region hover prefetch >=250ms, caps concurrent prefetch to <=2, and aborts on mouse leave", async () => {
    const childNodes = Array.from({ length: 6 }, (_, i) => ({
      id: `child-${i}`,
      parent_id: "region-1",
      depth: 2,
      label: `Subregion ${i}`,
      is_leaf: true,
      unit_count: 10 - i,
      source_count: 1,
      document_count: 1,
      top_entities: [],
    }));
    overviewMock.mockResolvedValueOnce({
      version: "v1",
      status: "ready",
      stale: false,
      trees: [
        {
          project_id: "69e923c77859fd1c702d4c21",
          tree_version: "v1",
          projection: "tree",
          node_count: 8,
          unit_count: 45,
          source_count: 4,
          nodes: [
            {
              id: "root",
              parent_id: null,
              depth: 0,
              label: "Root",
              is_leaf: false,
              unit_count: 45,
              source_count: 4,
              document_count: 4,
              top_entities: [],
            },
            {
              id: "region-1",
              parent_id: "root",
              depth: 1,
              label: "Architecture Region",
              is_leaf: false,
              unit_count: 45,
              source_count: 4,
              document_count: 4,
              top_entities: [],
            },
            ...childNodes,
          ],
        },
      ],
    });

    const signals: AbortSignal[] = [];
    clusterMock.mockImplementation(
      (
        _projectId: string,
        params: { tree_version: string; node_id: string },
        signal?: AbortSignal,
      ) => {
        if (signal) signals.push(signal);
        return new Promise(() => {
          // Stay pending to inspect AbortSignal on mouse leave
        });
      },
    );

    render(<KnowledgeUniverseWorkspace />);
    const regionChip = await screen.findByRole("button", {
      name: /Architecture Region/i,
    });

    // Clear initial ambient load calls before testing hover prefetch
    clusterMock.mockClear();
    signals.length = 0;

    vi.useFakeTimers();
    try {
      fireEvent.mouseEnter(regionChip);
      act(() => {
        vi.advanceTimersByTime(200);
      });
      // Still debounced below 250ms
      expect(clusterMock).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(80);
      });
      // After >= 250ms, capped at <= 2 concurrent prefetch calls
      expect(clusterMock.mock.calls.length).toBeGreaterThanOrEqual(1);
      expect(clusterMock.mock.calls.length).toBeLessThanOrEqual(2);
      expect(signals.length).toBe(clusterMock.mock.calls.length);
      expect(signals.every((s) => !s.aborted)).toBe(true);

      // Leaving cancels in-flight prefetch via AbortController
      fireEvent.mouseLeave(regionChip);
      expect(signals.every((s) => s.aborted)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not hijack Ctrl+K/Cmd+K from global search, uses '/' outside inputs for local browse, and cleans up on unmount", async () => {
    overviewMock.mockResolvedValueOnce({
      version: "v1",
      status: "ready",
      stale: false,
      trees: [
        {
          project_id: "69e923c77859fd1c702d4c21",
          tree_version: "v1",
          projection: "tree",
          node_count: 1,
          unit_count: 5,
          source_count: 1,
          nodes: [
            {
              id: "node-1",
              parent_id: null,
              depth: 0,
              label: "Architecture",
              is_leaf: true,
              unit_count: 5,
              source_count: 1,
              document_count: 1,
              top_entities: [],
            },
          ],
        },
      ],
    });

    const documentCtrlKListener = vi.fn();
    document.addEventListener("keydown", documentCtrlKListener);

    try {
      const view = render(<KnowledgeUniverseWorkspace />);

      await waitFor(() => {
        expect(screen.getByTestId("neural-atlas-scene")).toBeInTheDocument();
      });

      const browseBtn = screen.getByRole("button", { name: /browse/i });
      expect(browseBtn).toHaveAttribute("aria-expanded", "false");
      expect(browseBtn).not.toHaveTextContent(/Ctrl K/i);

      // Ctrl+K and Cmd+K must NOT be intercepted or prevented by KnowledgeUniverseWorkspace
      const ctrlKEvent = new KeyboardEvent("keydown", {
        key: "k",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.body.dispatchEvent(ctrlKEvent);
      });
      expect(ctrlKEvent.defaultPrevented).toBe(false);
      expect(documentCtrlKListener).toHaveBeenCalledTimes(1);
      expect(browseBtn).toHaveAttribute("aria-expanded", "false");

      const metaKEvent = new KeyboardEvent("keydown", {
        key: "k",
        metaKey: true,
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.body.dispatchEvent(metaKEvent);
      });
      expect(metaKEvent.defaultPrevented).toBe(false);
      expect(documentCtrlKListener).toHaveBeenCalledTimes(2);
      expect(browseBtn).toHaveAttribute("aria-expanded", "false");

      // Typing '/' inside an unrelated input must NOT open the local browse drawer
      const externalInput = document.createElement("input");
      document.body.appendChild(externalInput);
      try {
        externalInput.focus();
        const inputSlashEvent = new KeyboardEvent("keydown", {
          key: "/",
          bubbles: true,
          cancelable: true,
        });
        act(() => {
          externalInput.dispatchEvent(inputSlashEvent);
        });
        expect(inputSlashEvent.defaultPrevented).toBe(false);
        expect(browseBtn).toHaveAttribute("aria-expanded", "false");
      } finally {
        externalInput.remove();
      }

      // Pressing '/' outside inputs opens the local browse drawer cleanly
      const globalSlashEvent = new KeyboardEvent("keydown", {
        key: "/",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.body.dispatchEvent(globalSlashEvent);
      });
      expect(globalSlashEvent.defaultPrevented).toBe(true);
      expect(browseBtn).toHaveAttribute("aria-expanded", "true");

      // Unmounting removes the keydown listener cleanly
      view.unmount();
      const postUnmountSlash = new KeyboardEvent("keydown", {
        key: "/",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.body.dispatchEvent(postUnmountSlash);
      });
      expect(postUnmountSlash.defaultPrevented).toBe(false);
    } finally {
      document.removeEventListener("keydown", documentCtrlKListener);
    }
  });

  it("renders authorized Open Source, Ask in AI Chat, Open Project Documents, and revoked/unavailable hints in the unit detail panel", async () => {
    const projectId = "69e923c77859fd1c702d4c21";
    const readyOverview = {
      version: "v1",
      status: "ready",
      stale: false,
      trees: [
        {
          project_id: projectId,
          tree_version: "v1",
          projection: "tree",
          node_count: 1,
          unit_count: 1,
          source_count: 1,
          nodes: [
            {
              id: "leaf-1",
              parent_id: null,
              depth: 0,
              label: "Payments Architecture",
              is_leaf: true,
              unit_count: 1,
              source_count: 1,
              document_count: 1,
              top_entities: ["Outbox"],
            },
          ],
        },
      ],
    };

    const clusterPayload = {
      project_id: projectId,
      tree_version: "v1",
      node_id: "leaf-1",
      total: 1,
      next_cursor: null,
      units: [
        {
          id: "unit-42",
          document_id: "doc-77",
          label: "Outbox Retry Policy",
          kind: "FACT",
          heading: "Retry Rules",
          preview: "Outbox retries use exponential backoff with dead-letter recovery.",
          document_name: "payments-spec.pdf",
          page_from: 3,
          page_to: 3,
          source_id: "src-42",
          entities: ["Outbox"],
          evidence_count: 1,
        },
      ],
      edges: [],
    };

    const baseDetail = {
      id: "unit-42",
      document_id: "doc-77",
      project_id: projectId,
      label: "Outbox Retry Policy",
      kind: "FACT",
      heading: "Retry Rules",
      content: "Outbox retries use exponential backoff with dead-letter recovery.",
      preview: "Outbox retries use exponential backoff with dead-letter recovery.",
      document_name: "payments-spec.pdf",
      source_name: "payments-spec.pdf",
      page_from: 3,
      page_to: 3,
      source_id: "src-42",
      entities: ["Outbox"],
      evidence_count: 1,
      synapses: [],
    };

    // 1. Authorized PROJECT_DOCUMENT source + safe ?returnUrl=
    navState.search = `projectId=${projectId}&returnUrl=%2Fprojects%2F${projectId}%2Fdocuments`;
    overviewMock.mockResolvedValueOnce(readyOverview);
    clusterMock.mockResolvedValue(clusterPayload);
    detailMock.mockResolvedValueOnce({
      ...baseDetail,
      continuumSource: {
        kind: "PROJECT_DOCUMENT",
        id: "doc-77",
        version: 2,
        title: "Payments Spec",
        isRevoked: false,
      },
    });

    const first = render(<KnowledgeUniverseWorkspace />);

    const backLink = await screen.findByTestId("universe-back-context-link");
    expect(backLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/documents`,
    );

    // Open local unit drawer with '/' and select the unit
    const openSlash = new KeyboardEvent("keydown", {
      key: "/",
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      document.body.dispatchEvent(openSlash);
    });
    fireEvent.click(
      await screen.findByRole("button", { name: /Outbox Retry Policy/i }),
    );

    const openSourceDoc = await screen.findByTestId(
      "universe-open-source-link",
    );
    expect(openSourceDoc).toHaveAttribute(
      "href",
      `/projects/${projectId}/documents?documentId=doc-77&version=2&returnUrl=%2Fknowledge%3FprojectId%3D${projectId}%26unitId%3Dunit-42`,
    );
    expect(screen.getByTestId("universe-ask-ai-link").getAttribute("href")).toContain(
      `/ai-chat?projectId=${projectId}`,
    );
    expect(
      screen.getByTestId("universe-open-documents-link").getAttribute("href"),
    ).toContain(`/projects/${projectId}/documents`);
    first.unmount();

    // 2. Revoked source -> hides Open Source link, redacts heading, shows revoked hint
    navState.search = `projectId=${projectId}`;
    overviewMock.mockResolvedValueOnce(readyOverview);
    detailMock.mockResolvedValueOnce({
      ...baseDetail,
      label: "",
      heading: "",
      document_name: "",
      source_name: "",
      continuumSource: {
        kind: "WORK_REPORT",
        id: "rep-99",
        title: "",
        isRevoked: true,
      },
    });

    const second = render(<KnowledgeUniverseWorkspace />);
    await screen.findByTestId("neural-atlas-scene");
    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true }),
      );
    });
    fireEvent.click(
      await screen.findByRole("button", { name: /Outbox Retry Policy/i }),
    );

    expect(
      await screen.findByTestId("universe-source-revoked-hint"),
    ).toBeVisible();
    expect(
      screen.queryByTestId("universe-open-source-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "sourceRevokedTitle" }),
    ).toBeVisible();
    second.unmount();

    // 3. Missing continuumSource (unauthorized / legacy) -> graceful unavailable hint
    overviewMock.mockResolvedValueOnce(readyOverview);
    detailMock.mockResolvedValueOnce({
      ...baseDetail,
      continuumSource: undefined,
    });

    render(<KnowledgeUniverseWorkspace />);
    await screen.findByTestId("neural-atlas-scene");
    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true }),
      );
    });
    fireEvent.click(
      await screen.findByRole("button", { name: /Outbox Retry Policy/i }),
    );

    expect(
      await screen.findByTestId("universe-source-unavailable-hint"),
    ).toBeVisible();
    expect(
      screen.queryByTestId("universe-open-source-link"),
    ).not.toBeInTheDocument();
  });

  it("FE-4: automatically opens the unit detail panel when navigating with ?unitId= without snapping back after close", async () => {
    const projectId = "69e923c77859fd1c702d4c21";
    const readyOverview = {
      version: "v1",
      status: "ready",
      stale: false,
      trees: [
        {
          project_id: projectId,
          tree_version: "v1",
          projection: "tree",
          node_count: 1,
          unit_count: 1,
          source_count: 1,
          nodes: [
            {
              id: "node-1",
              parent_id: null,
              depth: 0,
              label: "Architecture",
              is_leaf: true,
              unit_count: 1,
              source_count: 1,
              document_count: 1,
              top_entities: [],
            },
          ],
        },
      ],
    };

    navState.search = `projectId=${projectId}&unitId=unit-42&returnUrl=${encodeURIComponent(`/projects/${projectId}/documents?documentId=doc-77`)}`;
    overviewMock.mockResolvedValueOnce(readyOverview);
    clusterMock.mockResolvedValue({
      project_id: projectId,
      tree_version: "v1",
      node_id: "node-1",
      units: [
        {
          id: "unit-42",
          label: "Outbox Retry Policy",
          heading: "Outbox Retry Policy",
          document_id: "sag-doc-77",
          document_name: "OutboxSpec.md",
          source_name: "Docs",
          version_no: 2,
          preview: "Delayed retry policy",
          entities: ["Outbox"],
          evidence_count: 1,
          cross_doc_synapse_count: 0,
        },
      ],
      edges: [],
      next_cursor: null,
    });
    detailMock.mockResolvedValueOnce({
      id: "unit-42",
      label: "Outbox Retry Policy",
      heading: "Outbox Retry Policy",
      document_id: "sag-doc-77",
      document_name: "OutboxSpec.md",
      source_name: "Docs",
      version_no: 2,
      content: "Detailed retry policy body.",
      preview: "Delayed retry policy",
      entities: ["Outbox"],
      evidence: [],
      evidence_count: 1,
      synapses: [],
      cross_doc_synapse_count: 0,
      continuumSource: {
        kind: "PROJECT_DOCUMENT",
        id: "doc-77",
        version: 2,
        title: "Outbox Retry Spec",
        isRevoked: false,
      },
    });

    render(<KnowledgeUniverseWorkspace />);

    // Detail panel opens automatically from ?unitId=unit-42 without any manual click
    await waitFor(() => {
      expect(detailMock).toHaveBeenCalledWith(
        projectId,
        "unit-42",
        "v1",
        expect.anything(),
      );
    });
    expect(await screen.findByTestId("universe-open-source-link")).toBeVisible();
    expect(screen.getByTestId("universe-back-context-link")).toHaveAttribute(
      "href",
      `/projects/${projectId}/documents?documentId=doc-77`,
    );
  });

  it("FE-R2-3b: waits for Project B trees when switching from Project A to ?projectId=B&unitId=uB instead of locking onto stale Project A trees", async () => {
    const projectA = "69e923c77859fd1c702d4c21";
    const projectB = "69e923c77859fd1c702d4c99";

    const overviewA = {
      version: "vA-1",
      status: "ready",
      stale: false,
      trees: [
        {
          project_id: projectA,
          tree_version: "vA-1",
          projection: "tree",
          node_count: 1,
          unit_count: 1,
          source_count: 1,
          nodes: [
            {
              id: "node-a-1",
              parent_id: null,
              depth: 0,
              label: "Project A Architecture",
              is_leaf: true,
              unit_count: 1,
              source_count: 1,
              document_count: 1,
              top_entities: [],
            },
          ],
        },
      ],
    };

    const overviewB = {
      version: "vB-2",
      status: "ready",
      stale: false,
      trees: [
        {
          project_id: projectB,
          tree_version: "vB-2",
          projection: "tree",
          node_count: 1,
          unit_count: 1,
          source_count: 1,
          nodes: [
            {
              id: "node-b-1",
              parent_id: null,
              depth: 0,
              label: "Project B Engine",
              is_leaf: true,
              unit_count: 1,
              source_count: 1,
              document_count: 1,
              top_entities: [],
            },
          ],
        },
      ],
    };

    let resolveOverviewB: ((value: typeof overviewB) => void) | undefined;

    overviewMock.mockImplementation((pid: string) => {
      if (pid === projectA) return Promise.resolve(overviewA);
      if (pid === projectB) {
        return new Promise((resolve) => {
          resolveOverviewB = resolve;
        });
      }
      return Promise.resolve({ project_id: pid, trees: [] });
    });

    clusterMock.mockImplementation(
      async (
        pid: string,
        params: { tree_version: string; node_id: string },
      ) => ({
        project_id: pid,
        tree_version: params.tree_version,
        node_id: params.node_id,
        units:
          pid === projectB
            ? [
                {
                  id: "uB",
                  label: "Project B Unit",
                  heading: "Project B Unit",
                  document_id: "sag-doc-b",
                  document_name: "EngineSpec.md",
                  source_name: "Docs",
                  version_no: 1,
                  preview: "Project B details",
                  entities: ["Engine"],
                  evidence_count: 1,
                  cross_doc_synapse_count: 0,
                },
              ]
            : [
                {
                  id: "uA",
                  label: "Project A Unit",
                  heading: "Project A Unit",
                  document_id: "sag-doc-a",
                  document_name: "CoreSpec.md",
                  source_name: "Docs",
                  version_no: 1,
                  preview: "Project A details",
                  entities: ["Core"],
                  evidence_count: 1,
                  cross_doc_synapse_count: 0,
                },
              ],
        edges: [],
        next_cursor: null,
      }),
    );

    detailMock.mockResolvedValue({
      id: "uB",
      label: "Project B Unit",
      heading: "Project B Unit",
      document_id: "sag-doc-b",
      document_name: "EngineSpec.md",
      source_name: "Docs",
      version_no: 1,
      content: "Project B full content.",
      preview: "Project B details",
      entities: ["Engine"],
      evidence: [],
      evidence_count: 1,
      synapses: [],
      cross_doc_synapse_count: 0,
      continuumSource: {
        kind: "PROJECT_DOCUMENT",
        id: "doc-b-1",
        version: 1,
        title: "Engine Spec",
        isRevoked: false,
      },
    });

    // 1. Mount on Project A and wait for Project A's overview + cluster to settle
    navState.search = `projectId=${projectA}`;
    const view = render(<KnowledgeUniverseWorkspace />);
    await waitFor(() => {
      expect(clusterMock).toHaveBeenCalledWith(
        projectA,
        expect.objectContaining({ tree_version: "vA-1", node_id: "node-a-1" }),
        expect.anything(),
      );
    });

    // 2. Switch URL to Project B with ?unitId=uB while Project B overview is STILL pending
    navState.search = `projectId=${projectB}&unitId=uB`;
    view.rerender(<KnowledgeUniverseWorkspace />);

    await waitFor(() => {
      expect(overviewMock).toHaveBeenCalledWith(projectB, expect.anything());
    });

    // MUST NEVER lock onto Project A's stale tree ("vA-1") while Project B is loading!
    expect(detailMock).not.toHaveBeenCalled();

    // 3. Resolve Project B's overview -> hydrates uB cleanly with Project B's real tree_version ("vB-2")!
    await act(async () => {
      resolveOverviewB?.(overviewB);
    });

    await waitFor(() => {
      expect(detailMock).toHaveBeenCalledWith(
        projectB,
        "uB",
        "vB-2",
        expect.anything(),
      );
    });
    expect(detailMock).not.toHaveBeenCalledWith(
      projectB,
      "uB",
      "vA-1",
      expect.anything(),
    );
    expect(detailMock).not.toHaveBeenCalledWith(
      projectA,
      "uB",
      expect.anything(),
      expect.anything(),
    );
    expect(await screen.findByTestId("universe-open-source-link")).toBeVisible();
  });

  it("FE-R2-4: preserves loaded manifest on unit 404/503, strips unitId on sidebar project switch, and waits for cluster() before hydrating multi-node ?unitId=", async () => {
    const projectA = "69e923c77859fd1c702d4c21";
    const projectB = "69e923c77859fd1c702d4c99";
    const { ApiError } = await import("@/lib/api-client");

    const multiNodeOverviewB = {
      version: "vB-2",
      status: "ready",
      stale: false,
      trees: [
        {
          project_id: projectB,
          tree_version: "vB-2",
          projection: "tree",
          node_count: 2,
          unit_count: 1,
          source_count: 1,
          nodes: [
            {
              id: "root-b",
              parent_id: null,
              depth: 0,
              label: "Root B",
              is_leaf: false,
              unit_count: 1,
              source_count: 1,
              document_count: 1,
              top_entities: [],
            },
            {
              id: "child-b-leaf",
              parent_id: "root-b",
              depth: 1,
              label: "Payments Child",
              is_leaf: true,
              unit_count: 1,
              source_count: 1,
              document_count: 1,
              top_entities: [],
            },
          ],
        },
      ],
    };

    // 1. Multi-node tree: waits for cluster() to settle before calling detailMock so matched child cluster is used
    let resolveChildCluster: ((val: unknown) => void) | undefined;
    navState.search = `projectId=${projectB}&unitId=uB`;
    overviewMock.mockResolvedValueOnce(multiNodeOverviewB);
    clusterMock.mockImplementation((_pid: string, params: { node_id: string }) => {
      if (params.node_id === "child-b-leaf") {
        return new Promise((resolve) => {
          resolveChildCluster = resolve;
        });
      }
      return Promise.resolve({
        project_id: projectB,
        tree_version: "vB-2",
        node_id: params.node_id,
        units: [],
        edges: [],
        next_cursor: null,
      });
    });
    detailMock.mockRejectedValueOnce(
      new ApiError(404, "NOT_FOUND", "Unit not found"),
    );

    const first = render(<KnowledgeUniverseWorkspace />);

    await waitFor(() => {
      expect(clusterMock).toHaveBeenCalledWith(
        projectB,
        expect.objectContaining({ node_id: "child-b-leaf" }),
        expect.anything(),
      );
    });
    // Must wait for cluster() rather than hydrating immediately on overview resolve
    expect(detailMock).not.toHaveBeenCalled();

    await act(async () => {
      resolveChildCluster?.({
        project_id: projectB,
        tree_version: "vB-2",
        node_id: "child-b-leaf",
        units: [
          {
            id: "uB",
            label: "Payment Webhook Spec",
            heading: "Payment Webhook Spec",
            document_id: "sag-doc-b",
            document_name: "Webhook.md",
            source_name: "Docs",
            version_no: 1,
            preview: "Webhook retry guide",
            entities: ["Webhook"],
            evidence_count: 1,
            cross_doc_synapse_count: 0,
          },
        ],
        edges: [],
        next_cursor: null,
      });
    });

    // unit() returned 404 -> workspace manifest/scene MUST stay mounted (NOT wiped!) and empty detail aside is closed
    await waitFor(() => {
      expect(detailMock).toHaveBeenCalledWith(
        projectB,
        "uB",
        "vB-2",
        expect.anything(),
      );
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("complementary", { name: "details" }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("neural-atlas-scene")).toBeInTheDocument();

    // 2. Sidebar project switch from projectB (with ?unitId=uB) to projectA strips stale unitId from replaced URL!
    replace.mockClear();
    overviewMock.mockResolvedValueOnce({ project_id: projectA, trees: [] });
    act(() => {
      window.dispatchEvent(
        new CustomEvent("continuum:workspace-project-switch", {
          detail: { projectId: projectA },
        }),
      );
    });
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith(`/knowledge?projectId=${projectA}`);
    });
    first.unmount();

    // 3. unit() returning 503 preserves manifest/scene and renders inline detail error inside the panel
    navState.search = `projectId=${projectB}&unitId=uB-503`;
    overviewMock.mockResolvedValueOnce(multiNodeOverviewB);
    clusterMock.mockResolvedValue({
      project_id: projectB,
      tree_version: "vB-2",
      node_id: "child-b-leaf",
      units: [],
      edges: [],
      next_cursor: null,
    });
    detailMock.mockRejectedValueOnce(
      new ApiError(503, "SERVICE_UNAVAILABLE", "Knowledge unit backend unavailable"),
    );

    render(<KnowledgeUniverseWorkspace />);

    expect(
      await screen.findByTestId("universe-detail-error"),
    ).toHaveTextContent(/knowledge unit backend unavailable/i);
    expect(screen.getByTestId("neural-atlas-scene")).toBeInTheDocument();
  });
});
