import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import viMessages from "@/messages/vi.json";
import { ApiError } from "@/lib/api-client";
import type { HandoverSummaryDto } from "@/lib/queries/handovers/handover.types";
import type {
  HandoverCopilotAskResponseDto,
  HandoverCopilotPlanDto,
  HandoverCopilotWorkspaceDto,
} from "@/lib/queries/handovers/handover-copilot.types";
import * as copilotHooks from "@/lib/queries/handovers/useHandoverCopilot";
import HandoverCopilotWorkspace from "./HandoverCopilotWorkspace";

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

vi.mock("@/components/knowledge-gap/HandoverKnowledgeGapsPanel", () => ({
  default: ({
    projectId,
    handoverId,
  }: {
    projectId: string;
    handoverId: string;
  }) => (
    <section
      data-testid="embedded-g09-handover-panel"
      data-project-id={projectId}
      data-handover-id={handoverId}
    >
      Embedded G09 Knowledge Gaps Panel
    </section>
  ),
}));

vi.mock("@/lib/queries/handovers/useHandoverCopilot", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/lib/queries/handovers/useHandoverCopilot")
    >();
  return {
    ...actual,
    useHandoverCopilotWorkspaceQuery: vi.fn(),
    useGenerateHandoverCopilotPlanMutation: vi.fn(),
    useReviewHandoverCopilotPlanMutation: vi.fn(),
    useUpdateCopilotReadingProgressMutation: vi.fn(),
    useSubmitCopilotClarificationMutation: vi.fn(),
    useAskHandoverCopilotMutation: vi.fn(),
  };
});

const mockedWorkspaceQuery = vi.mocked(
  copilotHooks.useHandoverCopilotWorkspaceQuery,
);
const mockedGeneratePlan = vi.mocked(
  copilotHooks.useGenerateHandoverCopilotPlanMutation,
);
const mockedReviewPlan = vi.mocked(
  copilotHooks.useReviewHandoverCopilotPlanMutation,
);
const mockedUpdateProgress = vi.mocked(
  copilotHooks.useUpdateCopilotReadingProgressMutation,
);
const mockedSubmitClarification = vi.mocked(
  copilotHooks.useSubmitCopilotClarificationMutation,
);
const mockedAskCopilot = vi.mocked(copilotHooks.useAskHandoverCopilotMutation);

const PROJECT_ID = "69e923c77859fd1c702d4c21";
const HANDOVER_ID = "69e923c77859fd1c702d4d01";
const REVISION_ID = "69e923c77859fd1c702d4e01";
const ORG_ID = "69e923c77859fd1c702d4001";
const USER_A = "69e923c77859fd1c702d4a01";
const USER_D = "69e923c77859fd1c702d4a02";
const USER_B = "69e923c77859fd1c702d4a03";

const BASE_HANDOVER: HandoverSummaryDto = {
  id: HANDOVER_ID,
  projectId: PROJECT_ID,
  teamId: null,
  departingUserId: USER_A,
  assignedLeaderId: USER_D,
  successorUserId: USER_B,
  assignmentVersion: 1,
  title: "Payments Service Transition Handover",
  version: 3,
  status: "OPEN",
  publishedRevisionId: REVISION_ID,
  draftVersion: 2,
  targetCompletionDate: "2026-12-31T00:00:00.000Z",
  overdue: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
};

