import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { apiClient } from "@/lib/api-client";
import {
  KnowledgeTelemetryDock,
  SagKnowledgePipelineCard,
} from "./SagKnowledgePipelineCard";
import WorkItemDetailDialog from "@/components/work/WorkItemDetailDialog";
import type { WorkItem } from "@/components/work/work-types";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiClient: vi.fn(),
}));

vi.mock("@/components/work-notes/TaskNotesPanel", () => ({
  default: () => <div data-testid="mock-task-notes-panel" />,
}));

vi.mock("@/components/work-notes/WorkNoteComposer", () => ({
  default: () => <div data-testid="mock-work-note-composer" />,
}));

const api = vi.mocked(apiClient);
const projectId = "651a2b3c4d5e6f7a8b9c0d21";
const taskId = "851a2b3c4d5e6f7a8b9c0d21";

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const sampleTask: WorkItem = {
  id: taskId,
  key: "CNT-88",
  title: "Hardening SAG retry queue",
  description: "Ensure dead-letter recovery stays role-gated.",
  type: "TASK",
  status: "IN_PROGRESS",
  priority: "HIGH",
  resolution: "UNRESOLVED",
  assignee: { id: "user-1", name: "Jordan Lee", initials: "JL" },
  reporter: { id: "user-2", name: "Minh Anh", initials: "MA" },
  dueDate: "2026-12-20T00:00:00.000Z",
  createdAt: "2026-12-01T09:00:00.000Z",
  projectName: "Continuum Core",
  subtasks: { completed: 0, total: 0 },
  subtaskItems: [],
  comments: [],
  worklogs: [],
};

