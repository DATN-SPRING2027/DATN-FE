import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import KnowledgeWorkspaceHub from "../KnowledgeWorkspaceHub";

const { replaceMock, navState, featuresState } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  navState: {
    search: "",
  },
  featuresState: {
    isLoading: false,
    error: null as unknown,
    data: {
      projectId: "69e923c77859fd1c702d4c21",
      features: {
        KNOWLEDGE_SEARCH: true,
        TASK_ASSISTANT: false,
        KNOWLEDGE_GAP: false,
        KNOWLEDGE_GAP_EXPLANATION: false,
        WORK_NOTE_ASSISTANT: false,
        WORK_REPORT_ASSISTANT: false,
        HANDOVER_COPILOT: false,
      },
    } as Record<string, unknown> | undefined,
  },
}));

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
  usePathname: () => "/knowledge",
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/lib/queries/auth/useAuth", () => ({
  useCurrentUserQuery: () => ({
    data: { id: "user-1", organizationId: "org-1", name: "Member One" },
  }),
}));

vi.mock("@/lib/queries/projects/useActiveOrganizationProjects", () => ({
  useActiveOrganizationProjects: () => ({
    isLoading: false,
    projects: [
      {
        id: "69e923c77859fd1c702d4c21",
        organizationId: "org-1",
        name: "PayGW Core",
        code: "PAY",
        visibility: "PRIVATE",
        status: "ACTIVE",
        createdBy: "user-1",
        createdAt: "",
        updatedAt: "",
      },
      {
        id: "69e923c77859fd1c702d4c99",
        organizationId: "org-1",
        name: "Mobile App",
        code: "MOB",
        visibility: "PUBLIC",
        status: "ACTIVE",
        createdBy: "user-1",
        createdAt: "",
        updatedAt: "",
      },
    ],
  }),
}));

vi.mock("@/lib/queries/knowledge-search/useKnowledgeSearch", () => ({
  useProjectAiFeaturesQuery: () => featuresState,
  useKnowledgeSearchController: () => ({
    data: null,
    isSearching: false,
    cancelled: false,
    error: null,
    hasExecuted: false,
    execute: vi.fn(),
    cancel: vi.fn(),
    reset: vi.fn(),
    resolveSourceLive: vi.fn(),
  }),
}));

vi.mock("@/lib/queries/tasks/useTasks", () => ({
  useProjectTasksQuery: () => ({ data: { items: [] }, isLoading: false }),
}));

vi.mock(
  "@/components/knowledge-universe/KnowledgeUniverseWorkspace",
  () => ({
    default: () => <div data-testid="mock-knowledge-universe">Universe</div>,
  }),
);

describe("KnowledgeWorkspaceHub (G06 /knowledge integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navState.search = "";
    featuresState.isLoading = false;
    featuresState.error = null;
    featuresState.data = {
      projectId: "69e923c77859fd1c702d4c21",
      features: { KNOWLEDGE_SEARCH: true },
    };
  });

  it("defaults to Knowledge Search when KNOWLEDGE_SEARCH is enabled and switches cleanly to Knowledge Universe", () => {
    render(<KnowledgeWorkspaceHub />);

    expect(screen.getByTestId("knowledge-search-workspace")).toBeInTheDocument();
    expect(screen.queryByTestId("mock-knowledge-universe")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("knowledge-tab-universe"));
    expect(screen.getByTestId("mock-knowledge-universe")).toBeInTheDocument();
    expect(replaceMock).toHaveBeenCalledWith(
      expect.stringContaining("tab=universe"),
      { scroll: false },
    );
  });

  it("preserves deep-links with ?unitId= by opening Knowledge Universe directly", () => {
    navState.search = "projectId=69e923c77859fd1c702d4c21&unitId=unit-42";
    render(<KnowledgeWorkspaceHub />);

    expect(screen.getByTestId("mock-knowledge-universe")).toBeInTheDocument();
  });

  it("defaults to Knowledge Universe when KNOWLEDGE_SEARCH is disabled and shows disabled card on Search tab", () => {
    featuresState.data = {
      projectId: "69e923c77859fd1c702d4c21",
      features: { KNOWLEDGE_SEARCH: false },
    };
    render(<KnowledgeWorkspaceHub />);

    expect(screen.getByTestId("mock-knowledge-universe")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("knowledge-tab-search"));
    expect(screen.getByTestId("knowledge-search-disabled")).toBeInTheDocument();
  });
});