function makePlan(
  overrides: Partial<HandoverCopilotPlanDto> = {},
): HandoverCopilotPlanDto {
  return {
    planId: "plan-1",
    planVersion: 1,
    handoverId: HANDOVER_ID,
    revisionId: REVISION_ID,
    revisionNumber: 1,
    assignmentVersion: 1,
    successorUserId: USER_B,
    status: "ACTIVE",
    isStale: false,
    staleReasons: [],
    generatedAt: "2026-12-10T10:00:00.000Z",
    generatedByRole: "SUCCESSOR",
    configIdentity: {
      policyVersion: "g10-copilot-v1",
      generationMode: "DETERMINISTIC",
      modelConfig: null,
      sagAssistUsed: false,
      g09Integrated: true,
    },
    evidenceDeps: [
      {
        kind: "PROJECT_DOCUMENT",
        id: "doc-1",
        version: "2",
        documentVersionId: "docver-2",
      },
    ],
    items: [
      {
        stepId: "step-1",
        order: 1,
        category: "ARCHITECTURE",
        priority: "CRITICAL",
        source: {
          kind: "PROJECT_DOCUMENT",
          id: "doc-1",
          version: "2",
          documentVersionId: "docver-2",
          title: "Payments Architecture Runbook",
          isCurrent: true,
          currentVersion: 2,
        },
        reasonCode: "ARCHITECTURE_FOUNDATION",
        relatedTasks: [
          {
            taskId: "task-1",
            key: "PAY-101",
            title: "Stabilize webhook retries",
            status: "IN_PROGRESS",
            priority: "HIGH",
          },
        ],
        relatedItemId: "item-1",
        relatedItemTitle: "Webhook Retry Architecture",
        navigationRef: {
          kind: "OPEN_SOURCE",
          sourceKind: "PROJECT_DOCUMENT",
          sourceId: "doc-1",
          version: "2",
          projectId: PROJECT_ID,
          handoverId: HANDOVER_ID,
        },
        availability: {
          status: "AVAILABLE_CURRENT",
          knowledgeIndexState: "INDEXED",
          isCurrent: true,
        },
        isPinnedInRevision: true,
        readingState: "UNREAD",
        readingUpdatedAt: null,
      },
    ],
    review: {
      isMandatory: false,
      status: "NOT_REVIEWED",
      reviewedByUserId: null,
      reviewedByName: null,
      reviewedAt: null,
      reviewNote: null,
      reviewedPlanVersion: null,
      history: [],
    },
    degraded: false,
    limitations: [],
    ...overrides,
  };
}

