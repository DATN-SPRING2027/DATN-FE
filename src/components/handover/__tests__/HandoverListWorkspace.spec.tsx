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
import {
  useCreateHandoverMutation,
  useHandoversQuery,
} from "@/lib/queries/handovers/useHandovers";
import {
  autoBundleHandover,
  listHandovers,
  preflightDepartingPreview,
  previewDepartingMember,
  setHandoverCoordinator,
  setHandoverSuccessor,
  updateHandoverMetadata,
} from "@/lib/queries/handovers/handover.service";
import type { HandoverSummaryDto } from "@/lib/queries/handovers/handover.types";
import HandoverListWorkspace from "../HandoverListWorkspace";

const pushMock = vi.fn();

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
  useRouter: () => ({ push: pushMock }),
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
vi.mock("@/lib/queries/projects/useProjectSettings", () => ({
  useProjectManagementAccess: () => ({
    canAccessSettings: true,
    isPending: false,
  }),
}));
vi.mock("@/lib/queries/handovers/useHandovers", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/queries/handovers/useHandovers")>();
  return {
    ...actual,
    useHandoversQuery: vi.fn(),
    useCreateHandoverMutation: vi.fn(),
  };
});
vi.mock("@/lib/queries/handovers/handover.service", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/lib/queries/handovers/handover.service")
    >();
  return {
    ...actual,
    listHandovers: vi.fn(),
    setHandoverCoordinator: vi.fn(),
    setHandoverSuccessor: vi.fn(),
    previewDepartingMember: vi.fn(),
    preflightDepartingPreview: vi.fn(),
    autoBundleHandover: vi.fn(),
    updateHandoverMetadata: vi.fn(),
  };
});

const mockedCurrentUser = vi.mocked(useCurrentUserQuery);
const mockedProject = vi.mocked(useProjectQuery);
const mockedMembers = vi.mocked(useProjectMembersQuery);
const mockedCandidates = vi.mocked(useProjectMemberCandidatesQuery);
const mockedAddMember = vi.mocked(useAddProjectMember);
const mockedLeaders = vi.mocked(useProjectLeadersQuery);
const mockedHandovers = vi.mocked(useHandoversQuery);
const mockedCreateMutation = vi.mocked(useCreateHandoverMutation);
const mockedSetCoordinator = vi.mocked(setHandoverCoordinator);

const PROJECT_ID = "69e923c77859fd1c702d4c21";

function makeSummary(
  overrides: Partial<HandoverSummaryDto> = {},
): HandoverSummaryDto {
  return {
    id: "69e923c77859fd1c702d4d01",
    projectId: PROJECT_ID,
    teamId: null,
    departingUserId: "69e923c77859fd1c702d4a01",
    assignedLeaderId: "69e923c77859fd1c702d4a02",
    successorUserId: "69e923c77859fd1c702d4a03",
    assignmentVersion: 1,
    title: "Gateway & Session Security Handover",
    version: 2,
    status: "OPEN",
    publishedRevisionId: "69e923c77859fd1c702d4e01",
    draftVersion: 1,
    targetCompletionDate: "2026-11-15T00:00:00.000Z",
    overdue: true,
    createdAt: "2026-10-28T00:00:00.000Z",
    updatedAt: "2026-10-28T02:00:00.000Z",
    ...overrides,
  };
}

function renderWorkspace() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <HandoverListWorkspace projectId={PROJECT_ID} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return {
    ...result,
    rerenderWorkspace: () =>
      result.rerender(
        <QueryClientProvider client={queryClient}>
          <NextIntlClientProvider locale="en" messages={messages}>
            <HandoverListWorkspace projectId={PROJECT_ID} />
          </NextIntlClientProvider>
        </QueryClientProvider>,
      ),
  };
}

