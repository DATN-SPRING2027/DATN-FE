import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { ApiError } from "@/lib/api-client";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import { useProjectQuery } from "@/lib/queries/projects/useProjects";
import {
  useAddProjectMember,
  useProjectMemberCandidatesQuery,
  useProjectMembersQuery,
} from "@/lib/queries/projects/useProjectMembers";
import { useProjectLeadersQuery } from "@/lib/queries/projects/useProjectLeaders";
import { fetchProjectTasks } from "@/lib/queries/tasks/useTasks";
import * as useHandoversModule from "@/lib/queries/handovers/useHandovers";
import type {
  HandoverDetailDto,
  HandoverResource,
  HandoverSummaryDto,
  PostAcceptanceWorkspaceDto,
} from "@/lib/queries/handovers/handover.types";
import HandoverDetailWorkspace from "../HandoverDetailWorkspace";
import HandoverQaPanel, { buildHandoverQaScopeKey } from "../HandoverQaPanel";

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

vi.mock("@/lib/queries/auth/useAuth", () => ({
  useCurrentUserQuery: vi.fn(),
}));
vi.mock("@/lib/queries/projects/useProjects", () => ({
  useProjectQuery: vi.fn(),
}));
vi.mock("@/lib/queries/projects/useProjectMembers", () => ({
  useProjectMembersQuery: vi.fn(),
  useProjectMemberCandidatesQuery: vi.fn(),
  useAddProjectMember: vi.fn(),
}));
vi.mock("@/lib/queries/projects/useProjectLeaders", () => ({
  useProjectLeadersQuery: vi.fn(),
}));
vi.mock("@/lib/queries/work-notes/useWorkNotes", () => ({
  workNotesApi: {
    listDocuments: vi.fn().mockResolvedValue({ data: [] }),
    listProjectTaskNotes: vi.fn().mockResolvedValue({ data: [] }),
  },
}));
vi.mock("@/lib/queries/tasks/useTasks", () => ({
  taskKeys: {
    projectList: (projectId: string) => ["tasks", projectId],
  },
  fetchProjectTasks: vi.fn().mockResolvedValue({ items: [] }),
}));
vi.mock("@/lib/queries/handovers/useHandovers", () => ({
  handoverKeys: {
    project: (projectId: string) => ["handovers", projectId],
  },
  useHandoverDetailQuery: vi.fn(),
  useDepartingMemberPreviewQuery: vi.fn(() => ({
    data: undefined,
    isPending: false,
    isError: false,
  })),
  useUpdateHandoverMetadataMutation: vi.fn(),
  useSetHandoverSuccessorMutation: vi.fn(),
  useSetHandoverCoordinatorMutation: vi.fn(),
  useCompleteHandoverMutation: vi.fn(),
  useCancelHandoverMutation: vi.fn(),
  useAcceptHandoverPackageMutation: vi.fn(),
  useAcknowledgeHandoverItemMutation: vi.fn(),
  useHandoverItemEvidenceQuery: vi.fn(),
  useSubmitHandoverEvidenceMutation: vi.fn(),
  useReviewHandoverEvidenceMutation: vi.fn(),
  useAcceptOptionalHandoverGapMutation: vi.fn(),
  useHandoverTransfersQuery: vi.fn(),
  useStartHandoverTaskTransferMutation: vi.fn(),
  useReconcileHandoverTaskTransferMutation: vi.fn(),
  useHandoverFollowUpsQuery: vi.fn(),
  useResolveHandoverFollowUpMutation: vi.fn(),
  useHandoverDraftQuery: vi.fn(),
  useReplaceHandoverDraftMutation: vi.fn(),
  useProposeHandoverSourcesMutation: vi.fn(),
  useGenerateHandoverDraftMutation: vi.fn(),
  useHandoverJobQuery: vi.fn(),
  useHandoverCandidatesQuery: vi.fn(),
  useRetryHandoverJobMutation: vi.fn(),
  usePublishHandoverRevisionMutation: vi.fn(),
  useAskHandoverQuestionMutation: vi.fn(),
  useAutoBundleHandoverMutation: vi.fn(),
  usePreflightAutoBundleMutation: vi.fn(),
  useQuickAcceptHandoverMutation: vi.fn(),
  useQuickTransferHandoverTasksMutation: vi.fn(),
}));

const mockedCurrentUser = vi.mocked(useCurrentUserQuery);
const mockedProject = vi.mocked(useProjectQuery);
const mockedMembers = vi.mocked(useProjectMembersQuery);
const mockedLeaders = vi.mocked(useProjectLeadersQuery);
const mockedCandidates = vi.mocked(useProjectMemberCandidatesQuery);
const mockedAddMember = vi.mocked(useAddProjectMember);

const PROJECT_ID = "69e923c77859fd1c702d4c21";
const HANDOVER_ID = "69e923c77859fd1c702d4d01";

function idleMutation() {
  return {
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
  };
}

function makeSummary(
  overrides: Partial<HandoverSummaryDto> = {},
): HandoverSummaryDto {
  return {
    id: HANDOVER_ID,
    projectId: PROJECT_ID,
    teamId: null,
    departingUserId: "user-a",
    assignedLeaderId: "user-d",
    successorUserId: "user-b",
    assignmentVersion: 2,
    title: "Distributed Auth & Token Rotation Handover",
    version: 5,
    status: "OPEN",
    publishedRevisionId: "rev-001",
    draftVersion: 2,
    targetCompletionDate: "2026-11-30T00:00:00.000Z",
    overdue: false,
    createdAt: "2026-10-28T00:00:00.000Z",
    updatedAt: "2026-10-28T03:00:00.000Z",
    ...overrides,
  };
}

function renderDetail() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <HandoverDetailWorkspace
          projectId={PROJECT_ID}
          handoverId={HANDOVER_ID}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return {
    ...result,
    rerenderDetail: () =>
      result.rerender(
        <QueryClientProvider client={queryClient}>
          <NextIntlClientProvider locale="en" messages={messages}>
            <HandoverDetailWorkspace
              projectId={PROJECT_ID}
              handoverId={HANDOVER_ID}
            />
          </NextIntlClientProvider>
        </QueryClientProvider>,
      ),
  };
}

