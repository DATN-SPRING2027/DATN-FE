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
import { beforeEach, describe, expect, it, vi } from "vitest";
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
    actorRole,
    queuedPrompt,
  }: {
    actorRole?: "DEPARTING" | "SUCCESSOR";
    queuedPrompt?: { id: number; text: string } | null;
  }) => (
    <div data-testid="handover-ai-chat" data-actor-role={actorRole ?? "SUCCESSOR"}>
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

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("HandoverParticipantWorkspace", () => {
  it("keeps Role B Overview ultra-minimal (dossier + 4 entry cards), confirms receipt directly from header, and routes Tasks/Sources/AI cleanly to dedicated sub-pages", () => {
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

    // Overview does NOT duplicate sub-page lists or AI chat
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByTestId("handover-ai-chat")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Current project runbook"),
    ).not.toBeInTheDocument();

    // Confirm receipt works directly from the Overview dossier header
    const acceptButton = screen.getByRole("button", { name: "Confirm receipt" });
    expect(acceptButton).toBeEnabled();
    fireEvent.click(acceptButton);
    expect(onAccept).toHaveBeenCalledTimes(1);

    // Clicking the Tasks stat card opens the focused Jira/Work-style table
    const hub = screen.getByRole("region", {
      name: "Summary of handover items assigned to you",
    });
    fireEvent.click(within(hub).getByRole("button", { name: /01 · Tasks/i }));

    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    const rowHrefOrder = rows.map((row) =>
      within(row).getAllByRole("link")[0]?.getAttribute("href"),
    );
    // Business-priority order: BLOCKED -> HIGH -> MEDIUM overdue -> DONE (using canonical G07 task links + section returnUrl)
    const expectedReturnUrl = encodeURIComponent(
      `/projects/${PROJECT_ID}/handover/${handover.id}?section=tasks`,
    );
    expect(rowHrefOrder).toEqual([
      `/projects/${PROJECT_ID}/work/${blocked.key}?returnUrl=${expectedReturnUrl}`,
      `/projects/${PROJECT_ID}/work/${dueSoon.key}?returnUrl=${expectedReturnUrl}`,
      `/projects/${PROJECT_ID}/work/${overdue.key}?returnUrl=${expectedReturnUrl}`,
      `/projects/${PROJECT_ID}/work/${completed.key}?returnUrl=${expectedReturnUrl}`,
    ]);
    expect(within(table).getByText("Pending transfer")).toBeVisible();

    // Clicking "Ask AI" on the top BLOCKED row jumps directly to AI Chat with queued prompt
    fireEvent.click(within(rows[0]!).getByRole("button", { name: "Ask AI" }));
    expect(screen.getByTestId("handover-ai-chat")).toBeVisible();
    expect(screen.getByTestId("queued-ai-prompt")).toHaveTextContent(
      "PULSE-333",
    );

    // Switching to Sources sub-page shows version, drift badge, and snapshot evidence
    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Documents & Sources/ }),
    );
    expect(screen.getByText("Current project runbook")).toBeVisible();
    expect(screen.getByText("v2")).toBeVisible();
    expect(screen.getByText("Updated")).toBeVisible();
    expect(screen.getByText("Report missing information")).toBeVisible();
  });

  it("surfaces Knowledge Understanding Checklist on Role B Notes sub-page and submits UNDERSTOOD / NEEDS_CLARIFICATION", async () => {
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

    // Jump straight from Overview CTA into Notes & Knowledge sub-page
    fireEvent.click(screen.getByRole("button", { name: "Jump to checklist" }));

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

  it("shows clean empty states on Tasks/Sources sub-pages without Confirm button when canQuickAccept is false", () => {
    const view: HandoverParticipantView = {
      role: "SUCCESSOR",
      packageAccepted: false,
      canQuickAccept: false,
      tasks: [],
      sources: [],
    };

    renderWorkspace(view);

    expect(
      screen.queryByRole("button", { name: "Confirm receipt" }),
    ).not.toBeInTheDocument();

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(within(tablist).getByRole("tab", { name: /Tasks/ }));
    expect(
      screen.getByText("You have no unfinished transferred tasks to start."),
    ).toBeVisible();

    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Documents & Sources/ }),
    );
    expect(screen.getByText("No sources available.")).toBeVisible();
  });

  it("shows Departing A readiness readout on Overview and opens Task Note editor from Tasks sub-page", async () => {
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

    // Overview shows compact readiness ratio + 3 stat cards
    expect(screen.getByText(/Handover readiness/)).toBeVisible();

    // Navigate to Tasks to document sub-page via stat card
    const hub = screen.getByRole("region", {
      name: "Summary of your handover sections",
    });
    fireEvent.click(
      within(hub).getByRole("button", { name: /01 · Tasks to document/i }),
    );

    const table = screen.getByRole("table");
    expect(within(table).getByText("Needs note")).toBeVisible();

    fireEvent.click(
      within(table).getByRole("button", { name: "Add a handover note" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Add a handover note" });
    expect(within(dialog).getByTestId("task-note-editor")).toHaveTextContent(
      ownedTask.id,
    );

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    // AI & Questions sub-page renders both AI Chat (DEPARTING role) and Questions from successor
    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(within(tablist).getByRole("tab", { name: /AI & Questions/ }));
    expect(screen.getByTestId("handover-ai-chat")).toHaveAttribute(
      "data-actor-role",
      "DEPARTING",
    );
    expect(
      screen.getByRole("heading", { name: "Questions from successor" }),
    ).toBeVisible();
  });

  it("enables AI Q&A for departing member on published OPEN handovers and hides it on CANCELLED handovers for both roles", () => {
    const cancelledHandover: HandoverSummaryDto = {
      ...handover,
      status: "CANCELLED",
    };

    const { unmount } = renderWorkspace(
      {
        role: "DEPARTING",
        packageAccepted: false,
        canQuickAccept: false,
        tasks: [],
        sources: [],
      },
      { handoverOverride: cancelledHandover },
    );
    const departingTablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(departingTablist).getByRole("tab", { name: /AI & Questions/ }),
    );
    expect(screen.queryByTestId("handover-ai-chat")).not.toBeInTheDocument();
    unmount();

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

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );
    expect(screen.queryByTestId("handover-ai-chat")).not.toBeInTheDocument();
  });

  it("renders Departing A people metadata, 3-step tech rail, and 1-click missing-note CTA right from Overview", () => {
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

    // People metadata strip & 3-step rail are visible
    expect(screen.getByText("Pham Anh")).toBeVisible();
    expect(screen.getByText("You")).toBeVisible();
    expect(screen.getByText("Vo Khoa")).toBeVisible();
    expect(screen.getByText("Tran Minh Leader")).toBeVisible();
    expect(
      screen.getByRole("navigation", { name: "Your handover progress" }),
    ).toBeVisible();

    // Concise status summary guides A to document missing note with 1-click CTA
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

  it("shows waiting-for-successor status when Departing A is ready and filters sources on Sources sub-page", () => {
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
        title:
          idx === 7
            ? "deploy/k8s/02-workloads.yaml"
            : `Source doc #${idx + 1}`,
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

    // Status summary confirms A is ready
    expect(screen.getByText(/Your part is ready — waiting for/)).toBeVisible();

    // Navigate to Sources & Snapshot sub-page (expanded library shows all 9 sources)
    const hub = screen.getByRole("region", {
      name: "Summary of your handover sections",
    });
    fireEvent.click(
      within(hub).getByRole("button", { name: /02 · Documents & Sources/i }),
    );

    expect(screen.getByText("Source doc #1")).toBeVisible();
    expect(screen.getByText("deploy/k8s/02-workloads.yaml")).toBeVisible();

    // Quick search filters sources immediately
    const searchInput = screen.getByRole("searchbox", {
      name: "Filter handover sources",
    });
    fireEvent.change(searchInput, { target: { value: "workloads" } });
    expect(screen.getByText("deploy/k8s/02-workloads.yaml")).toBeVisible();
    expect(screen.queryByText("Source doc #1")).not.toBeInTheDocument();
  });

  it("keeps Step 1 active for Successor B until checklist items are understood and expands Details / submits Understood on Notes sub-page", async () => {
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

    // People metadata identifies Departing A, Successor B (You), Coordinator D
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

    // Status line points to remaining 1 item and Jump button navigates to Notes sub-page
    expect(
      screen.getByText("1 knowledge item(s) left to review before confirming"),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Jump to checklist" }));

    // Direct 2nd-person checklist copy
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

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    expect(
      screen.getByRole("navigation", {
        name: "Your handover takeover progress",
      }),
    ).toBeVisible();

    // 1. Switch to Tasks sub-page: hero dossier hides and Jira-style table renders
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

    // 2. Switch to Notes & Knowledge sub-page
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Notes & Knowledge/ }),
    );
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

    // 4. Switch to AI & Clarifications sub-page
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );
    expect(screen.getByTestId("handover-ai-chat")).toBeVisible();
    expect(
      screen.getByText("Ask AI or request clarification?"),
    ).toBeVisible();

    // 5. Return to Overview restores minimal 2-block Overview
    fireEvent.click(within(tablist).getByRole("tab", { name: "Overview" }));
    expect(
      screen.getByRole("navigation", {
        name: "Your handover takeover progress",
      }),
    ).toBeVisible();
  });
});