function makeWorkspace(
  overrides: Partial<HandoverCopilotWorkspaceDto> = {},
): HandoverCopilotWorkspaceDto {
  return {
    context: {
      feature: "HANDOVER_COPILOT",
      organizationId: ORG_ID,
      projectId: PROJECT_ID,
      handoverId: HANDOVER_ID,
      handoverVersion: 3,
      handoverEtag: `W/"${HANDOVER_ID}:3"`,
      copilotRole: "SUCCESSOR",
      assignmentVersion: 1,
      publishedRevisionId: REVISION_ID,
      publishedRevisionNumber: 1,
      resolvedAt: "2026-12-10T10:00:00.000Z",
    },
    capabilities: {
      canGeneratePlan: true,
      canReviewPlan: false,
      canSubmitClarification: true,
      canTrackReadingProgress: true,
      canAskAi: true,
      canAcceptHandover: true,
      canTransferTasks: false,
      canCompleteHandover: false,
    },
    overview: {
      operational: {
        provenance: "OPERATIONAL_FACT",
        handoverTitle: BASE_HANDOVER.title,
        handoverStatus: "OPEN",
        targetCompletionDate: "2026-12-31T00:00:00.000Z",
        overdue: false,
        departing: { userId: USER_A, displayName: "Alice Departing" },
        successor: { userId: USER_B, displayName: "Bob Successor" },
        coordinator: { userId: USER_D, displayName: "Dana Coordinator" },
        acceptance: {
          accepted: false,
          acceptedAt: null,
          revisionId: null,
          revisionNumber: null,
          assignmentVersion: null,
        },
        lifecycleStage: "AWAITING_ACCEPTANCE",
        taskTransfer: {
          selectedCount: 3,
          transferredCount: 1,
          pendingCount: 2,
          alreadyAssignedCount: 0,
          conflictCount: 0,
          unknownCount: 0,
          liveTerminalCount: 0,
        },
        completion: {
          canComplete: false,
          requiredPendingCount: 2,
          readinessBlockers: ["ACCEPTANCE_REQUIRED"],
        },
      },
      publishedRevision: {
        provenance: "VERIFIED_KNOWLEDGE",
        revisionId: REVISION_ID,
        revisionNumber: 1,
        publishedAt: "2026-12-05T10:00:00.000Z",
        publishedBy: USER_D,
        availableItemCount: 2,
        requiredItemCount: 2,
        understoodItemCount: 1,
        pendingItemCount: 1,
        clarificationItemCount: 0,
        keyDecisions: [
          {
            itemId: "item-1",
            contentVersion: 2,
            title: "Webhook Retry Architecture",
            requirement: "REQUIRED",
            isRequired: true,
            contentReview: "CONTENT_APPROVED",
            acknowledgement: "PENDING",
            sourceState: "CURRENT",
            evidenceCount: 1,
          },
        ],
      },
      tasks: [
        {
          provenance: "OPERATIONAL_FACT",
          taskId: "task-1",
          key: "PAY-101",
          title: "Stabilize webhook retries",
          liveStatus: "IN_PROGRESS",
          priority: "HIGH",
          dueDate: "2026-12-20T00:00:00.000Z",
          liveAssigneeScope: "DEPARTING",
          transferState: "PENDING",
          safeConflictCode: null,
          hasNote: true,
          noteCount: 1,
          navigationHrefKind: "OPEN_TASK",
        },
      ],
      availableEvidence: [
        {
          provenance: "VERIFIED_KNOWLEDGE",
          kind: "PROJECT_DOCUMENT",
          id: "doc-1",
          version: "2",
          title: "Payments Architecture Runbook",
          isCurrent: true,
          currentVersion: 2,
          knowledgeIndexState: "INDEXED",
          isPinnedInRevision: true,
        },
      ],
      knownBlockers: [],
    },
    readingPlan: {
      activePlan: makePlan(),
      staleness: {
        isStale: false,
        reasons: [],
        latestStalePlanMeta: null,
      },
      readingProgressNote: "SEPARATE_FROM_ACCEPTANCE",
    },
    knowledgeGaps: {
      projectId: PROJECT_ID,
      handoverId: HANDOVER_ID,
      evaluatedAt: "2026-12-10T09:00:00.000Z",
      evaluationStatus: "VERIFIED",
      featureEnabled: true,
      findings: [
        {
          findingId: "gap-1",
          findingKey: "GAP-HO-01:task-1",
          ruleId: "GAP-HO-01",
          ruleVersion: "1.0",
          category: "HANDOVER_READINESS",
          severity: "HIGH",
          statusClass: "CONFIRMED_VIOLATION",
          lifecycleState: "OPEN",
          entityType: "TASK",
          entityId: "task-1",
          entityLabel: "PAY-101",
          explanation: "Retry threshold runbook is missing rollback section.",
          recommendedAction: "Confirm rollback checklist with departing owner",
          triggeringFacts: [{ code: "MISSING_RUNBOOK_SECTION", value: true }],
          evidenceRefs: [],
          detectedAt: "2026-12-10T09:00:00.000Z",
        },
      ],
      counts: {
        total: 1,
        confirmedViolation: 1,
        potentialImprovement: 0,
        insufficientInformation: 0,
        evaluationUnavailable: 0,
        bySeverity: { CRITICAL: 0, HIGH: 1, MEDIUM: 0, LOW: 0 },
      },
      advisoryOnly: true,
    },
    clarifications: {
      existingFollowUps: [],
      suggestedQuestions: [
        {
          suggestionId: "sug-item-bound",
          category: "KNOWLEDGE_GAP",
          question: "What is the exact dead-letter replay threshold?",
          rationale: "Triggered by G09 finding GAP-HO-01 on Webhook Retry.",
          triggeringCodes: ["GAP-HO-01"],
          relatedTaskId: "task-1",
          relatedTaskKey: "PAY-101",
          relatedGapFindingId: "gap-1",
          relatedItemId: "item-1",
          relatedItemTitle: "Webhook Retry Architecture",
          relatedItemContentVersion: 2,
          canSubmitAsFollowUp: true,
          advisoryOnlyReason: null,
        },
        {
          suggestionId: "sug-advisory",
          category: "UNRESOLVED_BLOCKER",
          question: "Clarify vendor escalation hours outside this revision.",
          rationale: "Not linked to a published revision item.",
          triggeringCodes: ["TASK_BLOCKED"],
          relatedTaskId: "task-1",
          relatedTaskKey: "PAY-101",
          relatedGapFindingId: null,
          relatedItemId: null,
          relatedItemTitle: null,
          relatedItemContentVersion: null,
          canSubmitAsFollowUp: false,
          advisoryOnlyReason: "NOT_BOUND_TO_REVISION_ITEM",
        },
      ],
    },
    limitations: [],
    suggestedActions: [],
    ...overrides,
  };
}

