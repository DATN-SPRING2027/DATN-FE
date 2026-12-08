import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import type { BackendProjectTaskSummary } from "@/lib/queries/tasks/useTasks";
import WorkReportsView from "./WorkReportsView";
import type { WorkItem, WorkPerson } from "./work-types";

const summaryMock = vi.hoisted(() => ({
  useProjectTaskSummaryQuery: vi.fn(),
  query: {
    data: undefined as BackendProjectTaskSummary | undefined,
    isPending: false,
    isFetching: false,
    isError: false,
    isRefetchError: false,
    refetch: vi.fn(),
  },
}));

vi.mock("@/lib/queries/tasks/useTasks", () => ({
  useProjectTaskSummaryQuery: (projectId: string) => {
    summaryMock.useProjectTaskSummaryQuery(projectId);
    return summaryMock.query;
  },
}));

const projectId = "651a2b3c4d5e6f7a8b9c0d21";

const people: readonly WorkPerson[] = [
  { id: "user-1", name: "Alice Nguyen", initials: "AN" },
  { id: "user-2", name: "Bao Tran", initials: "BT" },
];

const sampleItems: readonly WorkItem[] = [
  {
    id: "task-1",
    key: "AP-1",
    title: "Implement gateway parity",
    type: "TASK",
    status: "DONE",
    resolution: "RESOLVED",
    priority: "HIGH",
    projectName: "Apollo",
    assignee: people[0],
    reporter: people[1],
    dueDate: "2026-12-10",
    createdAt: "2026-12-05T10:00:00.000Z",
    updatedAt: "2026-12-06T10:00:00.000Z",
    subtasks: { completed: 0, total: 0 },
    comments: [],
    worklogs: [],
  },
  {
    id: "task-2",
    key: "AP-2",
    title: "Verify handover Q&A isolation",
    type: "BUG",
    status: "IN_PROGRESS",
    resolution: "UNRESOLVED",
    priority: "LOW",
    projectName: "Apollo",
    assignee: people[1],
    reporter: people[0],
    dueDate: "2026-12-01",
    createdAt: "2026-12-04T10:00:00.000Z",
    updatedAt: "2026-12-06T10:00:00.000Z",
    subtasks: { completed: 0, total: 0 },
    comments: [],
    worklogs: [],
  },
];

const liveSummary: BackendProjectTaskSummary = {
  asOf: "2026-12-07T09:00:00.000Z",
  total: 10,
  byStatus: [
    { key: "DONE", count: 4 },
    { key: "IN_PROGRESS", count: 3 },
    { key: "IN_REVIEW", count: 1 },
    { key: "TODO", count: 2 },
  ],
  byPriority: [
    { key: "HIGH", count: 3 },
    { key: "MEDIUM", count: 5 },
    { key: "LOW", count: 2 },
  ],
  byType: [
    { key: "TASK", count: 6 },
    { key: "STORY", count: 2 },
    { key: "BUG", count: 2 },
  ],
  byAssignee: [
    { key: "user-1", count: 5 },
    { key: "user-2", count: 3 },
    { key: null, count: 2 },
  ],
  overdue: 2,
  dueNext7Days: 3,
  completedLast7Days: 4,
  createdLast7Days: 6,
};

function renderView(overrides?: {
  projectId?: string;
  items?: readonly WorkItem[];
  isPreview?: boolean;
  onOpenItem?: (item: WorkItem, trigger: HTMLButtonElement) => void;
}) {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <WorkReportsView
        projectId={overrides?.projectId ?? projectId}
        items={overrides?.items ?? sampleItems}
        people={people}
        isPreview={overrides?.isPreview ?? false}
        onOpenItem={overrides?.onOpenItem ?? vi.fn()}
      />
    </NextIntlClientProvider>,
  );
}

