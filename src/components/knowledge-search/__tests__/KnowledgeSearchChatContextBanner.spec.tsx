import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import KnowledgeSearchChatContextBanner from "../KnowledgeSearchChatContextBanner";

const { replaceMock, resolveSourceMock, navState } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  resolveSourceMock: vi.fn(),
  navState: {
    search: "",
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
  usePathname: () => "/ai-chat",
  useRouter: () => ({ replace: replaceMock }),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
}));

vi.mock("@/lib/queries/knowledge-search/knowledge-search.api", () => ({
  knowledgeSearchApi: {
    resolveSource: resolveSourceMock,
  },
}));

const PROJECT_ID = "69e923c77859fd1c702d4c21";

describe("KnowledgeSearchChatContextBanner (G06 -> AI Chat handoff)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navState.search = "";
  });

  it("renders nothing and makes zero API calls when sourceRef is absent", () => {
    const { container } = render(
      <KnowledgeSearchChatContextBanner
        projectId={PROJECT_ID}
        onApplyPrompt={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
    expect(resolveSourceMock).not.toHaveBeenCalled();
  });

  it("revalidates sourceRef server-side and lets user insert prompt or dismiss", async () => {
    navState.search = `projectId=${PROJECT_ID}&sourceRef=sag-doc-1&docVersionId=sag-ver-2&versionNo=2`;
    resolveSourceMock.mockResolvedValueOnce({
      authorized: true,
      projectId: PROJECT_ID,
      source: {
        kind: "PROJECT_DOCUMENT",
        id: "69f000000000000000000001",
        version: 2,
        title: "API Auth Specification",
        taskId: null,
        status: "APPROVED",
      },
      navigation: {
        targetKind: "PROJECT_DOCUMENT",
        projectId: PROJECT_ID,
        entityId: "69f000000000000000000001",
        versionNo: 2,
        taskId: null,
      },
      resolvedAt: "2026-12-16T06:45:00.000Z",
    });

    const onApplyPrompt = vi.fn();
    render(
      <KnowledgeSearchChatContextBanner
        projectId={PROJECT_ID}
        onApplyPrompt={onApplyPrompt}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId("ai-chat-search-context-banner"),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByTestId("ai-chat-search-context-banner"),
    ).toHaveTextContent("API Auth Specification");

    fireEvent.click(
      screen.getByTestId("ai-chat-search-context-insert-prompt"),
    );
    expect(onApplyPrompt).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("ai-chat-search-context-dismiss"));
    expect(replaceMock).toHaveBeenCalledWith(`/ai-chat?projectId=${PROJECT_ID}`, {
      scroll: false,
    });
  });

  it("shows unavailable warning and leaks zero metadata for forged/revoked sourceRef (T-G06-07)", async () => {
    navState.search = `projectId=${PROJECT_ID}&sourceRef=foreign-secret-id&versionNo=1`;
    resolveSourceMock.mockRejectedValueOnce(
      new ApiError(404, "SOURCE_NOT_AVAILABLE", "Not available"),
    );

    render(
      <KnowledgeSearchChatContextBanner
        projectId={PROJECT_ID}
        onApplyPrompt={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId("ai-chat-search-context-unavailable"),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByTestId("ai-chat-search-context-banner"),
    ).not.toBeInTheDocument();
  });
});