describe("Wave 2 G04 & G07 cross-module integrity", () => {
  beforeEach(() => {
    api.mockReset();
  });

  it("never renders Sync SAG triggers on PENDING_REVIEW or REVOKED items in SagKnowledgePipelineCard and KnowledgeTelemetryDock", () => {
    const onAction = vi.fn();
    const onQuickSync = vi.fn();

    const { rerender } = renderWithProviders(
      <>
        <SagKnowledgePipelineCard
          status="PENDING_REVIEW"
          canControl={true}
          knowledgeAvailability={{
            reviewVerdict: "PENDING_REVIEW",
            indexState: "NOT_ELIGIBLE",
            currentVersion: 1,
            approvedVersion: null,
            activeIndexedVersion: null,
            pendingVersion: null,
            progress: 0,
            lastAttemptAt: null,
            attemptCount: 0,
            nextAttemptAt: null,
            outboxStatus: null,
            sanitizedErrorCode: null,
            canRetry: false,
            canRevoke: false,
          }}
          onAction={onAction}
        />
        <KnowledgeTelemetryDock
          status="PENDING_REVIEW"
          canControl={true}
          knowledgeAvailability={{
            reviewVerdict: "PENDING_REVIEW",
            indexState: "NOT_ELIGIBLE",
            currentVersion: 1,
            approvedVersion: null,
            activeIndexedVersion: null,
            pendingVersion: null,
            progress: 0,
            lastAttemptAt: null,
            attemptCount: 0,
            nextAttemptAt: null,
            outboxStatus: null,
            sanitizedErrorCode: null,
            canRetry: false,
            canRevoke: false,
          }}
          onQuickSync={onQuickSync}
          onOpenInspector={vi.fn()}
        />
      </>,
    );

    expect(
      screen.getAllByText("Not eligible for AI").length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.queryByRole("button", { name: /Sync|Retry|Reprocess/i }),
    ).not.toBeInTheDocument();

    // REVOKED approved item must also NEVER offer Sync/Reprocess/Retry
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <SagKnowledgePipelineCard
            status="APPROVED"
            canControl={true}
            knowledgeSync={{
              documentId: "report-1",
              version: 1,
              status: "REVOKED",
              sagDocumentId: "sag-rep-1",
            }}
            knowledgeAvailability={{
              reviewVerdict: "APPROVED",
              indexState: "REVOKED",
              currentVersion: 1,
              approvedVersion: 1,
              activeIndexedVersion: null,
              pendingVersion: null,
              progress: 0,
              lastAttemptAt: "2026-12-06T08:00:00.000Z",
              attemptCount: 1,
              nextAttemptAt: null,
              outboxStatus: null,
              sanitizedErrorCode: null,
              canRetry: false,
              canRevoke: false,
            }}
            onAction={onAction}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    expect(screen.getAllByText("Revoked").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByRole("button", { name: /Sync|Retry|Reprocess/i }),
    ).not.toBeInTheDocument();
  });

  it("renders WorkItemDetailDialog related context with View Task Notes, Ask in AI Chat, and real linked Work Reports / Handovers only when present", async () => {
    api.mockImplementation(async (path) => {
      if (path.includes(`/work-reports?`) && path.includes(`taskId=${taskId}`)) {
        return {
          data: [
            {
              id: "rep-ctx-1",
              projectId,
              memberId: "user-1",
              memberName: "Jordan Lee",
              frequency: "WEEKLY",
              periodStart: "2026-12-01T00:00:00.000Z",
              periodEnd: "2026-12-07T23:59:59.000Z",
              dueAt: "2026-12-07T23:59:59.000Z",
              status: "APPROVED",
              title: "Week 49 Hardening Report",
              content: "Details",
              createdAt: "2026-12-07T00:00:00.000Z",
              updatedAt: "2026-12-07T00:00:00.000Z",
              reviewHistory: [],
              permissions: {
                canCreate: false,
                canEdit: false,
                canSubmit: false,
                canReview: false,
                canConfigure: false,
              },
            },
          ],
          pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
        } as never;
      }
      if (
        path.includes(`/projects/${projectId}/handovers?`) &&
        path.includes(`taskId=${taskId}`)
      ) {
        return {
          data: [
            {
              id: "ho-ctx-1",
              projectId,
              title: "Backend Reliability Handover",
              status: "PUBLISHED",
            },
          ],
          pagination: { page: 1, pageSize: 50, totalItems: 1, totalPages: 1 },
        } as never;
      }
      return { data: [] } as never;
    });

    const { unmount } = renderWithProviders(
      <WorkItemDetailDialog
        projectId={projectId}
        item={sampleTask}
        isPreview={false}
        onClose={vi.fn()}
      />,
    );

    const relatedCard = await screen.findByTestId("work-item-related-context");
    const notesLink = within(relatedCard).getByRole("link", {
      name: /View Task Notes/i,
    });
    expect(notesLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/work-notes?taskId=${taskId}&returnUrl=%2Fprojects%2F${projectId}%2Fwork%2FCNT-88`,
    );

    const aiLink = within(relatedCard).getByRole("link", {
      name: /Ask in AI Chat/i,
    });
    expect(aiLink.getAttribute("href")).toContain(
      `/ai-chat?projectId=${projectId}`,
    );
    expect(aiLink.getAttribute("href")).toContain("prompt=");

    const reportLink = await within(relatedCard).findByRole("link", {
      name: /Week 49 Hardening Report/i,
    });
    expect(reportLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/work-reports?reportId=rep-ctx-1&returnUrl=%2Fprojects%2F${projectId}%2Fwork%2FCNT-88`,
    );

    const handoverLink = await within(relatedCard).findByRole("link", {
      name: /Backend Reliability Handover/i,
    });
    expect(handoverLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/handover/ho-ctx-1?section=tasks&returnUrl=%2Fprojects%2F${projectId}%2Fwork%2FCNT-88`,
    );

    unmount();

    // When no linked reports or handovers exist, omit those sections completely (no fake disabled links!)
    api.mockImplementation(
      async () =>
        ({
          data: [],
          pagination: { page: 1, pageSize: 50, totalItems: 0, totalPages: 0 },
        }) as never,
    );

    renderWithProviders(
      <WorkItemDetailDialog
        projectId={projectId}
        item={sampleTask}
        isPreview={false}
        onClose={vi.fn()}
      />,
    );

    const emptyRelatedCard = await screen.findByTestId(
      "work-item-related-context",
    );
    expect(
      within(emptyRelatedCard).getByRole("link", { name: /View Task Notes/i }),
    ).toBeVisible();
    expect(
      within(emptyRelatedCard).queryByText("Work reports"),
    ).not.toBeInTheDocument();
    expect(
      within(emptyRelatedCard).queryByText("Handovers"),
    ).not.toBeInTheDocument();
  });
});