function renderWorkspace(
  props?: Partial<React.ComponentProps<typeof HandoverCopilotWorkspace>>,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <HandoverCopilotWorkspace
          userId={USER_B}
          organizationId={ORG_ID}
          projectId={PROJECT_ID}
          handover={BASE_HANDOVER}
          localeCode="en-US"
          {...props}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("HandoverCopilotWorkspace", () => {
  const generateMutateAsync = vi.fn();
  const reviewMutateAsync = vi.fn();
  const progressMutateAsync = vi.fn();
  const clarifyMutateAsync = vi.fn();
  const askMutateAsync = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockedGeneratePlan.mockReturnValue({
      mutateAsync: generateMutateAsync,
      isPending: false,
    } as never);
    mockedReviewPlan.mockReturnValue({
      mutateAsync: reviewMutateAsync,
      isPending: false,
    } as never);
    mockedUpdateProgress.mockReturnValue({
      mutateAsync: progressMutateAsync,
      isPending: false,
    } as never);
    mockedSubmitClarification.mockReturnValue({
      mutateAsync: clarifyMutateAsync,
      isPending: false,
    } as never);
    mockedAskCopilot.mockReturnValue({
      mutateAsync: askMutateAsync,
      isPending: false,
    } as never);
  });

  it("renders loading skeleton state", () => {
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: true,
      isError: false,
      isFetching: true,
      data: undefined,
      refetch: vi.fn(),
    } as never);

    renderWorkspace();
    expect(
      screen.getByText(/Resolving live handover state/i),
    ).toBeInTheDocument();
  });

  it("renders permission denied state on 403/404 without retry button", () => {
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: true,
      isFetching: false,
      error: new ApiError(403, "FORBIDDEN", "Forbidden"),
      data: undefined,
      refetch: vi.fn(),
    } as never);

    renderWorkspace();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(
      screen.getByText("Handover Copilot unavailable"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("renders server error state with working retry button", () => {
    const refetch = vi.fn();
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: true,
      isFetching: false,
      error: new ApiError(503, "SERVICE_UNAVAILABLE", "Upstream down"),
      data: undefined,
      refetch,
    } as never);

    renderWorkspace();
    const retryBtn = screen.getByRole("button", { name: "Retry" });
    fireEvent.click(retryBtn);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("renders unpublished gate when no revision is published", () => {
    const base = makeWorkspace();
    const ws = makeWorkspace({
      context: {
        ...base.context,
        publishedRevisionId: null,
        publishedRevisionNumber: null,
      },
      overview: {
        ...base.overview,
        publishedRevision: null,
      },
      readingPlan: {
        activePlan: null,
        staleness: { isStale: false, reasons: [], latestStalePlanMeta: null },
        readingProgressNote: "SEPARATE_FROM_ACCEPTANCE",
      },
    });
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isFetching: false,
      data: ws,
      refetch: vi.fn(),
    } as never);

    renderWorkspace();
    expect(
      screen.getByText("Publish a revision to unlock Handover Copilot"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Recommended Reading Plan")).toBeNull();
  });

  it("renders cancelled read-only banner and disables plan/ask sections", () => {
    const base = makeWorkspace();
    const ws = makeWorkspace({
      overview: {
        ...base.overview,
        operational: {
          ...base.overview.operational,
          handoverStatus: "CANCELLED",
        },
      },
      capabilities: {
        ...base.capabilities,
        canGeneratePlan: false,
        canReviewPlan: false,
        canTrackReadingProgress: false,
        canSubmitClarification: false,
        canAskAi: false,
      },
    });
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isFetching: false,
      data: ws,
      refetch: vi.fn(),
    } as never);

    renderWorkspace();
    expect(screen.getByText("Handover cancelled")).toBeInTheDocument();
    expect(screen.queryByText("Ask Handover Copilot")).toBeNull();
  });

  it("renders completed read-only banner", () => {
    const base = makeWorkspace();
    const ws = makeWorkspace({
      overview: {
        ...base.overview,
        operational: {
          ...base.overview.operational,
          handoverStatus: "COMPLETED",
        },
      },
    });
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isFetching: false,
      data: ws,
      refetch: vi.fn(),
    } as never);

    renderWorkspace();
    expect(
      screen.getByText(/This handover is completed.*read-only grounded questions/i),
    ).toBeInTheDocument();
  });

  it("enforces reading-progress disclaimer, stale banner, embedded G09 panel, explicit clarification modal, and refusal/safe Ask-AI rendering", async () => {
    const ws = makeWorkspace({
      readingPlan: {
        activePlan: makePlan({ isStale: false }),
        staleness: {
          isStale: true,
          reasons: ["REVISION_CHANGED", "EVIDENCE_REVOKED_OR_DENIED"],
          latestStalePlanMeta: null,
        },
        readingProgressNote: "SEPARATE_FROM_ACCEPTANCE",
      },
    });
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isFetching: false,
      data: ws,
      refetch: vi.fn(),
    } as never);
    progressMutateAsync.mockResolvedValue({
      data: {
        planId: "plan-1",
        revisionId: REVISION_ID,
        assignmentVersion: 1,
        stepId: "step-1",
        state: "READ",
        updatedAt: "2026-12-10T11:00:00.000Z",
        acceptanceAffected: false,
      },
    });
    clarifyMutateAsync.mockResolvedValue({
      data: {
        operationId: "op-1",
        handoverId: HANDOVER_ID,
        version: 4,
        status: "OPEN",
        revisionId: REVISION_ID,
        itemId: "item-1",
        replayed: false,
        submittedVia: "HANDOVER_ITEM_NEEDS_CLARIFICATION",
      },
    });

    const onJumpToAccept = vi.fn();
    renderWorkspace({ onJumpToAccept });

    // Stale banner + explicit reading progress disclaimer (never equals acceptance)
    expect(screen.getByText("Reading plan is outdated")).toBeInTheDocument();
    expect(
      screen.getByText(/A newer handover revision was published/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /strictly separate from official item acknowledgement and handover acceptance/i,
      ),
    ).toBeInTheDocument();

    // Reading plan item with exact version and zero fake time estimates
    expect(
      screen.getByText("Payments Architecture Runbook"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open source v2")).toBeInTheDocument();
    expect(screen.queryByText(/\b\d+\s*(min|minutes|hrs|hours)\b/i)).toBeNull();

    // Changing reading progress calls updateReadingProgress (never accept)
    const progressSelect = screen.getByLabelText(
      "Payments Architecture Runbook reading progress",
    );
    fireEvent.change(progressSelect, { target: { value: "READ" } });
    await waitFor(() => {
      expect(progressMutateAsync).toHaveBeenCalledWith({
        planId: "plan-1",
        input: {
          expectedRevisionId: REVISION_ID,
          expectedAssignmentVersion: 1,
          stepId: "step-1",
          state: "READ",
        },
      });
    });

    // Embedded G09 single-source-of-truth panel
    const g09Panel = screen.getByTestId("embedded-g09-handover-panel");
    expect(g09Panel).toHaveAttribute("data-project-id", PROJECT_ID);
    expect(g09Panel).toHaveAttribute("data-handover-id", HANDOVER_ID);

    // Advisory-only suggestion has no submit button; item-bound suggestion requires explicit modal confirmation
    const submitButtons = screen.getAllByRole("button", {
      name: /Submit as follow-up/i,
    });
    expect(submitButtons).toHaveLength(1);
    expect(clarifyMutateAsync).not.toHaveBeenCalled();

    fireEvent.click(submitButtons[0]!);
    expect(
      screen.getByText("Submit clarification via Handover follow-up workflow"),
    ).toBeInTheDocument();
    expect(clarifyMutateAsync).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Submit follow-up" }));
    await waitFor(() => {
      expect(clarifyMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          etag: `W/"${HANDOVER_ID}:3"`,
          input: expect.objectContaining({
            revisionId: REVISION_ID,
            assignmentVersion: 1,
            itemId: "item-1",
            contentVersion: 2,
          }),
        }),
      );
    });

    // Ask-AI refusal response (ACTION_NOT_PERMITTED)
    const refusalResp: HandoverCopilotAskResponseDto = {
      requestId: "req-1",
      context: {
        feature: "HANDOVER_COPILOT",
        projectId: PROJECT_ID,
        contextType: "HANDOVER",
        contextId: HANDOVER_ID,
        contextRevision: REVISION_ID,
        assignmentVersion: 1,
        resolvedAt: "2026-12-10T11:00:00.000Z",
      },
      answerStatus: "ACTION_NOT_PERMITTED",
      answerDisposition: "INSUFFICIENT_EVIDENCE",
      message: "Copilot cannot accept or complete handovers.",
      sections: [],
      reasonCode: "ACTION_NOT_PERMITTED_FOR_AI",
      suggestedActions: [
        {
          kind: "START_EXISTING_WORKFLOW",
          targetId: HANDOVER_ID,
          label: "USE_EXISTING_HANDOVER_WORKFLOW",
          requiresUserAction: true,
        },
      ],
      revokedBySecurityGuard: false,
      degraded: false,
    };
    askMutateAsync.mockResolvedValueOnce({ data: refusalResp });

    const input = screen.getByPlaceholderText(
      /Ask a grounded question about this handover/i,
    );
    fireEvent.change(input, {
      target: { value: "Accept this handover package for me" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask Copilot" }));

    await waitFor(() => {
      expect(
        screen.getByText("Action requires human workflow"),
      ).toBeInTheDocument();
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Go to authoritative workflow" }),
    );
    expect(onJumpToAccept).toHaveBeenCalled();

    // Ask-AI safe markdown rendering (no raw HTML img/script)
    const answerResp: HandoverCopilotAskResponseDto = {
      requestId: "req-2",
      context: {
        feature: "HANDOVER_COPILOT",
        projectId: PROJECT_ID,
        contextType: "HANDOVER",
        contextId: HANDOVER_ID,
        contextRevision: REVISION_ID,
        assignmentVersion: 1,
        resolvedAt: "2026-12-10T11:01:00.000Z",
      },
      answerStatus: "ANSWERED",
      answerDisposition: "ANSWERED",
      message: "Grounded answer",
      sections: [
        {
          text: "Use the retry runbook. <img src=x onerror=alert(1)> **Verified**.",
          citations: [
            {
              source: {
                kind: "PROJECT_DOCUMENT",
                id: "doc-1",
                version: "2",
              },
              locator: { kind: "CHUNK", value: "chunk-1" },
            },
          ],
          groundedInPackageContext: true,
        },
      ],
      reasonCode: null,
      suggestedActions: [],
      revokedBySecurityGuard: false,
      degraded: false,
    };
    askMutateAsync.mockResolvedValueOnce({ data: answerResp });

    fireEvent.change(input, {
      target: { value: "What is the dead-letter threshold?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask Copilot" }));

    await waitFor(() => {
      expect(screen.getByText("Verified citations")).toBeInTheDocument();
    });
    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("script")).toBeNull();
  });

  it("renders optional Coordinator review controls and fail-closed G09 unavailable notice (never claims healthy)", async () => {
    const base = makeWorkspace();
    const ws = makeWorkspace({
      context: { ...base.context, copilotRole: "COORDINATOR" },
      capabilities: {
        ...base.capabilities,
        canGeneratePlan: true,
        canReviewPlan: true,
        canTrackReadingProgress: false,
        canSubmitClarification: false,
        canAskAi: true,
      },
      knowledgeGaps: {
        ...base.knowledgeGaps,
        evaluationStatus: "UNAVAILABLE",
        findings: [],
      },
    });
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isFetching: false,
      data: ws,
      refetch: vi.fn(),
    } as never);
    reviewMutateAsync.mockResolvedValue({ data: ws.readingPlan.activePlan });

    renderWorkspace();
    expect(
      screen.getByText(/Optional Coordinator Review/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/unavailable or disabled/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/No unresolved knowledge gaps/i),
    ).toBeNull();

    const noteInput = screen.getByLabelText(/Review note/i);
    fireEvent.change(noteInput, {
      target: { value: "Reading order verified for successor onboarding." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Save advisory review/i }),
    );
    await waitFor(() => {
      expect(reviewMutateAsync).toHaveBeenCalledWith({
        planId: "plan-1",
        input: {
          expectedPlanVersion: 1,
          expectedRevisionId: REVISION_ID,
          expectedAssignmentVersion: 1,
          outcome: "APPROVED",
          note: "Reading order verified for successor onboarding.",
        },
      });
    });
  });

  it("shows Departing contributor privacy notice and hides reading-progress and coordinator review controls", () => {
    const base = makeWorkspace();
    const ws = makeWorkspace({
      context: { ...base.context, copilotRole: "DEPARTING" },
      capabilities: {
        ...base.capabilities,
        canGeneratePlan: false,
        canReviewPlan: false,
        canTrackReadingProgress: false,
        canSubmitClarification: false,
        canAskAi: true,
      },
      readingPlan: {
        ...base.readingPlan,
        activePlan: makePlan({
          items: makePlan().items.map((it) => ({ ...it, readingState: null })),
        }),
      },
    });
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isFetching: false,
      data: ws,
      refetch: vi.fn(),
    } as never);

    renderWorkspace();
    expect(
      screen.getByText(
        /Successor conversations and reading progress are never visible here/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Payments Architecture Runbook reading progress"),
    ).toBeNull();
    expect(screen.queryByText(/Optional Coordinator Review/i)).toBeNull();
  });

  it("§6 post-completion: keeps read-only Ask AI and personal reading progress enabled on COMPLETED while hiding Generate Plan and dead refusal CTAs", async () => {
    const base = makeWorkspace();
    const ws = makeWorkspace({
      capabilities: {
        ...base.capabilities,
        canGeneratePlan: false,
        canReviewPlan: false,
        canSubmitClarification: false,
        canTrackReadingProgress: true,
        canAskAi: true,
        canAcceptHandover: false,
        canTransferTasks: false,
        canCompleteHandover: false,
      },
      overview: {
        ...base.overview,
        operational: {
          ...base.overview.operational,
          handoverStatus: "COMPLETED",
          lifecycleStage: "COMPLETED",
          acceptance: {
            accepted: true,
            acceptedAt: "2026-12-12T10:00:00.000Z",
            revisionId: REVISION_ID,
            revisionNumber: 1,
            assignmentVersion: 1,
          },
        },
      },
      readingPlan: {
        ...base.readingPlan,
        staleness: {
          isStale: true,
          reasons: ["EVIDENCE_REVOKED_OR_DENIED"],
          latestStalePlanMeta: null,
        },
      },
    });
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isFetching: false,
      data: ws,
      refetch: vi.fn(),
    } as never);

    const refusalOnCompleted: HandoverCopilotAskResponseDto = {
      requestId: "req-completed-refusal",
      context: {
        feature: "HANDOVER_COPILOT",
        projectId: PROJECT_ID,
        contextType: "HANDOVER",
        contextId: HANDOVER_ID,
        contextRevision: REVISION_ID,
        assignmentVersion: 1,
        resolvedAt: "2026-12-12T10:05:00.000Z",
      },
      answerStatus: "ACTION_NOT_PERMITTED",
      answerDisposition: "INSUFFICIENT_EVIDENCE",
      message:
        "This handover is COMPLETED and immutable. Handover Copilot is read-only and cannot reopen a completed handover.",
      sections: [],
      reasonCode: "ACTION_NOT_PERMITTED_FOR_AI",
      suggestedActions: [],
      revokedBySecurityGuard: false,
      degraded: false,
    };
    askMutateAsync.mockResolvedValueOnce({ data: refusalOnCompleted });

    renderWorkspace({ onJumpToAccept: vi.fn() });

    // Generate / Regenerate CTA is hidden on COMPLETED
    expect(
      screen.queryByRole("button", { name: /Generate reading plan|Regenerate plan/i }),
    ).toBeNull();

    // Personal reading progress remains usable (strictly separate from acceptance)
    expect(
      screen.getByLabelText("Payments Architecture Runbook reading progress"),
    ).not.toBeDisabled();

    // Ask AI remains enabled on COMPLETED and hides workflow jump CTA when suggestedActions is empty
    const input = screen.getByPlaceholderText(
      /Ask a grounded question about this handover/i,
    );
    expect(input).not.toBeDisabled();
    fireEvent.change(input, {
      target: { value: "Reopen this completed handover" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask Copilot" }));

    await waitFor(() => {
      expect(
        screen.getByText(/This handover is COMPLETED and immutable/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: /Go to authoritative workflow/i }),
    ).toBeNull();
  });

  it("V-G10-01: localizes clarification templates and overview enum badges on VI locale with zero raw 24-hex ObjectIds", () => {
    const base = makeWorkspace();
    const ws = makeWorkspace({
      overview: {
        ...base.overview,
        knownBlockers: [
          {
            provenance: "OPERATIONAL_FACT",
            source: "READINESS",
            code: "PACKAGE_NOT_ACCEPTED_BY_CURRENT_SUCCESSOR",
            entityId: HANDOVER_ID,
            label: "PACKAGE_NOT_ACCEPTED_BY_CURRENT_SUCCESSOR",
          },
        ],
      },
      clarifications: {
        existingFollowUps: [],
        suggestedQuestions: [
          {
            suggestionId: "sug-vi-gap06",
            category: "UNRESOLVED_BLOCKER",
            question:
              'What action or clarification is needed to clear readiness blocker (PACKAGE_NOT_ACCEPTED_BY_CURRENT_SUCCESSOR) on "Payments Service Transition Handover"?',
            rationale:
              "Authoritative Handover readiness check reported blocker PACKAGE_NOT_ACCEPTED_BY_CURRENT_SUCCESSOR.",
            templateKey: "GAP_06_READINESS_BLOCKER",
            templateParams: {
              target: "Payments Service Transition Handover",
              blockerCode: "PACKAGE_NOT_ACCEPTED_BY_CURRENT_SUCCESSOR",
            },
            triggeringCodes: ["GAP-06", "READINESS_BLOCKER_CODE"],
            relatedTaskId: null,
            relatedTaskKey: null,
            relatedGapFindingId: "gap-6",
            relatedItemId: null,
            relatedItemTitle: null,
            relatedItemContentVersion: null,
            canSubmitAsFollowUp: false,
            advisoryOnlyReason: "NOT_BOUND_TO_REVISION_ITEM",
          },
          {
            suggestionId: "sug-vi-gap09",
            category: "KNOWLEDGE_GAP",
            question:
              'What answer or supporting evidence is needed to resolve the open follow-up for "Webhook Retry Architecture"?',
            rationale: "Open handover follow-up requires resolution.",
            templateKey: "GAP_09_OPEN_FOLLOW_UP",
            templateParams: {
              target: "Webhook Retry Architecture",
            },
            triggeringCodes: ["GAP-09", "FOLLOW_UP_STATUS"],
            relatedTaskId: null,
            relatedTaskKey: null,
            relatedGapFindingId: "gap-9",
            relatedItemId: "item-1",
            relatedItemTitle: "Webhook Retry Architecture",
            relatedItemContentVersion: 2,
            canSubmitAsFollowUp: false,
            advisoryOnlyReason: "FOLLOW_UP_ALREADY_EXISTS",
          },
        ],
      },
    });
    mockedWorkspaceQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isFetching: false,
      data: ws,
      refetch: vi.fn(),
    } as never);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="vi" messages={viMessages}>
          <HandoverCopilotWorkspace
            userId={USER_B}
            organizationId={ORG_ID}
            projectId={PROJECT_ID}
            handover={BASE_HANDOVER}
            localeCode="vi"
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    // Zero raw 24-hex ObjectIds or untranslated enum codes rendered on VI locale
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/\b[a-f0-9]{24}\b/i);
    expect(text).not.toContain("PACKAGE_NOT_ACCEPTED_BY_CURRENT_SUCCESSOR");
    expect(text).not.toContain("AWAITING_ACCEPTANCE");
    // Localized VI overview enums & clarification templates rendered cleanly
    expect(screen.getByText("Đang mở")).toBeInTheDocument();
    expect(screen.getByText("Chờ người kế nhiệm chấp nhận")).toBeInTheDocument();
    expect(screen.getByText(/Chờ chuyển giao/)).toBeInTheDocument();
    expect(
      screen.getAllByText(/Người kế nhiệm hiện tại chưa chấp nhận gói bàn giao/)
        .length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(
        /Cần hành động hoặc làm rõ gì để gỡ điểm nghẽn sẵn sàng/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Cần câu trả lời hoặc bằng chứng bổ sung nào để giải quyết câu hỏi theo dõi đang mở/i,
      ),
    ).toBeInTheDocument();
  });
});