describe("HandoverDetailWorkspace", () => {
  const acceptMutate = vi.fn();
  const ackMutate = vi.fn();
  const reconcileMutate = vi.fn();
  const resolveFollowUpMutate = vi.fn();
  const saveDraftMutate = vi.fn();
  const publishMutate = vi.fn();

  beforeEach(() => {
    acceptMutate.mockReset();
    ackMutate.mockReset();
    reconcileMutate.mockReset();
    resolveFollowUpMutate.mockReset();
    saveDraftMutate.mockReset();
    publishMutate.mockReset();
    vi.mocked(fetchProjectTasks).mockResolvedValue({ items: [] } as never);

    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-b",
        name: "Binh Successor",
        email: "binh@continuum.local",
        organizationId: "org-1",
        roles: ["MEMBER"],
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCurrentUserQuery>);

    mockedProject.mockReturnValue({
      data: {
        id: PROJECT_ID,
        organizationId: "org-1",
        name: "Continuum Core",
        code: "CNTM",
        visibility: "PRIVATE",
        status: "ACTIVE",
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectQuery>);

    mockedMembers.mockReturnValue({
      data: {
        data: [
          {
            id: "m1",
            userId: "user-a",
            projectId: PROJECT_ID,
            role: "MEMBER",
            status: "ACTIVE",
            user: {
              id: "user-a",
              fullName: "An Departing",
              email: "an@continuum.local",
            },
          },
          {
            id: "m2",
            userId: "user-d",
            projectId: PROJECT_ID,
            role: "TEAM_LEADER",
            status: "ACTIVE",
            user: {
              id: "user-d",
              fullName: "Minh Coordinator",
              email: "minh@continuum.local",
            },
          },
          {
            id: "m3",
            userId: "user-b",
            projectId: PROJECT_ID,
            role: "MEMBER",
            status: "ACTIVE",
            user: {
              id: "user-b",
              fullName: "Binh Successor",
              email: "binh@continuum.local",
            },
          },
        ],
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectMembersQuery>);

    mockedCandidates.mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectMemberCandidatesQuery>);

    mockedLeaders.mockReturnValue({
      data: [
        {
          userId: "user-d",
          fullName: "Minh Coordinator",
          email: "minh@continuum.local",
          avatarUrl: null,
          role: "TEAM_LEADER",
          status: "ACTIVE",
        },
      ],
      isSuccess: true,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectLeadersQuery>);

    mockedAddMember.mockReturnValue({
      mutateAsync: vi.fn(),
      reset: vi.fn(),
      isPending: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAddProjectMember>);

    vi.mocked(
      useHandoversModule.useUpdateHandoverMetadataMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useSetHandoverSuccessorMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useSetHandoverCoordinatorMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useCompleteHandoverMutation).mockReturnValue(
      idleMutation() as never,
    );
    vi.mocked(useHandoversModule.useCancelHandoverMutation).mockReturnValue(
      idleMutation() as never,
    );
    vi.mocked(
      useHandoversModule.useAcceptHandoverPackageMutation,
    ).mockReturnValue({
      mutateAsync: acceptMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);
    vi.mocked(
      useHandoversModule.useAcknowledgeHandoverItemMutation,
    ).mockReturnValue({
      mutateAsync: ackMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);
    vi.mocked(useHandoversModule.useHandoverItemEvidenceQuery).mockReturnValue({
      data: { data: [] },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(
      useHandoversModule.useSubmitHandoverEvidenceMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useReviewHandoverEvidenceMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useAcceptOptionalHandoverGapMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useHandoverTransfersQuery).mockReturnValue({
      data: { data: [] },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(
      useHandoversModule.useStartHandoverTaskTransferMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useReconcileHandoverTaskTransferMutation,
    ).mockReturnValue({
      mutateAsync: reconcileMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);
    vi.mocked(useHandoversModule.useHandoverFollowUpsQuery).mockReturnValue({
      data: { pages: [{ data: [], nextCursor: null }], pageParams: [undefined] },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(
      useHandoversModule.useResolveHandoverFollowUpMutation,
    ).mockReturnValue({
      mutateAsync: resolveFollowUpMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);
    vi.mocked(useHandoversModule.useHandoverDraftQuery).mockReturnValue({
      data: {
        draft: {
          handoverId: HANDOVER_ID,
          draftVersion: 1,
          items: [],
          taskIds: [],
          selectedSources: [],
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(
      useHandoversModule.useReplaceHandoverDraftMutation,
    ).mockReturnValue({
      mutateAsync: saveDraftMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);
    vi.mocked(
      useHandoversModule.useProposeHandoverSourcesMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useGenerateHandoverDraftMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useHandoverJobQuery).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useHandoversModule.useHandoverCandidatesQuery).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(
      useHandoversModule.useRetryHandoverJobMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useAutoBundleHandoverMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.usePreflightAutoBundleMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useQuickAcceptHandoverMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.useQuickTransferHandoverTasksMutation,
    ).mockReturnValue(idleMutation() as never);
    vi.mocked(
      useHandoversModule.usePublishHandoverRevisionMutation,
    ).mockReturnValue({
      mutateAsync: publishMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);
    vi.mocked(
      useHandoversModule.useAskHandoverQuestionMutation,
    ).mockReturnValue(idleMutation() as never);
  });

  it("shows partial source coverage on successful AI jobs", () => {
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary({ publishedRevisionId: null }),
          capabilities: ["READ", "MANAGE"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: null,
        },
        etag: '"handover:test:1"',
      },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useHandoversModule.useHandoverJobQuery).mockReturnValue({
      data: {
        id: "job-partial",
        handoverId: HANDOVER_ID,
        kind: "GENERATION",
        state: "SUCCEEDED",
        warnings: ["AI_EVIDENCE_INCOMPLETE"],
        coverage: {
          requestedSources: 2,
          includedSources: [
            {
              kind: "PROJECT_DOCUMENT",
              id: "651a2b3c4d5e6f7a8b9c0d11",
              version: "2",
            },
          ],
          skippedSources: [
            {
              kind: "WORK_REPORT",
              id: "651a2b3c4d5e6f7a8b9c0d22",
              version: "3",
            },
          ],
          truncatedSources: [
            {
              kind: "PROJECT_DOCUMENT",
              id: "651a2b3c4d5e6f7a8b9c0d11",
              version: "2",
            },
          ],
          truncated: true,
        },
      },
      isPending: false,
      isError: false,
    } as never);
    renderDetail();
    fireEvent.click(
      screen.getByRole("button", { name: /open draft & ai assist/i }),
    );
    expect(screen.getByText("Partial source coverage.")).toBeVisible();
    expect(
      screen.getByText(/Some source content was skipped or shortened/),
    ).toBeVisible();
    expect(screen.getByText("Sources used (1):")).toBeVisible();
    expect(screen.getByText("Sources skipped (1):")).toBeVisible();
    expect(screen.getByText("Sources shortened (1):")).toBeVisible();
    expect(
      screen.getAllByText(/PROJECT_DOCUMENT:.*v2/).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/WORK_REPORT:.*v3/)).toBeVisible();
  });

  it("does not infer job coverage from candidate results or draft selection when coverage is unavailable", () => {
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary({ publishedRevisionId: null }),
          capabilities: ["READ", "MANAGE"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: null,
        },
        etag: '"handover:test:1"',
      },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useHandoversModule.useHandoverDraftQuery).mockReturnValue({
      data: {
        draft: {
          handoverId: HANDOVER_ID,
          draftVersion: 1,
          items: [],
          taskIds: [],
          selectedSources: [
            {
              kind: "PROJECT_DOCUMENT",
              id: "651a2b3c4d5e6f7a8b9c0d11",
              version: "1",
            },
          ],
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useHandoversModule.useHandoverJobQuery).mockReturnValue({
      data: {
        id: "job-without-coverage",
        handoverId: HANDOVER_ID,
        kind: "GENERATION",
        state: "SUCCEEDED",
        warnings: ["AI_EVIDENCE_INCOMPLETE"],
      },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useHandoversModule.useHandoverCandidatesQuery).mockReturnValue({
      data: {
        data: [
          {
            source: { kind: "PROJECT_DOCUMENT", id: "candidate-id", version: "1" },
            title: "Candidate report",
            reason: "Matches query",
          },
        ],
      },
      isPending: false,
      isError: false,
    } as never);

    renderDetail();
    fireEvent.click(
      screen.getByRole("button", { name: /open draft & ai assist/i }),
    );

    expect(screen.getByText("Partial source coverage.")).toBeVisible();
    expect(screen.queryAllByText(/Sources (used|skipped|shortened)/)).toHaveLength(0);
  });

  it("shows coverage warnings beside a Q&A answer", async () => {
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary(),
          capabilities: ["READ"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: { id: "rev-001", items: [] },
        },
        etag: '"handover:test:1"',
      },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(
      useHandoversModule.useAskHandoverQuestionMutation,
    ).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockResolvedValue({
        data: {
          answerStatus: "ANSWERED",
          message: "Grounded answer",
          revisionId: "rev-001",
          sections: [],
          warnings: ["AI_EVIDENCE_INCOMPLETE"],
          coverage: {
            requestedSources: 2,
            includedSources: [
              {
                kind: "PROJECT_DOCUMENT",
                id: "651a2b3c4d5e6f7a8b9c0d11",
                version: "1",
              },
            ],
            skippedSources: [
              {
                kind: "KNOWLEDGE_OBJECT",
                id: "651a2b3c4d5e6f7a8b9c0d33",
                version: "2",
              },
            ],
            truncatedSources: [],
            truncated: true,
          },
        },
      }),
    } as never);
    renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /^ask ai$/i }));
    const drawer = screen.getByRole("dialog", {
      name: /ask ai about this handover/i,
    });
    fireEvent.change(within(drawer).getByRole("textbox"), {
      target: { value: "What should I know?" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: /^ask ai$/i }));
    const coveragePill = await within(drawer).findByRole("button", {
      name: /skipped 1\/2 sources/i,
    });
    expect(coveragePill).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(coveragePill);
    expect(coveragePill).toHaveAttribute("aria-expanded", "true");
    expect(within(drawer).getByText(/ai reviewed 1\/2 sources/i)).toBeVisible();
    expect(
      within(drawer).getByText(/sources omitted from context \(1\)/i),
    ).toBeVisible();
    expect(within(drawer).getByText(/knowledge #651a2b/i)).toBeVisible();
  });

  it("enforces fail-closed UNAVAILABLE item placeholder while allowing RECEIVE actions on AVAILABLE items", async () => {
    const detail: HandoverDetailDto = {
      handover: makeSummary(),
      capabilities: ["READ", "RECEIVE"],
      requiredPendingCount: 1,
      canComplete: false,
      publishedRevision: {
        id: "rev-001",
        handoverId: HANDOVER_ID,
        number: 1,
        publishedAt: "2026-10-28T03:00:00.000Z",
        publishedBy: "user-d",
        isCurrent: true,
        items: [
          {
            itemId: "item-avail-01",
            access: "AVAILABLE",
            contentVersion: 1,
            title: "JWT Signing Key Rotation Procedure",
            body: "Rotate keys monthly via Vault transit engine and verify JWKS propagation.",
            isRequired: true,
            evidenceRequired: false,
            requirement: "Verify JWKS cache refresh in staging.",
            sources: [
              { kind: "PROJECT_DOCUMENT", id: "doc-101", version: "3" },
            ],
            citations: [
              {
                source: {
                  kind: "PROJECT_DOCUMENT",
                  id: "doc-101",
                  version: "3",
                },
                locator: { kind: "SECTION", value: "Key Rotation" },
              },
            ],
            contentReview: "CONTENT_APPROVED",
            acknowledgement: "PENDING",
            evidenceReview: "NOT_REQUIRED",
            optionalExceptionAccepted: false,
            sourceState: "CHANGED",
          },
          {
            itemId: "item-secret-99",
            access: "UNAVAILABLE",
          },
        ],
      },
    };

    const resource: HandoverResource = {
      detail,
      etag: `"handover:${HANDOVER_ID}:5"`,
    };

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    acceptMutate.mockResolvedValueOnce({});
    ackMutate.mockResolvedValueOnce({});

    renderDetail();

    expect(
      screen.getByText("JWT Signing Key Rotation Procedure"),
    ).toBeVisible();
    expect(
      screen.getByText(/source updated since snapshot/i),
    ).toBeInTheDocument();

    const unavailableCard = screen.getByTestId(
      "unavailable-item-item-secret-99",
    );
    expect(unavailableCard).toBeVisible();
    expect(unavailableCard).toHaveTextContent(/restricted handover item/i);

    const acceptButton = screen.getByRole("button", {
      name: /accept revision #1/i,
    });
    fireEvent.click(acceptButton);

    await waitFor(() => {
      expect(acceptMutate).toHaveBeenCalledWith({
        etag: `"handover:${HANDOVER_ID}:5"`,
        input: { revisionId: "rev-001" },
      });
    });

    const confirmButton = screen.getByRole("button", {
      name: /confirm understood/i,
    });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(ackMutate).toHaveBeenCalledWith({
        itemId: "item-avail-01",
        etag: `"handover:${HANDOVER_ID}:5"`,
        input: expect.objectContaining({
          revisionId: "rev-001",
          contentVersion: 1,
          assignmentVersion: 2,
          decision: "UNDERSTOOD",
        }),
      });
    });
  });

  it("displays unresolved transfer fence warning banner on UNKNOWN batch and triggers reconciliation", async () => {
    const resource: HandoverResource = {
      detail: {
        handover: makeSummary(),
        capabilities: ["READ", "MANAGE", "TRANSFER"],
        requiredPendingCount: 0,
        canComplete: false,
        publishedRevision: {
          id: "rev-001",
          handoverId: HANDOVER_ID,
          number: 1,
          publishedAt: "2026-10-28T03:00:00.000Z",
          publishedBy: "user-d",
          isCurrent: true,
          items: [],
        },
      },
      etag: `"handover:${HANDOVER_ID}:5"`,
    };

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    vi.mocked(useHandoversModule.useHandoverTransfersQuery).mockReturnValue({
      data: {
        data: [
          {
            id: "tr-batch-01",
            handoverId: HANDOVER_ID,
            revisionId: "rev-001",
            successorUserId: "user-b",
            assignmentVersion: 2,
            state: "UNKNOWN",
            tasks: [
              {
                taskId: "task-77",
                intentId: "intent-77",
                state: "UNKNOWN",
                expectedTaskVersion: 3,
                committedTaskVersion: null,
                safeErrorCode: "TASK_TIMEOUT",
              },
            ],
          },
        ],
      },
      isPending: false,
      isError: false,
    } as never);

    reconcileMutate.mockResolvedValueOnce({});

    renderDetail();

    fireEvent.click(
      screen.getByRole("button", { name: /open detailed reconciliation/i }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /unresolved task transfer fence active/i,
    );

    const reconcileBtn = screen.getByRole("button", {
      name: /reconcile status/i,
    });
    fireEvent.click(reconcileBtn);

    await waitFor(() => {
      expect(reconcileMutate).toHaveBeenCalledWith({
        transferId: "tr-batch-01",
        etag: `"handover:${HANDOVER_ID}:5"`,
        input: { transferId: "tr-batch-01" },
      });
    });
  });

  it("resolves post-completion follow-up with independent follow-up ETag", async () => {
    const resource: HandoverResource = {
      detail: {
        handover: makeSummary({ status: "COMPLETED" }),
        capabilities: ["READ", "FOLLOW_UP"],
        requiredPendingCount: 0,
        canComplete: false,
        publishedRevision: {
          id: "rev-001",
          handoverId: HANDOVER_ID,
          number: 1,
          publishedAt: "2026-10-28T03:00:00.000Z",
          publishedBy: "user-d",
          isCurrent: true,
          items: [],
        },
      },
      etag: `"handover:${HANDOVER_ID}:6"`,
    };

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    const fetchNextPage = vi.fn();
    const followUpsMock = vi.mocked(useHandoversModule.useHandoverFollowUpsQuery);
    followUpsMock.mockReturnValue({
      data: {
        pages: [
          {
            data: [
              {
                id: "fu-88",
                handoverId: HANDOVER_ID,
                revisionId: "rev-001",
                itemId: "item-opt-2",
                ownerUserId: "user-b",
                dueAt: "2026-12-05T00:00:00.000Z",
                reason: "Archive legacy Grafana alert dashboard",
                status: "OPEN",
                version: 1,
                resolvedAt: null,
              },
            ],
            nextCursor: null,
          },
        ],
        pageParams: [undefined],
      },
      isPending: false,
      isError: false,
    } as never);

    resolveFollowUpMutate.mockResolvedValueOnce({});

    const nextPageResult = followUpsMock.getMockImplementation()!(PROJECT_ID, HANDOVER_ID);
    followUpsMock.mockReturnValue({
      data: {
        pages: [{ data: [], nextCursor: "next" }],
        pageParams: [undefined],
      },
      isPending: false,
      isError: false,
      hasNextPage: true,
      fetchNextPage,
    } as never);

    const { rerenderDetail } = renderDetail();

    fireEvent.click(screen.getByRole("button", { name: /freeze & follow-ups/i }));
    fireEvent.click(screen.getByRole("button", { name: /load more follow-ups/i }));
    expect(fetchNextPage).toHaveBeenCalledWith({ cancelRefetch: false });

    followUpsMock.mockReturnValue(nextPageResult);
    rerenderDetail();
    expect(
      screen.getByText("Archive legacy Grafana alert dashboard"),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /resolve follow-up/i }));
    fireEvent.change(
      screen.getByPlaceholderText(/describe how the knowledge gap was closed/i),
      {
        target: {
          value: "Legacy dashboard archived and documented in runbook v4.",
        },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: /mark resolved/i }));

    await waitFor(() => {
      expect(resolveFollowUpMutate).toHaveBeenCalledWith({
        followupId: "fu-88",
        followupEtag: '"handover-followup:fu-88:1"',
        input: {
          resolutionNote:
            "Legacy dashboard archived and documented in runbook v4.",
          references: [],
        },
      });
    });
  });

  it("uses server draft contentVersion when publishing after multiple draft saves instead of published + 1 (F07)", async () => {
    const srcDoc = {
      kind: "PROJECT_DOCUMENT" as const,
      id: "69e923c77859fd1c702d4f01",
      version: "2",
    };

    const resource: HandoverResource = {
      detail: {
        handover: makeSummary({ draftVersion: 4 }),
        capabilities: ["READ", "MANAGE"],
        requiredPendingCount: 1,
        canComplete: false,
        publishedRevision: {
          id: "rev-001",
          handoverId: HANDOVER_ID,
          number: 1,
          publishedAt: "2026-10-28T03:00:00.000Z",
          publishedBy: "user-d",
          isCurrent: true,
          items: [
            {
              itemId: "item-edited-twice",
              access: "AVAILABLE",
              contentVersion: 1,
              title: "Canary Rollout Gate",
              body: "Old v1 body.",
              isRequired: true,
              evidenceRequired: false,
              requirement: "Confirm v1 gate.",
              sources: [srcDoc],
              citations: [
                {
                  source: srcDoc,
                  locator: { kind: "SECTION", value: "Rollout" },
                },
              ],
              contentReview: "CONTENT_APPROVED",
              acknowledgement: "UNDERSTOOD",
              evidenceReview: "NOT_REQUIRED",
              optionalExceptionAccepted: false,
              sourceState: "CURRENT",
            },
          ],
        },
      },
      etag: `"handover:${HANDOVER_ID}:7"`,
    };

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    vi.mocked(useHandoversModule.useHandoverDraftQuery).mockReturnValue({
      data: {
        draft: {
          handoverId: HANDOVER_ID,
          draftVersion: 4,
          selectedSources: [srcDoc],
          taskIds: [],
          items: [
            {
              itemId: "item-edited-twice",
              contentVersion: 3,
              title: "Canary Rollout Gate (v3)",
              body: "Edited twice in draft -> server contentVersion is 3.",
              isRequired: true,
              evidenceRequired: false,
              requirement: "Confirm updated v3 canary rollback drill.",
              sources: [srcDoc],
              citations: [
                {
                  source: srcDoc,
                  locator: { kind: "CHUNK", value: "chunk-99a" },
                },
              ],
            },
          ],
        },
        etag: `"handover:${HANDOVER_ID}:7"`,
      },
      isPending: false,
      isError: false,
    } as never);

    publishMutate.mockResolvedValueOnce({
      data: { revisionId: "rev-002" },
    });

    renderDetail();

    fireEvent.click(
      screen.getByRole("button", { name: /^advanced mode$/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /draft & ai assist/i }));
    fireEvent.click(
      screen.getByRole("button", { name: /review & publish revision/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /publish snapshot/i }));

    await waitFor(() => {
      expect(publishMutate).toHaveBeenCalledWith({
        etag: `"handover:${HANDOVER_ID}:7"`,
        input: expect.objectContaining({
          expectedDraftVersion: 4,
          itemReviews: [
            expect.objectContaining({
              itemId: "item-edited-twice",
              contentVersion: 3,
              impact: "CHANGED",
              decision: "CONTENT_APPROVED",
            }),
          ],
        }),
      });
    });
  });

  it("preserves CHUNK/PAGE/LINE multi-locator citations when saving draft and blocks empty locator on newly linked sources (F08)", async () => {
    const srcDoc = {
      kind: "PROJECT_DOCUMENT" as const,
      id: "69e923c77859fd1c702d4f11",
      version: "3",
    };
    const srcKo = {
      kind: "KNOWLEDGE_OBJECT" as const,
      id: "69e923c77859fd1c702d4f22",
      version: "1",
    };
    const srcReport = {
      kind: "WORK_REPORT" as const,
      id: "69e923c77859fd1c702d4f33",
      version: "2",
    };

    const originalCitations = [
      {
        source: srcDoc,
        locator: { kind: "CHUNK" as const, value: "chunk-uuid-42" },
      },
      {
        source: srcDoc,
        locator: { kind: "PAGE" as const, value: "14" },
      },
      {
        source: srcKo,
        locator: { kind: "LINE" as const, value: "88-104" },
      },
    ];

    const resource: HandoverResource = {
      detail: {
        handover: makeSummary({ publishedRevisionId: null, draftVersion: 2 }),
        capabilities: ["READ", "MANAGE"],
        requiredPendingCount: 0,
        canComplete: false,
        publishedRevision: null,
      },
      etag: `"handover:${HANDOVER_ID}:8"`,
    };

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    vi.mocked(useHandoversModule.useHandoverDraftQuery).mockReturnValue({
      data: {
        draft: {
          handoverId: HANDOVER_ID,
          draftVersion: 2,
          selectedSources: [srcDoc, srcKo, srcReport],
          taskIds: [],
          items: [
            {
              itemId: "item-ai-provenance",
              contentVersion: 2,
              title: "Outbox Idempotency Fence",
              body: "Ensure outbox deduplication keys match task operation IDs.",
              isRequired: true,
              evidenceRequired: true,
              requirement: "Demonstrate duplicate delivery handling.",
              sources: [srcDoc, srcKo],
              citations: originalCitations,
            },
          ],
        },
        etag: `"handover:${HANDOVER_ID}:8"`,
      },
      isPending: false,
      isError: false,
    } as never);

    saveDraftMutate.mockResolvedValue({
      data: { version: 9 },
    });

    renderDetail();

    // publishedRevision is null + MANAGE capability -> opens Draft tab automatically (or click tab)
    fireEvent.click(screen.getByRole("button", { name: /draft & ai assist/i }));

    // Toggle ONLY the Required checkbox without touching citations
    const requiredCheckbox = screen.getByLabelText(
      /required \/ critical \(blocks completion\)/i,
    );
    fireEvent.click(requiredCheckbox);

    fireEvent.click(screen.getByRole("button", { name: /save draft/i }));

    await waitFor(() => {
      expect(saveDraftMutate).toHaveBeenCalledTimes(1);
    });

    expect(saveDraftMutate).toHaveBeenCalledWith({
      etag: `"handover:${HANDOVER_ID}:8"`,
      input: {
        expectedDraftVersion: 2,
        selectedSources: [srcDoc, srcKo, srcReport],
        taskIds: [],
        items: [
          {
            itemId: "item-ai-provenance",
            title: "Outbox Idempotency Fence",
            body: "Ensure outbox deduplication keys match task operation IDs.",
            requirement: "Demonstrate duplicate delivery handling.",
            isRequired: false,
            evidenceRequired: true,
            sources: [srcDoc, srcKo],
            citations: originalCitations,
          },
        ],
      },
    });

    // Now link the 3rd source (srcReport) -> must NOT fabricate a fake locator; saving without locator fails validation
    const reportCheckbox = screen.getByLabelText(/WORK_REPORT:69e923…4f33/i);
    fireEvent.click(reportCheckbox);
    fireEvent.click(screen.getByRole("button", { name: /save draft/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /provide a non-empty citation locator for every linked official source/i,
    );
    expect(saveDraftMutate).toHaveBeenCalledTimes(1);

    // Fill concrete locator for citation #4 and save -> all 4 citations preserved accurately
    fireEvent.change(screen.getByLabelText("Citation 4 locator kind"), {
      target: { value: "SECTION" },
    });
    fireEvent.change(screen.getByLabelText("Citation 4 locator value"), {
      target: { value: "Weekly Incident Summary" },
    });

    fireEvent.click(screen.getByRole("button", { name: /save draft/i }));

    await waitFor(() => {
      expect(saveDraftMutate).toHaveBeenCalledTimes(2);
    });
    expect(saveDraftMutate).toHaveBeenNthCalledWith(2, {
      etag: `"handover:${HANDOVER_ID}:8"`,
      input: expect.objectContaining({
        items: [
          expect.objectContaining({
            sources: [srcDoc, srcKo, srcReport],
            citations: [
              ...originalCitations,
              {
                source: srcReport,
                locator: { kind: "SECTION", value: "Weekly Incident Summary" },
              },
            ],
          }),
        ],
      }),
    });
  });
  it("auto-adds an Organization colleague to the project before saving Successor (B) in Set Successor modal", async () => {
    const callOrder: string[] = [];
    const addMemberMutate = vi.fn().mockImplementation(async (uid: string) => {
      callOrder.push(`addMember:${uid}`);
      return { id: "mem-new", userId: uid, status: "ACTIVE" };
    });
    const setSuccessorMutate = vi.fn().mockImplementation(async () => {
      callOrder.push("setSuccessor");
      return { data: { version: 6 } };
    });

    mockedAddMember.mockReturnValue({
      mutateAsync: addMemberMutate,
      reset: vi.fn(),
      isPending: false,
      isError: false,
      error: null,
    } as never);

    vi.mocked(
      useHandoversModule.useSetHandoverSuccessorMutation,
    ).mockReturnValue({
      mutateAsync: setSuccessorMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);

    mockedCandidates.mockReturnValue({
      data: [
        {
          userId: "org-colleague-77",
          email: "newcomer@continuum.local",
          fullName: "Phuc Org Newcomer",
          avatarUrl: null,
          organizationMembershipStatus: "ACTIVE",
          isProjectMember: false,
        },
      ],
      isPending: false,
      isError: false,
    } as never);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary({ successorUserId: null }),
          capabilities: ["READ", "MANAGE"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: null,
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    fireEvent.click(screen.getByRole("button", { name: /set successor \(b\)/i }));

    fireEvent.click(
      screen.getByRole("combobox", { name: /successor recipient \(b\)/i }),
    );
    const listbox = screen.getByRole("listbox");
    const orgOpt = within(listbox).getByRole("option", {
      name: /phuc org newcomer/i,
    });
    expect(orgOpt).toHaveTextContent(/org member · auto-add/i);
    fireEvent.click(orgOpt);

    fireEvent.change(
      screen.getByLabelText(/reason for assignment change/i),
      { target: { value: "Onboarding Phuc from platform org team." } },
    );

    fireEvent.click(screen.getByRole("button", { name: /save successor/i }));

    await waitFor(() => {
      expect(setSuccessorMutate).toHaveBeenCalledTimes(1);
    });

    expect(callOrder).toEqual([
      "addMember:org-colleague-77",
      "setSuccessor",
    ]);
    expect(setSuccessorMutate).toHaveBeenCalledWith({
      etag: `"handover:${HANDOVER_ID}:5"`,
      input: {
        successorUserId: "org-colleague-77",
        reason: "Onboarding Phuc from platform org team.",
      },
    });
  });

  it("tucks destructive Cancel Handover inside the More actions menu and displays viewer role badge", async () => {
    const cancelMutate = vi.fn().mockResolvedValue({ data: { status: "CANCELLED" } });
    vi.mocked(useHandoversModule.useCancelHandoverMutation).mockReturnValue({
      mutateAsync: cancelMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);

    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-d",
        name: "Minh Coordinator",
        email: "minh@continuum.local",
        organizationId: "org-1",
        roles: ["TEAM_LEADER"],
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCurrentUserQuery>);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary({ publishedRevisionId: null }),
          capabilities: ["READ", "MANAGE", "REVIEW"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: null,
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    expect(screen.getByText(/you · coordinator \(d\)/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^cancel handover$/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /more handover actions/i }),
    );
    const menu = screen.getByRole("menu", { name: /more handover actions/i });
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: /cancel handover/i }),
    );

    const dialog = screen.getByRole("dialog", {
      name: /cancel knowledge handover/i,
    });
    fireEvent.change(within(dialog).getByLabelText(/cancellation reason/i), {
      target: { value: "Transition merged into sprint Q4 consolidation." },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /confirm cancellation/i }),
    );

    await waitFor(() => {
      expect(cancelMutate).toHaveBeenCalledWith({
        etag: `"handover:${HANDOVER_ID}:5"`,
        input: { reason: "Transition merged into sprint Q4 consolidation." },
      });
    });
  });

  it("filters Candidate Tasks by Active/Selected/All scopes and search query in Draft & AI Assist", async () => {
    vi.mocked(fetchProjectTasks).mockResolvedValue({
      items: [
        {
          id: "task-1",
          key: "FE-1",
          title: "Design core handover workspace",
          status: "IN_PROGRESS",
          version: 3,
        },
        {
          id: "task-2",
          key: "FE-2",
          title: "Legacy auth session cleanup",
          status: "DONE",
          version: 2,
        },
        {
          id: "task-3",
          key: "FE-3",
          title: "Telemetry alert thresholds",
          status: "TODO",
          version: 1,
        },
      ],
    } as never);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary({ publishedRevisionId: null }),
          capabilities: ["READ", "MANAGE"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: null,
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    vi.mocked(useHandoversModule.useHandoverDraftQuery).mockReturnValue({
      data: {
        draft: {
          draftVersion: 0,
          selectedSources: [],
          taskIds: [],
          items: [],
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isError: false,
      error: null,
    } as never);

    renderDetail();

    fireEvent.click(
      screen.getByRole("button", { name: /open draft & ai assist/i }),
    );

    expect(
      await screen.findByText(/design core handover workspace/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/telemetry alert thresholds/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/legacy auth session cleanup/i),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /all \(3\)/i }));
    expect(
      screen.getByText(/legacy auth session cleanup/i),
    ).toBeInTheDocument();

    fireEvent.change(
      screen.getByLabelText(/filter tasks by key or title/i),
      { target: { value: "FE-3" } },
    );
    expect(
      screen.getByText(/telemetry alert thresholds/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/design core handover workspace/i),
    ).not.toBeInTheDocument();
  });

  it("allows an Org Manager with READ-only capability to appoint a verified Project Leader as Coordinator (D) while filtering out regular members", async () => {
    const setCoordMutate = vi.fn().mockResolvedValue({
      data: { version: 6, status: "OPEN" },
    });
    vi.mocked(
      useHandoversModule.useSetHandoverCoordinatorMutation,
    ).mockReturnValue({
      mutateAsync: setCoordMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);

    mockedCurrentUser.mockReturnValue({
      data: {
        id: "org-admin-1",
        name: "Org Admin",
        email: "manager@continuum.ai",
        organizationId: "org-1",
        roles: ["ADMIN"],
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCurrentUserQuery>);

    mockedLeaders.mockReturnValue({
      data: [
        {
          userId: "user-d",
          fullName: "Minh Coordinator",
          email: "minh@continuum.local",
          avatarUrl: null,
          role: "TEAM_LEADER",
          status: "ACTIVE",
        },
        {
          userId: "user-d2",
          fullName: "Lan Backup Leader",
          email: "lan.leader@continuum.local",
          avatarUrl: null,
          role: "TEAM_LEADER",
          status: "ACTIVE",
        },
      ],
      isSuccess: true,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectLeadersQuery>);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary(),
          capabilities: ["READ"],
          requiredPendingCount: 1,
          canComplete: false,
          publishedRevision: {
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [{ itemId: "item-secret-99", access: "UNAVAILABLE" }],
          },
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    // Coordinator Recovery viewer sees only the Published Package tab (not forbidden Tasks/Q&A/Follow-ups tabs)
    const tabsNav = screen.getByRole("navigation", {
      name: /handover workspace sections/i,
    });
    expect(
      within(tabsNav).getByRole("button", { name: /published package/i }),
    ).toBeInTheDocument();
    expect(
      within(tabsNav).queryByRole("button", { name: /task transfers/i }),
    ).not.toBeInTheDocument();
    expect(
      within(tabsNav).queryByRole("button", { name: /follow-ups/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: /change coordinator \(d\)/i })[0]!,
    );

    const coordCombobox = screen.getByRole("combobox", {
      name: /coordinator leader \(d\)/i,
    });
    fireEvent.click(coordCombobox);

    const listbox = screen.getByRole("listbox");
    expect(
      within(listbox).queryByRole("option", { name: /an departing/i }),
    ).not.toBeInTheDocument();
    expect(
      within(listbox).queryByRole("option", { name: /binh successor/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(listbox).getByRole("option", { name: /lan backup leader/i }),
    );
    fireEvent.change(screen.getByLabelText(/appointment reason/i), {
      target: { value: "Reassigning coordinator to backup Project Leader Lan." },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /confirm coordinator/i }),
    );

    await waitFor(() => {
      expect(setCoordMutate).toHaveBeenCalledWith({
        etag: `"handover:${HANDOVER_ID}:5"`,
        input: {
          assignedLeaderId: "user-d2",
          reason: "Reassigning coordinator to backup Project Leader Lan.",
        },
      });
    });
  });
  it.each([
    ["user-a", "INACTIVE", false],
    ["user-b", "INACTIVE", false],
    ["user-a", "ACTIVE", true],
    ["user-b", "ACTIVE", true],
  ] as const)(
    "uses current %s membership (%s) for participant tabs",
    (userId, status, canReadContent) => {
      mockedCurrentUser.mockReturnValue({
        data: {
          id: userId,
          name: "Participant Manager",
          email: "manager@continuum.local",
          organizationId: "org-1",
          roles: ["ADMIN"],
        },
        isPending: false,
        isError: false,
      } as never);
      mockedMembers.mockReturnValue({
        data: {
          data: [
            {
              id: "participant-membership",
              userId,
              projectId: PROJECT_ID,
              status,
              joinedAt: "2026-10-01T00:00:00.000Z",
            },
          ],
        },
        isPending: false,
        isError: false,
      } as never);
      vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
        data: {
          detail: {
            handover: makeSummary(),
            capabilities: ["READ"],
            requiredPendingCount: 1,
            canComplete: false,
            publishedRevision: {
              id: "rev-001",
              handoverId: HANDOVER_ID,
              number: 1,
              publishedAt: "2026-10-28T03:00:00.000Z",
              publishedBy: "user-d",
              isCurrent: true,
              items: [{ itemId: "item-secret-99", access: "UNAVAILABLE" }],
            },
          },
          etag: `"handover:${HANDOVER_ID}:5"`,
        },
        isPending: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as never);
      renderDetail();
      if (canReadContent) {
        fireEvent.click(
          screen.getByRole("button", {
            name: /^advanced mode$/i,
          }),
        );
      }
      const nav = screen.getByRole("navigation", {
        name: /handover workspace sections/i,
      });
      expect(
        within(nav).getByRole("button", { name: /published package/i }),
      ).toBeInTheDocument();
      for (const name of [/task transfers/i, /q&a/i, /follow-ups/i]) {
        const tab = within(nav).queryByRole("button", { name });
        if (canReadContent) expect(tab).toBeInTheDocument();
        else expect(tab).not.toBeInTheDocument();
      }
    },
  );

  it("renders the minimalist 4-step stepper by default, locks Step 3 until B accepts, and shows Task-Note-only notice inside the Q&A drawer", () => {
    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-d",
        name: "Minh Coordinator",
        email: "minh@continuum.local",
        organizationId: "org-1",
        roles: ["TEAM_LEADER"],
      },
      isPending: false,
      isError: false,
    } as never);

    vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue({
      data: {
        projectId: PROJECT_ID,
        departingUserId: "user-a",
        relatedProjects: [],
        tasks: [
          {
            id: "task-open-1",
            key: "FE-10",
            title: "Finish handover checklist",
            status: "IN_PROGRESS",
            priority: "HIGH",
          },
        ],
        sources: [
          {
            kind: "TASK_NOTE",
            id: "note-only-1",
            version: "1",
            title: "Informal task note only",
          },
        ],
      },
      isPending: false,
      isError: false,
    } as never);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary(),
          capabilities: ["READ", "MANAGE"],
          requiredPendingCount: 1,
          canComplete: false,
          publishedRevision: {
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [],
          },
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    // Default Simple Mode shows the 4-step stepper and hides technical Epoch noise
    const stepperNav = screen.getByRole("navigation", {
      name: /handover progress steps/i,
    });
    expect(within(stepperNav).getAllByRole("button")).toHaveLength(4);
    expect(screen.queryByText(/epoch #2/i)).not.toBeInTheDocument();

    // Navigating to Step 3 before B accepts displays the SEC-AUTH-009 lock card and hides Quick Transfer
    fireEvent.click(
      within(stepperNav).getByRole("button", { name: /transfer tasks/i }),
    );
    expect(screen.getByText(/locked until step 2 is confirmed/i)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /confirm transfer of/i }),
    ).not.toBeInTheDocument();

    // Opening the single Ask AI drawer renders the Task-Note-only guidance banner
    fireEvent.click(screen.getByRole("button", { name: /^ask ai$/i }));
    const drawer = screen.getByRole("dialog", {
      name: /ask ai about this handover/i,
    });
    expect(
      within(drawer).getByText(/only contains task notes/i),
    ).toBeVisible();
    fireEvent.click(
      within(drawer).getByRole("button", { name: /close ai assistant/i }),
    );
    expect(
      screen.queryByRole("dialog", { name: /ask ai about this handover/i }),
    ).not.toBeInTheDocument();

    // Toggling Advanced mode reveals full Governance V2 tabs + Epoch metadata
    fireEvent.click(
      screen.getByRole("button", { name: /^advanced mode$/i }),
    );
    expect(screen.getByText(/epoch #2/i)).toBeVisible();
    expect(
      screen.getByRole("navigation", { name: /handover workspace sections/i }),
    ).toBeVisible();
  });

  it("unlocks Step 3 Quick Transfer once TRANSFER capability is granted after B accepts", () => {
    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-d",
        name: "Minh Coordinator",
        email: "minh@continuum.local",
        organizationId: "org-1",
        roles: ["TEAM_LEADER"],
      },
      isPending: false,
      isError: false,
    } as never);

    vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue({
      data: {
        projectId: PROJECT_ID,
        departingUserId: "user-a",
        relatedProjects: [],
        tasks: [
          {
            id: "task-open-1",
            key: "FE-10",
            title: "Finish handover checklist",
            status: "IN_PROGRESS",
            priority: "HIGH",
          },
        ],
        sources: [],
      },
      isPending: false,
      isError: false,
    } as never);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary(),
          capabilities: ["READ", "MANAGE", "TRANSFER"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: {
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [],
          },
          taskTransfer: {
            selectedCount: 1,
            verifiedCount: 0,
            blockingCount: 0,
            isComplete: false,
          },
        },
        etag: `"handover:${HANDOVER_ID}:6"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    // Auto-lands directly on Step 3 because Step 1 & Step 2 are done and 1 task remains!
    expect(
      screen.getByRole("button", {
        name: /confirm transfer of 1 unfinished task/i,
      }),
    ).toBeVisible();
  });

  it("bases the Task-Notes-only Q&A drawer banner on the viewer's qaSourceScope and never falsely warns Leader when WORK_REPORT is readable", () => {
    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-d",
        name: "Minh Coordinator",
        email: "minh@continuum.local",
        organizationId: "org-1",
        roles: ["TEAM_LEADER"],
      },
      isPending: false,
      isError: false,
    } as never);

    const makeDetailWithScope = (
      qaSourceScope?: HandoverDetailDto["qaSourceScope"],
    ): HandoverResource => ({
      detail: {
        handover: makeSummary(),
        capabilities: ["READ", "MANAGE", "REVIEW", "FOLLOW_UP"],
        requiredPendingCount: 0,
        canComplete: false,
        qaSourceScope,
        publishedRevision: {
          id: "rev-001",
          handoverId: HANDOVER_ID,
          number: 1,
          publishedAt: "2026-10-28T03:00:00.000Z",
          publishedBy: "user-d",
          isCurrent: true,
          items: [
            {
              itemId: "item-1",
              access: "AVAILABLE",
              contentVersion: 1,
              title: "Successor-safe Auto Summary",
              body: "Summary omitting leader-only report",
              isRequired: true,
              evidenceRequired: false,
              requirement: "Confirm receipt",
              sources: [
                {
                  kind: "TASK_NOTE",
                  id: "69e923c77859fd1c702d4f01",
                  version: "1",
                },
              ],
              citations: [],
              contentReview: "CONTENT_APPROVED",
              acknowledgement: "PENDING",
              evidenceReview: "NOT_REQUIRED",
              optionalExceptionAccepted: false,
              sourceState: "CURRENT",
            },
          ],
        },
      },
      etag: `"handover:${HANDOVER_ID}:5"`,
    });

    // 1. Leader CAN read WORK_REPORT in revision.selectedSources -> qaSourceScope.officialReadableCount === 1 -> banner MUST NOT show
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: makeDetailWithScope({
        officialReadableCount: 1,
        taskNoteReadableCount: 1,
      }),
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    const first = renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /^ask ai$/i }));
    const firstDrawer = screen.getByRole("dialog", {
      name: /ask ai about this handover/i,
    });
    expect(
      within(firstDrawer).queryByText(/only contains task notes/i),
    ).not.toBeInTheDocument();
    first.unmount();

    // 2. When viewer has 0 official readable sources and >=1 readable TASK_NOTE -> banner DOES show
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: makeDetailWithScope({
        officialReadableCount: 0,
        taskNoteReadableCount: 1,
      }),
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    const second = renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /^ask ai$/i }));
    const secondDrawer = screen.getByRole("dialog", {
      name: /ask ai about this handover/i,
    });
    expect(
      within(secondDrawer).getByText(/only contains task notes/i),
    ).toBeVisible();
    second.unmount();

    // 3. Legacy fallback (no qaSourceScope) when preview includes a WORK_REPORT -> banner MUST NOT show
    vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue({
      data: {
        departingUserId: "user-a",
        relatedProjects: [],
        tasks: [],
        sources: [
          {
            kind: "TASK_NOTE",
            id: "69e923c77859fd1c702d4f01",
            version: "1",
            title: "Task Note",
            summary: "",
          },
          {
            kind: "WORK_REPORT",
            id: "69e923c77859fd1c702d4f02",
            version: "1",
            title: "Weekly Executive Report",
            summary: "",
          },
        ],
      },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: makeDetailWithScope(undefined),
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /^ask ai$/i }));
    const thirdDrawer = screen.getByRole("dialog", {
      name: /ask ai about this handover/i,
    });
    expect(
      within(thirdDrawer).queryByText(/only contains task notes/i),
    ).not.toBeInTheDocument();
  });

  it("disables live departing-member preview after publish and renders immutable snapshot items in Step 2", () => {
    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-d",
        name: "Minh Coordinator",
        email: "minh@continuum.local",
        organizationId: "org-1",
        roles: ["MEMBER"],
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCurrentUserQuery>);

    vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue({
      data: {
        departingUserId: "user-a",
        relatedProjects: [],
        tasks: [
          {
            id: "live-task-999",
            key: "LIVE-999",
            title: "Post-publish live drift task should never appear",
            status: "IN_PROGRESS",
            priority: "HIGH",
            version: 1,
            updatedAt: "2026-11-01T00:00:00.000Z",
          },
        ],
        sources: [
          {
            kind: "PROJECT_DOCUMENT",
            id: "live-doc-999",
            version: "9",
            title: "Live unpinned doc should never appear",
            summary: "",
          },
        ],
      },
      isPending: false,
      isError: false,
    } as never);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary({ publishedRevisionId: "rev-pinned-1" }),
          capabilities: ["READ", "MANAGE"],
          requiredPendingCount: 1,
          canComplete: false,
          taskTransfer: { selectedCount: 1, verifiedCount: 0 },
          publishedRevision: {
            id: "rev-pinned-1",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [
              {
                access: "AVAILABLE",
                itemId: "item-pinned-1",
                title: "Pinned OAuth Rotation Snapshot",
                body: "Immutable body text",
                requirement: "Review pinned rotation runbook",
                isRequired: true,
                evidenceRequired: false,
                contentVersion: 1,
                contentReview: "CONTENT_APPROVED",
                sourceState: "UNCHANGED",
                acknowledgement: "PENDING",
                evidenceReview: "NOT_REQUIRED",
                optionalExceptionAccepted: false,
                sources: [
                  { kind: "PROJECT_DOCUMENT", id: "doc-pinned-1", version: "2" },
                ],
                citations: [
                  {
                    source: { kind: "PROJECT_DOCUMENT", id: "doc-pinned-1", version: "2" },
                    locator: { kind: "SECTION", value: "Rotation" },
                  },
                ],
              },
            ],
          },
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    expect(
      vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery),
    ).toHaveBeenCalledWith(PROJECT_ID, "user-a", { enabled: false });
    expect(
      screen.getByText("Pinned OAuth Rotation Snapshot"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/live unpinned doc should never appear/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/post-publish live drift task should never appear/i),
    ).not.toBeInTheDocument();
  });

  it("waits for an active answer before submitting the next task prompt", async () => {
    let finishFirst!: (value: unknown) => void;
    const answer = {
      data: {
        revisionId: "rev-001",
        answerStatus: "ANSWERED",
        message: "Review the pinned runbook.",
        sections: [],
      },
    };
    const askMutate = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => {
        finishFirst = resolve;
      }))
      .mockResolvedValueOnce(answer);
    vi.mocked(useHandoversModule.useAskHandoverQuestionMutation).mockReturnValue({
      mutateAsync: askMutate,
    } as never);

    const handover = makeSummary({ publishedRevisionId: "rev-001" });
    const scopeKey = buildHandoverQaScopeKey(handover);
    const panel = (id: number, text: string) => (
      <NextIntlClientProvider locale="en" messages={messages}>
        <HandoverQaPanel projectId={PROJECT_ID} handover={handover}
          queuedPrompt={{ id, text, scopeKey }} />
      </NextIntlClientProvider>
    );
    const { rerender } = render(panel(1, "What is the progress?"));
    expect(askMutate).toHaveBeenCalledTimes(1);

    rerender(panel(2, "What are the blockers?"));
    expect(askMutate).toHaveBeenCalledTimes(1);
    finishFirst(answer);

    await waitFor(() => expect(askMutate).toHaveBeenCalledTimes(2));
    expect(askMutate).toHaveBeenLastCalledWith(
      expect.objectContaining({ question: "What are the blockers?" }),
    );
    await waitFor(() => expect(screen.getByText("What are the blockers?")).toBeVisible());
  });

  it("preserves Ask AI Q&A answer across drawer close/reopen for same scope, supports Retry on error, resets on revision change, traps focus, and returns focus on Escape", async () => {
    const askMutate = vi
      .fn()
      .mockRejectedValueOnce(new Error("Gateway timed out"))
      .mockResolvedValueOnce({
        data: {
          revisionId: "rev-001",
          answerStatus: "ANSWERED",
          message: "Use the pinned rotation runbook in section 2.",
          sections: [
            {
              title: "Key Rotation",
              text: "Rotate signing keys every 30 days.",
              citations: [
                {
                  source: { kind: "PROJECT_DOCUMENT", id: "doc-01", version: "1" },
                  locator: { kind: "SECTION", value: "Key Rotation" },
                },
              ],
            },
          ],
        },
      });
    vi.mocked(useHandoversModule.useAskHandoverQuestionMutation).mockReturnValue({
      mutateAsync: askMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);

    const makeDetailForRevision = (revisionId: string): HandoverResource => ({
      detail: {
        handover: makeSummary({ publishedRevisionId: revisionId }),
        capabilities: ["READ", "MANAGE"],
        requiredPendingCount: 0,
        canComplete: false,
        qaSourceScope: { officialReadableCount: 1, taskNoteReadableCount: 0 },
        publishedRevision: {
          id: revisionId,
          handoverId: HANDOVER_ID,
          number: revisionId === "rev-001" ? 1 : 2,
          publishedAt: "2026-10-28T03:00:00.000Z",
          publishedBy: "user-d",
          isCurrent: true,
          items: [],
        },
      },
      etag: `"handover:${HANDOVER_ID}:5"`,
    });

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: makeDetailForRevision("rev-001"),
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    const { rerenderDetail } = renderDetail();

    const askBtn = screen.getByRole("button", { name: /^ask ai$/i });
    askBtn.focus();
    fireEvent.click(askBtn);

    const drawer = screen.getByRole("dialog", {
      name: /ask ai about this handover/i,
    });
    const chatRoot = drawer.querySelector("[data-qa-variant='chat']");
    expect(chatRoot).not.toBeNull();
    expect(chatRoot).toHaveAttribute("data-actor-role", "COORDINATOR");
    expect(
      within(drawer).getByText("Verify package coverage & readiness"),
    ).toBeVisible();

    const textarea = within(drawer).getByLabelText(/your question/i);
    fireEvent.change(textarea, {
      target: { value: "How often should signing keys rotate?" },
    });
    fireEvent.click(within(drawer).getByRole("button", { name: /^ask ai$/i }));

    // 1st attempt fails -> explicit Retry button appears inside alert
    const errorAlert = await within(drawer).findByRole("alert");
    expect(errorAlert).toHaveTextContent(/gateway timed out/i);
    fireEvent.click(within(errorAlert).getByRole("button", { name: /retry/i }));

    // 2nd attempt succeeds -> answer is displayed
    expect(
      await within(drawer).findByText(/rotate signing keys every 30 days/i),
    ).toBeVisible();

    // Tab & Shift+Tab stay trapped inside the open Q&A drawer dialog
    const closeDrawerBtn = within(drawer).getByRole("button", {
      name: /close ai assistant/i,
    });
    closeDrawerBtn.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(drawer).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).not.toBe(closeDrawerBtn);
    const lastFocusable = document.activeElement as HTMLElement;
    fireEvent.keyDown(document, { key: "Tab", shiftKey: false });
    expect(document.activeElement).toBe(closeDrawerBtn);
    expect(lastFocusable).not.toBe(closeDrawerBtn);

    // Close via Escape -> drawer unmounts AND focus returns to opener button
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: /ask ai about this handover/i }),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(askBtn);

    // Reopen drawer within same revision+epoch -> answer is STILL preserved!
    fireEvent.click(askBtn);
    const reopenedDrawer = screen.getByRole("dialog", {
      name: /ask ai about this handover/i,
    });
    expect(
      within(reopenedDrawer).getByText(/rotate signing keys every 30 days/i),
    ).toBeVisible();

    // Revision changes -> previous revision's answer is automatically cleared
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: makeDetailForRevision("rev-002"),
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    rerenderDetail();
    expect(
      within(
        screen.getByRole("dialog", { name: /ask ai about this handover/i }),
      ).queryByText(/rotate signing keys every 30 days/i),
    ).not.toBeInTheDocument();
  });

  it("unifies Coordinator D Q&A to variant='chat' with actorRole='COORDINATOR' across Drawer and Advanced Q&A tab, preserves state across tab switches, and resets on userId change or 403 revocation", async () => {
    const askMutate = vi.fn().mockResolvedValue({
      data: {
        revisionId: "rev-001",
        answerStatus: "ANSWERED",
        message: "Answered from authorized published handover sources.",
        sections: [
          {
            text: "Verify **DR-01** runbook checklist and ensure `2/2` evidence items are approved.",
            citations: [
              {
                source: { kind: "PROJECT_DOCUMENT", id: "doc-01", version: "2" },
                locator: { kind: "SECTION", value: "Checklist" },
              },
            ],
            groundedInPackageContext: true,
          },
        ],
      },
    });
    vi.mocked(useHandoversModule.useAskHandoverQuestionMutation).mockReturnValue({
      mutateAsync: askMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);

    const resource: HandoverResource = {
      detail: {
        handover: makeSummary({ publishedRevisionId: "rev-001" }),
        capabilities: ["READ", "MANAGE", "REVIEW"],
        requiredPendingCount: 1,
        canComplete: false,
        qaSourceScope: { officialReadableCount: 2, taskNoteReadableCount: 0 },
        publishedRevision: {
          id: "rev-001",
          handoverId: HANDOVER_ID,
          number: 1,
          publishedAt: "2026-10-28T03:00:00.000Z",
          publishedBy: "user-d",
          isCurrent: true,
          items: [],
        },
      },
      etag: `"handover:${HANDOVER_ID}:5"`,
    };

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    const { rerenderDetail } = renderDetail();

    // Switch to Advanced mode -> Q&A tab
    fireEvent.click(screen.getByRole("button", { name: /advanced/i }));
    fireEvent.click(screen.getByRole("button", { name: /^cited q&a$/i }));

    const qaSection = document.querySelector("[data-qa-variant='chat']");
    expect(qaSection).not.toBeNull();
    expect(qaSection).toHaveAttribute("data-actor-role", "COORDINATOR");
    expect(
      screen.getByText("Verify package coverage & readiness"),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /readiness & blockers/i }),
    ).toBeVisible();

    // Ask question via starter prompt -> renders Markdown + citation + Package context badge
    fireEvent.click(
      screen.getByRole("button", { name: /readiness & blockers/i }),
    );
    expect(await screen.findByText("DR-01")).toBeVisible();
    expect(screen.getByText("Package context")).toBeVisible();

    // Switch away to Published tab and back to Cited Q&A -> conversation is preserved!
    fireEvent.click(screen.getByRole("button", { name: /published package/i }));
    expect(screen.queryByText("DR-01")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^cited q&a$/i }));
    expect(screen.getByText("DR-01")).toBeVisible();

    // Opening Ask AI Drawer shares the exact same Coordinator session state
    const header = screen.getByRole("banner");
    fireEvent.click(within(header).getByRole("button", { name: /^ask ai$/i }));
    const drawer = screen.getByRole("dialog", {
      name: /ask ai about this handover/i,
    });
    expect(
      drawer.querySelector("[data-qa-variant='chat']"),
    ).toHaveAttribute("data-actor-role", "COORDINATOR");
    expect(within(drawer).getByText("DR-01")).toBeVisible();

    // Changing authenticated userId invalidates old chat immediately (zero cross-user leakage)
    vi.mocked(useCurrentUserQuery).mockReturnValue({
      data: {
        id: "user-other-leader",
        organizationId: "org-01",
        email: "leader2@acme.io",
        name: "Leader Two",
        roles: ["MEMBER"],
      },
      isPending: false,
      isError: false,
      error: null,
    } as never);
    rerenderDetail();
    expect(screen.queryByText("DR-01")).not.toBeInTheDocument();

    // Ask again under new user, then simulate 403 revocation -> drawer closes & chat is wiped
    fireEvent.click(
      within(
        screen.getByRole("dialog", { name: /ask ai about this handover/i }),
      ).getByRole("button", { name: /readiness & blockers/i }),
    );
    expect(
      await within(
        screen.getByRole("dialog", { name: /ask ai about this handover/i }),
      ).findByText("DR-01"),
    ).toBeVisible();

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: true,
      error: new ApiError(403, "FORBIDDEN", "Access revoked"),
      refetch: vi.fn(),
    } as never);
    rerenderDetail();
    expect(
      screen.queryByRole("dialog", { name: /ask ai about this handover/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("DR-01")).not.toBeInTheDocument();

    // Even if access is restored later, previous pre-revocation chat does NOT reappear
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    rerenderDetail();
    expect(screen.queryByText("DR-01")).not.toBeInTheDocument();
  });

  it("fails closed on 403 refresh, hides Ask AI on CANCELLED handovers, and restricts Follow-up Resolve CTA to owner or MANAGE", () => {
    const resource: HandoverResource = {
      detail: {
        handover: makeSummary({ status: "COMPLETED" }),
        capabilities: ["READ", "FOLLOW_UP"],
        requiredPendingCount: 0,
        canComplete: false,
        publishedRevision: {
          id: "rev-001",
          handoverId: HANDOVER_ID,
          number: 1,
          publishedAt: "2026-10-28T03:00:00.000Z",
          publishedBy: "user-d",
          isCurrent: true,
          items: [],
        },
      },
      etag: `"handover:${HANDOVER_ID}:6"`,
    };

    // user-b is signed in, but follow-up is owned by user-other (NOT user-b) and user-b does NOT have MANAGE
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useHandoversModule.useHandoverFollowUpsQuery).mockReturnValue({
      data: {
        pages: [
          {
            data: [
              {
                id: "fu-other",
                handoverId: HANDOVER_ID,
                revisionId: "rev-001",
                itemId: "item-1",
                ownerUserId: "user-other",
                dueAt: "2026-12-05T00:00:00.000Z",
                reason: "Owned by another member",
                status: "OPEN",
                version: 1,
              },
            ],
            nextCursor: null,
          },
        ],
        pageParams: [undefined],
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    const { rerenderDetail } = renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /advanced/i }));
    fireEvent.click(screen.getByRole("button", { name: /follow-ups/i }));
    expect(screen.getByText("Owned by another member")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /resolve follow-up/i }),
    ).not.toBeInTheDocument();

    // CANCELLED handover hides Ask AI CTA completely
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        ...resource,
        detail: {
          ...resource.detail,
          handover: makeSummary({ status: "CANCELLED" }),
        },
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    rerenderDetail();
    expect(
      screen.queryByRole("button", { name: /^ask ai$/i }),
    ).not.toBeInTheDocument();

    // Refresh fails with 403 while stale detail data exists -> fail closed and hide stale handover title!
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: resource,
      isPending: false,
      isFetching: false,
      isError: true,
      error: new ApiError(403, "FORBIDDEN", "Access revoked"),
      refetch: vi.fn(),
    } as never);
    rerenderDetail();
    expect(
      screen.queryByText("Distributed Auth & Token Rotation Handover"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /access restricted/i }),
    ).toBeVisible();
  });

  it("renders error alerts with Retry triggers when FollowUps or TaskTransfers queries fail", () => {
    const refetchFollowUps = vi.fn();
    const refetchTransfers = vi.fn();

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary(),
          capabilities: ["READ", "MANAGE", "TRANSFER"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: {
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [],
          },
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);
    vi.mocked(useHandoversModule.useHandoverFollowUpsQuery).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error("Follow-ups service unavailable"),
      refetch: refetchFollowUps,
    } as never);
    vi.mocked(useHandoversModule.useHandoverTransfersQuery).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error("Transfers service unavailable"),
      refetch: refetchTransfers,
    } as never);

    renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /advanced/i }));

    fireEvent.click(screen.getByRole("button", { name: /follow-ups/i }));
    const fuAlert = screen.getByRole("alert");
    expect(fuAlert).toHaveTextContent(/follow-ups service unavailable/i);
    fireEvent.click(within(fuAlert).getByRole("button", { name: /retry/i }));
    expect(refetchFollowUps).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /task transfers/i }));
    const trAlert = screen.getByRole("alert");
    expect(trAlert).toHaveTextContent(/transfers service unavailable/i);
    fireEvent.click(within(trAlert).getByRole("button", { name: /retry/i }));
    expect(refetchTransfers).toHaveBeenCalledTimes(1);
  });

  it("hides Ask AI CTA and Q&A tab from follow-up-only owners while permitting Resolve only on their owned follow-up", () => {
    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-fu-owner",
        name: "FollowUp Specialist",
        email: "fu@continuum.local",
        organizationId: "org-1",
        roles: ["MEMBER"],
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCurrentUserQuery>);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary({ status: "OPEN" }),
          capabilities: ["READ", "FOLLOW_UP"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: {
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [],
          },
        },
        etag: `"handover:${HANDOVER_ID}:7"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    vi.mocked(useHandoversModule.useHandoverFollowUpsQuery).mockReturnValue({
      data: {
        pages: [
          {
            data: [
              {
                id: "fu-owned",
                handoverId: HANDOVER_ID,
                revisionId: "rev-001",
                itemId: "item-1",
                ownerUserId: "user-fu-owner",
                dueAt: "2026-12-05T00:00:00.000Z",
                reason: "Verify DNS cutover",
                status: "OPEN",
                version: 1,
              },
              {
                id: "fu-other",
                handoverId: HANDOVER_ID,
                revisionId: "rev-001",
                itemId: "item-2",
                ownerUserId: "user-someone-else",
                dueAt: "2026-12-06T00:00:00.000Z",
                reason: "Someone else task",
                status: "OPEN",
                version: 1,
              },
            ],
            nextCursor: null,
          },
        ],
        pageParams: [undefined],
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    // Follow-up-only owner MUST NOT see Ask AI CTA
    expect(
      screen.queryByRole("button", { name: /^ask ai$/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /advanced/i }));
    // Q&A tab MUST NOT be rendered for follow-up-only owner
    expect(
      screen.queryByRole("button", { name: /cited q&a/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /follow-ups/i }));
    const ownedCard = screen.getByText("Verify DNS cutover").closest("article")!;
    const otherCard = screen.getByText("Someone else task").closest("article")!;
    expect(
      within(ownedCard).getByRole("button", { name: /resolve follow-up/i }),
    ).toBeVisible();
    expect(
      within(otherCard).queryByRole("button", { name: /resolve follow-up/i }),
    ).not.toBeInTheDocument();
  });

  it("closes Participant handover workspace and wipes cached Q&A history when projectAccessLost occurs while detailQuery still holds cached data", async () => {
    const askMutate = vi.fn().mockResolvedValueOnce({
      data: {
        revisionId: "rev-001",
        answerStatus: "ANSWERED",
        message: "Answered from authorized published handover sources.",
        sections: [
          {
            text: "CONFIDENTIAL_PARTICIPANT_QA_ANSWER",
            citations: [],
            groundedInPackageContext: true,
          },
        ],
      },
    });
    vi.mocked(useHandoversModule.useAskHandoverQuestionMutation).mockReturnValue({
      mutateAsync: askMutate,
    } as never);

    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-b",
        name: "Binh Successor",
        email: "binh@continuum.local",
        organizationId: "org-1",
        roles: ["MEMBER"],
      },
      isPending: false,
      isError: false,
      error: null,
    } as never);

    mockedProject.mockReturnValue({
      data: { id: PROJECT_ID, name: "Continuum Core", code: "CORE" },
      isPending: false,
      isError: false,
      error: null,
    } as never);

    const participantDetailValue = {
      data: {
        detail: {
          handover: makeSummary({ publishedRevisionId: "rev-001" }),
          capabilities: ["READ", "RECEIVE", "FOLLOW_UP"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: {
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [],
          },
          participantView: {
            role: "SUCCESSOR",
            packageAccepted: false,
            canQuickAccept: false,
            tasks: [],
            sources: [],
          },
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue(
      participantDetailValue as never,
    );

    const { rerender } = renderDetail();

    // Ask a Q&A question as Successor participant
    fireEvent.click(
      screen.getByRole("tab", { name: /AI & Clarifications/i }),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), {
      target: { value: "What are the deployment secrets?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    expect(
      await screen.findByText("CONFIDENTIAL_PARTICIPANT_QA_ANSWER"),
    ).toBeVisible();

    // Project access is revoked (403) while detailQuery STILL holds cached data (isError=false)
    mockedProject.mockReturnValue({
      data: { id: PROJECT_ID, name: "Continuum Core", code: "CORE" },
      isPending: false,
      isError: true,
      error: new ApiError(403, "Forbidden", "Project access revoked"),
    } as never);
    rerender(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverDetailWorkspace
            projectId={PROJECT_ID}
            handoverId={HANDOVER_ID}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByText("CONFIDENTIAL_PARTICIPANT_QA_ANSWER"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/access denied|permission/i);

    // Even if project access is later restored, previous Q&A history stays wiped
    mockedProject.mockReturnValue({
      data: { id: PROJECT_ID, name: "Continuum Core", code: "CORE" },
      isPending: false,
      isError: false,
      error: null,
    } as never);
    rerender(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverDetailWorkspace
            projectId={PROJECT_ID}
            handoverId={HANDOVER_ID}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(
      screen.getByRole("tab", { name: /AI & Clarifications/i }),
    );
    expect(
      screen.queryByText("CONFIDENTIAL_PARTICIPANT_QA_ANSWER"),
    ).not.toBeInTheDocument();
  });

  it("requires confirmation with task count and successor name for Confirm receipt in Successor view", async () => {
    window.history.replaceState(null, "", "/");
    const quickAcceptMutate = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(503, "UNAVAILABLE", "Receipt failed"))
      .mockResolvedValueOnce({ data: { version: 6 } });
    vi.mocked(
      useHandoversModule.useQuickAcceptHandoverMutation,
    ).mockReturnValue({
      mutateAsync: quickAcceptMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary(),
          capabilities: ["READ", "RECEIVE"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: {
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [],
          },
          participantView: {
            role: "SUCCESSOR",
            packageAccepted: false,
            canQuickAccept: true,
            tasks: [
              {
                id: "task-1",
                key: "CNTM-1",
                title: "Rotate secrets",
                status: "IN_PROGRESS",
                dueDate: null,
                disposition: "DEPARTING",
                canAddNote: false,
              },
              {
                id: "task-2",
                key: "CNTM-2",
                title: "Verify webhooks",
                status: "TODO",
                dueDate: null,
                disposition: "DEPARTING",
                canAddNote: false,
              },
            ],
            sources: [],
          },
          taskTransfer: {
            selectedCount: 2,
            verifiedCount: 0,
            blockingCount: 0,
            isComplete: false,
          },
        },
        etag: `"handover:${HANDOVER_ID}:5"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    const triggerBtn = screen.getByRole("button", { name: "Confirm receipt" });

    // 1st click opens confirmation modal with 0 API calls
    fireEvent.click(triggerBtn);
    expect(quickAcceptMutate).not.toHaveBeenCalled();

    let modal = screen.getByTestId("handover-confirm-receipt-modal");
    expect(modal).toHaveTextContent("2 unfinished tasks");
    expect(modal).toHaveTextContent("Binh Successor");
    expect(modal).toHaveTextContent(
      "Distributed Auth & Token Rotation Handover",
    );
    expect(within(modal).getByRole("button", { name: "Cancel" })).toHaveFocus();

    // Cancel closes with 0 API calls
    fireEvent.click(within(modal).getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByTestId("handover-confirm-receipt-modal"),
    ).not.toBeInTheDocument();
    expect(quickAcceptMutate).not.toHaveBeenCalled();

    // Esc closes with 0 API calls
    fireEvent.click(triggerBtn);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByTestId("handover-confirm-receipt-modal"),
    ).not.toBeInTheDocument();
    expect(quickAcceptMutate).not.toHaveBeenCalled();

    // Failed confirm keeps modal open and shows error inline
    fireEvent.click(triggerBtn);
    modal = screen.getByTestId("handover-confirm-receipt-modal");
    fireEvent.click(
      within(modal).getByRole("button", { name: "Confirm receipt" }),
    );
    expect(await within(modal).findByRole("alert")).toHaveTextContent(
      "Receipt failed",
    );
    expect(
      screen.getByTestId("handover-confirm-receipt-modal"),
    ).toBeVisible();
    expect(quickAcceptMutate).toHaveBeenCalledTimes(1);

    // Retry confirm succeeds and closes modal
    fireEvent.click(
      within(modal).getByRole("button", { name: "Confirm receipt" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByTestId("handover-confirm-receipt-modal"),
      ).not.toBeInTheDocument();
    });
    expect(quickAcceptMutate).toHaveBeenCalledTimes(2);
  });

  it("requires confirmation with task count and successor name for Quick Transfer Now in Step 3", async () => {
    window.history.replaceState(null, "", "/");
    mockedCurrentUser.mockReturnValue({
      data: {
        id: "user-d",
        name: "Minh Coordinator",
        email: "minh@continuum.local",
        organizationId: "org-1",
        roles: ["TEAM_LEADER"],
      },
      isPending: false,
      isError: false,
    } as never);

    const quickTransferMutate = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(503, "UNAVAILABLE", "Transfer failed"))
      .mockResolvedValueOnce({
        data: {
          state: "CONFIRMED",
          tasks: [
            { taskId: "t1", state: "CONFIRMED", disposition: "TRANSFERRED" },
            { taskId: "t2", state: "CONFIRMED", disposition: "TRANSFERRED" },
          ],
        },
      });
    vi.mocked(
      useHandoversModule.useQuickTransferHandoverTasksMutation,
    ).mockReturnValue({
      mutateAsync: quickTransferMutate,
      isPending: false,
      isError: false,
      error: null,
    } as never);

    vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
      data: {
        detail: {
          handover: makeSummary(),
          capabilities: ["READ", "MANAGE", "TRANSFER"],
          requiredPendingCount: 0,
          canComplete: false,
          publishedRevision: {
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-10-28T03:00:00.000Z",
            publishedBy: "user-d",
            isCurrent: true,
            items: [],
          },
          taskTransfer: {
            selectedCount: 2,
            verifiedCount: 0,
            blockingCount: 0,
            isComplete: false,
          },
        },
        etag: `"handover:${HANDOVER_ID}:6"`,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderDetail();

    const triggerBtn = screen.getByRole("button", {
      name: /confirm transfer of 2 unfinished task/i,
    });

    // 1st click opens confirmation modal with 0 API calls
    fireEvent.click(triggerBtn);
    expect(quickTransferMutate).not.toHaveBeenCalled();

    let modal = screen.getByTestId("handover-quick-transfer-confirm-modal");
    expect(modal).toHaveTextContent("2 unfinished tasks");
    expect(modal).toHaveTextContent("Binh Successor");
    expect(modal).toHaveTextContent(
      "Distributed Auth & Token Rotation Handover",
    );
    expect(within(modal).getByRole("button", { name: "Cancel" })).toHaveFocus();

    // Cancel closes with 0 API calls
    fireEvent.click(within(modal).getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByTestId("handover-quick-transfer-confirm-modal"),
    ).not.toBeInTheDocument();
    expect(quickTransferMutate).not.toHaveBeenCalled();

    // Esc closes with 0 API calls
    fireEvent.click(triggerBtn);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByTestId("handover-quick-transfer-confirm-modal"),
    ).not.toBeInTheDocument();
    expect(quickTransferMutate).not.toHaveBeenCalled();

    // Failed transfer keeps modal open and shows error inline
    fireEvent.click(triggerBtn);
    modal = screen.getByTestId("handover-quick-transfer-confirm-modal");
    fireEvent.click(
      within(modal).getByRole("button", { name: "Transfer tasks now" }),
    );
    expect(await within(modal).findByRole("alert")).toHaveTextContent(
      "Transfer failed",
    );
    expect(
      screen.getByTestId("handover-quick-transfer-confirm-modal"),
    ).toBeVisible();
    expect(quickTransferMutate).toHaveBeenCalledTimes(1);

    // Retry transfer succeeds and closes modal
    fireEvent.click(
      within(modal).getByRole("button", { name: "Transfer tasks now" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByTestId("handover-quick-transfer-confirm-modal"),
      ).not.toBeInTheDocument();
    });
    expect(quickTransferMutate).toHaveBeenCalledTimes(2);
  });

  describe("transferable task count when the package holds finished tasks", () => {
    type TaskItem = PostAcceptanceWorkspaceDto["taskItems"][number];

    function makeTaskItem(
      taskId: string,
      overrides: Partial<TaskItem> = {},
    ): TaskItem {
      return {
        taskId,
        key: taskId.toUpperCase(),
        title: `Task ${taskId}`,
        liveStatus: "IN_PROGRESS",
        liveAssigneeScope: "DEPARTING",
        ownedBySuccessor: false,
        transferState: "PENDING",
        noteCount: 0,
        ...overrides,
      };
    }

    const doneTask = makeTaskItem("t-done", {
      liveStatus: "DONE",
      transferState: "SKIPPED",
    });

    function mockDetail(
      taskItems: TaskItem[],
      capabilities: HandoverDetailDto["capabilities"],
      settled = false,
    ) {
      const countState = (...states: TaskItem["transferState"][]) =>
        taskItems.filter((task) => states.includes(task.transferState)).length;
      const packageAccepted = capabilities.includes("TRANSFER");
      vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
        data: {
          detail: {
            handover: makeSummary(),
            capabilities,
            requiredPendingCount: 0,
            canComplete: false,
            publishedRevision: {
              id: "rev-001",
              handoverId: HANDOVER_ID,
              number: 1,
              publishedAt: "2026-10-28T03:00:00.000Z",
              publishedBy: "user-d",
              isCurrent: true,
              items: [],
            },
            ...(packageAccepted
              ? {}
              : {
                  participantView: {
                    role: "SUCCESSOR",
                    packageAccepted: false,
                    canQuickAccept: true,
                    tasks: [],
                    sources: [],
                  },
                }),
            taskTransfer: {
              selectedCount: taskItems.length,
              verifiedCount: settled ? taskItems.length : 0,
              blockingCount: settled ? 0 : taskItems.length,
              isComplete: settled,
            },
            postAcceptanceWorkspace: {
              acceptance: {
                accepted: packageAccepted,
                acceptedAt: null,
                revisionId: "rev-001",
                revisionNumber: 1,
                assignmentVersion: 2,
              },
              lifecycleStage: packageAccepted
                ? "ACCEPTED_PENDING_TRANSFER"
                : "AWAITING_ACCEPTANCE",
              taskSummary: {
                selectedCount: taskItems.length,
                transferredCount: countState("COMMITTED"),
                pendingCount: countState("PENDING"),
                alreadyAssignedCount: countState("ALREADY_ASSIGNED"),
                conflictCount: countState("CONFLICT", "DRIFTED"),
                unknownCount: countState("UNKNOWN"),
                liveTerminalCount: taskItems.filter(
                  (task) => task.liveStatus === "DONE",
                ).length,
              },
              taskItems,
              sourceHealth: {
                totalPinnedCount: 0,
                readableCurrentCount: 0,
                driftedCount: 0,
                revokedCount: 0,
                indexedCount: 0,
                pendingIndexCount: 0,
              },
              followUpSummary: {
                openCount: 0,
                myOpenCount: 0,
                resolvedCount: 0,
                items: [],
              },
              blockers: [],
              nextActions: [],
            },
          },
          etag: `"handover:${HANDOVER_ID}:6"`,
        },
        isPending: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as never);
    }

    function signIn(id: string, role: string) {
      window.history.replaceState(null, "", "/");
      mockedCurrentUser.mockReturnValue({
        data: {
          id,
          name: "Test User",
          email: "test@continuum.local",
          organizationId: "org-1",
          roles: [role],
        },
        isPending: false,
        isError: false,
      } as never);
    }

    it("counts only the pending task in the step 3 heading, button and transfer modal", () => {
      signIn("user-d", "TEAM_LEADER");
      mockDetail(
        [makeTaskItem("t-open"), doneTask],
        ["READ", "MANAGE", "TRANSFER"],
      );
      renderDetail();

      expect(
        screen.getByRole("heading", { name: /transfer 1 unfinished task/i }),
      ).toBeVisible();
      fireEvent.click(
        screen.getByRole("button", {
          name: /confirm transfer of 1 unfinished task/i,
        }),
      );
      const modal = screen.getByTestId("handover-quick-transfer-confirm-modal");
      expect(modal).toHaveTextContent("Transfer 1 unfinished task from");
      expect(modal).not.toHaveTextContent("2 unfinished tasks");
    });

    it("counts only the pending task in the successor's receipt modal", () => {
      signIn("user-b", "MEMBER");
      mockDetail([makeTaskItem("t-open"), doneTask], ["READ", "RECEIVE"]);
      renderDetail();

      fireEvent.click(
        screen.getAllByRole("button", { name: "Confirm receipt" })[0]!,
      );
      const modal = screen.getByTestId("handover-confirm-receipt-modal");
      expect(modal).toHaveTextContent("covering 1 unfinished task?");
    });

    it("hides the transfer button when only finished tasks remain", () => {
      signIn("user-d", "TEAM_LEADER");
      mockDetail([doneTask], ["READ", "MANAGE", "TRANSFER"]);
      renderDetail();

      expect(
        screen.getByRole("heading", { name: "Review remaining task transfers" }),
      ).toBeVisible();
      expect(
        screen.queryByRole("button", { name: /confirm transfer of/i }),
      ).not.toBeInTheDocument();
    });

    it("keeps a failed task retryable while the departing member still owns it", () => {
      signIn("user-d", "TEAM_LEADER");
      mockDetail(
        [
          makeTaskItem("t-retry", { transferState: "CONFLICT" }),
          makeTaskItem("t-other", {
            transferState: "CONFLICT",
            liveAssigneeScope: "THIRD_PARTY",
          }),
          makeTaskItem("t-closed", {
            transferState: "CONFLICT",
            liveStatus: "DONE",
          }),
        ],
        ["READ", "MANAGE", "TRANSFER"],
      );
      renderDetail();

      expect(
        screen.getByRole("button", {
          name: /confirm transfer of 1 unfinished task/i,
        }),
      ).toBeVisible();
    });

    it.each([
      {
        name: "separates transferred tasks from tasks closed before transfer",
        tasks: () => [
          makeTaskItem("t-moved", {
            transferState: "COMMITTED",
            liveAssigneeScope: "SUCCESSOR",
            ownedBySuccessor: true,
          }),
          doneTask,
        ],
        heading: /^1 task\(s\) transferred to/,
      },
      {
        name: "does not claim a transfer when every task was already closed",
        tasks: () => [doneTask],
        heading: "No unfinished tasks to transfer",
      },
    ])("$name", ({ tasks, heading }) => {
      signIn("user-d", "TEAM_LEADER");
      mockDetail(tasks(), ["READ", "MANAGE", "TRANSFER"], true);
      renderDetail();
      fireEvent.click(screen.getAllByRole("button", { name: /step 3|transfer/i })[0]!);

      expect(screen.getByRole("heading", { name: heading })).toBeVisible();
      expect(
        screen.getByText(/1 task\(s\) finished or cancelled before transfer/),
      ).toBeVisible();
    });
  });
});
