import { act, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import { useHandoversQuery } from "@/lib/queries/handovers/useHandovers";
import {
  useKnowledgeGapAvailabilityQuery,
  useKnowledgeGapFindingsQuery,
} from "@/lib/queries/knowledge-gap/useKnowledgeGaps";
import { useProjectMembersQuery } from "@/lib/queries/projects/useProjectMembers";
import type { Project } from "@/lib/queries/projects/useProjects";
import {
  useProjectTasksQuery,
  useProjectTaskSummaryQuery,
} from "@/lib/queries/tasks/useTasks";
import {
  useDocumentsQuery,
  useProjectTaskNotesQuery,
} from "@/lib/queries/work-notes/useWorkNotes";
import ProjectOverview, { syncProjectTabUrl } from "./ProjectOverview";

const management = vi.hoisted(() => ({ canAccessSettings: true }));
const memberAddAccess = vi.hoisted(() => ({ isSuccess: false }));

vi.mock("react-apexcharts", () => ({
  default: () => <div data-testid="mock-apex-donut" />,
}));
vi.mock("@/lib/queries/projects/useProjectSettings", () => ({
  useProjectManagementAccess: () => management,
}));
vi.mock("@/lib/queries/projects/useProjectMembers", () => ({
  useProjectMembersQuery: vi.fn(),
  useProjectMemberAddAccess: () => memberAddAccess,
}));
vi.mock("@/lib/queries/auth/useAuth", () => ({
  useCurrentUserQuery: vi.fn(),
}));
vi.mock("@/lib/queries/tasks/useTasks", () => ({
  useProjectTaskSummaryQuery: vi.fn(),
  useProjectTasksQuery: vi.fn(),
}));
vi.mock("@/lib/queries/work-notes/useWorkNotes", () => ({
  useDocumentsQuery: vi.fn(),
  useProjectTaskNotesQuery: vi.fn(),
}));
vi.mock("@/lib/queries/knowledge-gap/useKnowledgeGaps", () => ({
  useKnowledgeGapAvailabilityQuery: vi.fn(),
  useKnowledgeGapFindingsQuery: vi.fn(),
}));
vi.mock("@/lib/queries/handovers/useHandovers", () => ({
  useHandoversQuery: vi.fn(),
}));
vi.mock("./members/ProjectMembers", () => ({ default: () => null }));
vi.mock("./ProjectSettings", () => ({ default: () => null }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const project: Project = {
  id: "project-1",
  organizationId: "org-1",
  name: "Apollo",
  code: "APOLLO",
  visibility: "PRIVATE",
  status: "ACTIVE",
  createdBy: "user-1",
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-20T00:00:00.000Z",
};

const membersQuery = vi.mocked(useProjectMembersQuery);
const currentUserQuery = vi.mocked(useCurrentUserQuery);
const taskSummaryQuery = vi.mocked(useProjectTaskSummaryQuery);
const tasksQuery = vi.mocked(useProjectTasksQuery);
const documentsQuery = vi.mocked(useDocumentsQuery);
const notesQuery = vi.mocked(useProjectTaskNotesQuery);
const gapAvailabilityQuery = vi.mocked(useKnowledgeGapAvailabilityQuery);
const gapFindingsQuery = vi.mocked(useKnowledgeGapFindingsQuery);
const handoversQuery = vi.mocked(useHandoversQuery);

function renderOverview(override?: Partial<Project>) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProjectOverview project={{ ...project, ...override }} />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  membersQuery.mockReset();
  currentUserQuery.mockReset();
  taskSummaryQuery.mockReset();
  tasksQuery.mockReset();
  documentsQuery.mockReset();
  notesQuery.mockReset();
  gapAvailabilityQuery.mockReset();
  gapFindingsQuery.mockReset();
  handoversQuery.mockReset();

  management.canAccessSettings = true;
  memberAddAccess.isSuccess = false;

  currentUserQuery.mockReturnValue({
    data: {
      id: "user-a",
      email: "an@example.com",
      name: "Nguyen Van An",
      organizationId: "org-1",
      roles: ["MEMBER"],
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useCurrentUserQuery>);

  taskSummaryQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
    isPending: false,
    isError: true,
  } as unknown as ReturnType<typeof useProjectTaskSummaryQuery>);

  tasksQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
    isPending: false,
    isError: true,
  } as unknown as ReturnType<typeof useProjectTasksQuery>);

  documentsQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
    isPending: false,
    isError: true,
  } as unknown as ReturnType<typeof useDocumentsQuery>);

  notesQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
    isPending: false,
    isError: true,
  } as unknown as ReturnType<typeof useProjectTaskNotesQuery>);

  gapAvailabilityQuery.mockReturnValue({
    data: { projectId: "project-1", features: { KNOWLEDGE_GAP: false } },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useKnowledgeGapAvailabilityQuery>);

  gapFindingsQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useKnowledgeGapFindingsQuery>);

  handoversQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
    isPending: false,
    isError: true,
  } as unknown as ReturnType<typeof useHandoversQuery>);
});

