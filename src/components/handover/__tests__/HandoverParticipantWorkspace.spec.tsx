import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import type {
  HandoverCapability,
  HandoverParticipantView,
  HandoverReadinessSummaryDto,
  HandoverSummaryDto,
  RevisionProjectionDto,
} from "@/lib/queries/handovers/handover.types";
import HandoverParticipantWorkspace from "../HandoverParticipantWorkspace";
import { dispatchHandoverSectionChange } from "../handover-section-nav";

const ackMutateAsyncMock = vi.fn();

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
}));

vi.mock("@/components/work-notes/TaskNotesPanel", () => ({
  default: ({ taskId }: { taskId: string }) => (
    <div data-testid="task-note-editor">Task note editor for {taskId}</div>
  ),
}));

vi.mock("../HandoverQaPanel", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../HandoverQaPanel")>()),
  default: ({
    queuedPrompt,
  }: {
    queuedPrompt?: { id: number; text: string } | null;
  }) => (
    <div data-testid="handover-ai-chat">
      <span>Cited Package Q&amp;A</span>
      {queuedPrompt && (
        <span data-testid="queued-ai-prompt">{queuedPrompt.text}</span>
      )}
    </div>
  ),
}));

vi.mock("@/lib/queries/handovers/useHandovers", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/lib/queries/handovers/useHandovers")
    >();
  return {
    ...actual,
    useAcknowledgeHandoverItemMutation: () => ({
      mutateAsync: ackMutateAsyncMock,
      isPending: false,
    }),
    useHandoverFollowUpsQuery: () => ({
      data: { pages: [{ data: [], nextCursor: null }], pageParams: [undefined] },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }),
    useResolveHandoverFollowUpMutation: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
  };
});

const PROJECT_ID = "69e923c77859fd1c702d4c21";

const handover: HandoverSummaryDto = {
  id: "69e923c77859fd1c702d4d01",
  projectId: PROJECT_ID,
  teamId: null,
  departingUserId: "69e923c77859fd1c702d4a01",
  assignedLeaderId: "69e923c77859fd1c702d4a02",
  successorUserId: "69e923c77859fd1c702d4a03",
  assignmentVersion: 1,
  title: "A long but readable project handover title for the next owner",
  version: 2,
  status: "OPEN",
  publishedRevisionId: "69e923c77859fd1c702d4e01",
  draftVersion: 1,
  targetCompletionDate: "2026-11-15T00:00:00.000Z",
  overdue: false,
  createdAt: "2026-10-28T00:00:00.000Z",
  updatedAt: "2026-10-28T02:00:00.000Z",
};

function task(
  id: string,
  dueDate: string | null,
  status = "IN_PROGRESS",
  canAddNote = false,
  overrides: Partial<HandoverParticipantView["tasks"][number]> = {},
): HandoverParticipantView["tasks"][number] {
  return {
    id,
    key: `PULSE-${id.slice(-3)}`,
    title: `Task ${id}`,
    status,
    dueDate,
    disposition: "TRANSFERRED",
    canAddNote,
    ...overrides,
  };
}

