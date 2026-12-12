import HandoverTasksTable from "../HandoverTasksTable";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "@/messages/en.json";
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
import * as handoverService from "@/lib/queries/handovers/handover.service";
import type {
  AutoBundlePreflightDto,
  DepartingMemberPreviewDto,
  HandoverDetailDto,
  HandoverParticipantView,
  HandoverSummaryDto,
  PostAcceptanceWorkspaceDto,
  RevisionProjectionDto,
} from "@/lib/queries/handovers/handover.types";
import CreateHandoverModal from "../CreateHandoverModal";
import HandoverDetailWorkspace from "../HandoverDetailWorkspace";
import { HandoverNotesSubView } from "../HandoverParticipantSubViews";
import HandoverParticipantWorkspace from "../HandoverParticipantWorkspace";
import HandoverPreflightPanel from "../HandoverPreflightPanel";
import HandoverPublishedView from "../HandoverPublishedView";
import HandoverSourcesCard from "../HandoverSourcesCard";
import HandoverTaskTransfersPanel from "../HandoverTaskTransfersPanel";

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
vi.mock("@/lib/queries/tasks/useTasks", () => ({
  taskKeys: {
    projectList: (projectId: string) => ["tasks", projectId],
  },
  fetchProjectTasks: vi.fn().mockResolvedValue({ items: [] }),
}));
vi.mock("@/lib/queries/handovers/handover.service", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/lib/queries/handovers/handover.service")
    >();
  return {
    ...actual,
    preflightDepartingPreview: vi.fn(),
  };
});
vi.mock("@/lib/queries/handovers/useHandovers", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/lib/queries/handovers/useHandovers")
    >();
  return {
    ...actual,
    useHandoverDetailQuery: vi.fn(),
    useDepartingMemberPreviewQuery: vi.fn(),
    useCreateHandoverMutation: vi.fn(),
    useAutoBundleHandoverMutation: vi.fn(),
    usePreflightAutoBundleMutation: vi.fn(),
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
    useQuickAcceptHandoverMutation: vi.fn(),
    useQuickTransferHandoverTasksMutation: vi.fn(),
  };
});

const PROJECT_ID = "69e923c77859fd1c702d4c21";
const HANDOVER_ID = "69e923c77859fd1c702d4d01";
const USER_A = "69e923c77859fd1c702d4a01";
const USER_D = "69e923c77859fd1c702d4a02";
const USER_B = "69e923c77859fd1c702d4a03";
const USER_C = "69e923c77859fd1c702d4a09";
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);

function idleMutation() {
  return {
    mutateAsync: vi.fn(),
    reset: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
  };
}

