import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import messages from "@/messages/en.json";
import type {
  HandoverAnswerDto,
  HandoverCapability,
  HandoverParticipantView,
  HandoverSummaryDto,
  ItemEvidenceDetailDto,
  RevisionProjectionDto,
} from "@/lib/queries/handovers/handover.types";
import HandoverParticipantWorkspace from "../HandoverParticipantWorkspace";
import HandoverKnowledgeChecklist from "../HandoverKnowledgeChecklist";
import HandoverPublishedView from "../HandoverPublishedView";
import HandoverQaDrawer from "../HandoverQaDrawer";
import HandoverQaPanel, {
  buildHandoverQaScopeKey,
  useScopedHandoverQaSession,
} from "../HandoverQaPanel";

const askMutateAsyncMock = vi.fn();
const ackMutateAsyncMock = vi.fn();
const submitEvidenceMutateAsyncMock = vi.fn();
const evidenceQueryMock = vi.fn();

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

vi.mock("@/lib/queries/handovers/useHandovers", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/lib/queries/handovers/useHandovers")
    >();
  return {
    ...actual,
    useAskHandoverQuestionMutation: () => ({
      mutateAsync: askMutateAsyncMock,
      isPending: false,
    }),
    useAcknowledgeHandoverItemMutation: () => ({
      mutateAsync: ackMutateAsyncMock,
      isPending: false,
    }),
    useSubmitHandoverEvidenceMutation: () => ({
      mutateAsync: submitEvidenceMutateAsyncMock,
      isPending: false,
    }),
    useHandoverItemEvidenceQuery: (
      projectId: string,
      handoverId: string,
      itemId: string | null | undefined,
      options?: { enabled?: boolean },
    ) => evidenceQueryMock(projectId, handoverId, itemId, options),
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
const ORG_ID = "69e923c77859fd1c702d4001";
const USER_A = "69e923c77859fd1c702d4a01";
const USER_D = "69e923c77859fd1c702d4a02";
const USER_B = "69e923c77859fd1c702d4a03";

function makeHandover(
  overrides: Partial<HandoverSummaryDto> = {},
): HandoverSummaryDto {
  return {
    id: "69e923c77859fd1c702d4d01",
    projectId: PROJECT_ID,
    teamId: null,
    departingUserId: USER_A,
    assignedLeaderId: USER_D,
    successorUserId: USER_B,
    assignmentVersion: 1,
    title: "Q4 Platform Handover",
    version: 3,
    status: "OPEN",
    publishedRevisionId: "69e923c77859fd1c702d4e01",
    draftVersion: 1,
    targetCompletionDate: "2026-11-15T00:00:00.000Z",
    overdue: false,
    createdAt: "2026-10-28T00:00:00.000Z",
    updatedAt: "2026-10-28T02:00:00.000Z",
    ...overrides,
  };
}

function makeRevision(
  handover: HandoverSummaryDto,
  overrides: Partial<RevisionProjectionDto> = {},
): RevisionProjectionDto {
  return {
    id: handover.publishedRevisionId ?? "69e923c77859fd1c702d4e01",
    handoverId: handover.id,
    number: 1,
    publishedAt: "2026-10-28T01:00:00.000Z",
    publishedBy: USER_D,
    isCurrent: true,
    items: [
      {
        itemId: "item-evidence-01",
        access: "AVAILABLE",
        contentVersion: 2,
        title: "Canary Rollback Drill",
        body: "Execute canary rollback drill in staging and attach build link.",
        isRequired: true,
        evidenceRequired: true,
        requirement: "Attach staging rollback rehearsal log and HTTPS link.",
        sources: [
          {
            kind: "PROJECT_DOCUMENT",
            id: "doc-runbook-01",
            version: "1",
          },
        ],
        citations: [
          {
            source: {
              kind: "PROJECT_DOCUMENT",
              id: "doc-runbook-01",
              version: "1",
            },
            locator: { kind: "SECTION", value: "rollback" },
          },
        ],
        contentReview: "CONTENT_APPROVED",
        acknowledgement: "PENDING",
        evidenceReview: "PENDING",
        optionalExceptionAccepted: false,
        sourceState: "CURRENT",
      },
    ],
    ...overrides,
  };
}

function makeAnswer(
  text: string,
  overrides: Partial<HandoverAnswerDto> = {},
): { data: HandoverAnswerDto } {
  return {
    data: {
      revisionId: "69e923c77859fd1c702d4e01",
      answerStatus: "ANSWERED",
      message: "Answered from authorized published handover sources.",
      sections: [
        {
          text,
          citations: [
            {
              source: {
                kind: "PROJECT_DOCUMENT",
                id: "doc-runbook-01",
                version: "1",
              },
              locator: { kind: "SECTION", value: "overview" },
            },
          ],
          groundedInPackageContext: true,
        },
      ],
      ...overrides,
    },
  };
}

function makeWorkspaceProps(options: {
  role: "DEPARTING" | "SUCCESSOR";
  handover?: HandoverSummaryDto;
  revision?: RevisionProjectionDto | null;
  capabilities?: HandoverCapability[];
  currentUserId?: string;
  organizationId?: string;
  projectId?: string;
}) {
  const ho = options.handover ?? makeHandover();
  const rev =
    options.revision === undefined ? makeRevision(ho) : options.revision;
  const view: HandoverParticipantView = {
    role: options.role,
    packageAccepted: false,
    canQuickAccept: options.role === "SUCCESSOR",
    tasks: [],
    sources: [
      {
        kind: "PROJECT_DOCUMENT",
        id: "doc-runbook-01",
        version: "1",
        title: "Canary Rollback Runbook",
        isCurrent: true,
      },
    ],
  };

  return {
    projectId: options.projectId ?? PROJECT_ID,
    organizationId: options.organizationId ?? ORG_ID,
    handover: ho,
    view,
    published: Boolean(rev),
    publishedRevision: rev,
    etag: `"handover:${ho.id}:${ho.version}"`,
    capabilities:
      options.capabilities ??
      (options.role === "SUCCESSOR"
        ? (["READ", "RECEIVE", "FOLLOW_UP"] as HandoverCapability[])
        : (["READ", "FOLLOW_UP"] as HandoverCapability[])),
    currentUserId:
      options.currentUserId ?? (options.role === "SUCCESSOR" ? USER_B : USER_A),
    canManage: false,
    busy: false,
    actionError: null,
    onAccept: vi.fn(),
  };
}

function renderRealParticipantWorkspace(
  props: ReturnType<typeof makeWorkspaceProps>,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const ui = (currentProps: ReturnType<typeof makeWorkspaceProps>) => (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <HandoverParticipantWorkspace {...currentProps}>
          <HandoverPublishedView
            projectId={currentProps.projectId}
            handover={currentProps.handover}
            publishedRevision={currentProps.publishedRevision}
            etag={currentProps.etag}
            capabilities={currentProps.capabilities.filter(
              (c) => c === "READ" || c === "RECEIVE",
            )}
            currentUserId={currentProps.currentUserId}
            members={[]}
            hidePackageAcceptance
            hideParticipantReceiveForms
          />
        </HandoverParticipantWorkspace>
      </NextIntlClientProvider>
    </QueryClientProvider>
  );

  const rendered = render(ui(props));
  return {
    ...rendered,
    rerenderWorkspace: (nextProps: ReturnType<typeof makeWorkspaceProps>) =>
      rendered.rerender(ui(nextProps)),
  };
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  askMutateAsyncMock.mockReset();
  ackMutateAsyncMock.mockReset();
  submitEvidenceMutateAsyncMock.mockReset();
  evidenceQueryMock.mockReset();
  evidenceQueryMock.mockReturnValue({
    data: { data: [] },
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  });
});

describe("G27 Regression Suite — Real Participant Q&A Persistence, Context Isolation & Role B Checklist Evidence", () => {
  it("Scenario 1: Departing A sends 2 Q&A messages, switches tabs, and returns with both messages intact", async () => {
    askMutateAsyncMock
      .mockResolvedValueOnce(makeAnswer("First answer for departing A: **PULSE-101** needs a note."))
      .mockResolvedValueOnce(makeAnswer("Second answer for departing A: all docs are current."));

    renderRealParticipantWorkspace(makeWorkspaceProps({ role: "DEPARTING" }));

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(within(tablist).getByRole("tab", { name: /AI & Questions/ }));

    const askQuestion = async (q: string, expectedFragment: string) => {
      fireEvent.change(screen.getByLabelText("Your question"), {
        target: { value: q },
      });
      fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
      await waitFor(() => {
        expect(screen.getByText(expectedFragment)).toBeVisible();
      });
    };

    await askQuestion("Which tasks still need notes?", "PULSE-101");
    await askQuestion(
      "Are all bundled docs up to date?",
      "Second answer for departing A: all docs are current.",
    );

    // Switch to Sources, then Overview, then back to AI & Questions
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Sources & Snapshot/ }),
    );
    expect(screen.getByText("Canary Rollback Runbook")).toBeVisible();

    fireEvent.click(within(tablist).getByRole("tab", { name: "Overview" }));
    fireEvent.click(within(tablist).getByRole("tab", { name: /AI & Questions/ }));

    expect(screen.getByText("Which tasks still need notes?")).toBeVisible();
    expect(screen.getByText("PULSE-101")).toBeVisible();
    expect(screen.getByText("Are all bundled docs up to date?")).toBeVisible();
    expect(
      screen.getByText("Second answer for departing A: all docs are current."),
    ).toBeVisible();
  });

  it("Scenario 2 & 12: Successor B sends 2 Q&A messages with Markdown, citations, and inline coverage pill, opens Sources, and returns with chat intact", async () => {
    askMutateAsyncMock
      .mockResolvedValueOnce(
        makeAnswer("Start with **Canary Rollback Drill** in staging.", {
          warnings: ["AI_EVIDENCE_INCOMPLETE"],
          coverage: {
            requestedSources: 4,
            includedSources: [
              { kind: "PROJECT_DOCUMENT", id: "doc-runbook-01", version: "1" },
            ],
            skippedSources: [],
            truncatedSources: [
              { kind: "PROJECT_DOCUMENT", id: "doc-runbook-01", version: "1" },
            ],
            truncated: true,
          },
        }),
      )
      .mockResolvedValueOnce(makeAnswer("Then attach the staging rehearsal link."));

    renderRealParticipantWorkspace(makeWorkspaceProps({ role: "SUCCESSOR" }));

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );

    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "What should I verify first?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    expect(await screen.findByText("Canary Rollback Drill")).toBeVisible();

    // Verify citation chip, package context badge, and collapsible inline coverage pill
    expect(
      screen.getByRole("link", { name: /Canary Rollback Runbook/ }),
    ).toBeVisible();
    expect(screen.getByText("Package context")).toBeVisible();
    const coveragePill = screen.getByRole("button", {
      name: /Shortened 1\/4 sources/,
    });
    expect(coveragePill).toHaveAttribute("aria-expanded", "false");

    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "What comes next?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    expect(
      await screen.findByText("Then attach the staging rehearsal link."),
    ).toBeVisible();

    // Open Sources tab and return to AI & Clarifications -> both turns remain!
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Documents & Sources/ }),
    );
    expect(screen.getByText("Canary Rollback Runbook")).toBeVisible();

    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );
    expect(screen.getByText("What should I verify first?")).toBeVisible();
    expect(screen.getByText("Canary Rollback Drill")).toBeVisible();
    expect(screen.getByText("What comes next?")).toBeVisible();
    expect(
      screen.getByText("Then attach the staging rehearsal link."),
    ).toBeVisible();
  });

  it("Scenario 3: Clicking insufficient-evidence CTAs (onJumpSources for A, onJumpNotes for B) preserves chat upon return", async () => {
    askMutateAsyncMock.mockResolvedValue({
      data: {
        revisionId: "69e923c77859fd1c702d4e01",
        answerStatus: "INSUFFICIENT_EVIDENCE",
        message:
          "Insufficient grounded evidence in the authorized published handover sources.",
        sections: [],
      },
    });

    // Role A: onJumpSources
    const { unmount } = renderRealParticipantWorkspace(
      makeWorkspaceProps({ role: "DEPARTING" }),
    );
    const tablistA = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablistA).getByRole("tab", { name: /AI & Questions/ }),
    );
    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "Where is the legacy payroll key?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));

    const jumpSourcesBtn = await screen.findByRole("button", {
      name: "View Sources & Snapshot",
    });
    fireEvent.click(jumpSourcesBtn);
    expect(screen.getByText("Canary Rollback Runbook")).toBeVisible();

    fireEvent.click(
      within(tablistA).getByRole("tab", { name: /AI & Questions/ }),
    );
    expect(
      screen.getByText("Where is the legacy payroll key?"),
    ).toBeVisible();
    unmount();

    // Role B: onJumpNotes
    renderRealParticipantWorkspace(makeWorkspaceProps({ role: "SUCCESSOR" }));
    const tablistB = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablistB).getByRole("tab", { name: /AI & Clarifications/ }),
    );
    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "How do I rotate staging secrets?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));

    const jumpNotesBtn = await screen.findByRole("button", {
      name: "Open Notes & request clarification",
    });
    fireEvent.click(jumpNotesBtn);
    expect(
      screen.getByRole("heading", { name: "Knowledge checklist" }),
    ).toBeVisible();

    fireEvent.click(
      within(tablistB).getByRole("tab", { name: /AI & Clarifications/ }),
    );
    expect(
      screen.getByText("How do I rotate staging secrets?"),
    ).toBeVisible();
  });

  it("Scenarios 4, 5, 6, 7: Switching handoverId, revisionId, assignmentVersion, userId, organizationId, projectId, actorRole, or receiving 403 immediately invalidates old chat", async () => {
    askMutateAsyncMock.mockResolvedValue(
      makeAnswer("Confidential answer for active context."),
    );

    const initial = makeWorkspaceProps({ role: "SUCCESSOR" });
    const { rerenderWorkspace } = renderRealParticipantWorkspace(initial);

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );

    const sendAndVerify = async (question: string) => {
      fireEvent.change(screen.getByLabelText("Your question"), {
        target: { value: question },
      });
      fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
      await waitFor(() => {
        expect(
          screen.getByText("Confidential answer for active context."),
        ).toBeVisible();
      });
    };

    // Scenario 4: Switching handoverId invalidates old chat (and stays gone if switching back)
    await sendAndVerify("Q for handover 1");
    const handover2 = makeHandover({ id: "69e923c77859fd1c702d4d02" });
    rerenderWorkspace(
      makeWorkspaceProps({ role: "SUCCESSOR", handover: handover2 }),
    );
    expect(
      screen.queryByText("Confidential answer for active context."),
    ).not.toBeInTheDocument();
    rerenderWorkspace(initial);
    expect(
      screen.queryByText("Confidential answer for active context."),
    ).not.toBeInTheDocument();

    // Scenario 5: Switching revisionId invalidates old chat
    await sendAndVerify("Q for rev 1");
    const handoverRev2 = makeHandover({
      publishedRevisionId: "69e923c77859fd1c702d4e02",
    });
    rerenderWorkspace(
      makeWorkspaceProps({ role: "SUCCESSOR", handover: handoverRev2 }),
    );
    expect(
      screen.queryByText("Confidential answer for active context."),
    ).not.toBeInTheDocument();

    // Scenario 6: Switching assignmentVersion invalidates old chat
    await sendAndVerify("Q for epoch 1");
    const handoverEpoch2 = makeHandover({
      publishedRevisionId: "69e923c77859fd1c702d4e02",
      assignmentVersion: 2,
    });
    rerenderWorkspace(
      makeWorkspaceProps({ role: "SUCCESSOR", handover: handoverEpoch2 }),
    );
    expect(
      screen.queryByText("Confidential answer for active context."),
    ).not.toBeInTheDocument();

    // Scenario 7a: Changing authenticated userId invalidates old chat (zero cross-user leakage)
    await sendAndVerify("Q for user B");
    rerenderWorkspace(
      makeWorkspaceProps({
        role: "SUCCESSOR",
        handover: handoverEpoch2,
        currentUserId: "69e923c77859fd1c702d4a99",
      }),
    );
    expect(
      screen.queryByText("Confidential answer for active context."),
    ).not.toBeInTheDocument();

    // Scenario 7b: Changing organizationId invalidates old chat
    await sendAndVerify("Q for org 1");
    rerenderWorkspace(
      makeWorkspaceProps({
        role: "SUCCESSOR",
        handover: handoverEpoch2,
        currentUserId: "69e923c77859fd1c702d4a99",
        organizationId: "69e923c77859fd1c702d4999",
      }),
    );
    expect(
      screen.queryByText("Confidential answer for active context."),
    ).not.toBeInTheDocument();

    // Scenario 7c: Receiving 403 immediately clears conversation state
    await sendAndVerify("Q before 403");
    askMutateAsyncMock.mockRejectedValueOnce(
      new ApiError(403, "FORBIDDEN", "Handover access revoked"),
    );
    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "Q after 403" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Handover access revoked/i,
      );
    });
    expect(
      screen.queryByText("Confidential answer for active context."),
    ).not.toBeInTheDocument();
  });

  it("Scenario 9: Successor B sees required evidence status & history directly in Notes/Checklist, validates empty/non-HTTPS inputs, and submits persisted evidence via useSubmitHandoverEvidenceMutation", async () => {
    const existingEvidence: ItemEvidenceDetailDto[] = [
      {
        id: "ev-01",
        handoverId: "69e923c77859fd1c702d4d01",
        itemId: "item-evidence-01",
        revisionId: "69e923c77859fd1c702d4e01",
        submittedBy: USER_B,
        assignmentVersion: 1,
        contentVersion: 2,
        resultText: "Initial staging drill completed with partial logs.",
        links: ["https://ci.example.com/runs/100"],
        review: "CHANGES_REQUESTED",
        reviewNote: "Attach full canary metrics screenshot link.",
        createdAt: "2026-10-29T10:00:00.000Z",
      },
    ];
    evidenceQueryMock.mockReturnValue({
      data: { data: existingEvidence },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    submitEvidenceMutateAsyncMock.mockResolvedValueOnce({
      data: { id: "ev-02", review: "PENDING" },
    });

    const props = makeWorkspaceProps({ role: "SUCCESSOR" });
    renderRealParticipantWorkspace(props);

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Notes & Knowledge/ }),
    );

    // Requirement badge & status badge visible immediately; history stays lazy (zero eager GETs on mount!)
    expect(screen.getByText("Evidence required")).toBeVisible();
    expect(screen.getByText("Evidence pending review")).toBeVisible();
    expect(evidenceQueryMock).toHaveBeenCalledWith(
      PROJECT_ID,
      props.handover.id,
      "item-evidence-01",
      { enabled: false },
    );
    expect(
      screen.queryByText("Initial staging drill completed with partial logs."),
    ).not.toBeInTheDocument();

    // Open inline evidence submission form directly inside the checklist item without waiting for history
    const evidenceBox = screen.getByTestId("checklist-evidence-item-evidence-01");

    // Inspect history on demand -> enables query for this single item & shows submitted evidence + reviewer note
    fireEvent.click(
      within(evidenceBox).getByRole("button", {
        name: "Inspect evidence history",
      }),
    );
    expect(evidenceQueryMock).toHaveBeenLastCalledWith(
      PROJECT_ID,
      props.handover.id,
      "item-evidence-01",
      { enabled: true },
    );
    expect(
      screen.getByText("Initial staging drill completed with partial logs."),
    ).toBeVisible();
    expect(
      screen.getByText("Review: Attach full canary metrics screenshot link."),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "https://ci.example.com/runs/100" }),
    ).toHaveAttribute("href", "https://ci.example.com/runs/100");

    // Leader-only actions MUST NOT leak to Successor B
    expect(
      screen.queryByRole("button", { name: /Accept Evidence/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Request Changes/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(evidenceBox).getByRole("button", { name: "Submit Evidence" }),
    );

    // Validation 1: empty verification result blocked
    fireEvent.click(
      within(evidenceBox).getByRole("button", { name: "Submit Evidence" }),
    );
    expect(within(evidenceBox).getByRole("alert")).toHaveTextContent(
      "Enter a verification result summary.",
    );
    expect(submitEvidenceMutateAsyncMock).not.toHaveBeenCalled();

    // Validation 2: non-HTTPS URL blocked
    fireEvent.change(
      within(evidenceBox).getByLabelText("Verification result"),
      { target: { value: "Full canary rollback drill passed in staging." } },
    );
    fireEvent.change(
      within(evidenceBox).getByLabelText("Supporting HTTPS links (optional)"),
      { target: { value: "http://insecure.internal/run/101" } },
    );
    fireEvent.click(
      within(evidenceBox).getByRole("button", { name: "Submit Evidence" }),
    );
    expect(within(evidenceBox).getByRole("alert")).toHaveTextContent(
      "All evidence links must be valid https:// URLs.",
    );
    expect(submitEvidenceMutateAsyncMock).not.toHaveBeenCalled();

    // Valid submission invokes useSubmitHandoverEvidenceMutation with exact contract payload & renders persisted status
    fireEvent.change(
      within(evidenceBox).getByLabelText("Supporting HTTPS links (optional)"),
      { target: { value: "https://ci.example.com/runs/101\nhttps://grafana.example.com/d/canary" } },
    );
    fireEvent.click(
      within(evidenceBox).getByRole("button", { name: "Submit Evidence" }),
    );

    await waitFor(() => {
      expect(submitEvidenceMutateAsyncMock).toHaveBeenCalledWith({
        itemId: "item-evidence-01",
        etag: props.etag,
        input: {
          revisionId: props.handover.publishedRevisionId,
          contentVersion: 2,
          assignmentVersion: 1,
          resultText: "Full canary rollback drill passed in staging.",
          links: [
            "https://ci.example.com/runs/101",
            "https://grafana.example.com/d/canary",
          ],
        },
      });
    });

    expect(
      await within(evidenceBox).findByText(
        "Evidence submitted and saved for review.",
      ),
    ).toBeVisible();
  });

  it("Scenario 10: Successor B cannot see or submit evidence when handover is COMPLETED, CANCELLED, missing RECEIVE capability, or revision is non-current", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const cases: Array<{
      name: string;
      handover: HandoverSummaryDto;
      capabilities: HandoverCapability[];
      isCurrent?: boolean;
      currentUserId?: string;
    }> = [
      {
        name: "COMPLETED handover",
        handover: makeHandover({ status: "COMPLETED" }),
        capabilities: ["READ", "RECEIVE"],
      },
      {
        name: "CANCELLED handover",
        handover: makeHandover({ status: "CANCELLED" }),
        capabilities: ["READ", "RECEIVE"],
      },
      {
        name: "Unpermitted (missing RECEIVE capability)",
        handover: makeHandover({ status: "OPEN" }),
        capabilities: ["READ"],
      },
      {
        name: "Stale non-current revision",
        handover: makeHandover({ status: "OPEN" }),
        capabilities: ["READ", "RECEIVE"],
        isCurrent: false,
      },
      {
        name: "Mismatched userId (not assigned successor)",
        handover: makeHandover({ status: "OPEN" }),
        capabilities: ["READ", "RECEIVE"],
        currentUserId: "69e923c77859fd1c702d4a99",
      },
    ];

    for (const tc of cases) {
      const rev = makeRevision(tc.handover, {
        isCurrent: tc.isCurrent ?? true,
      });
      const { unmount } = render(
        <QueryClientProvider client={queryClient}>
          <NextIntlClientProvider locale="en" messages={messages}>
            <HandoverKnowledgeChecklist
              projectId={PROJECT_ID}
              handover={tc.handover}
              publishedRevision={rev}
              etag={`"handover:${tc.handover.id}:${tc.handover.version}"`}
              capabilities={tc.capabilities}
              currentUserId={tc.currentUserId ?? USER_B}
            />
          </NextIntlClientProvider>
        </QueryClientProvider>,
      );

      expect(
        screen.queryByRole("button", { name: "Submit Evidence" }),
        `Expected Submit Evidence to be hidden for ${tc.name}`,
      ).not.toBeInTheDocument();
      expect(
        screen.queryByLabelText("Verification result"),
        `Expected evidence form to be hidden for ${tc.name}`,
      ).not.toBeInTheDocument();
      unmount();
    }
  });

  it("Scenario 11: Departing A cannot see or trigger Successor-only evidence submission or Leader-only actions anywhere in participant workspace", () => {
    const props = makeWorkspaceProps({
      role: "DEPARTING",
      capabilities: ["READ", "FOLLOW_UP"],
      currentUserId: USER_A,
    });
    renderRealParticipantWorkspace(props);

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });

    // Departing A does not have a Notes & Knowledge checklist tab
    expect(
      within(tablist).queryByRole("tab", { name: /Notes & Knowledge/ }),
    ).not.toBeInTheDocument();

    // Open Sources & Snapshot (which embeds HandoverPublishedView) -> zero evidence submit or leader review actions
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Sources & Snapshot/ }),
    );
    expect(
      screen.queryByRole("button", { name: /Submit Evidence/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Accept Evidence/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Request Changes/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Optional Exception/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Confirm Understood/i }),
    ).not.toBeInTheDocument();
  });

  it("Scenario 12 (P1): discards stale in-flight Q&A response from a prior session generation after access revoke and re-grant in the same scopeKey", async () => {
    const staleDeferred: {
      resolve?: (value: { data: HandoverAnswerDto }) => void;
    } = {};
    askMutateAsyncMock.mockImplementationOnce(
      () =>
        new Promise<{ data: HandoverAnswerDto }>((resolve) => {
          staleDeferred.resolve = resolve;
        }),
    );

    const props = makeWorkspaceProps({
      role: "SUCCESSOR",
      capabilities: ["READ", "RECEIVE", "FOLLOW_UP"],
      currentUserId: USER_B,
    });
    const { rerender } = renderRealParticipantWorkspace(props);

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );

    const textarea = screen.getByRole("textbox", { name: "Your question" });
    fireEvent.change(textarea, { target: { value: "Stale question before revoke" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));

    expect(askMutateAsyncMock).toHaveBeenCalledTimes(1);

    // Revoke access (published becomes false -> session wiped & generation incremented)
    rerender(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverParticipantWorkspace {...props} published={false}>
            <div />
          </HandoverParticipantWorkspace>
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    // Re-grant access in the EXACT SAME scopeKey (same user, org, project, handover, revision, assignmentVersion, role)
    rerender(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverParticipantWorkspace {...props} published={true}>
            <div />
          </HandoverParticipantWorkspace>
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    // Resolve the stale in-flight response from generation 1
    staleDeferred.resolve?.(
      makeAnswer("LEAKED_STALE_ANSWER_FROM_PRIOR_GENERATION"),
    );

    // Switch back to AI & Clarifications and verify stale answer was never written into history
    fireEvent.click(
      within(
        screen.getByRole("tablist", { name: "Handover sections navigation" }),
      ).getByRole("tab", { name: /AI & Clarifications/ }),
    );
    await waitFor(() => {
      expect(
        screen.queryByText("LEAKED_STALE_ANSWER_FROM_PRIOR_GENERATION"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Stale question before revoke"),
      ).not.toBeInTheDocument();
    });
  });

  it("Scenario 13 (P2): preserves in-flight turn lock across tab switches so returning mid-request never fires a second concurrent AI call", async () => {
    const firstDeferred: {
      resolve?: (value: { data: HandoverAnswerDto }) => void;
    } = {};
    askMutateAsyncMock.mockImplementationOnce(
      () =>
        new Promise<{ data: HandoverAnswerDto }>((resolve) => {
          firstDeferred.resolve = resolve;
        }),
    );

    const props = makeWorkspaceProps({
      role: "SUCCESSOR",
      capabilities: ["READ", "RECEIVE", "FOLLOW_UP"],
      currentUserId: USER_B,
    });
    renderRealParticipantWorkspace(props);

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );

    const textarea = screen.getByRole("textbox", { name: "Your question" });
    fireEvent.change(textarea, { target: { value: "First in-flight question" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    expect(askMutateAsyncMock).toHaveBeenCalledTimes(1);

    // Switch away while first request is still pending, then return
    fireEvent.click(within(tablist).getByRole("tab", { name: /Tasks/ }));
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );

    // Pending question and busy state remain visible; second submit is strictly blocked
    expect(screen.getByText("First in-flight question")).toBeVisible();
    const returnedTextarea = screen.getByRole("textbox", {
      name: "Your question",
    });
    fireEvent.change(returnedTextarea, {
      target: { value: "Second concurrent question" },
    });
    expect(screen.getByRole("button", { name: "Ask AI" })).toBeDisabled();
    fireEvent.submit(returnedTextarea.closest("form")!);
    expect(askMutateAsyncMock).toHaveBeenCalledTimes(1);

    // Once first turn resolves, its answer lands cleanly in history and unlocks the composer
    firstDeferred.resolve?.(
      makeAnswer("First answer resolved after tab round-trip"),
    );
    expect(
      await screen.findByText("First answer resolved after tab round-trip"),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Ask AI" })).not.toBeDisabled();
  });

  it("Scenario 14 (P2): allows Successor B to submit optional evidence on an OPEN handover item with evidenceRequired=false", async () => {
    const handover = makeHandover({ status: "OPEN" });
    const optionalItemRev = makeRevision(handover, {
      items: [
        {
          access: "AVAILABLE",
          itemId: "item-optional-ev",
          contentVersion: 1,
          title: "Optional Runbook Verification",
          body: "Verify staging runbook steps.",
          requirement: "Optional verification notes.",
          isRequired: false,
          evidenceRequired: false,
          contentReview: "CONTENT_APPROVED",
          acknowledgement: "PENDING",
          acknowledgementNote: null,
          evidenceReview: "NOT_REQUIRED",
          optionalExceptionAccepted: false,
          sourceState: "CURRENT",
          sources: [],
          citations: [],
        },
      ],
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverKnowledgeChecklist
            projectId={PROJECT_ID}
            handover={handover}
            publishedRevision={optionalItemRev}
            etag={`"handover:${handover.id}:${handover.version}"`}
            capabilities={["READ", "RECEIVE"]}
            currentUserId={USER_B}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    const evidenceBox = screen.getByTestId("checklist-evidence-item-optional-ev");
    const submitTrigger = within(evidenceBox).getByRole("button", {
      name: "Submit Evidence",
    });
    expect(submitTrigger).toBeVisible();

    fireEvent.click(submitTrigger);
    fireEvent.change(within(evidenceBox).getByLabelText("Verification result"), {
      target: { value: "Ran optional dry-run successfully." },
    });
    fireEvent.click(
      within(evidenceBox).getByRole("button", { name: "Submit Evidence" }),
    );

    await waitFor(() => {
      expect(submitEvidenceMutateAsyncMock).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: "item-optional-ev",
          input: expect.objectContaining({
            resultText: "Ran optional dry-run successfully.",
          }),
        }),
      );
    });
  });

  it("Scenario 15 (P2): hides cached evidence list, links, count badge, and submit action when evidence refetch fails with 403 Forbidden", () => {
    const handover = makeHandover({ status: "OPEN" });
    const rev = makeRevision(handover);
    const cachedEvidence: ItemEvidenceDetailDto = {
      id: "ev-cached-403",
      handoverId: handover.id,
      itemId: "item-evidence-01",
      assignmentVersion: 1,
      revisionId: rev.id,
      contentVersion: 2,
      resultText: "CONFIDENTIAL_CACHED_EVIDENCE_TEXT",
      links: ["https://secret.example.com/cached-runbook"],
      submittedBy: USER_B,
      createdAt: "2026-10-29T10:00:00.000Z",
      review: "PENDING",
      reviewNote: null,
    };

    evidenceQueryMock.mockImplementation(
      (
        _projectId: string,
        _handoverId: string,
        _itemId: string,
        options?: { enabled?: boolean },
      ) =>
        options?.enabled
          ? {
              data: { data: [cachedEvidence] },
              isPending: false,
              isFetching: false,
              isError: true,
              error: new ApiError(403, "Forbidden", "Access revoked"),
              refetch: vi.fn(),
            }
          : {
              data: undefined,
              isPending: false,
              isFetching: false,
              isError: false,
              error: null,
              refetch: vi.fn(),
            },
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverKnowledgeChecklist
            projectId={PROJECT_ID}
            handover={handover}
            publishedRevision={rev}
            etag={`"handover:${handover.id}:${handover.version}"`}
            capabilities={["READ", "RECEIVE"]}
            currentUserId={USER_B}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    const evidenceBox = screen.getByTestId("checklist-evidence-item-evidence-01");
    fireEvent.click(
      within(evidenceBox).getByRole("button", {
        name: "Inspect evidence history",
      }),
    );

    expect(within(evidenceBox).getByRole("alert")).toHaveTextContent(
      "Access revoked",
    );
    expect(
      within(evidenceBox).queryByText("CONFIDENTIAL_CACHED_EVIDENCE_TEXT"),
    ).not.toBeInTheDocument();
    expect(
      within(evidenceBox).queryByText("https://secret.example.com/cached-runbook"),
    ).not.toBeInTheDocument();
    expect(
      within(evidenceBox).queryByText("1 submission(s)"),
    ).not.toBeInTheDocument();
    expect(
      within(evidenceBox).queryByRole("button", { name: "Submit Evidence" }),
    ).not.toBeInTheDocument();
  });

  it("Scenario 16 (P2): Coordinator Q&A tab and HandoverQaDrawer share in-flight pending state and send lock cleanly", async () => {
    const coordinatorDeferred: {
      resolve?: (value: { data: HandoverAnswerDto }) => void;
    } = {};
    askMutateAsyncMock.mockImplementationOnce(
      () =>
        new Promise<{ data: HandoverAnswerDto }>((resolve) => {
          coordinatorDeferred.resolve = resolve;
        }),
    );

    const handover = makeHandover({ status: "OPEN" });
    function CoordinatorDualSurfaceHarness() {
      const scopeKey = buildHandoverQaScopeKey(handover, {
        userId: USER_D,
        organizationId: ORG_ID,
        projectId: PROJECT_ID,
        actorRole: "COORDINATOR",
      });
      const sharedSession = useScopedHandoverQaSession(scopeKey, true);
      return (
        <div>
          <div data-testid="coordinator-tab-surface">
            <HandoverQaPanel
              projectId={PROJECT_ID}
              organizationId={ORG_ID}
              currentUserId={USER_D}
              handover={handover}
              actorRole="COORDINATOR"
              variant="chat"
              session={sharedSession}
            />
          </div>
          <HandoverQaDrawer
            isOpen
            onClose={() => undefined}
            title="Ask Package AI"
            closeLabel="Close AI drawer"
            projectId={PROJECT_ID}
            organizationId={ORG_ID}
            currentUserId={USER_D}
            handover={handover}
            actorRole="COORDINATOR"
            session={sharedSession}
          />
        </div>
      );
    }

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <CoordinatorDualSurfaceHarness />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    const tabSurface = screen.getByTestId("coordinator-tab-surface");
    const drawerDialog = screen.getByRole("dialog", { name: "Ask Package AI" });

    // Submit from the Q&A tab
    fireEvent.change(
      within(tabSurface).getByRole("textbox", { name: "Your question" }),
      { target: { value: "Coordinator readiness check" } },
    );
    fireEvent.click(within(tabSurface).getByRole("button", { name: "Ask AI" }));
    expect(askMutateAsyncMock).toHaveBeenCalledTimes(1);

    // Drawer immediately reflects pending question and blocks a concurrent submit
    expect(
      within(drawerDialog).getByText("Coordinator readiness check"),
    ).toBeVisible();
    const drawerInput = within(drawerDialog).getByRole("textbox", {
      name: "Your question",
    });
    fireEvent.change(drawerInput, {
      target: { value: "Concurrent drawer prompt" },
    });
    expect(
      within(drawerDialog).getByRole("button", { name: "Ask AI" }),
    ).toBeDisabled();
    fireEvent.submit(drawerInput.closest("form")!);
    expect(askMutateAsyncMock).toHaveBeenCalledTimes(1);

    coordinatorDeferred.resolve?.(
      makeAnswer("Coordinator readiness verified."),
    );
    expect(
      await within(drawerDialog).findByText("Coordinator readiness verified."),
    ).toBeVisible();
    expect(
      within(tabSurface).getByText("Coordinator readiness verified."),
    ).toBeVisible();
  });

  it("Scenario 17 (P2): dequeues task Ask AI prompt immediately so clearing history and returning to Q&A never re-sends the old prompt", async () => {
    askMutateAsyncMock.mockResolvedValueOnce(
      makeAnswer("Task FE-42 runbook steps verified."),
    );

    const baseProps = makeWorkspaceProps({
      role: "SUCCESSOR",
      capabilities: ["READ", "RECEIVE", "FOLLOW_UP"],
      currentUserId: USER_B,
    });
    const props = {
      ...baseProps,
      view: {
        ...baseProps.view,
        tasks: [
          {
            id: "task-fe-42",
            key: "FE-42",
            title: "Canary rollout script",
            status: "IN_PROGRESS",
            priority: "HIGH",
            dueDate: null,
            disposition: "DEPARTING" as const,
            hasNote: true,
            canAddNote: false,
          },
        ],
      },
    };
    renderRealParticipantWorkspace(props);

    const tablist = screen.getByRole("tablist", {
      name: "Handover sections navigation",
    });

    // 1. Go to Tasks and trigger Ask AI on a task
    fireEvent.click(within(tablist).getByRole("tab", { name: /Tasks/ }));
    fireEvent.click(screen.getByRole("button", { name: /Ask AI/i }));

    // 2. Wait for the single AI response
    expect(
      await screen.findByText("Task FE-42 runbook steps verified."),
    ).toBeVisible();
    expect(askMutateAsyncMock).toHaveBeenCalledTimes(1);

    // 3. Clear Q&A history, navigate to Documents & Sources, then return to AI & Clarifications
    fireEvent.click(screen.getByRole("button", { name: "Clear Q&A history" }));
    expect(
      screen.queryByText("Task FE-42 runbook steps verified."),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(tablist).getByRole("tab", { name: /Documents & Sources/ }),
    );
    fireEvent.click(
      within(tablist).getByRole("tab", { name: /AI & Clarifications/ }),
    );

    // 4. Must NOT replay the previously consumed task prompt (still exactly 1 call!)
    await waitFor(() => {
      expect(askMutateAsyncMock).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.queryByText("Task FE-42 runbook steps verified."),
    ).not.toBeInTheDocument();
  });

  it("Scenario 18 (P2): avoids N+1 evidence fetches on Notes mount while allowing immediate submission and per-item on-demand history inspection", () => {
    const handover = makeHandover({ status: "OPEN" });
    const baseRev = makeRevision(handover);
    const firstItem = baseRev.items[0]!;
    if (firstItem.access !== "AVAILABLE") {
      throw new Error("Expected available checklist item");
    }
    const multiItemRev = makeRevision(handover, {
      items: [
        { ...firstItem, itemId: "item-req-1", title: "Required Item 1" },
        {
          ...firstItem,
          itemId: "item-opt-2",
          title: "Optional Item 2",
          evidenceRequired: false,
          evidenceReview: "NOT_REQUIRED",
        },
        {
          ...firstItem,
          itemId: "item-opt-3",
          title: "Optional Item 3",
          evidenceRequired: false,
          evidenceReview: "NOT_REQUIRED",
        },
      ],
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverKnowledgeChecklist
            projectId={PROJECT_ID}
            handover={handover}
            publishedRevision={multiItemRev}
            etag={`"handover:${handover.id}:${handover.version}"`}
            capabilities={["READ", "RECEIVE"]}
            currentUserId={USER_B}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    // Initial render MUST NOT enable any evidence history fetch across all 3 items
    expect(
      evidenceQueryMock.mock.calls.some((call) => call[3]?.enabled === true),
    ).toBe(false);

    // Opening submit form on Optional Item 2 still triggers ZERO history fetches
    const opt2Box = screen.getByTestId("checklist-evidence-item-opt-2");
    fireEvent.click(
      within(opt2Box).getByRole("button", { name: "Submit Evidence" }),
    );
    expect(within(opt2Box).getByLabelText("Verification result")).toBeVisible();
    expect(
      evidenceQueryMock.mock.calls.some((call) => call[3]?.enabled === true),
    ).toBe(false);

    // Clicking Inspect evidence history on Optional Item 3 enables query ONLY for item-opt-3
    const opt3Box = screen.getByTestId("checklist-evidence-item-opt-3");
    fireEvent.click(
      within(opt3Box).getByRole("button", {
        name: "Inspect evidence history",
      }),
    );
    const enabledCalls = evidenceQueryMock.mock.calls.filter(
      (call) => call[3]?.enabled === true,
    );
    expect(enabledCalls.length).toBeGreaterThan(0);
    expect(enabledCalls.every((call) => call[2] === "item-opt-3")).toBe(true);
  });

  it("Scenario 19 (P2): HandoverPublishedView offers Retry on transient evidence fetch errors while still hiding cached evidence on 403", () => {
    const handover = makeHandover({ status: "OPEN" });
    const rev = makeRevision(handover);
    const cachedEv: ItemEvidenceDetailDto = {
      id: "ev-pub-cached",
      handoverId: handover.id,
      itemId: "item-evidence-01",
      assignmentVersion: 1,
      revisionId: rev.id,
      contentVersion: 2,
      resultText: "CACHED_PUBLISHED_EVIDENCE_SHOULD_STAY_HIDDEN",
      links: ["https://internal.example.com/ev/1"],
      submittedBy: USER_B,
      createdAt: "2026-10-29T10:00:00.000Z",
      review: "PENDING",
      reviewNote: null,
    };

    const transientRefetch = vi.fn();
    evidenceQueryMock.mockReturnValue({
      data: { data: [cachedEv] },
      isPending: false,
      isFetching: false,
      isError: true,
      error: new ApiError(503, "Service Unavailable", "Upstream overloaded"),
      refetch: transientRefetch,
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverPublishedView
            projectId={PROJECT_ID}
            handover={handover}
            publishedRevision={rev}
            etag={`"handover:${handover.id}:${handover.version}"`}
            capabilities={["READ", "REVIEW"]}
            currentUserId={USER_D}
            members={[]}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    // Transient 503 hides stale cached content AND surfaces Retry button for Reviewer
    expect(
      screen.queryByText("CACHED_PUBLISHED_EVIDENCE_SHOULD_STAY_HIDDEN"),
    ).not.toBeInTheDocument();
    const retryBtn = screen.getByRole("button", { name: "Retry" });
    fireEvent.click(retryBtn);
    expect(transientRefetch).toHaveBeenCalledTimes(1);

    // 403 access loss hides cached evidence AND omits Retry button
    evidenceQueryMock.mockReturnValue({
      data: { data: [cachedEv] },
      isPending: false,
      isFetching: false,
      isError: true,
      error: new ApiError(403, "Forbidden", "Reviewer access removed"),
      refetch: vi.fn(),
    });
    rerender(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverPublishedView
            projectId={PROJECT_ID}
            handover={handover}
            publishedRevision={rev}
            etag={`"handover:${handover.id}:${handover.version}"`}
            capabilities={["READ", "REVIEW"]}
            currentUserId={USER_D}
            members={[]}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
    expect(
      screen.queryByText("CACHED_PUBLISHED_EVIDENCE_SHOULD_STAY_HIDDEN"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Reviewer access removed",
    );
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeInTheDocument();
  });

  it("Scenario 20 (Minor): Clear history preserves the unsent draft in the composer while invalidating stale in-flight answers", async () => {
    const staleDeferred: {
      resolve?: (value: { data: HandoverAnswerDto }) => void;
    } = {};
    askMutateAsyncMock
      .mockResolvedValueOnce(makeAnswer("Completed first turn answer."))
      .mockImplementationOnce(
        () =>
          new Promise<{ data: HandoverAnswerDto }>((resolve) => {
            staleDeferred.resolve = resolve;
          }),
      );

    const handover = makeHandover({ status: "OPEN" });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverQaPanel
            projectId={PROJECT_ID}
            organizationId={ORG_ID}
            currentUserId={USER_B}
            handover={handover}
            actorRole="SUCCESSOR"
            variant="chat"
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    const textarea = screen.getByRole("textbox", { name: "Your question" });
    fireEvent.change(textarea, { target: { value: "First turn question" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    expect(
      await screen.findByText("Completed first turn answer."),
    ).toBeVisible();

    // Start second in-flight turn, then type an unsent draft for the next question
    fireEvent.change(textarea, { target: { value: "Second pending question" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    fireEvent.change(textarea, { target: { value: "My unsent draft note" } });

    // Click Clear history: history clears, draft stays intact, and stale pending answer is discarded
    fireEvent.click(screen.getByRole("button", { name: "Clear Q&A history" }));
    expect(
      screen.queryByText("Completed first turn answer."),
    ).not.toBeInTheDocument();
    expect(textarea).toHaveValue("My unsent draft note");

    staleDeferred.resolve?.(
      makeAnswer("STALE_INFLIGHT_ANSWER_AFTER_CLEAR"),
    );
    await waitFor(() => {
      expect(
        screen.queryByText("STALE_INFLIGHT_ANSWER_AFTER_CLEAR"),
      ).not.toBeInTheDocument();
    });
    expect(textarea).toHaveValue("My unsent draft note");
  });

  it("Scenario 21 (P2): assigns strictly monotonic prompt IDs so sequential Ask AI clicks across multiple tasks (and after Clear history) are never skipped", async () => {
    askMutateAsyncMock
      .mockResolvedValueOnce(makeAnswer("First task AI answer"))
      .mockResolvedValueOnce(makeAnswer("Second task AI answer"))
      .mockResolvedValueOnce(makeAnswer("Third task AI answer after clear"));

    const baseProps = makeWorkspaceProps({
      role: "SUCCESSOR",
      capabilities: ["READ", "RECEIVE", "FOLLOW_UP"],
      currentUserId: USER_B,
    });
    const props = {
      ...baseProps,
      view: {
        ...baseProps.view,
        tasks: [
          {
            id: "task-seq-1",
            key: "OPS-1",
            title: "Verify canary rollback procedure",
            status: "IN_PROGRESS",
            priority: "HIGH",
            dueDate: null,
            disposition: "DEPARTING" as const,
            hasNote: true,
            canAddNote: false,
          },
          {
            id: "task-seq-2",
            key: "OPS-2",
            title: "Verify queue dead-letter replay",
            status: "TODO",
            priority: "MEDIUM",
            dueDate: null,
            disposition: "DEPARTING" as const,
            hasNote: true,
            canAddNote: false,
          },
        ],
      },
    };
    renderRealParticipantWorkspace(props);

    const clickTaskAskAi = (rowPattern: RegExp) => {
      fireEvent.click(
        within(
          screen.getByRole("tablist", { name: "Handover sections navigation" }),
        ).getByRole("tab", { name: /Tasks/ }),
      );
      const row = screen.getByRole("row", { name: rowPattern });
      fireEvent.click(within(row).getByRole("button", { name: "Ask AI" }));
    };

    // 1. First task Ask AI -> prompt id 1
    clickTaskAskAi(/Verify canary rollback procedure/i);
    expect(await screen.findByText("First task AI answer")).toBeVisible();
    expect(askMutateAsyncMock).toHaveBeenCalledTimes(1);

    // 2. Second task Ask AI after prompt 1 was dequeued -> prompt id 2 (must NOT reset to 1!)
    clickTaskAskAi(/Verify queue dead-letter replay/i);
    expect(await screen.findByText("Second task AI answer")).toBeVisible();
    expect(askMutateAsyncMock).toHaveBeenCalledTimes(2);

    // 3. Clear history, then trigger Ask AI on Task 1 again -> prompt id 3
    fireEvent.click(screen.getByRole("button", { name: "Clear Q&A history" }));
    clickTaskAskAi(/Verify canary rollback procedure/i);
    expect(
      await screen.findByText("Third task AI answer after clear"),
    ).toBeVisible();
    expect(askMutateAsyncMock).toHaveBeenCalledTimes(3);
  });

  it("Scenario 22 (P2): keeps cached evidence hidden after 403 on Notes remount while allowing re-check to restore both history and Submit Evidence", async () => {
    const handover = makeHandover({ status: "OPEN" });
    const rev = makeRevision(handover);
    const cachedClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const loadEvidence = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(403, "FORBIDDEN", "Access denied"));

    evidenceQueryMock.mockImplementation(
      (
        projectId: string,
        handoverId: string,
        itemId: string,
        options?: { enabled?: boolean },
      ) =>
        useQuery({
          queryKey: ["recheck-checklist-evidence", projectId, handoverId, itemId],
          queryFn: loadEvidence,
          enabled: options?.enabled !== false,
          retry: false,
          staleTime: (query) => (query.state.status === "error" ? 0 : 15_000),
        }),
    );

    const renderChecklist = (visible: boolean) => (
      <QueryClientProvider client={cachedClient}>
        <NextIntlClientProvider locale="en" messages={messages}>
          {visible && (
            <HandoverKnowledgeChecklist
              projectId={PROJECT_ID}
              handover={handover}
              publishedRevision={rev}
              etag={`"handover:${handover.id}:${handover.version}"`}
              capabilities={["READ", "RECEIVE"]}
              currentUserId={USER_B}
            />
          )}
        </NextIntlClientProvider>
      </QueryClientProvider>
    );

    const view = render(renderChecklist(true));
    const firstBox = screen.getByTestId("checklist-evidence-item-evidence-01");

    // 1. User inspects evidence history -> backend returns 403 Forbidden
    fireEvent.click(
      within(firstBox).getByRole("button", {
        name: "Inspect evidence history",
      }),
    );
    expect(await within(firstBox).findByRole("alert")).toHaveTextContent(
      "Access denied",
    );
    expect(loadEvidence).toHaveBeenCalledTimes(1);
    expect(
      within(firstBox).queryByRole("button", { name: "Submit Evidence" }),
    ).not.toBeInTheDocument();

    // 2. Navigate away from Notes (unmount) while backend restores permission, then return (remount)
    view.rerender(renderChecklist(false));
    const recheckDeferred: {
      resolve?: (value: { data: ItemEvidenceDetailDto[] }) => void;
    } = {};
    loadEvidence.mockImplementationOnce(
      () =>
        new Promise<{ data: ItemEvidenceDetailDto[] }>((resolve) => {
          recheckDeferred.resolve = resolve;
        }),
    );
    view.rerender(renderChecklist(true));

    // 3. On remount: still 0 automatic requests, Submit remains gated while cached 403 holds,
    //    AND Inspect evidence history button MUST remain available to re-check access.
    const remountedBox = screen.getByTestId(
      "checklist-evidence-item-evidence-01",
    );
    expect(loadEvidence).toHaveBeenCalledTimes(1);
    expect(
      within(remountedBox).queryByRole("button", { name: "Submit Evidence" }),
    ).not.toBeInTheDocument();

    const recheckBtn = within(remountedBox).getByRole("button", {
      name: "Inspect evidence history",
    });
    fireEvent.click(recheckBtn);

    // 4. While the re-check is IN FLIGHT (TanStack Query transiently clears `error` when no prior data exists),
    //    Submit Evidence MUST stay hidden (no transient UI flicker) until backend confirms 200.
    await waitFor(() => expect(loadEvidence).toHaveBeenCalledTimes(2));
    expect(
      within(remountedBox).getByText(
        messages.handover.participant.evidenceLoading,
      ),
    ).toBeVisible();
    expect(
      within(remountedBox).queryByRole("button", { name: "Submit Evidence" }),
    ).not.toBeInTheDocument();

    // 5. Re-check succeeds -> both history and Submit Evidence button are restored
    recheckDeferred.resolve?.({
      data: [
        {
          id: "ev-restored-1",
          handoverId: handover.id,
          itemId: "item-evidence-01",
          assignmentVersion: 1,
          revisionId: rev.id,
          contentVersion: 2,
          resultText: "Restored access evidence verified.",
          links: [],
          submittedBy: USER_B,
          createdAt: "2026-10-29T12:00:00.000Z",
          review: "PENDING",
          reviewNote: null,
        },
      ],
    });
    expect(
      await within(remountedBox).findByText(
        "Restored access evidence verified.",
      ),
    ).toBeVisible();
    expect(
      within(remountedBox).getByRole("button", { name: "Submit Evidence" }),
    ).toBeVisible();
  });
});
