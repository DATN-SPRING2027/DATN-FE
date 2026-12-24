import { describe, expect, it } from "vitest";
import type { ProjectMembership } from "@/lib/queries/projects/project-members.contract";
import type {
  BackendProjectTaskSummary,
  BackendTask,
} from "@/lib/queries/tasks/useTasks";
import type {
  ProjectDocumentSummary,
  TaskNote,
} from "@/lib/queries/work-notes/useWorkNotes";
import {
  buildMemberDirectoryMap,
  buildRecentActivityFeed,
  deriveTaskMetrics,
  getInitials,
  isTaskOverdue,
  selectMyTasks,
} from "./project-overview.utils";

const baseTask = (overrides: Partial<BackendTask>): BackendTask => ({
  id: "task-1",
  projectId: "proj-1",
  key: "PAYGW-1",
  title: "Default task",
  type: "TASK",
  status: "TODO",
  priority: "MEDIUM",
  assigneeId: "user-a",
  createdBy: "user-leader",
  parentId: null,
  sprintId: null,
  labels: [],
  subtaskCounts: { total: 0, done: 0 },
  dueDate: null,
  startDate: null,
  createdAt: "2026-12-10T09:00:00.000Z",
  updatedAt: "2026-12-15T10:00:00.000Z",
  version: 1,
  ...overrides,
});

describe("project-overview.utils", () => {
  it("computes initials cleanly for multi-word and single-word names", () => {
    expect(getInitials("Nguyen Mai Anh")).toBe("NA");
    expect(getInitials("Apollo")).toBe("AP");
    expect(getInitials("")).toBe("?");
  });

  it("derives accurate task metrics and completion rate without NaN on zero tasks", () => {
    const summary: BackendProjectTaskSummary = {
      asOf: "2026-12-16T00:00:00.000Z",
      total: 128,
      byStatus: [
        { key: "DONE", count: 86 },
        { key: "IN_PROGRESS", count: 34 },
        { key: "TODO", count: 6 },
        { key: "BLOCKED", count: 2 },
      ],
      byPriority: [],
      byType: [],
      byAssignee: [],
      overdue: 8,
      dueNext7Days: 3,
      completedLast7Days: 12,
      createdLast7Days: 5,
    };

    const metrics = deriveTaskMetrics(summary);
    expect(metrics).not.toBeNull();
    expect(metrics?.completed).toBe(86);
    expect(metrics?.inProgress).toBe(34);
    expect(metrics?.notStarted).toBe(6);
    expect(metrics?.blocked).toBe(2);
    expect(metrics?.atRisk).toBe(11);
    expect(metrics?.completionRate).toBeCloseTo(67.1875, 4);

    const zeroMetrics = deriveTaskMetrics({ ...summary, total: 0, byStatus: [] });
    expect(zeroMetrics?.completionRate).toBe(0);
    expect(deriveTaskMetrics(undefined)).toBeNull();
  });

  it("selects only current user tasks, prioritizing active soonest-due tasks first", () => {
    const tasks: BackendTask[] = [
      baseTask({
        id: "t-done",
        status: "DONE",
        assigneeId: "user-a",
        dueDate: "2026-12-14T00:00:00.000Z",
      }),
      baseTask({
        id: "t-other",
        status: "IN_PROGRESS",
        assigneeId: "user-b",
        dueDate: "2026-12-15T00:00:00.000Z",
      }),
      baseTask({
        id: "t-late",
        status: "IN_PROGRESS",
        assigneeId: "user-a",
        dueDate: "2026-12-20T00:00:00.000Z",
      }),
      baseTask({
        id: "t-soon",
        status: "TODO",
        assigneeId: "user-a",
        dueDate: "2026-12-17T00:00:00.000Z",
      }),
    ];

    const selected = selectMyTasks(tasks, "user-a", 5);
    expect(selected.map((t) => t.id)).toEqual(["t-soon", "t-late", "t-done"]);
  });

  it("marks only incomplete past-due tasks as overdue", () => {
    const now = Date.parse("2026-12-18T00:00:00.000Z");
    expect(
      isTaskOverdue({ status: "IN_PROGRESS", dueDate: "2026-12-17T00:00:00.000Z" }, now),
    ).toBe(true);
    expect(
      isTaskOverdue({ status: "DONE", dueDate: "2026-12-17T00:00:00.000Z" }, now),
    ).toBe(false);
    expect(
      isTaskOverdue({ status: "TODO", dueDate: "2026-12-20T00:00:00.000Z" }, now),
    ).toBe(false);
  });

  it("merges tasks, documents, and work notes into a reverse-chronological activity feed", () => {
    const members: ProjectMembership[] = [
      {
        id: "m-1",
        organizationId: "org-1",
        projectId: "proj-1",
        userId: "user-a",
        status: "ACTIVE",
        joinedAt: "2026-10-01T00:00:00.000Z",
        user: {
          id: "user-a",
          email: "an@example.com",
          fullName: "Nguyen Van An",
          avatarUrl: "https://cdn.example.com/an.png",
        },
      },
    ];
    const memberMap = buildMemberDirectoryMap(members);

    const tasks: BackendTask[] = [
      baseTask({
        id: "t-1",
        key: "PAYGW-1",
        title: "Verify payment API",
        status: "DONE",
        assigneeId: "user-a",
        updatedAt: "2026-12-16T14:26:00.000Z",
      }),
    ];
    const documents: ProjectDocumentSummary[] = [
      {
        id: "d-1",
        projectId: "proj-1",
        title: "Integration spec",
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
    ];
    const notes: TaskNote[] = [
      {
        id: "n-1",
        projectId: "proj-1",
        taskId: "t-1",
        title: "Webhook staging notes",
        authorId: "user-c",
        authorName: "Le Bao Tram",
        type: "TASK_NOTE",
        status: "CONFIRMED",
        createdAt: "2026-12-16T09:17:00.000Z",
        updatedAt: "2026-12-16T09:17:00.000Z",
        permissions: {
          canCreate: true,
          canEdit: true,
          canSubmit: true,
          canReview: false,
          canConfigure: false,
        },
      },
    ];

    const feed = buildRecentActivityFeed({
      projectId: "proj-1",
      tasks,
      documents,
      notes,
      memberMap,
      limit: 5,
    });

    expect(feed).toHaveLength(3);
    expect(feed[0]).toMatchObject({
      kind: "task_completed",
      actorName: "Nguyen Van An",
      subject: "PAYGW-1 · Verify payment API",
      href: "/projects/proj-1/work?taskId=t-1",
    });
    expect(feed[1]).toMatchObject({
      kind: "document_updated",
      actorName: "Nguyen Van An",
      subject: "Integration spec · v2",
      href: "/projects/proj-1/documents",
    });
    expect(feed[2]).toMatchObject({
      kind: "note_added",
      actorName: "Le Bao Tram",
      subject: "Webhook staging notes",
      href: "/projects/proj-1/work-notes",
    });
  });
});