it("hides Add member until the server grants member-add authority", () => {
  membersQuery.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
  } as ReturnType<typeof useProjectMembersQuery>);
  const view = renderOverview();
  expect(
    screen.queryByRole("button", { name: "Open Add member form" }),
  ).not.toBeInTheDocument();
  memberAddAccess.isSuccess = true;
  view.rerender(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProjectOverview project={project} />
    </NextIntlClientProvider>,
  );
  expect(
    screen.getByRole("button", { name: "Open Add member form" }),
  ).toBeVisible();
  memberAddAccess.isSuccess = false;
  view.rerender(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProjectOverview project={project} />
    </NextIntlClientProvider>,
  );
  expect(
    screen.queryByRole("button", { name: "Open Add member form" }),
  ).not.toBeInTheDocument();
});

it("keeps Project section navigation in the sidebar instead of a duplicate tab bar", () => {
  management.canAccessSettings = false;
  membersQuery.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
  } as ReturnType<typeof useProjectMembersQuery>);
  renderOverview();
  expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("navigation", { name: "Project sections" }),
  ).not.toBeInTheDocument();
});

it("shows the live active Project member total and avatar stack on Overview", () => {
  membersQuery.mockReturnValue({
    data: {
      data: [
        {
          id: "m-1",
          organizationId: "org-1",
          projectId: "project-1",
          userId: "user-a",
          status: "ACTIVE",
          joinedAt: "2026-10-01T00:00:00.000Z",
          user: { id: "user-a", email: "an@example.com", fullName: "Nguyen Van An" },
        },
      ],
      pagination: { page: 1, pageSize: 20, totalItems: 7, totalPages: 1 },
    },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectMembersQuery>);

  renderOverview({ activeMemberCount: 7 });

  const countNode = screen.getByText("7");
  expect(countNode).toBeVisible();
  expect(countNode).toHaveClass("tabular-nums");
  expect(membersQuery).toHaveBeenCalledWith(
    "org-1",
    "project-1",
    { page: 1, pageSize: 1, status: "ACTIVE" },
    { enabled: false, staleTime: 15_000 },
  );
  expect(membersQuery).toHaveBeenCalledWith(
    "org-1",
    "project-1",
    { page: 1, pageSize: 6, status: "ACTIVE" },
    { enabled: true, staleTime: 15_000 },
  );
});

it("falls back to the member summary endpoint when the Project summary omits its count", () => {
  membersQuery.mockReturnValue({
    data: {
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 3, totalPages: 1 },
    },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectMembersQuery>);

  renderOverview();
  expect(screen.getByText("3")).toBeVisible();
});

it("does not invent a member total while the request is pending or denied", () => {
  membersQuery.mockReturnValue({
    data: undefined,
    isPending: true,
    isError: false,
  } as unknown as ReturnType<typeof useProjectMembersQuery>);

  const view = renderOverview();
  expect(screen.getByText("Loading members…")).toBeVisible();
  expect(screen.queryByText("0")).not.toBeInTheDocument();

  membersQuery.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
  } as unknown as ReturnType<typeof useProjectMembersQuery>);
  view.rerender(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProjectOverview project={project} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText("Member data unavailable")).toBeVisible();
  expect(screen.queryByText("0")).not.toBeInTheDocument();
});