describe("WorkReportsView", () => {
  beforeEach(() => {
    summaryMock.query = {
      data: liveSummary,
      isPending: false,
      isFetching: false,
      isError: false,
      isRefetchError: false,
      refetch: vi.fn(),
    };
    summaryMock.useProjectTaskSummaryQuery.mockClear();
  });

  it("wires live useProjectTaskSummaryQuery metrics and breakdowns while excluding static fake charts", () => {
    renderView();

    expect(summaryMock.useProjectTaskSummaryQuery).toHaveBeenCalledWith(projectId);
    expect(screen.getByRole("heading", { name: "Work analytics" })).toBeVisible();
    expect(screen.getByText("10 work items")).toBeVisible();

    // Real 7-day KPI cards
    expect(screen.getByText("Completed")).toBeVisible();
    expect(screen.getByText("Created")).toBeVisible();
    expect(screen.getByText("Due soon")).toBeVisible();
    expect(screen.getByText("Overdue")).toBeVisible();
    expect(screen.getAllByText("Last 7 days")).toHaveLength(2);
    expect(screen.getByText("Next 7 days")).toBeVisible();
    expect(screen.getByText("Open items past due")).toBeVisible();

    // Real breakdown cards resolve people names & Unassigned
    expect(screen.getByRole("heading", { name: "By status" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "By priority" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "By type" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "By assignee" })).toBeVisible();
    expect(screen.getAllByText("Alice Nguyen").length).toBeGreaterThan(0);
    expect(screen.getByText("Unassigned")).toBeVisible();

    // Zero fake static charts or no-op report selectors
    for (const forbidden of [
      "Sprint Burndown Chart",
      "Sprint Velocity Chart",
      "Work item creation trend",
      "Work item cycle time",
      "More reports",
      "3 pts remaining",
      "12 Oct",
    ]) {
      expect(screen.queryByText(forbidden)).not.toBeInTheDocument();
    }
  });

  it("renders accessible loading state while initial live summary is pending", () => {
    summaryMock.query = {
      ...summaryMock.query,
      data: undefined,
      isPending: true,
    };

    renderView();

    const loadingRegion = screen.getByRole("status", {
      name: "Project work analytics",
    });
    expect(loadingRegion).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Loading project work summary…")).toBeInTheDocument();
  });

  it("renders blocking error alert with retry when initial live summary fails", () => {
    const refetch = vi.fn();
    summaryMock.query = {
      ...summaryMock.query,
      data: undefined,
      isError: true,
      refetch,
    };

    renderView();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not load the project task summary.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("never masks refetch error even when cached total is zero", () => {
    const refetch = vi.fn();
    summaryMock.query = {
      ...summaryMock.query,
      data: {
        ...liveSummary,
        total: 0,
        byStatus: [],
        byPriority: [],
        byType: [],
        byAssignee: [],
        overdue: 0,
        dueNext7Days: 0,
        completedLast7Days: 0,
        createdLast7Days: 0,
      },
      isError: true,
      isRefetchError: true,
      refetch,
    };

    renderView({ items: [] });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not refresh summary data. Showing the latest loaded snapshot.",
    );
    expect(screen.getByText("No work items recorded yet")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("filters the paginated work items table by priority and opens clicked items", () => {
    const onOpenItem = vi.fn();
    renderView({ onOpenItem });

    const table = screen.getByRole("table");
    expect(within(table).getByRole("button", { name: "AP-1" })).toBeVisible();
    expect(within(table).getByRole("button", { name: "AP-2" })).toBeVisible();

    fireEvent.change(
      screen.getByRole("combobox", { name: "Filter table by priority" }),
      { target: { value: "HIGH" } },
    );

    expect(within(table).getByRole("button", { name: "AP-1" })).toBeVisible();
    expect(
      within(table).queryByRole("button", { name: "AP-2" }),
    ).not.toBeInTheDocument();

    fireEvent.click(within(table).getByRole("button", { name: "AP-1" }));
    expect(onOpenItem).toHaveBeenCalledWith(sampleItems[0], expect.any(HTMLButtonElement));
  });

  it("treats date-only preview tasks due today as due soon rather than overdue", () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const todayDateOnly = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const yesterday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
    );
    const yesterdayDateOnly = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;

    const previewItems: WorkItem[] = [
      {
        ...sampleItems[0],
        id: "due-today",
        key: "PR-1",
        status: "IN_PROGRESS",
        dueDate: todayDateOnly,
      },
      {
        ...sampleItems[1],
        id: "due-yesterday",
        key: "PR-2",
        status: "TODO",
        dueDate: yesterdayDateOnly,
      },
    ];

    renderView({ projectId: "preview", isPreview: true, items: previewItems });

    const dueSoonCard = screen.getByText("Due soon").closest("div");
    const overdueCard = screen.getByText("Overdue").closest("div");
    expect(dueSoonCard).toHaveTextContent("1");
    expect(overdueCard).toHaveTextContent("1");
  });
});