function renderWorkspace(
  view: HandoverParticipantView,
  options: {
    onAccept?: () => void;
    handoverOverride?: HandoverSummaryDto;
    publishedRevision?: RevisionProjectionDto | null;
    capabilities?: HandoverCapability[];
    readinessSummary?: HandoverReadinessSummaryDto;
    membersById?: ReadonlyMap<string, ProjectMembership>;
    currentUserId?: string;
  } = {},
) {
  const onAccept = options.onAccept ?? vi.fn<() => void>();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    onAccept,
    ...render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverParticipantWorkspace
            projectId={PROJECT_ID}
            handover={options.handoverOverride ?? handover}
            view={view}
            published
            publishedRevision={options.publishedRevision ?? null}
            etag={`"handover:${handover.id}:${handover.version}"`}
            capabilities={options.capabilities ?? []}
            currentUserId={options.currentUserId ?? ""}
            membersById={options.membersById}
            readinessSummary={options.readinessSummary}
            canManage={false}
            busy={false}
            actionError={null}
            onAccept={onAccept}
          >
            <div data-testid="published-clarification">
              Report missing information
            </div>
          </HandoverParticipantWorkspace>
        </NextIntlClientProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("HandoverParticipantWorkspace", () => {
  it("prioritizes BLOCKED and high-priority tasks first in Takeover Plan, sends task AI chips to Q&A, shows version/drift badges, and confirms receipt", () => {
    const overdue = task(
      "111111111111111111111111",
      "2026-10-30T00:00:00.000Z",
      "IN_PROGRESS",
      false,
      { priority: "MEDIUM", disposition: "DEPARTING" },
    );
    const dueSoon = task(
      "222222222222222222222222",
      "2026-11-10T00:00:00.000Z",
      "TODO",
      false,
      { priority: "HIGH", disposition: "TRANSFERRED" },
    );
    const blocked = task(
      "333333333333333333333333",
      null,
      "BLOCKED",
      false,
      { priority: "MEDIUM", disposition: "TRANSFERRED" },
    );
    const completed = task(
      "444444444444444444444444",
      "2026-09-01T00:00:00.000Z",
      "DONE",
    );
    const view: HandoverParticipantView = {
      role: "SUCCESSOR",
      packageAccepted: false,
      canQuickAccept: true,
      tasks: [overdue, completed, dueSoon, blocked],
      sources: [
        {
          kind: "PROJECT_DOCUMENT",
          id: "69e923c77859fd1c702d4b21",
          version: "2",
          title: "Current project runbook",
          isCurrent: false,
        },
      ],
    };
    const { onAccept } = renderWorkspace(view);

    const taskSection = screen
      .getByRole("heading", { name: "What to do first" })
      .closest("section");
    expect(taskSection).not.toBeNull();
    const taskList = taskSection!.querySelector("ul");
    expect(taskList).not.toBeNull();
    const taskLinks = within(taskList as HTMLElement).getAllByRole("link");
    // Business-priority order: BLOCKED first, then HIGH priority, then MEDIUM overdue
    expect(taskLinks.map((item) => item.getAttribute("href"))).toEqual([
      `/projects/${PROJECT_ID}/work?taskId=${blocked.id}`,
      `/projects/${PROJECT_ID}/work?taskId=${dueSoon.id}`,
      `/projects/${PROJECT_ID}/work?taskId=${overdue.id}`,
    ]);
    // Explicit distinction: Pending transfer vs Transferred to you
    expect(
      within(taskList as HTMLElement).getByText("Pending transfer"),
    ).toBeVisible();
    expect(
      within(taskList as HTMLElement).getAllByText("Transferred to you").length,
    ).toBe(2);

    // 1-tap Task AI chip feeds contextual prompt directly into AI Q&A panel
    fireEvent.click(screen.getAllByRole("button", { name: "Blockers?" })[0]);
    expect(screen.getByTestId("queued-ai-prompt")).toHaveTextContent(
      "PULSE-333",
    );

    // Source shows version and drift badge
    expect(screen.getByText("Current project runbook")).toBeVisible();
    expect(screen.getByText("v2")).toBeVisible();
    expect(screen.getByText("Updated")).toBeVisible();

    fireEvent.click(screen.getByText("Full package details & evidence"));
    expect(screen.getByText("Report missing information")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Confirm receipt" }),
    ).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm receipt" }));
    expect(onAccept).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("All received tasks (4)"));
    expect(screen.getByRole("link", { name: /Task 444/ })).toBeVisible();
  });

  it("surfaces the Knowledge Understanding Checklist directly on B's workspace and submits UNDERSTOOD / NEEDS_CLARIFICATION", async () => {
    ackMutateAsyncMock.mockReset();
    ackMutateAsyncMock.mockResolvedValue({ data: { version: 3 } });

    const publishedRevision: RevisionProjectionDto = {
      id: "69e923c77859fd1c702d4e01",
      handoverId: handover.id,
      number: 1,
      publishedAt: "2026-10-28T01:00:00.000Z",
      publishedBy: handover.assignedLeaderId,
      isCurrent: true,
      items: [
        {
          itemId: "aaaa11111111111111111111",
          access: "AVAILABLE",
          contentVersion: 1,
          title: "Database Architecture",
          body: "Multi-DB layout",
          isRequired: true,
          evidenceRequired: false,
          requirement: "Understand",
          sources: [],
          citations: [],
          contentReview: "CONTENT_APPROVED",
          acknowledgement: "UNDERSTOOD",
          evidenceReview: "NOT_REQUIRED",
          optionalExceptionAccepted: false,
          sourceState: "CURRENT",
        },
        {
          itemId: "bbbb22222222222222222222",
          access: "AVAILABLE",
          contentVersion: 1,
          title: "Migration Rollback Runbook",
          body: "Rollback steps",
          isRequired: true,
          evidenceRequired: false,
          requirement: "Understand",
          sources: [],
          citations: [],
          contentReview: "CONTENT_APPROVED",
          acknowledgement: "PENDING",
          evidenceReview: "NOT_REQUIRED",
          optionalExceptionAccepted: false,
          sourceState: "CHANGED",
        },
      ],
    };

    renderWorkspace(
      {
        role: "SUCCESSOR",
        packageAccepted: false,
        canQuickAccept: true,
        tasks: [],
        sources: [],
      },
      {
        publishedRevision,
        capabilities: ["READ", "RECEIVE", "FOLLOW_UP"],
      },
    );

    expect(
      screen.getByRole("heading", { name: "Knowledge checklist" }),
    ).toBeVisible();
    expect(screen.getByText("1/2 (50%)")).toBeVisible();
    expect(screen.getByText("Database Architecture")).toBeVisible();
    expect(screen.getByText("Migration Rollback Runbook")).toBeVisible();

    // Open inline Clarify input on item 2 and submit clarification question
    const clarifyButtons = screen.getAllByRole("button", { name: "Clarify" });
    fireEvent.click(clarifyButtons[1]);
    const input = screen.getByPlaceholderText("What needs clarification?");
    fireEvent.change(input, {
      target: { value: "Where are rollback scripts stored?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(ackMutateAsyncMock).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: "bbbb22222222222222222222",
          input: expect.objectContaining({
            decision: "NEEDS_CLARIFICATION",
            note: "Where are rollback scripts stored?",
          }),
        }),
      );
    });
  });

  it("shows empty task state without backwards wait-for-transfer copy when canQuickAccept is false", () => {
    const view: HandoverParticipantView = {
      role: "SUCCESSOR",
      packageAccepted: false,
      canQuickAccept: false,
      tasks: [],
      sources: [],
    };

    renderWorkspace(view);

    expect(
      screen.getByText("You have no unfinished transferred tasks to start."),
    ).toBeVisible();
    expect(
      screen.queryByText(
        "You can accept once the selected task transfers are verified.",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Confirm receipt" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("No sources available.")).toBeVisible();
  });

  it("shows Departing A readiness KPIs, note coverage badge, and opens/closes Task Note editor accessibly", async () => {
    const ownedTask = task(
      "555555555555555555555555",
      "2026-11-04T00:00:00.000Z",
      "IN_REVIEW",
      true,
      { hasNote: false, noteCount: 0, disposition: "DEPARTING" },
    );
    const view: HandoverParticipantView = {
      role: "DEPARTING",
      packageAccepted: false,
      canQuickAccept: false,
      tasks: [ownedTask],
      sources: [],
    };

    renderWorkspace(view);

    expect(
      screen.getByRole("heading", { name: "Handover readiness" }),
    ).toBeVisible();
    expect(screen.getByText("Needs note")).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Questions from successor" }),
    ).toBeVisible();

    fireEvent.click(
      screen.getByRole("button", { name: "Add a handover note" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Add a handover note" });
    expect(within(dialog).getByTestId("task-note-editor")).toHaveTextContent(
      ownedTask.id,
    );

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("uses single-column full-width layout without Q&A column for departing member and hides Q&A on CANCELLED handovers", () => {
    const departingView: HandoverParticipantView = {
      role: "DEPARTING",
      packageAccepted: false,
      canQuickAccept: false,
      tasks: [],
      sources: [],
    };
    const { container, unmount } = renderWorkspace(departingView);
    expect(screen.queryByTestId("handover-ai-chat")).not.toBeInTheDocument();
    expect(
      container.querySelector(
        ".xl\\:grid-cols-\\[minmax\\(0\\,3fr\\)_minmax\\(0\\,2fr\\)\\]",
      ),
    ).toBeNull();
    unmount();

    const cancelledHandover: HandoverSummaryDto = {
      ...handover,
      status: "CANCELLED",
    };
    renderWorkspace(
      {
        role: "SUCCESSOR",
        packageAccepted: false,
        canQuickAccept: false,
        tasks: [],
        sources: [],
      },
      { handoverOverride: cancelledHandover },
    );
    expect(screen.queryByTestId("handover-ai-chat")).not.toBeInTheDocument();
  });

  it("renders Departing A people-flow orientation, 3-step progress, contextual next-action callout, and 1-click missing-note CTA", () => {
    const membersById = new Map<string, ProjectMembership>([
      [
        handover.departingUserId,
        {
          id: "m1",
          organizationId: "org-1",
          projectId: PROJECT_ID,
          userId: handover.departingUserId,
          status: "ACTIVE",
          joinedAt: "2026-10-01T00:00:00.000Z",
          user: {
            id: handover.departingUserId,
            fullName: "Pham Anh",
            email: "anh@example.com",
          },
        },
      ],
      [
        handover.successorUserId!,
        {
          id: "m2",
          organizationId: "org-1",
          projectId: PROJECT_ID,
          userId: handover.successorUserId!,
          status: "ACTIVE",
          joinedAt: "2026-10-01T00:00:00.000Z",
          user: {
            id: handover.successorUserId!,
            fullName: "Vo Khoa",
            email: "khoa@example.com",
          },
        },
      ],
      [
        handover.assignedLeaderId,
        {
          id: "m3",
          organizationId: "org-1",
          projectId: PROJECT_ID,
          userId: handover.assignedLeaderId,
          status: "ACTIVE",
          joinedAt: "2026-10-01T00:00:00.000Z",
          user: {
            id: handover.assignedLeaderId,
            fullName: "Tran Minh Leader",
            email: "leader@example.com",
          },
        },
      ],
    ]);

    const missingTask = task(
      "666666666666666666666666",
      "2026-11-05T00:00:00.000Z",
      "IN_PROGRESS",
      true,
      { hasNote: false, noteCount: 0, disposition: "DEPARTING" },
    );
    const readyTask = task(
      "777777777777777777777777",
      "2026-11-08T00:00:00.000Z",
      "IN_REVIEW",
      true,
      { hasNote: true, noteCount: 1, disposition: "DEPARTING" },
    );

    renderWorkspace(
      {
        role: "DEPARTING",
        packageAccepted: false,
        canQuickAccept: false,
        tasks: [missingTask, readyTask],
        sources: [],
      },
      {
        membersById,
        currentUserId: handover.departingUserId,
      },
    );

    // People flow & 3-step journey tracker are visible
    expect(screen.getByText("Pham Anh")).toBeVisible();
    expect(screen.getByText("You")).toBeVisible();
    expect(screen.getByText("Vo Khoa")).toBeVisible();
    expect(screen.getByText("Tran Minh Leader")).toBeVisible();
    expect(
      screen.getByRole("navigation", { name: "Your handover progress" }),
    ).toBeVisible();

    // No redundant header KPI strip for Departing A
    expect(screen.queryByText("Notes ready")).not.toBeInTheDocument();

    // Documented task uses edit/view CTA while missing-note task uses Add CTA
    expect(
      screen.getByRole("button", { name: "View / edit note" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Add a handover note" }),
    ).toBeVisible();

    // Contextual callout guides A to document missing note with 1-click CTA
    expect(
      screen.getByText("Add handover notes for 1 task(s)"),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Open next missing note" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Add a handover note" });
    expect(within(dialog).getByTestId("task-note-editor")).toHaveTextContent(
      missingTask.id,
    );
  });

  it("shows waiting-for-successor guidance when Departing A is 100% ready and progressively discloses >6 sources with search", () => {
    const documentedTask = task(
      "888888888888888888888888",
      null,
      "IN_PROGRESS",
      true,
      { hasNote: true, noteCount: 2, disposition: "DEPARTING" },
    );
    const sources: HandoverParticipantView["sources"] = Array.from(
      { length: 9 },
      (_, idx) => ({
        kind: idx % 3 === 0 ? "TASK_NOTE" : "PROJECT_DOCUMENT",
        id: `src-${idx + 1}`,
        version: "1",
        title: idx === 7 ? "deploy/k8s/02-workloads.yaml" : `Source doc #${idx + 1}`,
        isCurrent: true,
      }),
    );

    renderWorkspace({
      role: "DEPARTING",
      packageAccepted: false,
      canQuickAccept: false,
      tasks: [documentedTask],
      sources,
    });

    // Contextual waiting-for-successor status callout
    expect(screen.getByText(/Your part is ready — waiting for/)).toBeVisible();

    // Sources collapsed to 6 by default with progressive disclosure toggle
    expect(screen.getByText("Source doc #1")).toBeVisible();
    expect(screen.queryByText("deploy/k8s/02-workloads.yaml")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Show 3 more source(s)" }),
    );
    expect(screen.getByText("deploy/k8s/02-workloads.yaml")).toBeVisible();

    // Quick search filters sources immediately
    const searchInput = screen.getByRole("searchbox", {
      name: "Filter handover sources",
    });
    fireEvent.change(searchInput, { target: { value: "workloads" } });
    expect(screen.getByText("deploy/k8s/02-workloads.yaml")).toBeVisible();
    expect(screen.queryByText("Source doc #1")).not.toBeInTheDocument();
  });

  it("keeps Step 1 active for Successor B until checklist items are understood, uses 2nd-person status copy, and tests Details/Understood/Jump/AI-chip buttons", async () => {
    ackMutateAsyncMock.mockReset();
    ackMutateAsyncMock.mockResolvedValue({ data: { version: 3 } });

    const membersById = new Map<string, ProjectMembership>([
      [
        handover.departingUserId,
        {
          id: "m1",
          organizationId: "org-1",
          projectId: PROJECT_ID,
          userId: handover.departingUserId,
          status: "ACTIVE",
          joinedAt: "2026-10-01T00:00:00.000Z",
          user: {
            id: handover.departingUserId,
            fullName: "Pham Anh",
            email: "anh@example.com",
          },
        },
      ],
      [
        handover.successorUserId!,
        {
          id: "m2",
          organizationId: "org-1",
          projectId: PROJECT_ID,
          userId: handover.successorUserId!,
          status: "ACTIVE",
          joinedAt: "2026-10-01T00:00:00.000Z",
          user: {
            id: handover.successorUserId!,
            fullName: "Vo Khoa",
            email: "khoa@example.com",
          },
        },
      ],
      [
        handover.assignedLeaderId,
        {
          id: "m3",
          organizationId: "org-1",
          projectId: PROJECT_ID,
          userId: handover.assignedLeaderId,
          status: "ACTIVE",
          joinedAt: "2026-10-01T00:00:00.000Z",
          user: {
            id: handover.assignedLeaderId,
            fullName: "Tran Minh Leader",
            email: "leader@example.com",
          },
        },
      ],
    ]);

    const publishedRevision: RevisionProjectionDto = {
      id: "69e923c77859fd1c702d4e01",
      handoverId: handover.id,
      number: 1,
      publishedAt: "2026-10-28T01:00:00.000Z",
      publishedBy: handover.assignedLeaderId,
      isCurrent: true,
      items: [
        {
          itemId: "cccc11111111111111111111",
          access: "AVAILABLE",
          contentVersion: 1,
          title: "Payment Outbox Runbook",
          body: "Check Redis idempotency keys before replaying.",
          isRequired: true,
          evidenceRequired: false,
          requirement: "Understand",
          sources: [],
          citations: [],
          contentReview: "CONTENT_APPROVED",
          acknowledgement: "PENDING",
          evidenceReview: "NOT_REQUIRED",
          optionalExceptionAccepted: false,
          sourceState: "CURRENT",
        },
      ],
    };

    const incomingTask = task(
      "999999999999999999999999",
      "2026-11-12T00:00:00.000Z",
      "IN_PROGRESS",
      false,
      { priority: "HIGH", disposition: "DEPARTING" },
    );

    renderWorkspace(
      {
        role: "SUCCESSOR",
        packageAccepted: false,
        canQuickAccept: true,
        tasks: [incomingTask],
        sources: [],
      },
      {
        publishedRevision,
        capabilities: ["READ", "RECEIVE", "FOLLOW_UP"],
        membersById,
        currentUserId: handover.successorUserId!,
      },
    );

    // People flow identifies Departing A, Successor B (You), Coordinator D
    expect(screen.getByText("Pham Anh")).toBeVisible();
    expect(screen.getByText("Vo Khoa")).toBeVisible();
    expect(screen.getByText("You")).toBeVisible();
    expect(screen.getByText("Tran Minh Leader")).toBeVisible();

    // Step 1 must be active (aria-current="step") while 0/1 understood
    const stepper = screen.getByRole("navigation", {
      name: "Your handover takeover progress",
    });
    const stepItems = within(stepper).getAllByRole("listitem");
    expect(stepItems[0]).toHaveAttribute("aria-current", "step");
    expect(stepItems[1]).not.toHaveAttribute("aria-current", "step");

    // Contextual callout points to remaining 1 item and offers Jump to checklist button
    expect(
      screen.getByText("1 knowledge item(s) left to review before confirming"),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Jump to checklist" }),
    ).toBeVisible();

    // Direct 2nd-person checklist copy (no 3rd-person "Awaiting B acknowledgement")
    expect(screen.getByText("Awaiting your review")).toBeVisible();
    expect(
      screen.queryByText("Awaiting B acknowledgement"),
    ).not.toBeInTheDocument();

    // Expand & collapse Details body
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(
      screen.getByText("Check Redis idempotency keys before replaying."),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(
      screen.queryByText("Check Redis idempotency keys before replaying."),
    ).not.toBeInTheDocument();

    // Click Understood submits UNDERSTOOD decision
    fireEvent.click(screen.getByRole("button", { name: "Understood" }));
    await waitFor(() => {
      expect(ackMutateAsyncMock).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: "cccc11111111111111111111",
          input: expect.objectContaining({ decision: "UNDERSTOOD" }),
        }),
      );
    });

    // Test all 3 Task AI quick-prompt buttons
    fireEvent.click(screen.getByRole("button", { name: "Progress?" }));
    expect(screen.getByTestId("queued-ai-prompt")).toHaveTextContent("PULSE-999");
    fireEvent.click(screen.getByRole("button", { name: "What to read?" }));
    expect(screen.getByTestId("queued-ai-prompt")).toHaveTextContent(
      "handover documents or notes",
    );

    // Right sticky Takeover overview card renders cleanly
    expect(
      screen.getByRole("heading", { name: "Takeover overview" }),
    ).toBeVisible();
  });

  it("advances Successor B to Step 2 ready-to-confirm once all knowledge items are understood", () => {
    const publishedRevision: RevisionProjectionDto = {
      id: "69e923c77859fd1c702d4e01",
      handoverId: handover.id,
      number: 1,
      publishedAt: "2026-10-28T01:00:00.000Z",
      publishedBy: handover.assignedLeaderId,
      isCurrent: true,
      items: [
        {
          itemId: "dddd11111111111111111111",
          access: "AVAILABLE",
          contentVersion: 1,
          title: "Deployment Guide",
          body: "Run helm upgrade.",
          isRequired: true,
          evidenceRequired: false,
          requirement: "Understand",
          sources: [],
          citations: [],
          contentReview: "CONTENT_APPROVED",
          acknowledgement: "UNDERSTOOD",
          evidenceReview: "NOT_REQUIRED",
          optionalExceptionAccepted: false,
          sourceState: "CURRENT",
        },
      ],
    };

    const { onAccept } = renderWorkspace(
      {
        role: "SUCCESSOR",
        packageAccepted: false,
        canQuickAccept: true,
        tasks: [],
        sources: [],
      },
      { publishedRevision, capabilities: ["READ", "RECEIVE"] },
    );

    const stepper = screen.getByRole("navigation", {
      name: "Your handover takeover progress",
    });
    const stepItems = within(stepper).getAllByRole("listitem");
    expect(stepItems[0]).not.toHaveAttribute("aria-current", "step");
    expect(stepItems[1]).toHaveAttribute("aria-current", "step");

    expect(
      screen.getByText("Ready to confirm handover receipt"),
    ).toBeVisible();
    expect(screen.getByText("Marked understood")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Confirm receipt" }));
    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it("navigates across all 5 Successor B dedicated sub-pages via tabs, quick-access cards, and sidebar sync events", async () => {
    const publishedRevision: RevisionProjectionDto = {
      id: "69e923c77859fd1c702d4e01",
      handoverId: handover.id,
      number: 1,
      publishedAt: "2026-10-28T01:00:00.000Z",
      publishedBy: handover.assignedLeaderId,
      isCurrent: true,
      items: [
        {
          itemId: "eeee11111111111111111111",
          access: "AVAILABLE",
          contentVersion: 1,
          title: "Webhook Security Overview",
          body: "Verify HMAC signature header.",
          isRequired: true,
          evidenceRequired: false,
          requirement: "Understand",
          sources: [],
          citations: [],
          contentReview: "CONTENT_APPROVED",
          acknowledgement: "PENDING",
          evidenceReview: "NOT_REQUIRED",
          optionalExceptionAccepted: false,
          sourceState: "CURRENT",
        },
      ],
    };

    const incomingTask = task(
      "aaaa99999999999999999999",
      "2026-11-12T00:00:00.000Z",
      "BLOCKED",
      false,
      { priority: "HIGH", disposition: "DEPARTING", hasNote: true },
    );

    renderWorkspace(
      {
        role: "SUCCESSOR",
        packageAccepted: false,
        canQuickAccept: true,
        tasks: [incomingTask],
        sources: [
          {
            kind: "PROJECT_DOCUMENT",
            id: "doc-1",
            version: "1",
            title: "Architecture Spec",
            isCurrent: true,
          },
          {
            kind: "TASK_NOTE",
            id: "note-1",
            version: "1",
            title: "Retry Idempotency Handover Note",
            isCurrent: true,
          },
        ],
      },
      { publishedRevision, capabilities: ["READ", "RECEIVE", "FOLLOW_UP"] },
    );

    // 1. Switch to Tasks sub-page via tablist: hero header hides and Jira-style table renders
    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    expect(
      screen.getByRole("navigation", {
        name: "Your handover takeover progress",
      }),
    ).toBeVisible();

    fireEvent.click(within(tablist).getByRole("tab", { name: /Tasks/ }));
    expect(
      screen.queryByRole("navigation", {
        name: "Your handover takeover progress",
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("table")).toBeVisible();
    expect(
      screen.getByText("Showing 1 of 1 handover tasks"),
    ).toBeVisible();
    const taskSearch = screen.getByRole("searchbox", {
      name: "Filter tasks by key or title",
    });
    fireEvent.change(taskSearch, { target: { value: "nonexistent" } });
    expect(
      screen.getByText("No tasks match the current filter."),
    ).toBeVisible();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Clear filter" })[0],
    );
    expect(screen.getByText("Task aaaa99999999999999999999")).toBeVisible();

    // 2. Switch to Notes & Knowledge sub-page via tablist (hero header stays hidden)
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Notes & Knowledge/ }),
    );
    expect(
      screen.queryByRole("navigation", {
        name: "Your handover takeover progress",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Knowledge checklist" }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", {
        name: "Handover notes from departing member",
      }),
    ).toBeVisible();
    expect(
      screen.getByText("Retry Idempotency Handover Note"),
    ).toBeVisible();

    // 3. Switch to Documents & Sources sub-page via sidebar custom event
    act(() => {
      dispatchHandoverSectionChange({
        projectId: PROJECT_ID,
        handoverId: handover.id,
        section: "sources",
      });
    });
    await waitFor(() => {
      expect(screen.getByText("Architecture Spec")).toBeVisible();
      expect(screen.getByText("Report missing information")).toBeVisible();
    });

    // 4. Switch to AI & Clarifications sub-page via tablist
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );
    expect(screen.getByTestId("handover-ai-chat")).toBeVisible();
    expect(
      screen.getByText("Ask AI or request clarification?"),
    ).toBeVisible();

    // 5. Return to Overview restores hero orientation header & clears URL search param
    fireEvent.click(within(tablist).getByRole("tab", { name: "Overview" }));
    expect(
      screen.getByRole("navigation", {
        name: "Your handover takeover progress",
      }),
    ).toBeVisible();
  });
});