it("preserves history.state in syncProjectTabUrl and marks custom tab events handled", () => {
  const existingState = { __NA: true, custom: "existing" };
  window.history.replaceState(
    existingState,
    "",
    "/projects/project-1/overview",
  );
  const replaceStateSpy = vi.spyOn(window.history, "replaceState");
  try {
    syncProjectTabUrl("project-1", "members");
    expect(replaceStateSpy).toHaveBeenCalledWith(
      existingState,
      "",
      "/projects/project-1/members",
    );

    membersQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
    } as unknown as ReturnType<typeof useProjectMembersQuery>);
    renderOverview();

    const tabEvent = new CustomEvent("continuum:project-tab-change", {
      detail: { projectId: "project-1", tab: "members" },
      cancelable: true,
    });
    let notCancelled = true;
    act(() => {
      notCancelled = window.dispatchEvent(tabEvent);
    });
    expect(notCancelled).toBe(false);
  } finally {
    replaceStateSpy.mockRestore();
    window.history.replaceState(null, "", "/");
  }
});

it("renders real KPIs, progress metrics, AI insights, My tasks, and Recent activity", () => {
  membersQuery.mockReturnValue({
    data: {
      data: [
        {
          id: "m-1",
          organizationId: "org-1",
          projectId: "project-1",
          userId: "user-a",
          status: "ACTIVE",
          joinedAt: "2026-10-01T00:00:00.000Z",
          user: { id: "user-a", email: "an@example.com", fullName: "Nguyen Van An" },
        },
      ],
      pagination: { page: 1, pageSize: 20, totalItems: 6, totalPages: 1 },
    },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectMembersQuery>);

  taskSummaryQuery.mockReturnValue({
    data: {
      asOf: "2026-12-16T00:00:00.000Z",
      total: 128,
      byStatus: [
        { key: "DONE", count: 86 },
        { key: "IN_PROGRESS", count: 34 },
        { key: "TODO", count: 8 },
      ],
      byPriority: [],
      byType: [],
      byAssignee: [],
      overdue: 8,
      dueNext7Days: 3,
      completedLast7Days: 10,
      createdLast7Days: 4,
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectTaskSummaryQuery>);

  tasksQuery.mockReturnValue({
    data: {
      items: [
        {
          id: "task-1",
          projectId: "project-1",
          key: "APOLLO-1",
          title: "Implement payment webhook verification",
          type: "TASK",
          status: "IN_PROGRESS",
          priority: "HIGH",
          assigneeId: "user-a",
          createdBy: "user-1",
          parentId: null,
          sprintId: null,
          labels: [],
          subtaskCounts: { total: 0, done: 0 },
          dueDate: "2026-12-19T00:00:00.000Z",
          startDate: null,
          createdAt: "2026-12-10T09:00:00.000Z",
          updatedAt: "2026-12-16T14:26:00.000Z",
          version: 1,
        },
      ],
      nextAfterId: null,
      nextCursor: null,
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectTasksQuery>);

  documentsQuery.mockReturnValue({
    data: {
      data: [
        {
          id: "doc-1",
          projectId: "project-1",
          title: "Payment Intent API v2",
          type: "API_SPECIFICATION",
          version: 2,
          status: "APPROVED",
          createdBy: "user-a",
          createdAt: "2026-12-15T10:00:00.000Z",
          updatedAt: "2026-12-16T11:03:00.000Z",
          permissions: {
            canCreate: true,
            canEdit: true,
            canSubmit: true,
            canReview: true,
            canConfigure: true,
          },
        },
      ],
      pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useDocumentsQuery>);

  notesQuery.mockReturnValue({
    data: {
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectTaskNotesQuery>);

  gapAvailabilityQuery.mockReturnValue({
    data: { projectId: "project-1", features: { KNOWLEDGE_GAP: true } },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useKnowledgeGapAvailabilityQuery>);

  gapFindingsQuery.mockReturnValue({
    data: {
      visibleSummary: {
        total: 13,
        active: 11,
        reopened: 2,
        cleared: 0,
        byStatusClass: {
          CONFIRMED_VIOLATION: 8,
          POTENTIAL_IMPROVEMENT: 5,
          INSUFFICIENT_INFORMATION: 0,
          EVALUATION_UNAVAILABLE: 0,
        },
        bySeverity: { CRITICAL: 2, HIGH: 5, MEDIUM: 4, LOW: 2 },
        byRuleId: {},
      },
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useKnowledgeGapFindingsQuery>);

  handoversQuery.mockReturnValue({
    data: {
      data: [],
      nextCursor: null,
      summary: { total: 2, open: 1, overdue: 1, completed: 1, unassignedSuccessor: 0 },
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useHandoversQuery>);

  renderOverview({ activeMemberCount: 6 });

  const kpiStrip = screen.getByTestId("project-overview-kpi-strip");
  expect(within(kpiStrip).getByText("128")).toBeVisible();
  expect(within(kpiStrip).getByText("86")).toBeVisible();
  expect(within(kpiStrip).getByText("34")).toBeVisible();
  const overdueNum = within(kpiStrip).getByText("8");
  expect(overdueNum).toBeVisible();
  expect(overdueNum).toHaveClass("text-error-600");

  expect(screen.getByText("67.2%")).toBeVisible();
  expect(
    within(screen.getByTestId("project-progress-donut")).getByText("Completed"),
  ).toBeVisible();

  const insights = screen.getByTestId("project-ai-insights-card");
  expect(within(insights).getByText("11 tasks at risk of delay")).toBeVisible();
  expect(
    within(insights).getByText("8 overdue · 3 due within 7 days"),
  ).toBeVisible();
  expect(within(insights).getByText("13 knowledge gaps")).toBeVisible();
  expect(within(insights).getByText("1 open handover package")).toBeVisible();
  expect(
    within(insights).getByText("1 overdue package · awaiting completion"),
  ).toBeVisible();

  const myTasks = screen.getByTestId("project-my-tasks-card");
  const taskLink = within(myTasks).getByRole("link", {
    name: /APOLLO-1.*Implement payment webhook verification/i,
  });
  expect(taskLink).toHaveAttribute(
    "href",
    "/projects/project-1/work?taskId=task-1",
  );
  expect(within(myTasks).getAllByText("12/19/2026").length).toBeGreaterThanOrEqual(
    1,
  );

  const activity = screen.getByTestId("project-recent-activity-card");
  expect(within(activity).getByText("Payment Intent API v2 · v2")).toBeVisible();
  expect(within(activity).getAllByText("Nguyen Van An").length).toBeGreaterThanOrEqual(1);
});

it("hides redundant project code badge when code duplicates project name, uses neutral gray for TODO, and sorts quiet zero-issue insights last", () => {
  membersQuery.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
  } as ReturnType<typeof useProjectMembersQuery>);
  taskSummaryQuery.mockReturnValue({
    data: {
      asOf: "2026-12-16T09:30:00.000Z",
      total: 4,
      byStatus: [
        { key: "DONE", count: 1 },
        { key: "IN_REVIEW", count: 1 },
        { key: "TODO", count: 2 },
      ],
      byPriority: [],
      byType: [],
      byAssignee: [],
      overdue: 2,
      dueNext7Days: 0,
      completedLast7Days: 1,
      createdLast7Days: 1,
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectTaskSummaryQuery>);
  tasksQuery.mockReturnValue({
    data: {
      items: [
        {
          id: "task-todo",
          projectId: "project-1",
          key: "GEN-1",
          title: "Prepare staging checklist",
          type: "TASK",
          status: "TODO",
          priority: "MEDIUM",
          assigneeId: "user-a",
          createdBy: "user-1",
          parentId: null,
          sprintId: null,
          labels: [],
          subtaskCounts: { total: 0, done: 0 },
          dueDate: "2026-12-20T00:00:00.000Z",
          startDate: null,
          createdAt: "2026-12-10T09:00:00.000Z",
          updatedAt: "2026-12-16T09:00:00.000Z",
          version: 1,
        },
        {
          id: "task-review",
          projectId: "project-1",
          key: "GEN-2",
          title: "Review webhook contract",
          type: "TASK",
          status: "IN_REVIEW",
          priority: "HIGH",
          assigneeId: "user-a",
          createdBy: "user-1",
          parentId: null,
          sprintId: null,
          labels: [],
          subtaskCounts: { total: 0, done: 0 },
          dueDate: "2026-12-21T00:00:00.000Z",
          startDate: null,
          createdAt: "2026-12-10T09:00:00.000Z",
          updatedAt: "2026-12-16T09:00:00.000Z",
          version: 1,
        },
      ],
      nextAfterId: null,
      nextCursor: null,
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectTasksQuery>);
  gapAvailabilityQuery.mockReturnValue({
    data: { projectId: "project-1", features: { KNOWLEDGE_GAP: true } },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useKnowledgeGapAvailabilityQuery>);
  gapFindingsQuery.mockReturnValue({
    data: {
      visibleSummary: {
        total: 0,
        active: 0,
        reopened: 0,
        cleared: 0,
        byStatusClass: {
          CONFIRMED_VIOLATION: 0,
          POTENTIAL_IMPROVEMENT: 0,
          INSUFFICIENT_INFORMATION: 0,
          EVALUATION_UNAVAILABLE: 0,
        },
        bySeverity: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 },
        byRuleId: {},
      },
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useKnowledgeGapFindingsQuery>);
  handoversQuery.mockReturnValue({
    data: {
      data: [],
      nextCursor: null,
      summary: { total: 2, open: 2, overdue: 0, completed: 0, unassignedSuccessor: 0 },
    },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useHandoversQuery>);

  const view = renderOverview({ name: "General", code: "GENERAL" });
  expect(screen.queryByText("GENERAL")).not.toBeInTheDocument();

  const myTasks = screen.getByTestId("project-my-tasks-card");
  const notStartedBadge = within(myTasks).getByText("Not started");
  expect(notStartedBadge).toHaveClass("bg-gray-100");
  expect(notStartedBadge).not.toHaveClass("bg-warning-50");
  expect(within(myTasks).getByText("In review")).toHaveClass("bg-warning-50");

  const insights = screen.getByTestId("project-ai-insights-card");
  const insightLinks = within(insights).getAllByRole("link");
  expect(insightLinks.map((link) => link.getAttribute("href"))).toEqual([
    "/projects/project-1/work",
    "/projects/project-1/handover",
    "/projects/project-1/knowledge-gaps",
  ]);
  expect(within(insights).getByText("No knowledge gaps detected")).toBeVisible();

  view.rerender(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProjectOverview
        project={{ ...project, name: "Payments Gateway v2", code: "PAYGW" }}
      />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText("PAYGW")).toBeVisible();
});

it("handles unavailable knowledge gaps and empty My tasks honestly without inventing counts", () => {
  membersQuery.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
  } as ReturnType<typeof useProjectMembersQuery>);
  tasksQuery.mockReturnValue({
    data: { items: [], nextAfterId: null, nextCursor: null },
    isLoading: false,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectTasksQuery>);

  renderOverview();

  const insights = screen.getByTestId("project-ai-insights-card");
  expect(
    within(insights).getByText("Knowledge gap scan unavailable"),
  ).toBeVisible();
  expect(within(insights).getByText("Handover summary unavailable")).toBeVisible();

  const myTasks = screen.getByTestId("project-my-tasks-card");
  expect(within(myTasks).getByText("No tasks assigned to you")).toBeVisible();
});

it("asks only for what the Overview cards show and defers the full task list", () => {
  membersQuery.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useProjectMembersQuery>);
  const view = renderOverview({ activeMemberCount: 6 });

  expect(tasksQuery).toHaveBeenCalledWith("project-1", { assigneeId: "me" });
  expect(documentsQuery).toHaveBeenCalledWith("project-1", "ALL", 1, 5);
  expect(notesQuery).toHaveBeenCalledWith("project-1", 1, "ALL", undefined, 20);
  expect(tasksQuery).toHaveBeenCalledWith("project-1", undefined, {
    enabled: true,
  });

  view.unmount();
  tasksQuery.mockClear();
  documentsQuery.mockReturnValue({
    data: undefined,
    isLoading: true,
    isPending: true,
    isError: false,
  } as unknown as ReturnType<typeof useDocumentsQuery>);
  renderOverview({ activeMemberCount: 6 });
  expect(tasksQuery).toHaveBeenCalledWith("project-1", undefined, {
    enabled: false,
  });
});