function wrap(ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function makeHandover(
  overrides: Partial<HandoverSummaryDto> = {},
): HandoverSummaryDto {
  return {
    id: HANDOVER_ID,
    projectId: PROJECT_ID,
    teamId: null,
    departingUserId: USER_A,
    assignedLeaderId: USER_D,
    successorUserId: USER_B,
    assignmentVersion: 2,
    title: "Platform Gateway Wave 2 Handover",
    version: 4,
    status: "OPEN",
    publishedRevisionId: "rev-001",
    draftVersion: 1,
    targetCompletionDate: "2026-12-20T00:00:00.000Z",
    overdue: false,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-02T00:00:00.000Z",
    ...overrides,
  };
}

function makePreflight(
  overrides: Partial<AutoBundlePreflightDto> = {},
): AutoBundlePreflightDto {
  return {
    preflightHash: HASH_A,
    readyToPublish: true,
    requiresFullDraftHint: false,
    hardBlockers: [],
    warnings: [],
    excludedSources: [],
    missingNoteTasks: [],
    counts: {
      selectedTaskCount: 2,
      criticalOrHighMissingNotesCount: 0,
      tasksWithNotesCount: 2,
      tasksMissingNotesCount: 0,
      selectedSourceCount: 2,
      recipientReadableSourceCount: 2,
      excludedSourceCount: 0,
    },
    ...overrides,
  };
}

function makeWorkspace(
  overrides: Partial<PostAcceptanceWorkspaceDto> = {},
): PostAcceptanceWorkspaceDto {
  return {
    acceptance: {
      accepted: true,
      acceptedAt: "2026-11-02T09:15:00.000Z",
      revisionId: "rev-001",
      revisionNumber: 1,
      assignmentVersion: 2,
    },
    lifecycleStage: "ACCEPTED_PENDING_TRANSFER",
    taskSummary: {
      selectedCount: 2,
      transferredCount: 1,
      pendingCount: 1,
      alreadyAssignedCount: 0,
      conflictCount: 0,
      unknownCount: 0,
      liveTerminalCount: 0,
    },
    taskItems: [
      {
        taskId: "task-01",
        key: "CNTM-101",
        title: "Rotate gateway JWT signing keys",
        liveStatus: "IN_PROGRESS",
        liveAssigneeScope: "SUCCESSOR",
        ownedBySuccessor: true,
        transferState: "COMMITTED",
        noteCount: 2,
      },
      {
        taskId: "task-02",
        key: "CNTM-102",
        title: "Audit webhook retry backoff",
        liveStatus: "TODO",
        liveAssigneeScope: "DEPARTING",
        ownedBySuccessor: false,
        transferState: "PENDING",
        noteCount: 1,
      },
    ],
    sourceHealth: {
      totalPinnedCount: 3,
      readableCurrentCount: 2,
      driftedCount: 1,
      revokedCount: 0,
      indexedCount: 2,
      pendingIndexCount: 1,
    },
    followUpSummary: {
      openCount: 0,
      myOpenCount: 0,
      resolvedCount: 1,
      items: [],
    },
    blockers: ["SELECTED_TASK_TRANSFER_NOT_CONFIRMED"],
    nextActions: ["REQUEST_LEADER_TRANSFER", "REVIEW_TRANSFERRED_TASKS"],
    ...overrides,
  };
}

const baseMembers = [
  {
    id: "m-a",
    organizationId: "org-1",
    projectId: PROJECT_ID,
    userId: USER_A,
    role: "MEMBER",
    status: "ACTIVE" as const,
    joinedAt: "2026-01-01T00:00:00.000Z",
    user: { id: USER_A, fullName: "An Departing", email: "an@example.com" },
  },
  {
    id: "m-d",
    organizationId: "org-1",
    projectId: PROJECT_ID,
    userId: USER_D,
    role: "TEAM_LEADER",
    status: "ACTIVE" as const,
    joinedAt: "2026-01-01T00:00:00.000Z",
    user: { id: USER_D, fullName: "Minh Leader", email: "minh@example.com" },
  },
  {
    id: "m-b",
    organizationId: "org-1",
    projectId: PROJECT_ID,
    userId: USER_B,
    role: "MEMBER",
    status: "ACTIVE" as const,
    joinedAt: "2026-01-01T00:00:00.000Z",
    user: { id: USER_B, fullName: "Binh Successor", email: "binh@example.com" },
  },
];

describe("Wave 2 G01 / G02 / G04 / G07 Handover Frontend", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    vi.mocked(fetchProjectTasks).mockResolvedValue({ items: [] } as never);
    vi.mocked(useCurrentUserQuery).mockReturnValue({
      data: {
        id: USER_D,
        name: "Minh Leader",
        email: "minh@example.com",
        organizationId: "org-1",
        roles: ["MEMBER"],
      },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useProjectQuery).mockReturnValue({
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
    } as never);
    vi.mocked(useProjectMembersQuery).mockReturnValue({
      data: { data: baseMembers },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useProjectLeadersQuery).mockReturnValue({
      data: [
        {
          userId: USER_D,
          fullName: "Minh Leader",
          email: "minh@example.com",
          avatarUrl: null,
          role: "TEAM_LEADER",
          status: "ACTIVE",
        },
      ],
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useProjectMemberCandidatesQuery).mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(useAddProjectMember).mockReturnValue(idleMutation() as never);

    vi.mocked(handoverService.preflightDepartingPreview).mockReset();
    vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue(
      { data: undefined, isPending: false, isFetching: false, isError: false, refetch: vi.fn() } as never,
    );
    vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useAutoBundleHandoverMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.usePreflightAutoBundleMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useUpdateHandoverMetadataMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useSetHandoverSuccessorMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useSetHandoverCoordinatorMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useCompleteHandoverMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useCancelHandoverMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useAcceptHandoverPackageMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useAcknowledgeHandoverItemMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useHandoverItemEvidenceQuery).mockReturnValue({ data: { data: [] }, isPending: false, isError: false } as never);
    vi.mocked(useHandoversModule.useSubmitHandoverEvidenceMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useReviewHandoverEvidenceMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useAcceptOptionalHandoverGapMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useHandoverTransfersQuery).mockReturnValue({ data: { data: [] }, isPending: false, isError: false } as never);
    vi.mocked(useHandoversModule.useStartHandoverTaskTransferMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useReconcileHandoverTaskTransferMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useHandoverFollowUpsQuery).mockReturnValue({ data: { pages: [{ data: [], nextCursor: null }], pageParams: [undefined] }, isPending: false, isError: false } as never);
    vi.mocked(useHandoversModule.useResolveHandoverFollowUpMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useHandoverDraftQuery).mockReturnValue({ data: { draft: { handoverId: HANDOVER_ID, draftVersion: 1, items: [], taskIds: [], selectedSources: [] }, etag: '"e"' }, isPending: false, isError: false } as never);
    vi.mocked(useHandoversModule.useReplaceHandoverDraftMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useProposeHandoverSourcesMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useGenerateHandoverDraftMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useHandoverJobQuery).mockReturnValue({ data: undefined, isPending: false, isError: false } as never);
    vi.mocked(useHandoversModule.useHandoverCandidatesQuery).mockReturnValue({ data: undefined, isPending: false, isError: false } as never);
    vi.mocked(useHandoversModule.useRetryHandoverJobMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.usePublishHandoverRevisionMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useAskHandoverQuestionMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useQuickAcceptHandoverMutation).mockReturnValue(idleMutation() as never);
    vi.mocked(useHandoversModule.useQuickTransferHandoverTasksMutation).mockReturnValue(idleMutation() as never);
  });

  // ---------------------------------------------------------------------------
  // G01 — Handover Readiness Preflight UI
  // ---------------------------------------------------------------------------
  describe("G01 — HandoverPreflightPanel & CreateHandoverModal & Step 1 Preflight", () => {
    it("renders historical pre-Wave-2 unavailable state honestly without crashing", () => {
      wrap(
        <HandoverPreflightPanel
          projectId={PROJECT_ID}
          preflight={null}
          warningsAcknowledged={false}
          onWarningsAcknowledgedChange={vi.fn()}
          isHistoricalUnavailable
        />,
      );

      expect(
        screen.getByTestId("handover-preflight-historical"),
      ).toHaveTextContent(/preflight summary not recorded/i);
    });

    it("renders missing-note critical tasks with G07 task/note links and redacts revoked excluded source titles", () => {
      const returnUrl = `/projects/${PROJECT_ID}/handover/${HANDOVER_ID}`;
      wrap(
        <HandoverPreflightPanel
          projectId={PROJECT_ID}
          preflight={makePreflight({
            readyToPublish: false,
            requiresFullDraftHint: true,
            hardBlockers: [
              {
                code: "SOURCE_REVOKED",
                severity: "HARD_BLOCKER",
                message: "Revoked source",
                sourceKind: "PROJECT_DOCUMENT",
                sourceId: "doc-revoked-1",
              },
            ],
            warnings: [
              {
                code: "CRITICAL_TASKS_MISSING_NOTES",
                severity: "WARNING",
                message: "Missing critical note",
                count: 1,
              },
            ],
            missingNoteTasks: [
              {
                taskId: "task-crit-1",
                key: "CNTM-501",
                title: "Fix TLS rotation cron",
                status: "IN_PROGRESS",
                priority: "CRITICAL",
                isCriticalOrHigh: true,
              },
            ],
            excludedSources: [
              {
                kind: "PROJECT_DOCUMENT",
                id: "doc-revoked-1",
                version: "2",
                title: "SECRET_REVOKED_TITLE_MUST_NOT_SHOW",
                reason: "SOURCE_REVOKED",
              },
              {
                kind: "WORK_REPORT",
                id: "rep-acl-1",
                version: "1",
                title: "Private Weekly Report",
                reason: "RECIPIENT_ACL_DENIED",
              },
            ],
            counts: {
              selectedTaskCount: 1,
              criticalOrHighMissingNotesCount: 1,
              tasksWithNotesCount: 0,
              tasksMissingNotesCount: 1,
              selectedSourceCount: 2,
              recipientReadableSourceCount: 0,
              excludedSourceCount: 2,
            },
          })}
          warningsAcknowledged={false}
          onWarningsAcknowledgedChange={vi.fn()}
          onOpenFullDraft={vi.fn()}
          returnUrl={returnUrl}
        />,
      );

      // Hard blocker is non-bypassable; warning ack checkbox is NOT offered to bypass blockers
      expect(screen.getByTestId("handover-preflight-blockers")).toHaveTextContent(
        /cannot bypass/i,
      );
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

      // Revoked title NEVER leaks!
      expect(
        screen.queryByText("SECRET_REVOKED_TITLE_MUST_NOT_SHOW"),
      ).not.toBeInTheDocument();
      expect(screen.getByText("Revoked knowledge source")).toBeVisible();
      expect(screen.getByText("Private Weekly Report")).toBeVisible();
      expect(screen.getByText("Recipient lacks access")).toBeVisible();

      // Critical missing-note task links via buildTaskHref & buildWorkNotesHref with returnUrl
      const encodedReturn = encodeURIComponent(returnUrl);
      expect(
        screen.getByRole("link", { name: /open task/i }),
      ).toHaveAttribute(
        "href",
        `/projects/${PROJECT_ID}/work/CNTM-501?returnUrl=${encodedReturn}`,
      );
      expect(
        screen.getByRole("link", { name: /add note/i }),
      ).toHaveAttribute(
        "href",
        `/projects/${PROJECT_ID}/work-notes?taskId=task-crit-1&returnUrl=${encodedReturn}`,
      );
    });

    it("enforces warning acknowledgement gate in CreateHandoverModal and sends expectedPreflightHash + acknowledgeWarnings", async () => {
      const createMutate = vi
        .fn()
        .mockResolvedValue({ data: { handoverId: HANDOVER_ID, version: 1 } });
      const autoBundleMutate = vi.fn().mockResolvedValue({ data: {} });
      const onCreated = vi.fn();

      const preview: DepartingMemberPreviewDto = {
        departingUserId: USER_A,
        projectId: PROJECT_ID,
        relatedProjects: [],
        tasks: [
          {
            id: "task-01",
            key: "CNTM-101",
            title: "Migrate session guard",
            status: "IN_PROGRESS",
            priority: "HIGH",
            version: 2,
            updatedAt: "2026-11-01T00:00:00.000Z",
            hasConfirmedNote: false,
            confirmedNoteCount: 0,
          },
        ],
        sources: [
          {
            kind: "PROJECT_DOCUMENT",
            id: "doc-01",
            version: "1",
            title: "Session Architecture",
            summary: "Overview",
            recipientReadable: true,
            knowledgeIndexState: "QUEUED",
          },
        ],
        preflight: makePreflight({
          preflightHash: HASH_A,
          readyToPublish: false,
          warnings: [
            {
              code: "CRITICAL_TASKS_MISSING_NOTES",
              severity: "WARNING",
              message: "1 high-priority task missing note",
              count: 1,
            },
          ],
          missingNoteTasks: [
            {
              taskId: "task-01",
              key: "CNTM-101",
              title: "Migrate session guard",
              status: "IN_PROGRESS",
              priority: "HIGH",
              isCriticalOrHigh: true,
            },
          ],
          counts: {
            selectedTaskCount: 1,
            criticalOrHighMissingNotesCount: 1,
            tasksWithNotesCount: 0,
            tasksMissingNotesCount: 1,
            selectedSourceCount: 1,
            recipientReadableSourceCount: 1,
            excludedSourceCount: 0,
          },
        }),
      };

      vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue(
        {
          data: preview,
          isPending: false,
          isFetching: false,
          isError: false,
          refetch: vi.fn(),
        } as never,
      );
      vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue({
        ...idleMutation(),
        mutateAsync: createMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={onCreated}
        />,
      );

      // Step 1 -> select departing member
      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      // Step 2 shows Missing note badge + Queued AI availability badge
      expect(screen.getByText("Missing note")).toBeVisible();
      expect(screen.getByText("Queued for AI")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      // Step 3: Fast Publish is disabled until explicit warning acknowledgment is checked
      const submitBtn = screen.getByRole("button", { name: /create handover/i });
      expect(submitBtn).toBeDisabled();

      const ackCheckbox = screen.getByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      fireEvent.click(ackCheckbox);
      expect(submitBtn).toBeEnabled();

      fireEvent.click(submitBtn);
      await waitFor(() => {
        expect(autoBundleMutate).toHaveBeenCalledWith(
          expect.objectContaining({
            overrideHandoverId: HANDOVER_ID,
            input: expect.objectContaining({
              expectedPreflightHash: HASH_A,
              acknowledgeWarnings: true,
            }),
          }),
        );
      });
      expect(onCreated).toHaveBeenCalledWith(HANDOVER_ID);
    });

    it("disables Fast Publish on hard blocker in CreateHandoverModal while Open Full Draft creates handover without auto-bundling", async () => {
      const createMutate = vi
        .fn()
        .mockResolvedValue({ data: { handoverId: HANDOVER_ID, version: 1 } });
      const autoBundleMutate = vi.fn();
      const onCreated = vi.fn();

      const preview: DepartingMemberPreviewDto = {
        departingUserId: USER_A,
        projectId: PROJECT_ID,
        relatedProjects: [],
        tasks: [],
        sources: [],
        preflight: makePreflight({
          preflightHash: HASH_A,
          readyToPublish: false,
          requiresFullDraftHint: true,
          hardBlockers: [
            {
              code: "HANDOVER_EMPTY_SCOPE",
              severity: "HARD_BLOCKER",
              message: "Empty scope",
            },
          ],
          counts: {
            selectedTaskCount: 0,
            criticalOrHighMissingNotesCount: 0,
            tasksWithNotesCount: 0,
            tasksMissingNotesCount: 0,
            selectedSourceCount: 0,
            recipientReadableSourceCount: 0,
            excludedSourceCount: 0,
          },
        }),
      };

      vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue(
        {
          data: preview,
          isPending: false,
          isFetching: false,
          isError: false,
          refetch: vi.fn(),
        } as never,
      );
      vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue({
        ...idleMutation(),
        mutateAsync: createMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={onCreated}
        />,
      );

      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      expect(
        screen.getByRole("button", { name: /create handover/i }),
      ).toBeDisabled();

      const fullDraftButtons = screen.getAllByRole("button", {
        name: /open full draft instead/i,
      });
      fireEvent.click(fullDraftButtons[0]!);

      await waitFor(() => {
        expect(createMutate).toHaveBeenCalledTimes(1);
      });
      expect(autoBundleMutate).not.toHaveBeenCalled();
      expect(onCreated).toHaveBeenCalledWith(HANDOVER_ID);
    });

    it("opens Step 1 Preflight modal in HandoverDetailWorkspace instead of blind {} post and recovers cleanly on 409 PREFLIGHT_STALE", async () => {
      const preflightMutate = vi.fn().mockResolvedValueOnce(
        makePreflight({ preflightHash: HASH_A, readyToPublish: true }),
      );
      const staleFreshPreflight = makePreflight({
        preflightHash: HASH_B,
        readyToPublish: false,
        warnings: [
          {
            code: "TASKS_MISSING_NOTES",
            severity: "WARNING",
            message: "1 task missing note",
            count: 1,
          },
        ],
      });
      const autoBundleMutate = vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError(
            409,
            "PREFLIGHT_STALE",
            "Preflight state changed",
            undefined,
            false,
            { preflight: staleFreshPreflight },
          ),
        )
        .mockResolvedValueOnce({ data: { handover: makeHandover() } });

      vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
        data: {
          detail: {
            handover: makeHandover({ publishedRevisionId: null }),
            publishedRevision: null,
            capabilities: ["READ", "MANAGE"],
            requiredPendingCount: 0,
            canComplete: false,
          } satisfies HandoverDetailDto,
          etag: `"handover:${HANDOVER_ID}:4"`,
        },
        isPending: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as never);
      vi.mocked(
        useHandoversModule.usePreflightAutoBundleMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: preflightMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);

      wrap(
        <HandoverDetailWorkspace
          projectId={PROJECT_ID}
          handoverId={HANDOVER_ID}
        />,
      );

      // Click Step 1 Auto-bundle CTA -> runs preflight, does NOT blindly call autoBundle
      fireEvent.click(
        screen.getByRole("button", {
          name: /auto-aggregate & publish handover page now/i,
        }),
      );
      await waitFor(() => {
        expect(preflightMutate).toHaveBeenCalledWith({ input: {} });
      });
      expect(autoBundleMutate).not.toHaveBeenCalled();

      const modal = screen.getByRole("dialog", {
        name: /review readiness before publishing/i,
      });
      const publishBtn = within(modal).getByRole("button", {
        name: /^publish package$/i,
      });
      await waitFor(() => expect(publishBtn).toBeEnabled());

      // First publish returns 409 PREFLIGHT_STALE -> updates summary & requires warning ack
      fireEvent.click(publishBtn);
      await waitFor(() => {
        expect(
          within(modal).getByTestId("handover-preflight-stale-banner"),
        ).toBeVisible();
      });
      expect(publishBtn).toBeDisabled();

      // Acknowledge new warning -> publishes with fresh HASH_B
      fireEvent.click(
        within(modal).getByRole("checkbox", {
          name: /i have reviewed these readiness warnings/i,
        }),
      );
      expect(publishBtn).toBeEnabled();
      fireEvent.click(publishBtn);

      await waitFor(() => {
        expect(autoBundleMutate).toHaveBeenNthCalledWith(2, {
          etag: `"handover:${HANDOVER_ID}:4"`,
          input: {
            expectedPreflightHash: HASH_B,
            acknowledgeWarnings: true,
          },
        });
      });
    });

    it("recovers cleanly on 409 PREFLIGHT_STALE inside CreateHandoverModal without creating a duplicate handover", async () => {
      const createMutate = vi
        .fn()
        .mockResolvedValue({ data: { handoverId: HANDOVER_ID, version: 1 } });
      const freshPreflight = makePreflight({
        preflightHash: HASH_B,
        readyToPublish: false,
        warnings: [
          {
            code: "SOURCES_EXCLUDED_FOR_RECIPIENT",
            severity: "WARNING",
            message: "1 source excluded",
            count: 1,
          },
        ],
      });
      const autoBundleMutate = vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError(
            409,
            "PREFLIGHT_STALE",
            "Handover preflight state changed since preview.",
            undefined,
            false,
            { preflight: freshPreflight },
          ),
        )
        .mockResolvedValueOnce({ data: {} });
      const onCreated = vi.fn();

      const preview: DepartingMemberPreviewDto = {
        departingUserId: USER_A,
        projectId: PROJECT_ID,
        relatedProjects: [],
        tasks: [
          {
            id: "task-01",
            key: "CNTM-101",
            title: "Rotate gateway keys",
            status: "IN_PROGRESS",
            priority: "MEDIUM",
            version: 1,
            updatedAt: "2026-11-01T00:00:00.000Z",
            hasConfirmedNote: true,
            confirmedNoteCount: 1,
          },
        ],
        sources: [],
        preflight: makePreflight({
          preflightHash: HASH_A,
          readyToPublish: true,
        }),
      };

      vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue(
        {
          data: preview,
          isPending: false,
          isFetching: false,
          isError: false,
          refetch: vi.fn(),
        } as never,
      );
      vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue({
        ...idleMutation(),
        mutateAsync: createMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={onCreated}
        />,
      );

      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByRole("button", { name: /create handover/i }));

      await waitFor(() => {
        expect(
          screen.getByTestId("handover-preflight-stale-banner"),
        ).toBeVisible();
      });
      const retryBtn = screen.getByRole("button", {
        name: /retry publication/i,
      });
      expect(retryBtn).toBeDisabled();

      fireEvent.click(
        screen.getByRole("checkbox", {
          name: /i have reviewed these readiness warnings/i,
        }),
      );
      expect(retryBtn).toBeEnabled();
      fireEvent.click(retryBtn);

      await waitFor(() => {
        expect(autoBundleMutate).toHaveBeenCalledTimes(2);
      });
      expect(createMutate).toHaveBeenCalledTimes(1);
      expect(autoBundleMutate).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          overrideHandoverId: HANDOVER_ID,
          input: expect.objectContaining({
            expectedPreflightHash: HASH_B,
            acknowledgeWarnings: true,
          }),
        }),
      );
      expect(onCreated).toHaveBeenCalledWith(HANDOVER_ID);
    });
  });

  // ---------------------------------------------------------------------------
  // G02 — Successor Post-Acceptance Action Workspace & Leader D Reconcile
  // ---------------------------------------------------------------------------
  describe("G02 — SuccessorPostAcceptanceWorkspace & Leader Reconcile", () => {
    function renderSuccessorParticipant(options: {
      packageAccepted: boolean;
      canQuickAccept?: boolean;
      status?: HandoverSummaryDto["status"];
      workspace?: PostAcceptanceWorkspaceDto;
    }) {
      const ho = makeHandover({ status: options.status ?? "OPEN" });
      const view: HandoverParticipantView = {
        role: "SUCCESSOR",
        packageAccepted: options.packageAccepted,
        canQuickAccept: options.canQuickAccept ?? !options.packageAccepted,
        tasks: [],
        sources: [],
      };
      return wrap(
        <HandoverParticipantWorkspace
          projectId={PROJECT_ID}
          organizationId="org-1"
          handover={ho}
          view={view}
          published
          publishedRevision={{
            id: "rev-001",
            handoverId: HANDOVER_ID,
            number: 1,
            publishedAt: "2026-11-01T10:00:00.000Z",
            publishedBy: USER_D,
            isCurrent: true,
            items: [],
          }}
          etag={`"handover:${HANDOVER_ID}:4"`}
          capabilities={["READ", "RECEIVE", "FOLLOW_UP"]}
          currentUserId={USER_B}
          postAcceptanceWorkspace={options.workspace}
          canManage={false}
          busy={false}
          actionError={null}
          onAccept={vi.fn()}
        >
          <div />
        </HandoverParticipantWorkspace>,
      );
    }

    it("renders awaiting-acceptance state cleanly with lifecycle stepper separating accept/transfer/complete", () => {
      renderSuccessorParticipant({
        packageAccepted: false,
        canQuickAccept: true,
        workspace: makeWorkspace({
          acceptance: {
            accepted: false,
            acceptedAt: null,
            revisionId: "rev-001",
            revisionNumber: 1,
            assignmentVersion: 2,
          },
          lifecycleStage: "AWAITING_ACCEPTANCE",
          nextActions: ["ACCEPT_PACKAGE", "REVIEW_CHECKLIST"],
        }),
      });

      expect(
        screen.getByTestId("successor-post-acceptance-workspace"),
      ).toBeVisible();
      expect(screen.getByTestId("post-acceptance-receipt-meta")).toHaveTextContent(
        /Revision #1 · Assignment epoch v2 · Not yet confirmed/i,
      );
      expect(
        screen.getByRole("button", { name: /confirm package receipt/i }),
      ).toBeVisible();
    });

    it("renders accepted pending-transfer state with accurate live ownership (never claiming ownedBySuccessor=false is owned by you)", () => {
      renderSuccessorParticipant({
        packageAccepted: true,
        workspace: makeWorkspace(),
      });

      expect(screen.getByTestId("post-acceptance-receipt-meta")).toHaveTextContent(
        /Revision #1 · Assignment epoch v2 · Confirmed/i,
      );
      expect(
        screen.getByText(/Confirming receipt does not automatically transfer tasks/i),
      ).toBeVisible();

      const ownedTaskRow = screen.getByTestId("post-acceptance-task-task-01");
      expect(ownedTaskRow).toHaveTextContent("Owned by you");
      expect(
        within(ownedTaskRow).getByRole("link", {
          name: /rotate gateway jwt signing keys/i,
        }),
      ).toHaveAttribute(
        "href",
        `/projects/${PROJECT_ID}/work/CNTM-101?returnUrl=${encodeURIComponent(`/projects/${PROJECT_ID}/handover/${HANDOVER_ID}`)}`,
      );

      const pendingTaskRow = screen.getByTestId("post-acceptance-task-task-02");
      expect(pendingTaskRow).not.toHaveTextContent("Owned by you");
      expect(pendingTaskRow).toHaveTextContent("Pending transfer");
    });

    it("surfaces A10 third-party conflict & opaque revoked source count without leaking private titles or Leader-only Reconcile actions to Successor B", () => {
      renderSuccessorParticipant({
        packageAccepted: true,
        workspace: makeWorkspace({
          lifecycleStage: "TRANSFER_ATTENTION_REQUIRED",
          taskSummary: {
            selectedCount: 1,
            transferredCount: 0,
            pendingCount: 0,
            alreadyAssignedCount: 0,
            conflictCount: 1,
            unknownCount: 0,
            liveTerminalCount: 0,
          },
          taskItems: [
            {
              taskId: "task-conflict-c",
              key: "AABBCC",
              title: "",
              liveStatus: null,
              liveAssigneeScope: "THIRD_PARTY",
              ownedBySuccessor: false,
              transferState: "DRIFTED",
              safeConflictCode: "TASK_REASSIGNED_AFTER_DISPATCH",
              noteCount: 0,
            },
          ],
          sourceHealth: {
            totalPinnedCount: 4,
            readableCurrentCount: 2,
            driftedCount: 0,
            revokedCount: 2,
            indexedCount: 2,
            pendingIndexCount: 0,
          },
          blockers: ["TASK_TRANSFER_CONFLICT"],
          nextActions: ["RECONCILE_CONFLICT"],
        }),
      });

      const conflictRow = screen.getByTestId(
        "post-acceptance-task-task-conflict-c",
      );
      expect(conflictRow).not.toHaveTextContent("Owned by you");
      expect(conflictRow).toHaveTextContent(
        /Reassigned task \(details restricted\)/i,
      );
      expect(
        screen.getByTestId("post-acceptance-conflict-task-conflict-c"),
      ).toHaveTextContent(/reassigned to someone else after transfer dispatch/i);
      // No live task link for redacted third-party task
      expect(within(conflictRow).queryByRole("link")).not.toBeInTheDocument();

      // Opaque count-only revoked notice
      expect(
        screen.getByTestId("post-acceptance-revoked-notice"),
      ).toHaveTextContent(/2 pinned source\(s\) have been revoked/i);

      // Successor B MUST NOT see Leader-only Reconcile Status / Dispatch Transfer controls
      expect(
        screen.queryByRole("button", { name: /reconcile status/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /transfer selected tasks/i }),
      ).not.toBeInTheDocument();
    });

    it("renders graceful unavailable fallback when postAcceptanceWorkspace is absent on historical accepted package", () => {
      renderSuccessorParticipant({
        packageAccepted: true,
        workspace: undefined,
      });

      expect(
        screen.getByTestId("successor-post-acceptance-unavailable"),
      ).toHaveTextContent(/live post-acceptance summary unavailable/i);
    });

    it("renders completed handover with open follow-ups, due date, Leader role label, and RESOLVE_FOLLOW_UPS action", () => {
      renderSuccessorParticipant({
        packageAccepted: true,
        status: "COMPLETED",
        workspace: makeWorkspace({
          lifecycleStage: "COMPLETED",
          taskSummary: {
            selectedCount: 1,
            transferredCount: 1,
            pendingCount: 0,
            alreadyAssignedCount: 0,
            conflictCount: 0,
            unknownCount: 0,
            liveTerminalCount: 0,
          },
          followUpSummary: {
            openCount: 1,
            myOpenCount: 1,
            resolvedCount: 2,
            items: [
              {
                id: "fu-01",
                title: "Confirm staging rotation alarm threshold",
                status: "OPEN",
                ownerRole: "LEADER",
                assignedToMe: true,
                dueDate: "2026-12-10T00:00:00.000Z",
              },
            ],
          },
          blockers: [],
          nextActions: ["RESOLVE_FOLLOW_UPS"],
        }),
      });

      const followUpsBox = screen.getByTestId("post-acceptance-followups");
      expect(followUpsBox).toHaveTextContent("1 open");
      expect(followUpsBox).toHaveTextContent("1 assigned to you");
      expect(followUpsBox).toHaveTextContent(
        "Confirm staging rotation alarm threshold",
      );
      expect(followUpsBox).toHaveTextContent("Leader");
      expect(
        screen.getByRole("button", { name: /resolve open follow-ups/i }),
      ).toBeVisible();
    });

    it("enables Leader D Reconcile on CONFLICT, PARTIAL, and post-transfer drifted batches while hiding D-only Reconcile from Successor B", async () => {
      const reconcileMutate = vi.fn().mockResolvedValue({});
      vi.mocked(
        useHandoversModule.useReconcileHandoverTaskTransferMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: reconcileMutate,
      } as never);
      vi.mocked(fetchProjectTasks).mockResolvedValue({
        items: [
          {
            id: "task-drift",
            key: "CNTM-201",
            title: "Drifted Ownership Task",
            status: "IN_PROGRESS",
            version: 5,
            assigneeId: USER_C,
          },
        ],
      } as never);
      vi.mocked(useHandoversModule.useHandoverTransfersQuery).mockReturnValue({
        data: {
          data: [
            {
              id: "tr-conflict",
              handoverId: HANDOVER_ID,
              revisionId: "rev-001",
              successorUserId: USER_B,
              assignmentVersion: 2,
              state: "CONFLICT",
              tasks: [
                {
                  taskId: "task-c1",
                  intentId: "i-1",
                  state: "CONFLICT",
                  expectedTaskVersion: 2,
                  committedTaskVersion: null,
                  safeErrorCode: "TASK_VERSION_CONFLICT",
                },
              ],
            },
            {
              id: "tr-partial",
              handoverId: HANDOVER_ID,
              revisionId: "rev-001",
              successorUserId: USER_B,
              assignmentVersion: 2,
              state: "PARTIAL",
              tasks: [
                {
                  taskId: "task-p1",
                  intentId: "i-2",
                  state: "CONFIRMED",
                  expectedTaskVersion: 2,
                  committedTaskVersion: 3,
                  safeErrorCode: null,
                },
              ],
            },
            {
              id: "tr-drifted",
              handoverId: HANDOVER_ID,
              revisionId: "rev-001",
              successorUserId: USER_B,
              assignmentVersion: 2,
              state: "CONFIRMED",
              tasks: [
                {
                  taskId: "task-drift",
                  intentId: "i-3",
                  state: "CONFIRMED",
                  expectedTaskVersion: 3,
                  committedTaskVersion: 4,
                  safeErrorCode: null,
                },
              ],
            },
          ],
        },
        isPending: false,
        isError: false,
      } as never);

      // Leader D sees Reconcile on ALL 3 batches (CONFLICT, PARTIAL, and post-transfer drifted CONFIRMED)
      const { unmount } = wrap(
        <HandoverTaskTransfersPanel
          projectId={PROJECT_ID}
          handover={makeHandover()}
          etag={`"handover:${HANDOVER_ID}:4"`}
          capabilities={["READ", "MANAGE", "TRANSFER"]}
          returnUrl={`/projects/${PROJECT_ID}/handover/${HANDOVER_ID}?tab=tasks`}
        />,
      );

      await waitFor(() => {
        expect(
          screen.getAllByRole("button", { name: /reconcile status/i }),
        ).toHaveLength(3);
      });
      expect(screen.getByText("Ownership drifted")).toBeVisible();

      fireEvent.click(
        screen.getAllByRole("button", { name: /reconcile status/i })[0]!,
      );
      await waitFor(() => {
        expect(reconcileMutate).toHaveBeenCalledWith({
          transferId: "tr-conflict",
          etag: `"handover:${HANDOVER_ID}:4"`,
          input: { transferId: "tr-conflict" },
        });
      });
      unmount();

      // Successor B (without MANAGE/TRANSFER) sees ZERO Reconcile or Dispatch Transfer controls
      wrap(
        <HandoverTaskTransfersPanel
          projectId={PROJECT_ID}
          handover={makeHandover()}
          etag={`"handover:${HANDOVER_ID}:4"`}
          capabilities={["READ", "RECEIVE"]}
        />,
      );

      expect(
        screen.queryByRole("button", { name: /reconcile status/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /transfer selected tasks/i }),
      ).not.toBeInTheDocument();
    });
  });

  // ---------------------------------------------------------------------------
  // G04 Handover Source Availability + G07 Handover Context Links
  // ---------------------------------------------------------------------------
  describe("G04 Handover Source Availability & G07 Context Links", () => {
    it("renders KnowledgeAvailabilityBadge on HandoverSourcesCard, preserves returnUrl, and blocks revoked source links/titles", () => {
      const returnUrl = `/projects/${PROJECT_ID}/handover/${HANDOVER_ID}?section=sources`;
      wrap(
        <HandoverSourcesCard
          projectId={PROJECT_ID}
          sources={[
            {
              kind: "PROJECT_DOCUMENT",
              id: "doc-indexed-1",
              version: "2",
              title: "Auth Architecture Spec",
              isCurrent: true,
              knowledgeIndexState: "INDEXED",
              knowledgeAvailability: {
                indexState: "INDEXED",
                activeIndexedVersion: 2,
              },
            },
            {
              kind: "WORK_REPORT",
              id: "rep-failed-1",
              version: "1",
              title: "Sprint 14 Report",
              isCurrent: true,
              knowledgeIndexState: "FAILED",
            },
            {
              kind: "PROJECT_DOCUMENT",
              id: "doc-revoked-9",
              version: "1",
              title: "SHOULD_NEVER_DISPLAY_REVOKED_TITLE",
              isCurrent: false,
              knowledgeIndexState: "REVOKED",
            },
          ]}
          driftedSourcesCount={0}
          revokedSourcesCount={1}
          returnUrl={returnUrl}
          layout="grid"
        />,
      );

      expect(screen.getByText("Indexed v2")).toBeVisible();
      expect(screen.getByText("Index failed")).toBeVisible();
      expect(screen.getByText("Revoked")).toBeVisible();
      expect(screen.getByText("1 revoked")).toBeVisible();

      // Revoked source title & link MUST NOT appear
      expect(
        screen.queryByText("SHOULD_NEVER_DISPLAY_REVOKED_TITLE"),
      ).not.toBeInTheDocument();

      const encodedReturn = encodeURIComponent(returnUrl);
      expect(
        screen.getByRole("link", { name: /auth architecture spec/i }),
      ).toHaveAttribute(
        "href",
        `/projects/${PROJECT_ID}/documents?documentId=doc-indexed-1&version=2&returnUrl=${encodedReturn}`,
      );
      expect(
        screen.getByRole("link", { name: /sprint 14 report/i }),
      ).toHaveAttribute(
        "href",
        `/projects/${PROJECT_ID}/work-reports?reportId=rep-failed-1&returnUrl=${encodedReturn}`,
      );
    });

    it("renders compact KnowledgeAvailabilityBadge & returnUrl on HandoverPublishedView citations and blocks revoked citation links", () => {
      const returnUrl = `/projects/${PROJECT_ID}/handover/${HANDOVER_ID}?tab=published`;
      const revision: RevisionProjectionDto = {
        id: "rev-001",
        handoverId: HANDOVER_ID,
        number: 1,
        publishedAt: "2026-11-01T10:00:00.000Z",
        publishedBy: USER_D,
        isCurrent: true,
        items: [
          {
            itemId: "item-1",
            access: "AVAILABLE",
            contentVersion: 1,
            title: "Deployment Runbook",
            body: "Short checklist item",
            isRequired: true,
            evidenceRequired: false,
            requirement: "Confirm steps",
            sources: [
              {
                kind: "PROJECT_DOCUMENT",
                id: "doc-live-1",
                version: "3",
                knowledgeIndexState: "QUEUED",
              },
              {
                kind: "PROJECT_DOCUMENT",
                id: "doc-revoked-2",
                version: "1",
                knowledgeIndexState: "REVOKED",
              },
            ],
            citations: [
              {
                source: { kind: "PROJECT_DOCUMENT", id: "doc-live-1", version: "3" },
                locator: { kind: "SECTION", value: "Deploy" },
              },
              {
                source: { kind: "PROJECT_DOCUMENT", id: "doc-revoked-2", version: "1" },
                locator: { kind: "SECTION", value: "Secret" },
              },
            ],
            contentReview: "CONTENT_APPROVED",
            acknowledgement: "PENDING",
            evidenceReview: "NOT_REQUIRED",
            optionalExceptionAccepted: false,
            sourceState: "CURRENT",
          },
        ],
      };

      wrap(
        <HandoverPublishedView
          projectId={PROJECT_ID}
          handover={makeHandover()}
          publishedRevision={revision}
          etag={`"handover:${HANDOVER_ID}:4"`}
          capabilities={["READ"]}
          currentUserId={USER_B}
          members={baseMembers}
          returnUrl={returnUrl}
        />,
      );

      expect(screen.getByText("Queued for AI")).toBeVisible();
      expect(screen.getByText("Revoked")).toBeVisible();
      expect(
        screen.getByRole("link", { name: /doc-live-1/i }),
      ).toHaveAttribute(
        "href",
        `/projects/${PROJECT_ID}/documents?documentId=doc-live-1&version=3&returnUrl=${encodeURIComponent(returnUrl)}`,
      );
      expect(
        screen.queryByRole("link", { name: /doc-revoked-2/i }),
      ).not.toBeInTheDocument();
      expect(screen.getByText(/Revoked knowledge source/i)).toBeVisible();
    });

    it("masks revoked task note titles and suppresses links in HandoverNotesSubView while preserving returnUrl on readable notes", () => {
      const expectedReturn = encodeURIComponent(
        `/projects/${PROJECT_ID}/handover/${HANDOVER_ID}?section=notes`,
      );
      wrap(
        <HandoverNotesSubView
          projectId={PROJECT_ID}
          handover={makeHandover()}
          published
          publishedRevision={null}
          etag={`"handover:${HANDOVER_ID}:4"`}
          capabilities={["READ", "RECEIVE"]}
          currentUserId={USER_B}
          tasks={[]}
          sources={[
            {
              kind: "TASK_NOTE",
              id: "note-ok-1",
              version: "2",
              title: "Redis Failover Steps",
              isCurrent: true,
              knowledgeIndexState: "INDEXED",
              knowledgeAvailability: {
                indexState: "INDEXED",
                activeIndexedVersion: 2,
              },
            },
            {
              kind: "TASK_NOTE",
              id: "note-revoked-1",
              version: "1",
              title: "SECRET_REVOKED_NOTE_TITLE",
              isCurrent: false,
              knowledgeIndexState: "REVOKED",
            },
          ]}
        />,
      );

      expect(
        screen.getByRole("link", { name: /redis failover steps/i }),
      ).toHaveAttribute(
        "href",
        `/projects/${PROJECT_ID}/work-notes?noteId=note-ok-1&returnUrl=${expectedReturn}`,
      );
      expect(screen.getByText("Indexed v2")).toBeVisible();
      expect(
        screen.queryByText("SECRET_REVOKED_NOTE_TITLE"),
      ).not.toBeInTheDocument();
      expect(screen.getByText("Revoked knowledge source")).toBeVisible();
      expect(screen.getByText("Revoked")).toBeVisible();
    });

    it("passes G07 taskId, sourceKind, and sourceId filters in listHandovers", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ data: [], nextCursor: null }),
      });
      vi.stubGlobal("fetch", fetchMock);
      try {
        await handoverService.listHandovers(PROJECT_ID, {
          taskId: "69e923c77859fd1c702d4f01",
          sourceKind: "PROJECT_DOCUMENT",
          sourceId: "69e923c77859fd1c702d4f02",
        });

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const requestedUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
        expect(requestedUrl).toContain("taskId=69e923c77859fd1c702d4f01");
        expect(requestedUrl).toContain("sourceKind=PROJECT_DOCUMENT");
        expect(requestedUrl).toContain("sourceId=69e923c77859fd1c702d4f02");
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("FE-1: keeps HandoverPreflightPanel acknowledgment checkbox and Recheck interactive after draft creation when autoBundle returns 409 with new warnings", async () => {
      const createMutate = vi
        .fn()
        .mockResolvedValue({ data: { handoverId: HANDOVER_ID, version: 1 } });
      const warningPreflight = makePreflight({
        preflightHash: HASH_B,
        readyToPublish: false,
        warnings: [
          {
            code: "CRITICAL_TASKS_MISSING_NOTES",
            severity: "WARNING",
            message: "1 high-priority task missing note",
            count: 1,
          },
        ],
        counts: {
          selectedTaskCount: 1,
          criticalOrHighMissingNotesCount: 1,
          tasksWithNotesCount: 0,
          tasksMissingNotesCount: 1,
          selectedSourceCount: 1,
          recipientReadableSourceCount: 1,
          excludedSourceCount: 0,
        },
      });
      const autoBundleMutate = vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError(
            409,
            "PREFLIGHT_WARNINGS_UNACKNOWLEDGED",
            "Warnings require acknowledgment",
            undefined,
            false,
            { preflight: warningPreflight },
          ),
        )
        .mockResolvedValueOnce({ data: {} });
      const preflightMutate = vi.fn().mockResolvedValue(warningPreflight);
      const onCreated = vi.fn();

      const cleanPreview: DepartingMemberPreviewDto = {
        departingUserId: USER_A,
        projectId: PROJECT_ID,
        relatedProjects: [],
        tasks: [
          {
            id: "task-01",
            key: "CNTM-101",
            title: "Migrate session guard",
            status: "IN_PROGRESS",
            priority: "HIGH",
            version: 2,
            updatedAt: "2026-11-01T00:00:00.000Z",
            hasConfirmedNote: true,
            confirmedNoteCount: 1,
          },
        ],
        sources: [
          {
            kind: "PROJECT_DOCUMENT",
            id: "doc-01",
            version: "1",
            title: "Session Architecture",
            summary: "Overview",
            recipientReadable: true,
            knowledgeIndexState: "INDEXED",
          },
        ],
        preflight: makePreflight({
          preflightHash: HASH_A,
          readyToPublish: true,
          warnings: [],
        }),
      };

      vi.mocked(useHandoversModule.useDepartingMemberPreviewQuery).mockReturnValue(
        {
          data: cleanPreview,
          isPending: false,
          isFetching: false,
          isError: false,
          refetch: vi.fn(),
        } as never,
      );
      vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue({
        ...idleMutation(),
        mutateAsync: createMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);
      vi.mocked(
        useHandoversModule.usePreflightAutoBundleMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: preflightMutate,
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={onCreated}
        />,
      );

      // Step 1 -> 2 -> 3
      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      // Submit creates draft, then autoBundle returns 409 PREFLIGHT_WARNINGS_UNACKNOWLEDGED -> pendingBundle is set
      fireEvent.click(screen.getByRole("button", { name: /create handover/i }));

      const ackCheckbox = await screen.findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      const recheckBtn = screen.getByRole("button", { name: /re-?check/i });
      // FE-1: Both recovery controls MUST be enabled even though pendingBundle locks draft inputs!
      expect(ackCheckbox).toBeEnabled();
      expect(recheckBtn).toBeEnabled();

      // Check acknowledgment and retry auto-bundle -> succeeds with HASH_B + acknowledgeWarnings: true
      fireEvent.click(ackCheckbox);
      const retryBtn = screen.getByRole("button", {
        name: /retry publication/i,
      });
      expect(retryBtn).toBeEnabled();
      fireEvent.click(retryBtn);

      await waitFor(() => {
        expect(autoBundleMutate).toHaveBeenCalledTimes(2);
        expect(autoBundleMutate).toHaveBeenLastCalledWith(
          expect.objectContaining({
            overrideHandoverId: HANDOVER_ID,
            input: expect.objectContaining({
              expectedPreflightHash: HASH_B,
              acknowledgeWarnings: true,
            }),
          }),
        );
      });
      expect(onCreated).toHaveBeenCalledWith(HANDOVER_ID);
    });

    it("FE-2: disables acknowledgment while Recheck is loading and binds acknowledgment strictly to the active preflightHash", async () => {
      const preflightA = makePreflight({
        preflightHash: HASH_A,
        readyToPublish: false,
        warnings: [
          {
            code: "TASKS_MISSING_NOTES",
            severity: "WARNING",
            message: "1 task missing note",
            count: 1,
          },
        ],
      });
      const preflightB = makePreflight({
        preflightHash: HASH_B,
        readyToPublish: false,
        warnings: [
          {
            code: "CRITICAL_TASKS_MISSING_NOTES",
            severity: "WARNING",
            message: "2 high-priority tasks missing notes",
            count: 2,
          },
        ],
      });

      let resolveRecheck!: (value: AutoBundlePreflightDto) => void;
      const preflightMutate = vi
        .fn()
        .mockResolvedValueOnce(preflightA)
        .mockImplementationOnce(
          () =>
            new Promise<AutoBundlePreflightDto>((resolve) => {
              resolveRecheck = resolve;
            }),
        );
      const autoBundleMutate = vi.fn().mockResolvedValue({ data: {} });

      let preflightIsPending = false;
      vi.mocked(
        useHandoversModule.usePreflightAutoBundleMutation,
      ).mockImplementation(
        () =>
          ({
            ...idleMutation(),
            isPending: preflightIsPending,
            mutateAsync: preflightMutate,
          }) as never,
      );
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);
      vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
        data: {
          detail: {
            handover: makeHandover({ publishedRevisionId: null }),
            publishedRevision: null,
            capabilities: ["READ", "MANAGE"],
            requiredPendingCount: 0,
            canComplete: false,
          } satisfies HandoverDetailDto,
          etag: `"handover:${HANDOVER_ID}:1"`,
        },
        isPending: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      });
      const renderWorkspace = () => (
        <QueryClientProvider client={qc}>
          <NextIntlClientProvider locale="en" messages={enMessages}>
            <HandoverDetailWorkspace
              projectId={PROJECT_ID}
              handoverId={HANDOVER_ID}
            />
          </NextIntlClientProvider>
        </QueryClientProvider>
      );
      const view = render(renderWorkspace());

      // Open Step 1 Auto-bundle preflight modal -> receives HASH_A
      fireEvent.click(
        screen.getByRole("button", {
          name: /auto-aggregate & publish handover page now/i,
        }),
      );
      const modal = screen.getByRole("dialog", {
        name: /review readiness before publishing/i,
      });
      const ackBox = await within(modal).findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      const publishBtn = within(modal).getByRole("button", {
        name: /^publish package$/i,
      });

      // Acknowledge HASH_A
      fireEvent.click(ackBox);
      expect(ackBox).toBeChecked();
      expect(publishBtn).toBeEnabled();

      // Trigger Recheck while loading -> checkbox and publish button MUST be disabled
      preflightIsPending = true;
      fireEvent.click(within(modal).getByRole("button", { name: /re-?check/i }));
      view.rerender(renderWorkspace());

      expect(
        within(modal).getByRole("checkbox", {
          name: /i have reviewed these readiness warnings/i,
        }),
      ).toBeDisabled();
      expect(
        within(modal).getByRole("button", { name: /^publish package$/i }),
      ).toBeDisabled();

      // Resolve Recheck with a DIFFERENT hash (HASH_B) -> prior acknowledgment MUST NOT apply!
      preflightIsPending = false;
      resolveRecheck(preflightB);
      await waitFor(() => {
        expect(
          within(modal).getByText(/2 high-priority task\(s\) do not have/i),
        ).toBeVisible();
      });
      view.rerender(renderWorkspace());

      const freshAck = within(modal).getByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      expect(freshAck).toBeEnabled();
      expect(freshAck).not.toBeChecked();
      expect(
        within(modal).getByRole("button", { name: /^publish package$/i }),
      ).toBeDisabled();
    });

    it("FE-4: restores Coordinator tab from ?section= and renders sanitized contextual Back link from ?returnUrl=", () => {
      vi.mocked(useHandoversModule.useHandoverDetailQuery).mockReturnValue({
        data: {
          detail: {
            handover: makeHandover(),
            publishedRevision: {
              id: "rev-1",
              handoverId: HANDOVER_ID,
              number: 1,
              publishedAt: "2026-11-01T10:00:00.000Z",
              publishedBy: USER_D,
              isCurrent: true,
              items: [],
            },
            capabilities: ["READ", "MANAGE"],
            requiredPendingCount: 0,
            canComplete: false,
          } satisfies HandoverDetailDto,
          etag: `"handover:${HANDOVER_ID}:4"`,
        },
        isPending: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      const safeReturn = `/projects/${PROJECT_ID}/documents?documentId=doc-9`;
      window.history.replaceState(
        null,
        "",
        `/projects/${PROJECT_ID}/handover/${HANDOVER_ID}?section=tasks&returnUrl=${encodeURIComponent(safeReturn)}`,
      );

      const first = wrap(
        <HandoverDetailWorkspace projectId={PROJECT_ID} handoverId={HANDOVER_ID} />,
      );

      // Coordinator opens directly on Task Transfers tab in Advanced Mode and renders safe Back link
      expect(
        screen.getByRole("heading", { name: /dispatch task handoff batch/i }),
      ).toBeVisible();
      expect(screen.getByTestId("handover-back-context-link")).toHaveAttribute(
        "href",
        safeReturn,
      );
      first.unmount();

      // Unsafe external returnUrl must NOT render a contextual Back link, while ?section=sources opens Published Package
      window.history.replaceState(
        null,
        "",
        `/projects/${PROJECT_ID}/handover/${HANDOVER_ID}?section=sources&returnUrl=${encodeURIComponent("https://evil.example/phish")}`,
      );
      wrap(
        <HandoverDetailWorkspace projectId={PROJECT_ID} handoverId={HANDOVER_ID} />,
      );
      expect(
        screen.getByRole("button", { name: /published package/i }).className,
      ).toContain("bg-brand-50");
      expect(
        screen.queryByTestId("handover-back-context-link"),
      ).not.toBeInTheDocument();
    });

    it("FE-R2-1a: customized selection calls server pre-draft preflight, blocks publish during loading/error, and sends server expectedPreflightHash + acknowledgeWarnings after retry & ack", async () => {
      const HASH_CUSTOM = "c".repeat(64);
      const createMutate = vi
        .fn()
        .mockResolvedValue({ data: { handoverId: HANDOVER_ID, version: 1 } });
      const autoBundleMutate = vi.fn().mockResolvedValue({
        data: { handover: makeHandover({ version: 2 }) },
      });
      const onCreated = vi.fn();

      const defaultPreview: DepartingMemberPreviewDto = {
        departingUserId: USER_A,
        projectId: PROJECT_ID,
        relatedProjects: [],
        tasks: [
          {
            id: "69e923c77859fd1c702d4b01",
            key: "CNTM-101",
            title: "Rotate JWT keys",
            status: "IN_PROGRESS",
            priority: "HIGH",
            version: 1,
            updatedAt: "2026-11-01T00:00:00.000Z",
            hasConfirmedNote: true,
            confirmedNoteCount: 1,
          },
          {
            id: "69e923c77859fd1c702d4b02",
            key: "CNTM-102",
            title: "Audit webhook retries",
            status: "TODO",
            priority: "MEDIUM",
            version: 1,
            updatedAt: "2026-11-01T00:00:00.000Z",
            hasConfirmedNote: false,
            confirmedNoteCount: 0,
          },
        ],
        sources: [
          {
            kind: "PROJECT_DOCUMENT",
            id: "69e923c77859fd1c702d4c01",
            version: "1",
            title: "Gateway Runbook",
            summary: "Ops guide",
            recipientReadable: true,
            knowledgeIndexState: "INDEXED",
          },
          {
            kind: "WORK_REPORT",
            id: "69e923c77859fd1c702d4c02",
            version: "2",
            title: "Sprint 11 Summary",
            summary: "Weekly summary",
            recipientReadable: true,
            knowledgeIndexState: "INDEXED",
          },
        ],
        preflight: makePreflight({
          preflightHash: HASH_A,
          readyToPublish: true,
          warnings: [],
        }),
      };

      const customServerPreflight = makePreflight({
        preflightHash: HASH_CUSTOM,
        readyToPublish: false,
        warnings: [
          {
            code: "TASKS_MISSING_NOTES",
            severity: "WARNING",
            message: "1 selected task is missing handover notes.",
            count: 1,
          },
        ],
        missingNoteTasks: [
          {
            taskId: "69e923c77859fd1c702d4b02",
            key: "CNTM-102",
            title: "Audit webhook retries",
            status: "TODO",
            priority: "MEDIUM",
            isCriticalOrHigh: false,
          },
        ],
      });

      let rejectFirstPreflight: ((err: Error) => void) | undefined;
      vi.mocked(handoverService.preflightDepartingPreview)
        .mockImplementationOnce(
          () =>
            new Promise((_resolve, reject) => {
              rejectFirstPreflight = reject;
            }),
        )
        .mockResolvedValueOnce(customServerPreflight);

      vi.mocked(
        useHandoversModule.useDepartingMemberPreviewQuery,
      ).mockReturnValue({
        data: defaultPreview,
        isPending: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
      } as never);
      vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue({
        ...idleMutation(),
        mutateAsync: createMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={onCreated}
        />,
      );

      // Step 1 -> Select departing member -> Step 2
      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      // Step 2: Customize selection (uncheck CNTM-101 and Sprint 11 Summary)
      fireEvent.click(screen.getByLabelText(/rotate jwt keys/i));
      fireEvent.click(screen.getByLabelText(/sprint 11 summary/i));

      // Advance to Step 3 -> triggers server pre-draft preflight for customized selection
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      // 1. While pending: shows loading skeleton, disables Publish, no synthetic local warning ack
      expect(
        await screen.findByTestId("handover-preflight-loading"),
      ).toBeVisible();
      const publishBtn = screen.getByRole("button", {
        name: /create handover/i,
      });
      expect(publishBtn).toBeDisabled();
      expect(
        screen.queryByRole("checkbox", {
          name: /i have reviewed these readiness warnings/i,
        }),
      ).not.toBeInTheDocument();

      await waitFor(() => {
        expect(handoverService.preflightDepartingPreview).toHaveBeenCalledWith(
          PROJECT_ID,
          {
            departingUserId: USER_A,
            successorUserId: null,
            taskIds: ["69e923c77859fd1c702d4b02"],
            selectedSources: [
              {
                kind: "PROJECT_DOCUMENT",
                id: "69e923c77859fd1c702d4c01",
                version: "1",
              },
            ],
          },
          expect.anything(),
        );
      });

      // 2. When server preflight fails: shows error with Retry and keeps Publish disabled
      rejectFirstPreflight?.(
        new ApiError(503, "SERVICE_UNAVAILABLE", "Preflight engine unavailable"),
      );
      expect(
        await screen.findByTestId("handover-preflight-error"),
      ).toBeVisible();
      expect(publishBtn).toBeDisabled();

      // 3. Click Retry -> resolves with server preflight warnings + HASH_CUSTOM
      fireEvent.click(screen.getByRole("button", { name: /retry check/i }));

      const ackCheckbox = await screen.findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      expect(ackCheckbox).toBeEnabled();
      expect(publishBtn).toBeDisabled();

      // 4. Acknowledge server warnings -> Publish enables and submits HASH_CUSTOM + acknowledgeWarnings: true
      fireEvent.click(ackCheckbox);
      expect(publishBtn).toBeEnabled();
      fireEvent.click(publishBtn);

      await waitFor(() => {
        expect(autoBundleMutate).toHaveBeenCalledWith(
          expect.objectContaining({
            overrideHandoverId: HANDOVER_ID,
            input: {
              taskIds: ["69e923c77859fd1c702d4b02"],
              selectedSources: [
                {
                  kind: "PROJECT_DOCUMENT",
                  id: "69e923c77859fd1c702d4c01",
                  version: "1",
                },
              ],
              expectedPreflightHash: HASH_CUSTOM,
              acknowledgeWarnings: true,
            },
          }),
        );
      });
      expect(onCreated).toHaveBeenCalledWith(HANDOVER_ID);
    });

    it("FE-R2-1b: blocks warning acknowledgment and publish when preflightHash is empty", async () => {
      const autoBundleMutate = vi.fn();
      const emptyHashPreflight = makePreflight({
        preflightHash: "",
        readyToPublish: false,
        warnings: [
          {
            code: "TASKS_MISSING_NOTES",
            severity: "WARNING",
            message: "Missing notes",
            count: 1,
          },
        ],
      });

      vi.mocked(handoverService.preflightDepartingPreview).mockResolvedValueOnce(
        emptyHashPreflight,
      );
      vi.mocked(
        useHandoversModule.useDepartingMemberPreviewQuery,
      ).mockReturnValue({
        data: {
          departingUserId: USER_A,
          projectId: PROJECT_ID,
          relatedProjects: [],
          tasks: [
            {
              id: "69e923c77859fd1c702d4b01",
              key: "CNTM-101",
              title: "Rotate JWT keys",
              status: "IN_PROGRESS",
              priority: "HIGH",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: false,
            },
            {
              id: "69e923c77859fd1c702d4b02",
              key: "CNTM-102",
              title: "Audit retries",
              status: "TODO",
              priority: "MEDIUM",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: true,
            },
          ],
          sources: [],
          preflight: makePreflight({ preflightHash: HASH_A }),
        },
        isPending: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={vi.fn()}
        />,
      );

      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByLabelText(/audit retries/i));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      const ackCheckbox = await screen.findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      expect(ackCheckbox).toBeDisabled();
      expect(
        screen.getByRole("button", { name: /create handover/i }),
      ).toBeDisabled();
      expect(autoBundleMutate).not.toHaveBeenCalled();
    });

    it("FE-R2-1c: re-runs server pre-draft preflight and clears warning acknowledgment when successor changes on Step 3 for a customized selection", async () => {
      const HASH_NO_SUCC = "d".repeat(64);
      const HASH_WITH_SUCC = "e".repeat(64);
      vi.mocked(handoverService.preflightDepartingPreview).mockImplementation(
        async (_pid, body) =>
          makePreflight({
            preflightHash: body.successorUserId ? HASH_WITH_SUCC : HASH_NO_SUCC,
            readyToPublish: false,
            warnings: body.successorUserId
              ? [
                  {
                    code: "SOURCES_EXCLUDED_FOR_RECIPIENT",
                    severity: "WARNING",
                    message: "1 source excluded for successor",
                    count: 1,
                  },
                ]
              : [
                  {
                    code: "SUCCESSOR_UNASSIGNED",
                    severity: "WARNING",
                    message: "No successor assigned",
                  },
                ],
          }),
      );

      vi.mocked(
        useHandoversModule.useDepartingMemberPreviewQuery,
      ).mockReturnValue({
        data: {
          departingUserId: USER_A,
          projectId: PROJECT_ID,
          relatedProjects: [],
          tasks: [
            {
              id: "69e923c77859fd1c702d4b01",
              key: "CNTM-101",
              title: "Rotate JWT keys",
              status: "IN_PROGRESS",
              priority: "HIGH",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: true,
            },
            {
              id: "69e923c77859fd1c702d4b02",
              key: "CNTM-102",
              title: "Audit retries",
              status: "TODO",
              priority: "MEDIUM",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: true,
            },
          ],
          sources: [],
          preflight: makePreflight({ preflightHash: HASH_A }),
        },
        isPending: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={vi.fn()}
        />,
      );

      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByLabelText(/audit retries/i));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      const firstAck = await screen.findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      fireEvent.click(firstAck);
      expect(firstAck).toBeChecked();

      // Switch successor on Step 3 -> must call preflightDepartingPreview with USER_B and clear acknowledgment
      fireEvent.click(
        screen.getByRole("combobox", { name: /successor recipient \(b\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /binh successor/i,
        }),
      );

      await waitFor(() => {
        expect(handoverService.preflightDepartingPreview).toHaveBeenCalledWith(
          PROJECT_ID,
          expect.objectContaining({
            departingUserId: USER_A,
            successorUserId: USER_B,
            taskIds: ["69e923c77859fd1c702d4b01"],
          }),
          expect.anything(),
        );
      });

      const refreshedAck = await screen.findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      expect(refreshedAck).not.toBeChecked();
      expect(
        screen.getByRole("button", { name: /create handover/i }),
      ).toBeDisabled();
    });

    it("FE-R2-P1: does not self-deadlock pendingBundle recovery when existingOpenHandovers refetches with the newly created OPEN draft", async () => {
      const stalePreflight = makePreflight({
        preflightHash: HASH_B,
        readyToPublish: false,
        warnings: [
          {
            code: "TASKS_MISSING_NOTES",
            severity: "WARNING",
            message: "1 task missing note",
            count: 1,
          },
        ],
      });
      const createMutate = vi
        .fn()
        .mockResolvedValue({ data: { handoverId: HANDOVER_ID, version: 1 } });
      const autoBundleMutate = vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError(
            409,
            "PREFLIGHT_STALE",
            "Preflight changed",
            undefined,
            false,
            { preflight: stalePreflight },
          ),
        )
        .mockResolvedValueOnce({
          data: { handover: makeHandover({ version: 2 }) },
        });
      const onCreated = vi.fn();

      vi.mocked(
        useHandoversModule.useDepartingMemberPreviewQuery,
      ).mockReturnValue({
        data: {
          departingUserId: USER_A,
          projectId: PROJECT_ID,
          relatedProjects: [],
          tasks: [
            {
              id: "69e923c77859fd1c702d4b01",
              key: "CNTM-101",
              title: "Rotate JWT keys",
              status: "IN_PROGRESS",
              priority: "HIGH",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: true,
            },
          ],
          sources: [],
          preflight: makePreflight({
            preflightHash: HASH_A,
            readyToPublish: true,
            warnings: [],
          }),
        },
        isPending: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
      } as never);
      vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue({
        ...idleMutation(),
        mutateAsync: createMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      });
      const renderModal = (existingOpenHandovers: HandoverSummaryDto[]) => (
        <QueryClientProvider client={queryClient}>
          <NextIntlClientProvider locale="en" messages={enMessages}>
            <CreateHandoverModal
              isOpen
              onClose={vi.fn()}
              organizationId="org-1"
              projectId={PROJECT_ID}
              currentUserId={USER_D}
              members={baseMembers}
              existingOpenHandovers={existingOpenHandovers}
              onCreated={onCreated}
            />
          </NextIntlClientProvider>
        </QueryClientProvider>
      );

      const view = render(renderModal([]));

      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByRole("button", { name: /create handover/i }));

      await waitFor(() => expect(autoBundleMutate).toHaveBeenCalledTimes(1));

      // Simulate HandoverListWorkspace refetching openItems with the newly created OPEN draft
      view.rerender(
        renderModal([
          makeHandover({
            id: HANDOVER_ID,
            departingUserId: USER_A,
            status: "OPEN",
          }),
        ]),
      );

      // BOTH Open Full Draft and Retry (after acknowledging fresh warning) MUST stay unlocked!
      const openDraftButtons = screen.getAllByRole("button", {
        name: /open full draft/i,
      });
      expect(openDraftButtons.every((btn) => !btn.hasAttribute("disabled"))).toBe(
        true,
      );

      const ackCheckbox = await screen.findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      expect(ackCheckbox).toBeEnabled();
      fireEvent.click(ackCheckbox);

      const retryBtn = screen.getByRole("button", {
        name: /retry publication/i,
      });
      expect(retryBtn).toBeEnabled();
      fireEvent.click(retryBtn);

      await waitFor(() => {
        expect(autoBundleMutate).toHaveBeenCalledTimes(2);
        expect(autoBundleMutate).toHaveBeenLastCalledWith(
          expect.objectContaining({
            overrideHandoverId: HANDOVER_ID,
            input: expect.objectContaining({
              expectedPreflightHash: HASH_B,
              acknowledgeWarnings: true,
            }),
          }),
        );
      });
      expect(onCreated).toHaveBeenCalledWith(HANDOVER_ID);
    });

    it("FE-R2-2a: preserves custom-scope preflight and acknowledgeWarnings across transient 500 autoBundle retry", async () => {
      const HASH_CUSTOM = "c".repeat(64);
      const createMutate = vi
        .fn()
        .mockResolvedValue({ data: { handoverId: HANDOVER_ID, version: 1 } });
      const autoBundleMutate = vi
        .fn()
        .mockRejectedValueOnce(new ApiError(500, "INTERNAL", "Temporary failure"))
        .mockResolvedValueOnce({
          data: { handover: makeHandover({ version: 2 }) },
        });
      const onCreated = vi.fn();

      vi.mocked(handoverService.preflightDepartingPreview).mockResolvedValue(
        makePreflight({
          preflightHash: HASH_CUSTOM,
          readyToPublish: false,
          warnings: [
            {
              code: "TASKS_MISSING_NOTES",
              severity: "WARNING",
              message: "1 task missing note",
              count: 1,
            },
          ],
        }),
      );
      vi.mocked(
        useHandoversModule.useDepartingMemberPreviewQuery,
      ).mockReturnValue({
        data: {
          departingUserId: USER_A,
          projectId: PROJECT_ID,
          relatedProjects: [],
          tasks: [
            {
              id: "69e923c77859fd1c702d4b01",
              key: "CNTM-101",
              title: "Rotate JWT keys",
              status: "IN_PROGRESS",
              priority: "HIGH",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: true,
            },
            {
              id: "69e923c77859fd1c702d4b02",
              key: "CNTM-102",
              title: "Audit retries",
              status: "TODO",
              priority: "MEDIUM",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: false,
            },
          ],
          sources: [],
          preflight: makePreflight({ preflightHash: HASH_A }),
        },
        isPending: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
      } as never);
      vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue({
        ...idleMutation(),
        mutateAsync: createMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={onCreated}
        />,
      );

      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByLabelText(/rotate jwt keys/i));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      const ackCheckbox = await screen.findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      fireEvent.click(ackCheckbox);
      fireEvent.click(screen.getByRole("button", { name: /create handover/i }));

      // Wait for 500 error -> panel stays mounted & ack preserved
      await waitFor(() => expect(autoBundleMutate).toHaveBeenCalledTimes(1));
      expect(screen.getByTestId("handover-preflight-panel")).toBeVisible();
      expect(
        screen.getByRole("checkbox", {
          name: /i have reviewed these readiness warnings/i,
        }),
      ).toBeChecked();

      const retryBtn = screen.getByRole("button", {
        name: /retry publication/i,
      });
      expect(retryBtn).toBeEnabled();
      fireEvent.click(retryBtn);

      await waitFor(() => {
        expect(autoBundleMutate).toHaveBeenCalledTimes(2);
        expect(autoBundleMutate).toHaveBeenLastCalledWith(
          expect.objectContaining({
            overrideHandoverId: HANDOVER_ID,
            input: expect.objectContaining({
              expectedPreflightHash: HASH_CUSTOM,
              acknowledgeWarnings: true,
            }),
          }),
        );
      });
      expect(onCreated).toHaveBeenCalledWith(HANDOVER_ID);
    });

    it("FE-R2-2b: hides stale default-scope preflight and renders Step 3 error with Retry when departingPreviewQuery errors on Step 3", async () => {
      const refetchMock = vi.fn();
      let previewState: {
        data: DepartingMemberPreviewDto | undefined;
        isPending: boolean;
        isFetching: boolean;
        isError: boolean;
        error: unknown;
        refetch: typeof refetchMock;
      } = {
        data: {
          departingUserId: USER_A,
          projectId: PROJECT_ID,
          relatedProjects: [],
          tasks: [
            {
              id: "69e923c77859fd1c702d4b01",
              key: "CNTM-101",
              title: "Rotate JWT keys",
              status: "IN_PROGRESS",
              priority: "HIGH",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: true,
            },
          ],
          sources: [],
          preflight: makePreflight({
            preflightHash: HASH_A,
            readyToPublish: true,
          }),
        },
        isPending: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchMock,
      };
      vi.mocked(
        useHandoversModule.useDepartingMemberPreviewQuery,
      ).mockImplementation(() => previewState as never);

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      });
      const renderModal = () => (
        <QueryClientProvider client={queryClient}>
          <NextIntlClientProvider locale="en" messages={enMessages}>
            <CreateHandoverModal
              isOpen
              onClose={vi.fn()}
              organizationId="org-1"
              projectId={PROJECT_ID}
              currentUserId={USER_D}
              members={baseMembers}
              onCreated={vi.fn()}
            />
          </NextIntlClientProvider>
        </QueryClientProvider>
      );

      const view = render(renderModal());
      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      expect(screen.getByTestId("handover-preflight-panel")).toBeVisible();

      // Simulate default-scope refetch failure (even with stale data still present on query)
      previewState = {
        ...previewState,
        isError: true,
        error: new ApiError(503, "SERVICE_UNAVAILABLE", "Preview service down"),
      };
      view.rerender(renderModal());

      expect(
        screen.queryByTestId("handover-preflight-panel"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("handover-preflight-error")).toHaveTextContent(
        /preview service down/i,
      );
      expect(
        screen.getByRole("button", { name: /create handover/i }),
      ).toBeDisabled();

      fireEvent.click(screen.getByRole("button", { name: /retry check/i }));
      expect(refetchMock).toHaveBeenCalledTimes(1);
    });

    it("FE-R2-2c: clears stale ack and surfaces error on fallback-less 409 PREFLIGHT_STALE and failed pendingBundle Re-check", async () => {
      const createMutate = vi
        .fn()
        .mockResolvedValue({ data: { handoverId: HANDOVER_ID, version: 1 } });
      const autoBundleMutate = vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError(409, "PREFLIGHT_STALE", "Preflight expired"),
        );
      const preflightMutate = vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError(503, "SERVICE_UNAVAILABLE", "Preflight refresh failed"),
        )
        .mockResolvedValueOnce(
          makePreflight({
            preflightHash: HASH_B,
            readyToPublish: false,
            warnings: [
              {
                code: "TASKS_MISSING_NOTES",
                severity: "WARNING",
                message: "1 task missing note",
                count: 1,
              },
            ],
          }),
        );

      vi.mocked(
        useHandoversModule.useDepartingMemberPreviewQuery,
      ).mockReturnValue({
        data: {
          departingUserId: USER_A,
          projectId: PROJECT_ID,
          relatedProjects: [],
          tasks: [
            {
              id: "69e923c77859fd1c702d4b01",
              key: "CNTM-101",
              title: "Rotate JWT keys",
              status: "IN_PROGRESS",
              priority: "HIGH",
              version: 1,
              updatedAt: "2026-11-01T00:00:00.000Z",
              hasConfirmedNote: false,
            },
          ],
          sources: [],
          preflight: makePreflight({
            preflightHash: HASH_A,
            readyToPublish: false,
            warnings: [
              {
                code: "TASKS_MISSING_NOTES",
                severity: "WARNING",
                message: "1 task missing note",
                count: 1,
              },
            ],
          }),
        },
        isPending: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
      } as never);
      vi.mocked(useHandoversModule.useCreateHandoverMutation).mockReturnValue({
        ...idleMutation(),
        mutateAsync: createMutate,
      } as never);
      vi.mocked(
        useHandoversModule.useAutoBundleHandoverMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: autoBundleMutate,
      } as never);
      vi.mocked(
        useHandoversModule.usePreflightAutoBundleMutation,
      ).mockReturnValue({
        ...idleMutation(),
        mutateAsync: preflightMutate,
      } as never);

      wrap(
        <CreateHandoverModal
          isOpen
          onClose={vi.fn()}
          organizationId="org-1"
          projectId={PROJECT_ID}
          currentUserId={USER_D}
          members={baseMembers}
          onCreated={vi.fn()}
        />,
      );

      fireEvent.click(
        screen.getByRole("combobox", { name: /departing member \(a\)/i }),
      );
      fireEvent.click(
        within(screen.getByRole("listbox")).getByRole("option", {
          name: /an departing/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));

      // Acknowledge HASH_A and submit -> 409 PREFLIGHT_STALE with no details.preflight AND fallback preflight fails
      fireEvent.click(
        screen.getByRole("checkbox", {
          name: /i have reviewed these readiness warnings/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /create handover/i }));

      expect(
        await screen.findByTestId("handover-preflight-error"),
      ).toHaveTextContent(/preflight refresh failed/i);
      // Stale preflight panel is cleared and Retry bundle is disabled until fresh preflight succeeds
      expect(
        screen.queryByTestId("handover-preflight-panel"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /retry publication/i }),
      ).toBeDisabled();

      // Clicking Retry check recovers fresh HASH_B and leaves checkbox UNCHECKED (stale ack was cleared!)
      fireEvent.click(screen.getByRole("button", { name: /retry check/i }));
      const freshAck = await screen.findByRole("checkbox", {
        name: /i have reviewed these readiness warnings/i,
      });
      expect(freshAck).not.toBeChecked();
      expect(
        screen.getByRole("button", { name: /retry publication/i }),
      ).toBeDisabled();
    });
  });
});