describe("HandoverListWorkspace", () => {
  beforeEach(() => {
    mockedHandovers.mockReturnValue({
      data: { data: [], nextCursor: null },
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(previewDepartingMember).mockReset().mockImplementation(async (projectId, departingUserId) => ({
      projectId, departingUserId, relatedProjects: [], tasks: [], sources: [],
    }));
    vi.mocked(preflightDepartingPreview).mockReset().mockResolvedValue({
      preflightHash: "f".repeat(64),
      readyToPublish: true,
      requiresFullDraftHint: false,
      hardBlockers: [],
      warnings: [],
      excludedSources: [],
      missingNoteTasks: [],
      counts: {
        selectedTaskCount: 1,
        criticalOrHighMissingNotesCount: 0,
        tasksWithNotesCount: 1,
        tasksMissingNotesCount: 0,
        selectedSourceCount: 1,
        recipientReadableSourceCount: 1,
        excludedSourceCount: 0,
      },
    });
    vi.mocked(autoBundleHandover).mockReset().mockResolvedValue({ data: {} } as never);
    vi.mocked(updateHandoverMetadata).mockReset().mockResolvedValue({} as never);
    pushMock.mockReset();
    mockedSetCoordinator.mockReset();

    mockedCurrentUser.mockReturnValue({
      data: {
        id: "69e923c77859fd1c702d4a02",
        name: "Leader Minh",
        email: "leader@continuum.local",
        organizationId: "org-1",
        roles: ["ADMIN"],
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCurrentUserQuery>);

    mockedProject.mockReturnValue({
      data: {
        id: PROJECT_ID,
        organizationId: "org-1",
        name: "Continuum Core Platform",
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
            id: "mem-1",
            userId: "69e923c77859fd1c702d4a01",
            projectId: PROJECT_ID,
            role: "MEMBER",
            status: "ACTIVE",
            user: {
              id: "69e923c77859fd1c702d4a01",
              fullName: "An Nguyen",
              email: "an@continuum.local",
            },
          },
          {
            id: "mem-2",
            userId: "69e923c77859fd1c702d4a02",
            projectId: PROJECT_ID,
            role: "TEAM_LEADER",
            status: "ACTIVE",
            user: {
              id: "mem-2",
              fullName: "Leader Minh",
              email: "leader@continuum.local",
            },
          },
          {
            id: "mem-3",
            userId: "69e923c77859fd1c702d4a03",
            projectId: PROJECT_ID,
            role: "MEMBER",
            status: "ACTIVE",
            user: {
              id: "69e923c77859fd1c702d4a03",
              fullName: "Binh Tran",
              email: "binh@continuum.local",
            },
          },
        ],
      },
      isSuccess: true,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectMembersQuery>);

    mockedCandidates.mockReturnValue({
      data: [],
      isSuccess: true,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectMemberCandidatesQuery>);

    mockedAddMember.mockReturnValue({
      mutateAsync: vi.fn(),
      reset: vi.fn(),
      isPending: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAddProjectMember>);

    mockedCreateMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      reset: vi.fn(),
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCreateHandoverMutation>);

    mockedLeaders.mockReturnValue({
      data: [
        {
          userId: "69e923c77859fd1c702d4a02",
          fullName: "Leader Minh",
          email: "leader@continuum.local",
          avatarUrl: null,
          role: "TEAM_LEADER",
          status: "ACTIVE",
        },
      ],
      isSuccess: true,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectLeadersQuery>);
  });

  it("queries participant views using the signed-in actor filter", () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole("button", { name: "My handovers" }));
    expect(mockedHandovers).toHaveBeenLastCalledWith(PROJECT_ID, { participantRole: "DEPARTING" });
    fireEvent.click(screen.getByRole("button", { name: "Assigned handovers" }));
    expect(mockedHandovers).toHaveBeenLastCalledWith(PROJECT_ID, { participantRole: "SUCCESSOR" });
  });

  it("blocks creation until preview resolves and retries publication with the same empty selection", async () => {
    let releasePreview: (() => void) | undefined;
    vi.mocked(previewDepartingMember).mockImplementationOnce((projectId, departingUserId) =>
      new Promise((resolve) => {
        releasePreview = () => resolve({ projectId, departingUserId, relatedProjects: [], tasks: [], sources: [] });
      }),
    );
    const handoverId = "69e923c77859fd1c702d4d77";
    const create = vi.fn().mockResolvedValue({ data: { handoverId } });
    mockedCreateMutation.mockReturnValue({
      mutateAsync: create, reset: vi.fn(), isPending: false, isError: false,
    } as never);
    vi.mocked(autoBundleHandover).mockRejectedValueOnce(new Error("connection lost"));
    renderWorkspace();
    fireEvent.click(screen.getAllByRole("button", { name: /new handover/i })[0]!);
    fireEvent.click(screen.getByRole("combobox", { name: /departing member \(a\)/i }));
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /an nguyen/i }));
    const continueBtn = screen.getByRole("button", { name: /continue/i });
    expect(continueBtn).toBeDisabled();
    fireEvent.click(continueBtn);
    expect(create).not.toHaveBeenCalled();
    await waitFor(() => expect(releasePreview).toBeDefined());
    releasePreview?.();
    await waitFor(() => expect(continueBtn).toBeEnabled());
    fireEvent.click(continueBtn);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    const submit = screen.getByRole("button", { name: /create handover/i });
    fireEvent.click(submit);
    const retry = await screen.findByRole("button", { name: "Retry publication" });
    const intent = vi.mocked(autoBundleHandover).mock.calls[0];
    expect(intent).toEqual([PROJECT_ID, handoverId, expect.any(String), { taskIds: [], selectedSources: [] }, expect.any(String)]);
    fireEvent.click(retry);
    await waitFor(() => expect(autoBundleHandover).toHaveBeenCalledTimes(2));
    expect(vi.mocked(autoBundleHandover).mock.calls[1]).toEqual(intent);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("clears a setup error before showing validation for the next submission", async () => {
    const createMock = vi.fn().mockResolvedValueOnce({
      data: { handoverId: "69e923c77859fd1c702d4d77" },
    });
    mockedCreateMutation.mockReturnValue({
      mutateAsync: createMock,
      reset: vi.fn(),
      isPending: false,
      isError: false,
    } as never);
    vi.mocked(autoBundleHandover).mockRejectedValueOnce(
      new ApiError(422, "INVALID_SELECTION", "Temporary setup failure"),
    );
    renderWorkspace();
    fireEvent.click(screen.getAllByRole("button", { name: /new handover/i })[0]!);
    fireEvent.change(screen.getByLabelText(/handover title/i), {
      target: { value: "Updated handover title" },
    });
    fireEvent.click(screen.getByRole("combobox", { name: /departing member \(a\)/i }));
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /an nguyen/i,
      }),
    );

    const step1Next = screen.getByRole("button", { name: /continue/i });
    await waitFor(() => expect(step1Next).toBeEnabled());
    fireEvent.click(step1Next);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    const submit = screen.getByRole("button", { name: /create handover/i });
    fireEvent.click(submit);
    expect(
      await screen.findAllByText(/Temporary setup failure/),
    ).not.toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: /people & date/i }));
    fireEvent.change(screen.getByLabelText(/handover title/i), {
      target: { value: "x" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(
      await screen.findAllByText(
        "Enter a handover title between 3 and 200 characters.",
      ),
    ).not.toHaveLength(0);
    expect(
      screen.queryAllByText(/Temporary setup failure/),
    ).toHaveLength(0);
  });

  it("unlocks the creation form after a definitive publication client error", async () => {
    const handoverId = "69e923c77859fd1c702d4d77";
    const create = vi.fn().mockResolvedValue({ data: { handoverId } });
    mockedCreateMutation.mockReturnValue({
      mutateAsync: create, reset: vi.fn(), isPending: false, isError: false,
    } as never);
    vi.mocked(autoBundleHandover).mockRejectedValueOnce(
      new ApiError(422, "INVALID_SELECTION", "The selection is no longer valid."),
    );
    renderWorkspace();
    fireEvent.click(screen.getAllByRole("button", { name: /new handover/i })[0]!);
    fireEvent.change(screen.getByLabelText(/handover title/i), {
      target: { value: "Handover with invalid source" },
    });
    fireEvent.click(screen.getByRole("combobox", { name: /departing member \(a\)/i }));
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /an nguyen/i,
      }),
    );

    const step1Next = screen.getByRole("button", { name: /continue/i });
    await waitFor(() => expect(step1Next).toBeEnabled());
    fireEvent.click(step1Next);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    const submit = screen.getByRole("button", { name: /create handover/i });
    fireEvent.click(submit);
    expect(
      await screen.findAllByText(/The selection is no longer valid\./),
    ).not.toHaveLength(0);
    expect(
      screen.queryByRole("button", { name: "Retry publication" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /people & date/i }));
    expect(screen.getByLabelText(/handover title/i)).toBeEnabled();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("allows B to be coordinator D and preserves B when the same coordinator is selected again", async () => {
    const addMember = vi.fn();
    mockedAddMember.mockReturnValue({
      mutateAsync: addMember,
      reset: vi.fn(),
      isPending: false,
      isError: false,
      error: null,
    } as never);

    const create = vi
      .fn()
      .mockResolvedValue({ data: { handoverId: "created-handover" } });
    mockedCreateMutation.mockReturnValue({
      mutateAsync: create,
      reset: vi.fn(),
      isPending: false,
      isError: false,
    } as never);
    mockedHandovers.mockReturnValue({
      data: { data: [], nextCursor: null },
      isPending: false,
      isError: false,
    } as never);
    renderWorkspace();
    fireEvent.click(
      screen.getAllByRole("button", { name: /new handover/i })[0]!,
    );
    fireEvent.change(screen.getByLabelText(/handover title/i), {
      target: { value: "Leader takes over specialist knowledge" },
    });
    fireEvent.click(
      screen.getByRole("combobox", { name: /departing member \(a\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /an nguyen/i,
      }),
    );
    const step1Next = screen.getByRole("button", { name: /continue/i });
    await waitFor(() => expect(step1Next).toBeEnabled());
    fireEvent.click(step1Next);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    const recipient = screen.getByRole("combobox", {
      name: /successor recipient \(b\)/i,
    });
    fireEvent.click(recipient);
    expect(
      within(screen.getByRole("listbox")).queryByRole("option", {
        name: /an nguyen/i,
      }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /leader minh/i,
      }),
    );
    fireEvent.click(
      screen.getByRole("combobox", { name: /coordinator leader \(d\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /leader minh/i,
      }),
    );
    expect(recipient).toHaveTextContent("Leader Minh");
    const submit = screen.getByRole("button", { name: /create handover/i });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          departingUserId: "69e923c77859fd1c702d4a01",
          assignedLeaderId: "69e923c77859fd1c702d4a02",
          successorUserId: "69e923c77859fd1c702d4a02",
        }),
      ),
    );
    expect(addMember).not.toHaveBeenCalled();
  });

  it("lists Organization colleagues in Successor (B) even when Project has only 1 member, and auto-adds B to Project in 1 click before creating Handover", async () => {
    const callOrder: string[] = [];
    const addMemberMutate = vi.fn().mockImplementation(async (uid: string) => {
      callOrder.push(`addMember:${uid}`);
      return { id: "new-mem", userId: uid, status: "ACTIVE" };
    });
    const createMutate = vi.fn().mockImplementation(async () => {
      callOrder.push("createHandover");
      return { data: { handoverId: "69e923c77859fd1c702d4d88" } };
    });

    mockedAddMember.mockReturnValue({
      mutateAsync: addMemberMutate,
      reset: vi.fn(),
      isPending: false,
      isError: false,
      error: null,
    } as never);

    mockedCreateMutation.mockReturnValue({
      mutateAsync: createMutate,
      reset: vi.fn(),
      isPending: false,
      isError: false,
    } as never);

    // Project currently has ONLY 1 member (Leader Minh, who is departing!)
    mockedMembers.mockReturnValue({
      data: {
        data: [
          {
            id: "mem-only-1",
            userId: "69e923c77859fd1c702d4a02",
            projectId: PROJECT_ID,
            role: "TEAM_LEADER",
            status: "ACTIVE",
            user: {
              id: "69e923c77859fd1c702d4a02",
              fullName: "Leader Minh",
              email: "leader@continuum.local",
            },
          },
        ],
      },
      isSuccess: true,
      isPending: false,
      isError: false,
    } as never);

    // Organization has colleague Chau Le (not yet in the project)
    mockedCandidates.mockReturnValue({
      data: [
        {
          userId: "69e923c77859fd1c702d4a02",
          email: "leader@continuum.local",
          fullName: "Leader Minh",
          avatarUrl: null,
          organizationMembershipStatus: "ACTIVE",
          isProjectMember: true,
        },
        {
          userId: "69e923c77859fd1c702d4c99",
          email: "chau.org@continuum.local",
          fullName: "Chau Le",
          avatarUrl: null,
          organizationMembershipStatus: "ACTIVE",
          isProjectMember: false,
        },
      ],
      isSuccess: true,
      isPending: false,
      isError: false,
    } as never);

    mockedHandovers.mockReturnValue({
      data: { data: [], nextCursor: null },
      isPending: false,
      isError: false,
    } as never);

    renderWorkspace();
    fireEvent.click(
      screen.getAllByRole("button", { name: /new handover/i })[0]!,
    );

    fireEvent.change(screen.getByLabelText(/handover title/i), {
      target: { value: "Core Platform Rotation to Colleague" },
    });

    // Pick Leader Minh as Departing (A)
    fireEvent.click(
      screen.getByRole("combobox", { name: /departing member \(a\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /leader minh/i,
      }),
    );
    const step1Next = screen.getByRole("button", { name: /continue/i });
    await waitFor(() => expect(step1Next).toBeEnabled());
    fireEvent.click(step1Next);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    // Open Successor (B) -> Chau Le from Organization is listed with "Org member · Auto-add"
    fireEvent.click(
      screen.getByRole("combobox", { name: /successor recipient \(b\)/i }),
    );
    const listbox = screen.getByRole("listbox");
    const orgOption = within(listbox).getByRole("option", { name: /chau le/i });
    expect(orgOption).toHaveTextContent(/org member · auto-add/i);
    fireEvent.click(orgOption);

    // Auto-add notice appears clearly
    expect(
      screen.getByText(
        /colleague will be automatically added to this project upon submission/i,
      ),
    ).toBeVisible();

    const submit = screen.getByRole("button", { name: /create handover/i });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);

    await waitFor(() => {
      expect(createMutate).toHaveBeenCalledTimes(1);
    });

    expect(callOrder).toEqual([
      "addMember:69e923c77859fd1c702d4c99",
      "createHandover",
    ]);
    expect(createMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Core Platform Rotation to Colleague",
        departingUserId: "69e923c77859fd1c702d4a02",
        assignedLeaderId: "69e923c77859fd1c702d4a02",
        successorUserId: "69e923c77859fd1c702d4c99",
      }),
    );
  });

  it("gracefully treats 409 PROJECT_MEMBERSHIP_ALREADY_ACTIVE as success during 1-click auto-add", async () => {
    const addMemberMutate = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiError(
          409,
          "PROJECT_MEMBERSHIP_ALREADY_ACTIVE",
          "The user is already an active Project member.",
        ),
      );
    const createMutate = vi
      .fn()
      .mockResolvedValue({ data: { handoverId: "69e923c77859fd1c702d4d90" } });

    mockedAddMember.mockReturnValue({
      mutateAsync: addMemberMutate,
      reset: vi.fn(),
      isPending: false,
      isError: false,
      error: null,
    } as never);
    mockedCreateMutation.mockReturnValue({
      mutateAsync: createMutate,
      reset: vi.fn(),
      isPending: false,
      isError: false,
    } as never);
    mockedCandidates.mockReturnValue({
      data: [
        {
          userId: "69e923c77859fd1c702d4c88",
          email: "khoa@continuum.local",
          fullName: "Khoa Pham",
          avatarUrl: null,
          organizationMembershipStatus: "ACTIVE",
          isProjectMember: false,
        },
      ],
      isSuccess: true,
      isPending: false,
      isError: false,
    } as never);
    mockedHandovers.mockReturnValue({
      data: { data: [], nextCursor: null },
      isPending: false,
      isError: false,
    } as never);

    renderWorkspace();
    fireEvent.click(
      screen.getAllByRole("button", { name: /new handover/i })[0]!,
    );
    fireEvent.change(screen.getByLabelText(/handover title/i), {
      target: { value: "Concurrent Membership Race Check" },
    });
    fireEvent.click(
      screen.getByRole("combobox", { name: /departing member \(a\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /an nguyen/i,
      }),
    );
    const step1Next = screen.getByRole("button", { name: /continue/i });
    await waitFor(() => expect(step1Next).toBeEnabled());
    fireEvent.click(step1Next);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    fireEvent.click(
      screen.getByRole("combobox", { name: /successor recipient \(b\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /khoa pham/i,
      }),
    );

    const submit = screen.getByRole("button", { name: /create handover/i });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);

    await waitFor(() => {
      expect(createMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          successorUserId: "69e923c77859fd1c702d4c88",
        }),
      );
    });
  });

  it("renders accessible loading skeleton while fetching initial handovers", () => {
    mockedHandovers.mockReturnValue({
      data: undefined,
      isPending: true,
      isFetching: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useHandoversQuery>);

    renderWorkspace();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("renders empty state when project has zero handovers", () => {
    mockedHandovers.mockReturnValue({
      data: { data: [], nextCursor: null },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useHandoversQuery>);

    renderWorkspace();
    expect(
      screen.getByRole("heading", { name: /no knowledge handovers yet/i }),
    ).toBeVisible();
  });

  it("renders KPI strip with tabular-nums and filters handover rows by search and status", () => {
    mockedHandovers.mockReturnValue({
      data: {
        data: [
          makeSummary({
            id: "ho-1",
            title: "Gateway & Session Security Handover",
            status: "OPEN",
            overdue: true,
          }),
          makeSummary({
            id: "ho-2",
            title: "Search Indexing Pipeline Handover",
            status: "COMPLETED",
            overdue: false,
          }),
        ],
        nextCursor: null,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useHandoversQuery>);

    renderWorkspace();

    const totalMetric = screen.getByText("2");
    expect(totalMetric).toHaveClass("tabular-nums");
    expect(
      screen.getAllByText("Gateway & Session Security Handover").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Search Indexing Pipeline Handover").length,
    ).toBeGreaterThan(0);

    const searchInput = screen.getByRole("searchbox");
    fireEvent.change(searchInput, { target: { value: "Search Indexing" } });

    expect(
      screen.queryByText("Gateway & Session Security Handover"),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByText("Search Indexing Pipeline Handover").length,
    ).toBeGreaterThan(0);
  });

  it("renders server error state with retry trigger on non-ACL failure", () => {
    const refetchMock = vi.fn();
    mockedHandovers.mockReturnValue({
      data: undefined,
      isPending: false,
      isFetching: false,
      isError: true,
      error: new ApiError(
        500,
        "INTERNAL_ERROR",
        "Database temporarily unavailable",
      ),
      refetch: refetchMock,
    } as unknown as ReturnType<typeof useHandoversQuery>);

    renderWorkspace();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /database temporarily unavailable/i,
    );
  });

  it("renders permission denied state and supports Org Manager safe coordinator recovery with stable retry idempotency key", async () => {
    const refetchMock = vi.fn();
    mockedHandovers.mockReturnValue({
      data: undefined,
      isPending: false,
      isFetching: false,
      isError: true,
      error: new ApiError(403, "FORBIDDEN", "Not a project member"),
      refetch: refetchMock,
    } as unknown as ReturnType<typeof useHandoversQuery>);

    mockedSetCoordinator
      .mockRejectedValueOnce(new Error("Temporary gateway timeout"))
      .mockResolvedValueOnce({
        data: {
          operationId: "op-coord-1",
          handoverId: "69e923c77859fd1c702d4d99",
          version: 4,
          status: "OPEN",
          revisionId: null,
          replayed: true,
        },
        etag: '"handover:69e923c77859fd1c702d4d99:4"',
        replayed: true,
      });

    renderWorkspace();

    const appointButtons = screen.getAllByRole("button", {
      name: /appoint coordinator/i,
    });
    fireEvent.click(appointButtons[0]!);

    const coordDialog = screen.getByRole("dialog", {
      name: /appoint \/ update coordinator leader \(d\)/i,
    });
    fireEvent.change(within(coordDialog).getByLabelText(/handover id/i), {
      target: { value: "69e923c77859fd1c702d4d99" },
    });
    fireEvent.change(within(coordDialog).getByLabelText(/expected version/i), {
      target: { value: "3" },
    });
    fireEvent.change(
      within(coordDialog).getByLabelText(/^coordinator leader \(d\)$/i),
      {
        target: { value: "69e923c77859fd1c702d4a02" },
      },
    );
    fireEvent.change(
      within(coordDialog).getByLabelText(/appointment reason/i),
      {
        target: { value: "Departing leader stepped down; appointing Minh." },
      },
    );

    fireEvent.click(
      screen.getByRole("button", { name: /confirm coordinator/i }),
    );

    await waitFor(() => {
      expect(mockedSetCoordinator).toHaveBeenCalledTimes(1);
    });

    const firstIdemKey = mockedSetCoordinator.mock.calls[0]?.[4];
    expect(typeof firstIdemKey).toBe("string");

    // Retry same submission after timeout -> reuses exact same Idempotency-Key
    fireEvent.click(
      screen.getByRole("button", { name: /confirm coordinator/i }),
    );

    await waitFor(() => {
      expect(mockedSetCoordinator).toHaveBeenCalledTimes(2);
    });

    expect(mockedSetCoordinator).toHaveBeenNthCalledWith(
      2,
      PROJECT_ID,
      "69e923c77859fd1c702d4d99",
      '"handover:69e923c77859fd1c702d4d99:3"',
      {
        assignedLeaderId: "69e923c77859fd1c702d4a02",
        reason: "Departing leader stepped down; appointing Minh.",
      },
      firstIdemKey,
    );
  });

  it("supports creating a handover for an INACTIVE departed member (A01) with verified Project Leader (D), accessible comboboxes, and UTC date presets", async () => {
    const createMutateAsync = vi.fn().mockResolvedValue({
      data: { handoverId: "69e923c77859fd1c702d4d77" },
    });
    mockedCreateMutation.mockReturnValue({
      mutateAsync: createMutateAsync,
      reset: vi.fn(),
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCreateHandoverMutation>);

    mockedMembers.mockReturnValue({
      data: {
        data: [
          {
            id: "mem-departed",
            userId: "69e923c77859fd1c702d4a99",
            organizationId: "org-1",
            projectId: PROJECT_ID,
            status: "INACTIVE",
            joinedAt: "2026-09-01T00:00:00.000Z",
            user: {
              id: "69e923c77859fd1c702d4a99",
              fullName: "Lan Pham",
              email: "lan.departed@continuum.local",
            },
          },
          {
            id: "mem-leader",
            userId: "69e923c77859fd1c702d4a02",
            organizationId: "org-1",
            projectId: PROJECT_ID,
            status: "ACTIVE",
            joinedAt: "2026-09-01T00:00:00.000Z",
            user: {
              id: "69e923c77859fd1c702d4a02",
              fullName: "Leader Minh",
              email: "leader@continuum.local",
            },
          },
          {
            id: "mem-successor",
            userId: "69e923c77859fd1c702d4a03",
            organizationId: "org-1",
            projectId: PROJECT_ID,
            status: "ACTIVE",
            joinedAt: "2026-09-01T00:00:00.000Z",
            user: {
              id: "69e923c77859fd1c702d4a03",
              fullName: "Binh Tran",
              email: "binh@continuum.local",
            },
          },
        ],
      },
      isSuccess: true,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjectMembersQuery>);

    mockedHandovers.mockReturnValue({
      data: { data: [], nextCursor: null },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useHandoversQuery>);

    renderWorkspace();

    // Verify all memberships (ACTIVE + INACTIVE) are requested without status="ACTIVE" lock
    expect(mockedMembers).toHaveBeenCalledWith(
      "org-1",
      PROJECT_ID,
      {
        page: 1,
        pageSize: 100,
      },
      { allPages: true },
    );

    const newButtons = screen.getAllByRole("button", {
      name: /new handover/i,
    });
    fireEvent.click(newButtons[0]!);

    const dialog = screen.getByRole("dialog", {
      name: /create knowledge handover/i,
    });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(
      screen.getByRole("button", { name: /close dialog/i }),
    ).toBeInTheDocument();

    // Validation marks title aria-invalid when continuing prematurely on Step 1
    const step1Continue = screen.getByRole("button", { name: /continue/i });
    await waitFor(() => expect(step1Continue).toBeEnabled());
    fireEvent.click(step1Continue);
    const titleInput = screen.getByLabelText(/handover title/i);
    expect(titleInput).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(titleInput, {
      target: { value: "Billing Outbox & Retry Worker Transition" },
    });
    expect(screen.getByText("40 / 200")).toBeVisible();

    // Open Departing member (A) combobox -> INACTIVE member Lan Pham is selectable with Departed badge
    const departingTrigger = screen.getByRole("combobox", {
      name: /departing member \(a\)/i,
    });
    fireEvent.click(departingTrigger);

    const departingListbox = screen.getByRole("listbox");
    const departedOption = within(departingListbox).getByRole("option", {
      name: /lan pham/i,
    });
    expect(departedOption).toHaveTextContent(/departed/i);
    fireEvent.click(departedOption);

    // Quick preset +30d updates target completion date and renders UTC badge
    fireEvent.click(screen.getByRole("button", { name: "+30d" }));
    expect(screen.getByText(/\(UTC\) · in 30d/i)).toBeVisible();

    // Step 1 -> Step 2 (Review Scope) -> Step 3 (Assign Successor & Coordinator)
    await waitFor(() => expect(step1Continue).toBeEnabled());
    fireEvent.click(step1Continue);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(screen.getByText(/verified project leader/i)).toBeVisible();

    // Open Successor (B) combobox -> INACTIVE member Lan Pham is excluded, ACTIVE Binh Tran is available
    const successorTrigger = screen.getByRole("combobox", {
      name: /successor recipient \(b\)/i,
    });
    fireEvent.click(successorTrigger);
    const successorListbox = screen.getByRole("listbox");
    expect(
      within(successorListbox).queryByRole("option", { name: /lan pham/i }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(successorListbox).getByRole("option", { name: /binh tran/i }),
    );

    const submit = screen.getByRole("button", { name: /create handover/i });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);

    await waitFor(() => {
      expect(createMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Billing Outbox & Retry Worker Transition",
          departingUserId: "69e923c77859fd1c702d4a99",
          assignedLeaderId: "69e923c77859fd1c702d4a02",
          successorUserId: "69e923c77859fd1c702d4a03",
          teamId: null,
        }),
      );
    });

    expect(pushMock).toHaveBeenCalledWith(
      `/projects/${PROJECT_ID}/handover/69e923c77859fd1c702d4d77`,
    );
  });

  it("hides New Handover CTA for an Org Manager who is not a Project Leader and pre-populates Handover ID, Version, and verified Leaders in Appoint Coordinator modal", async () => {
    mockedCurrentUser.mockReturnValue({
      data: {
        id: "69e923c77859fd1c702d4a99",
        name: "Org Admin Outside Project",
        email: "manager@continuum.ai",
        organizationId: "org-1",
        roles: ["ADMIN"],
      },
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCurrentUserQuery>);

    mockedHandovers.mockReturnValue({
      data: {
        data: [
          makeSummary({
            id: "69e923c77859fd1c702d4d54",
            title: "Completed Historical Handover",
            version: 12,
            status: "COMPLETED",
            assignedLeaderId: "69e923c77859fd1c702d4a02",
          }),
          makeSummary({
            id: "69e923c77859fd1c702d4d55",
            title: "Active Core Transition",
            version: 7,
            status: "OPEN",
            assignedLeaderId: "69e923c77859fd1c702d4a02",
          }),
        ],
        nextCursor: null,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useHandoversQuery>);

    renderWorkspace();

    // Org Admin is not in verifiedLeadersMap -> New Handover CTA is hidden, Appoint Coordinator is visible
    expect(
      screen.queryByRole("button", { name: /new handover/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /appoint coordinator/i }),
    );

    expect(screen.getByLabelText(/handover id/i)).toHaveValue(
      "69e923c77859fd1c702d4d55",
    );
    expect(screen.getByLabelText(/expected version/i)).toHaveValue(7);

    // Quick-select only includes OPEN handovers (excludes COMPLETED historical handovers)
    const handoverSelect = document.getElementById(
      "coord-handover-select",
    ) as HTMLSelectElement;
    const handoverOptionLabels = within(handoverSelect)
      .getAllByRole("option")
      .map((opt) => opt.textContent ?? "");
    expect(
      handoverOptionLabels.some((label) =>
        /active core transition/i.test(label),
      ),
    ).toBe(true);
    expect(
      handoverOptionLabels.some((label) =>
        /completed historical handover/i.test(label),
      ),
    ).toBe(false);

    const coordDialog = screen.getByRole("dialog", {
      name: /appoint \/ update coordinator leader \(d\)/i,
    });
    const leaderSelect = within(coordDialog).getByLabelText(
      /^coordinator leader \(d\)$/i,
    );
    const options = within(leaderSelect).getAllByRole("option");
    const optionLabels = options.map((opt) => opt.textContent ?? "");
    expect(optionLabels.some((label) => /leader minh/i.test(label))).toBe(true);
    expect(optionLabels.some((label) => /an nguyen/i.test(label))).toBe(false);
    expect(optionLabels.some((label) => /binh tran/i.test(label))).toBe(false);
  });

  it("shows no-matches empty state with Clear filters when an active server-side filter returns zero items", () => {
    mockedHandovers.mockReturnValue({
      data: { data: [], nextCursor: null },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useHandoversQuery>);

    renderWorkspace();
    expect(
      screen.getByRole("heading", { name: /no knowledge handovers yet/i }),
    ).toBeVisible();

    fireEvent.change(screen.getByLabelText(/^status$/i), {
      target: { value: "COMPLETED" },
    });

    expect(
      screen.getByRole("heading", { name: /no handovers match your filters/i }),
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: /no knowledge handovers yet/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /clear filters/i }).length,
    ).toBeGreaterThan(0);
  });

  it("keeps the search input mounted and focused while a new search query is loading", () => {
    mockedHandovers.mockReturnValue({
      data: {
        data: [makeSummary({ title: "Gateway & Session Security Handover" })],
        nextCursor: null,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    const { rerenderWorkspace } = renderWorkspace();
    const searchInput = screen.getByRole("searchbox");
    searchInput.focus();
    expect(document.activeElement).toBe(searchInput);

    fireEvent.change(searchInput, { target: { value: "Gateway" } });

    mockedHandovers.mockReturnValue({
      data: undefined,
      isPending: true,
      isFetching: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    rerenderWorkspace();

    expect(screen.getByRole("searchbox")).toBe(searchInput);
    expect(document.activeElement).toBe(searchInput);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("shows a dedicated participant-view empty state with View all handovers CTA when Assigned or My handovers is empty", () => {
    const projectItem = makeSummary({
      id: "ho-project-1",
      title: "Active Project Transition",
    });
    mockedHandovers.mockImplementation((_projectId, filter) => {
      if (filter?.participantRole) {
        return {
          data: { data: [], nextCursor: null },
          isPending: false,
          isFetching: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        } as never;
      }
      return {
        data: { data: [projectItem], nextCursor: null },
        isPending: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as never;
    });

    renderWorkspace();
    expect(
      screen.getAllByText("Active Project Transition").length,
    ).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole("button", { name: "Assigned handovers" }),
    );
    expect(
      screen.getByRole("heading", { name: /no assigned handovers/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/no knowledge handovers yet/i),
    ).not.toBeInTheDocument();
    const emptySection = screen
      .getByRole("heading", { name: /no assigned handovers/i })
      .closest("section")!;
    expect(
      within(emptySection).queryByRole("button", { name: /new handover/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(emptySection).getByRole("button", { name: /view all handovers/i }),
    );
    expect(
      screen.getAllByText("Active Project Transition").length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "My handovers" }));
    expect(
      screen.getByRole("heading", { name: /no handovers from you/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/no knowledge handovers yet/i),
    ).not.toBeInTheDocument();
  });

  it("renders Split-Pane vertical stepper, live preview, Step 2 category filters, Back navigation, and Task-Notes-only hint in Step 3", async () => {
    vi.mocked(previewDepartingMember).mockResolvedValueOnce({
      projectId: PROJECT_ID,
      departingUserId: "69e923c77859fd1c702d4a01",
      relatedProjects: [],
      tasks: [
        {
          id: "task-1",
          key: "FE-42",
          title: "Migrate OAuth session guard",
          status: "IN_PROGRESS",
          priority: "HIGH",
          version: 1,
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
      ],
      sources: [
        {
          kind: "TASK_NOTE",
          id: "note-1",
          version: "1",
          title: "OAuth rotation checklist note",
          summary: "",
        },
        {
          kind: "PROJECT_DOCUMENT",
          id: "doc-1",
          version: "2",
          title: "Gateway Auth Architecture",
          summary: "",
        },
      ],
    });

    renderWorkspace();
    fireEvent.click(screen.getAllByRole("button", { name: /new handover/i })[0]!);

    const dialog = screen.getByRole("dialog", {
      name: /create knowledge handover/i,
    });
    const verticalNav = within(dialog).getByRole("navigation", {
      name: /handover creation steps/i,
    });
    expect(
      within(verticalNav).getByRole("button", { name: /people & date/i }),
    ).toHaveAttribute("aria-current", "step");

    // Select departing member -> auto-fills title and loads preview
    fireEvent.click(
      within(dialog).getByRole("combobox", { name: /departing member \(a\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /an nguyen/i,
      }),
    );

    const continueBtn = within(dialog).getByRole("button", {
      name: /continue/i,
    });
    await waitFor(() => expect(continueBtn).toBeEnabled());
    fireEvent.click(continueBtn);

    // Step 2: Vertical stepper updates current step & category filter pills work
    expect(
      within(verticalNav).getByRole("button", { name: /review scope/i }),
    ).toHaveAttribute("aria-current", "step");
    expect(
      within(dialog).getByText("Migrate OAuth session guard"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Gateway Auth Architecture"),
    ).toBeInTheDocument();

    // Filter to Documents -> uncheck official doc so only Task Notes remain selected
    fireEvent.click(
      within(dialog).getByRole("button", { name: /documents \(1\)/i }),
    );
    expect(
      within(dialog).queryByText("Migrate OAuth session guard"),
    ).not.toBeInTheDocument();
    const docCheckbox = within(dialog).getByLabelText(
      /gateway auth architecture/i,
    );
    fireEvent.click(docCheckbox);

    // Continue to Step 3 -> Task-Notes-only warning appears upfront
    fireEvent.click(within(dialog).getByRole("button", { name: /continue/i }));
    expect(
      within(verticalNav).getByRole("button", { name: /assign & publish/i }),
    ).toHaveAttribute("aria-current", "step");
    expect(
      within(dialog).getByText(/only task notes are selected/i),
    ).toBeInTheDocument();

    // Back button returns smoothly to Step 2 with state preserved
    fireEvent.click(within(dialog).getByRole("button", { name: /^back$/i }));
    expect(
      within(verticalNav).getByRole("button", { name: /review scope/i }),
    ).toHaveAttribute("aria-current", "step");
  });

  it("blocks creating a duplicate OPEN handover for the same departing member, never silently overwrites it, and navigates via Open existing handover CTA", async () => {
    const existing = makeSummary({
      id: "69e923c77859fd1c702d4d88",
      departingUserId: "69e923c77859fd1c702d4a01",
      title: "Existing Auth Handover",
      status: "OPEN",
    });
    mockedHandovers.mockReturnValue({
      data: { data: [existing], nextCursor: null },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderWorkspace();
    fireEvent.click(screen.getAllByRole("button", { name: /new handover/i })[0]!);
    const dialog = screen.getByRole("dialog", {
      name: /create knowledge handover/i,
    });

    fireEvent.click(
      within(dialog).getByRole("combobox", { name: /departing member \(a\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /an nguyen/i,
      }),
    );

    const alert = within(dialog).getByRole("alert");
    expect(alert).toHaveTextContent(/existing auth handover/i);
    expect(
      within(dialog).getByRole("button", { name: /continue/i }),
    ).toBeDisabled();
    expect(updateHandoverMetadata).not.toHaveBeenCalled();
    expect(autoBundleHandover).not.toHaveBeenCalled();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /open existing handover/i }),
    );
    expect(pushMock).toHaveBeenCalledWith(
      `/projects/${PROJECT_ID}/handover/${existing.id}`,
    );
  });

  it("synchronizes List progress column across Steps 1, 2, 3, and 4 using additive handover.progress", () => {
    mockedHandovers.mockReturnValue({
      data: {
        data: [
          makeSummary({
            id: "ho-step-1",
            title: "Draft Package Handover",
            publishedRevisionId: null,
            progress: {
              step: 1,
              packageAccepted: false,
              selectedTaskCount: 2,
              verifiedTaskCount: 0,
            },
          }),
          makeSummary({
            id: "ho-step-2",
            title: "Awaiting Receipt Handover",
            publishedRevisionId: "rev-2",
            progress: {
              step: 2,
              packageAccepted: false,
              selectedTaskCount: 2,
              verifiedTaskCount: 0,
            },
          }),
          makeSummary({
            id: "ho-step-3",
            title: "Task Transfer Handover",
            publishedRevisionId: "rev-3",
            progress: {
              step: 3,
              packageAccepted: true,
              selectedTaskCount: 2,
              verifiedTaskCount: 1,
            },
          }),
          makeSummary({
            id: "ho-step-4-ready",
            title: "Zero Task Ready Handover",
            publishedRevisionId: "rev-4",
            progress: {
              step: 4,
              packageAccepted: true,
              selectedTaskCount: 0,
              verifiedTaskCount: 0,
            },
          }),
        ],
        nextCursor: null,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderWorkspace();
    expect(
      screen.getAllByText("Step 1/4 · Publish package").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Step 2/4 · Confirm receipt").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Step 3/4 · Transfer tasks").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Step 4/4 · Ready to complete").length,
    ).toBeGreaterThan(0);
  });

  it("exposes aria-pressed on participant view tabs and fails closed without showing stale rows when refresh returns 403", () => {
    mockedHandovers.mockReturnValue({
      data: {
        data: [makeSummary({ title: "Sensitive Project Handover" })],
        nextCursor: null,
      },
      isPending: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as never);

    const { rerenderWorkspace } = renderWorkspace();
    const allBtn = screen.getByRole("button", { name: "All handovers" });
    const myBtn = screen.getByRole("button", { name: "My handovers" });
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(myBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(myBtn);
    expect(myBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");

    // Background refresh fails with 403 while stale data is still cached -> must fail closed!
    mockedHandovers.mockReturnValue({
      data: {
        data: [makeSummary({ title: "Sensitive Project Handover" })],
        nextCursor: null,
      },
      isPending: false,
      isFetching: false,
      isError: true,
      error: new ApiError(403, "FORBIDDEN", "Access revoked"),
      refetch: vi.fn(),
    } as never);

    rerenderWorkspace();
    expect(
      screen.queryByText("Sensitive Project Handover"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: /handover views/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /access restricted/i }),
    ).toBeVisible();
  });

  it("clears stale title validation error immediately when selecting a departing member auto-fills a valid title", async () => {
    renderWorkspace();
    fireEvent.click(screen.getAllByRole("button", { name: /new handover/i })[0]!);
    const dialog = screen.getByRole("dialog", {
      name: /create knowledge handover/i,
    });

    // Click Continue with empty title -> triggers title validation error
    fireEvent.click(within(dialog).getByRole("button", { name: /continue/i }));
    expect(
      within(dialog).getByText(
        /enter a handover title between 3 and 200 characters/i,
      ),
    ).toBeVisible();
    expect(within(dialog).getByLabelText(/handover title/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );

    // Select departing member -> auto-fills title and clears stale invalid state
    fireEvent.click(
      within(dialog).getByRole("combobox", { name: /departing member \(a\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /an nguyen/i,
      }),
    );

    await waitFor(() => {
      expect(
        within(dialog).getByLabelText(/handover title/i),
      ).not.toHaveAttribute("aria-invalid", "true");
    });
    expect(
      within(dialog).queryByText(
        /enter a handover title between 3 and 200 characters/i,
      ),
    ).not.toBeInTheDocument();
  });

  it("handles server 409 OPEN_HANDOVER_ALREADY_EXISTS without mutating or overwriting the existing handover and links to it", async () => {
    const existingServerHandover = makeSummary({
      id: "69e923c77859fd1c702d4d99",
      departingUserId: "69e923c77859fd1c702d4a01",
      title: "Unlisted Open Handover From Server",
      status: "OPEN",
    });

    vi.mocked(useCreateHandoverMutation).mockReturnValue({
      mutateAsync: vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError(
            409,
            "OPEN_HANDOVER_ALREADY_EXISTS",
            "An open handover already exists for this departing member.",
          ),
        ),
      isPending: false,
      isError: false,
      error: null,
      reset: vi.fn(),
    } as never);
    vi.mocked(listHandovers).mockResolvedValueOnce({
      data: [existingServerHandover],
      nextCursor: null,
    });

    renderWorkspace();
    fireEvent.click(screen.getAllByRole("button", { name: /new handover/i })[0]!);
    const dialog = screen.getByRole("dialog", {
      name: /create knowledge handover/i,
    });

    // Step 1 -> select departing member (not present in client existingOpenHandovers)
    fireEvent.click(
      within(dialog).getByRole("combobox", { name: /departing member \(a\)/i }),
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /an nguyen/i,
      }),
    );

    const continueBtn = within(dialog).getByRole("button", {
      name: /continue/i,
    });
    await waitFor(() => expect(continueBtn).toBeEnabled());
    fireEvent.click(continueBtn);

    // Step 2 -> Step 3 -> Submit
    fireEvent.click(within(dialog).getByRole("button", { name: /continue/i }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: /create handover/i }),
    );

    // Server 409 -> returns to Step 1 with conflict alert + Open existing handover CTA, ZERO silent overwrite calls
    await waitFor(() => {
      expect(
        within(dialog).getByRole("button", { name: /open existing handover/i }),
      ).toBeVisible();
    });
    expect(
      within(dialog).getAllByText(/unlisted open handover from server/i).length,
    ).toBeGreaterThan(0);
    expect(updateHandoverMetadata).not.toHaveBeenCalled();
    expect(setHandoverSuccessor).not.toHaveBeenCalled();
    expect(autoBundleHandover).not.toHaveBeenCalled();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /open existing handover/i }),
    );
    expect(pushMock).toHaveBeenCalledWith(
      `/projects/${PROJECT_ID}/handover/${existingServerHandover.id}`,
    );
  });
});