describe("Successor task transfer filters", () => {
  it("uses live transfer state independently of ownership and falls back for missing rows", () => {
    const states = [
      "PENDING",
      "COMMITTED",
      "ALREADY_ASSIGNED",
      "DRIFTED",
      "CONFLICT",
      "UNKNOWN",
      "SKIPPED",
    ] as const;
    const tasks = [...states, "legacy"].map((title, i) => ({
      id: String(i),
      key: "TASK-" + i,
      title,
      status: "TODO",
      dueDate: null,
      disposition: i === 0 ? ("TRANSFERRED" as const) : ("DEPARTING" as const),
      canAddNote: false,
    }));
    const live = states.map((transferState, i) => ({
      ...makeWorkspace().taskItems[0]!,
      taskId: String(i),
      transferState,
      ownedBySuccessor: true,
    }));
    const table = (items: typeof live) => (
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <HandoverTasksTable
          projectId={PROJECT_ID}
          handover={makeHandover()}
          isSuccessor
          tasks={tasks}
          postAcceptanceTasks={items}
          membersById={new Map()}
          localeCode="en"
          showTaskAiActions={false}
          onOpenNote={vi.fn()}
        />
      </NextIntlClientProvider>
    );
    const { rerender } = render(table(live));
    expect(screen.getByText("PENDING").closest("tr")).toHaveTextContent(
      "Pending transfer",
    );
    expect(screen.getByText("DRIFTED").closest("tr")).toHaveTextContent(
      "Reassigned after transfer",
    );
    fireEvent.click(screen.getByRole("button", { name: "Pending transfer" }));
    expect(screen.getByText("PENDING")).toBeInTheDocument();
    expect(screen.getByText("legacy")).toBeInTheDocument();
    expect(screen.queryByText("COMMITTED")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Transferred to you" }));
    for (const state of states) {
      expect(Boolean(screen.queryByText(state))).toBe(
        ["COMMITTED", "ALREADY_ASSIGNED"].includes(state),
      );
    }
    rerender(table([]));
    expect(screen.getByText("PENDING")).toBeInTheDocument();
    expect(screen.queryByText("COMMITTED")).toBeNull();
  });
});
