import { type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import { clearAllTaskAssistantConversations } from "@/lib/queries/task-assistant/task-assistant-store";
import type {
  AiFeatureAvailabilityDto,
  TaskAssistantContextDto,
  TaskAssistantResponseDto,
} from "@/lib/queries/task-assistant/task-assistant.types";
import TaskAssistantEntry from "./TaskAssistantEntry";
import TaskAssistantPanel from "./TaskAssistantPanel";

const PROJECT_ID = "507f1f77bcf86cd799439001";
const TASK_A_ID = "507f1f77bcf86cd799439011";
const TASK_B_ID = "507f1f77bcf86cd799439012";
const USER_ID = "507f1f77bcf86cd799439099";
const ORG_ID = "507f1f77bcf86cd799439088";

const fetchProjectAiFeaturesMock = vi.fn();
const fetchTaskAssistantContextMock = vi.fn();
const askTaskAssistantMock = vi.fn();

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/lib/queries/auth/useAuth", () => ({
  useCurrentUserQuery: () => ({
    data: {
      id: USER_ID,
      email: "binh@example.test",
      name: "Binh Successor",
      context: "ORGANIZATION",
      organizationId: ORG_ID,
      roles: ["MEMBER"],
    },
    isLoading: false,
  }),
}));

vi.mock("@/lib/queries/task-assistant/task-assistant.api", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/queries/task-assistant/task-assistant.api")
  >("@/lib/queries/task-assistant/task-assistant.api");
  return {
    ...actual,
    fetchProjectAiFeatures: (...args: unknown[]) =>
      fetchProjectAiFeaturesMock(...args),
    fetchTaskAssistantContext: (...args: unknown[]) =>
      fetchTaskAssistantContextMock(...args),
    askTaskAssistant: (...args: unknown[]) => askTaskAssistantMock(...args),
  };
});

function makeContext(
  taskId: string,
  overrides: Partial<TaskAssistantContextDto> = {},
): TaskAssistantContextDto {
  return {
    requestId: "req-ctx-1",
    context: {
      feature: "TASK_ASSISTANT",
      projectId: PROJECT_ID,
      contextType: "TASK",
      contextId: taskId,
      contextRevision: `task-v3-${taskId.slice(-4)}`,
      assignmentVersion: null,
      resolvedAt: "2026-12-16T06:45:00.000Z",
    },
    task: {
      id: taskId,
      key: taskId === TASK_A_ID ? "PAY-101" : "PAY-102",
      title:
        taskId === TASK_A_ID
          ? "Asynchronous webhook confirmation"
          : "Secondary billing export",
      description: "Implement reliable confirmation flow.",
      type: "TASK",
      status: "IN_PROGRESS",
      priority: "HIGH",
      assigneeId: USER_ID,
      assigneeName: "Binh Successor",
      createdById: "507f1f77bcf86cd799439033",
      createdByName: "An Departing",
      dueDate: "2026-12-30T00:00:00.000Z",
      startDate: null,
      completedAt: null,
      labels: ["payments"],
      stepsSummary: { total: 2, done: 1 },
      subtaskCounts: { total: 0, done: 0 },
      parentTask: null,
      subtasks: [],
      blockers: [],
      recentActivity: [],
      version: 3,
      updatedAt: "2026-12-16T06:00:00.000Z",
    },
    handoverRelations: [],
    linkedSources: [
      {
        kind: "PROJECT_DOCUMENT",
        id: "doc-arch-01",
        version: 2,
        title: "Payment Webhook Spec",
        taskId: null,
        status: "APPROVED",
      },
    ],
    unreviewedNotesCount: 1,
    operationalRefs: [],
    suggestedQuestions: [
      "objective",
      "blockers",
      "technical_decisions",
      "related_docs",
      "missing_info",
      "new_assignee_start",
    ],
    ...overrides,
  };
}

function makeResponse(
  taskId: string,
  overrides: Partial<TaskAssistantResponseDto> = {},
): TaskAssistantResponseDto {
  return {
    requestId: "req-ask-1",
    context: {
      feature: "TASK_ASSISTANT",
      projectId: PROJECT_ID,
      contextType: "TASK",
      contextId: taskId,
      contextRevision: `task-v3-${taskId.slice(-4)}`,
      assignmentVersion: null,
      resolvedAt: "2026-12-16T06:46:00.000Z",
    },
    answer:
      "Status is IN_PROGRESS.\n\nThe approved spec defines async confirmation [1].",
    answerDisposition: "answered",
    citations: [
      {
        number: 1,
        sourceId: "sag-src-1",
        projectId: PROJECT_ID,
        documentId: "doc-arch-01",
        sagDocumentId: "sag-doc-1",
        documentName: "Payment Webhook Spec",
        versionNo: 2,
        heading: "Async Confirmation",
        sectionPath: "Architecture > Webhooks",
        pageFrom: 3,
        pageTo: 4,
        mapped: true,
      },
    ],
    evidence: [
      {
        provenance: "VERIFIED_KNOWLEDGE",
        rank: 1,
        score: 0.9,
        sourceType: "PROJECT_DOCUMENT",
        continuumSource: {
          kind: "PROJECT_DOCUMENT",
          id: "doc-arch-01",
          version: 2,
          title: "Payment Webhook Spec",
          taskId: null,
          status: "APPROVED",
        },
        sagSourceId: "sag-src-1",
        sagDocumentId: "sag-doc-1",
        documentVersionId: "ver-v2",
        versionNo: 2,
        documentName: "Payment Webhook Spec",
        heading: "Async Confirmation",
        sectionPath: "Architecture > Webhooks",
        pageFrom: 3,
        pageTo: 4,
        chunkId: "chunk-1",
        searchUnitId: "su-1",
        snippet: "Async confirmation required.",
        taskLinked: false,
      },
    ],
    operationalRefs: [],
    userProvidedRefs: [],
    limitations: ["UNREVIEWED_CONTENT_EXCLUDED"],
    suggestedActions: [],
    reasonCode: null,
    revokedBySecurityGuard: false,
    degraded: false,
    sections: [
      {
        provenance: "OPERATIONAL_FACT",
        titleKey: "operationalFacts",
        content: "**PAY-101** is currently `IN_PROGRESS` assigned to Binh Successor.",
        citationNumbers: [],
      },
      {
        provenance: "VERIFIED_KNOWLEDGE",
        titleKey: "verifiedKnowledge",
        content: "The approved spec requires asynchronous webhook confirmation [1].",
        citationNumbers: [1],
      },
    ],
    taskContext: {
      taskId,
      taskKey: taskId === TASK_A_ID ? "PAY-101" : "PAY-102",
      taskTitle: "Asynchronous webhook confirmation",
      status: "IN_PROGRESS",
      priority: "HIGH",
      assigneeId: USER_ID,
      assigneeName: "Binh Successor",
      dueDate: "2026-12-30T00:00:00.000Z",
      version: 3,
      updatedAt: "2026-12-16T06:00:00.000Z",
      handoverCount: 0,
      linkedSourcesCount: 1,
      unreviewedNotesCount: 1,
    },
    linkedSources: [],
    contextRefreshed: false,
    ...overrides,
  };
}

function renderWithQueryClient(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
    ),
  };
}

describe("TaskAssistantEntry & TaskAssistantPanel (G12 FE)", () => {
  beforeEach(() => {
    clearAllTaskAssistantConversations();
    fetchProjectAiFeaturesMock.mockReset();
    fetchTaskAssistantContextMock.mockReset();
    askTaskAssistantMock.mockReset();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    clearAllTaskAssistantConversations();
  });

  it("hides Ask AI button when TASK_ASSISTANT flag is disabled or caller gets 404 (G12-AC13)", async () => {
    const disabledAvailability: AiFeatureAvailabilityDto = {
      projectId: PROJECT_ID,
      features: {
        KNOWLEDGE_SEARCH: false,
        TASK_ASSISTANT: false,
        KNOWLEDGE_GAP: false,
        KNOWLEDGE_GAP_EXPLANATION: false,
        WORK_NOTE_ASSISTANT: false,
        WORK_REPORT_ASSISTANT: false,
        HANDOVER_COPILOT: false,
      },
    };
    fetchProjectAiFeaturesMock.mockResolvedValueOnce(disabledAvailability);

    const { unmount } = renderWithQueryClient(
      <TaskAssistantEntry
        projectId={PROJECT_ID}
        taskId={TASK_A_ID}
        taskKey="PAY-101"
        taskTitle="Webhook confirmation"
        returnUrl={`/projects/${PROJECT_ID}/work`}
        isPreview={false}
        clientTaskVersionHint="IN_PROGRESS|user|1"
      />,
    );

    await waitFor(() => {
      expect(fetchProjectAiFeaturesMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId("task-assistant-open-btn")).toBeNull();
    unmount();

    // Non-member Manager / Platform Operator receives 404 PROJECT_NOT_FOUND
    fetchProjectAiFeaturesMock.mockRejectedValueOnce(
      new ApiError(404, "PROJECT_NOT_FOUND", "Project not found."),
    );
    renderWithQueryClient(
      <TaskAssistantEntry
        projectId={PROJECT_ID}
        taskId={TASK_A_ID}
        taskKey="PAY-101"
        taskTitle="Webhook confirmation"
        returnUrl={`/projects/${PROJECT_ID}/work`}
        isPreview={false}
        clientTaskVersionHint="IN_PROGRESS|user|1"
      />,
    );
    await waitFor(() => {
      expect(fetchProjectAiFeaturesMock).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByTestId("task-assistant-open-btn")).toBeNull();
  });

  it("opens panel, shows live task header, and renders distinct OPERATIONAL_FACT vs VERIFIED_KNOWLEDGE with v2 citation link", async () => {
    fetchTaskAssistantContextMock.mockResolvedValueOnce(makeContext(TASK_A_ID));
    askTaskAssistantMock.mockResolvedValueOnce(makeResponse(TASK_A_ID));

    renderWithQueryClient(
      <TaskAssistantPanel
        isOpen
        onClose={vi.fn()}
        projectId={PROJECT_ID}
        taskId={TASK_A_ID}
        taskKey="PAY-101"
        taskTitle="Asynchronous webhook confirmation"
        returnUrl={`/projects/${PROJECT_ID}/work`}
        clientTaskVersionHint="IN_PROGRESS|user|1"
      />,
    );

    await waitFor(() => {
      const header = screen.getByTestId("task-assistant-context-header");
      expect(header).toHaveTextContent("PAY-101");
      expect(header).toHaveTextContent("Binh Successor");
    });

    await act(async () => {
      fireEvent.click(
        screen.getByTestId("task-assistant-suggested-technical_decisions"),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("task-assistant-turn-completed")).toBeTruthy();
    });

    expect(screen.getByTestId("provenance-badge-operational")).toBeTruthy();
    expect(screen.getByTestId("provenance-badge-verified")).toBeTruthy();
    const sourcesEl = screen.getByTestId("task-assistant-sources");
    expect(sourcesEl).toHaveTextContent("Payment Webhook Spec");
    expect(sourcesEl).toHaveTextContent("v2");
    const openLink = sourcesEl.querySelector("a");
    expect(openLink?.getAttribute("href")).toContain(
      `/projects/${PROJECT_ID}/documents?documentId=doc-arch-01&version=2`,
    );
  });

  it("cancels in-flight generation and never leaks Task A's answer when switching to Task B (§12.7)", async () => {
    fetchTaskAssistantContextMock
      .mockResolvedValueOnce(makeContext(TASK_A_ID))
      .mockResolvedValueOnce(makeContext(TASK_B_ID));

    let capturedSignal: AbortSignal | undefined;
    let resolveTaskA!: (res: TaskAssistantResponseDto) => void;
    askTaskAssistantMock.mockImplementationOnce(
      (_p: string, _t: string, _input: unknown, signal?: AbortSignal) => {
        capturedSignal = signal;
        return new Promise<TaskAssistantResponseDto>((resolve) => {
          resolveTaskA = resolve;
        });
      },
    );

    const { rerender } = renderWithQueryClient(
      <TaskAssistantPanel
        isOpen
        onClose={vi.fn()}
        projectId={PROJECT_ID}
        taskId={TASK_A_ID}
        taskKey="PAY-101"
        taskTitle="Task A"
        returnUrl={`/projects/${PROJECT_ID}/work`}
        clientTaskVersionHint="IN_PROGRESS|user|1"
      />,
    );

    await waitFor(() => {
      expect(fetchTaskAssistantContextMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByTestId("task-assistant-suggested-objective"));
    await waitFor(() => {
      expect(askTaskAssistantMock).toHaveBeenCalledTimes(1);
    });
    expect(capturedSignal?.aborted).toBe(false);

    // Switch Task while generation is still in-flight!
    rerender(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TaskAssistantPanel
          isOpen
          onClose={vi.fn()}
          projectId={PROJECT_ID}
          taskId={TASK_B_ID}
          taskKey="PAY-102"
          taskTitle="Task B"
          returnUrl={`/projects/${PROJECT_ID}/work`}
          clientTaskVersionHint="TODO|user|1"
        />
      </QueryClientProvider>,
    );

    expect(capturedSignal?.aborted).toBe(true);

    // Even if Task A's promise resolves late, Task B must stay completely clean
    resolveTaskA(makeResponse(TASK_A_ID));
    await waitFor(() => {
      expect(screen.getByTestId("task-assistant-empty")).toBeTruthy();
    });
    expect(screen.queryByText(/asynchronous webhook confirmation/i)).toBeNull();
  });

  it("renders fail-closed security alert with 0 text/citations when source is revoked in flight (§12.7)", async () => {
    fetchTaskAssistantContextMock.mockResolvedValueOnce(makeContext(TASK_A_ID));
    askTaskAssistantMock.mockResolvedValueOnce(
      makeResponse(TASK_A_ID, {
        answer: "",
        answerDisposition: "pure_abstention",
        citations: [],
        evidence: [],
        sections: [],
        reasonCode: "SOURCE_REVOKED",
        revokedBySecurityGuard: true,
        degraded: true,
      }),
    );

    renderWithQueryClient(
      <TaskAssistantPanel
        isOpen
        onClose={vi.fn()}
        projectId={PROJECT_ID}
        taskId={TASK_A_ID}
        taskKey="PAY-101"
        taskTitle="Task A"
        returnUrl={`/projects/${PROJECT_ID}/work`}
        clientTaskVersionHint="IN_PROGRESS|user|1"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("task-assistant-context-header")).toHaveTextContent(
        "Binh Successor",
      );
    });
    await act(async () => {
      fireEvent.click(
        screen.getByTestId("task-assistant-suggested-technical_decisions"),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("task-assistant-revoked-alert")).toBeTruthy();
    });
    expect(screen.queryByTestId("task-assistant-sources")).toBeNull();
  });

  it("renders read-only refusal cleanly when ACTION_NOT_PERMITTED_FOR_AI is returned (§12.7)", async () => {
    fetchTaskAssistantContextMock.mockResolvedValueOnce(makeContext(TASK_A_ID));
    askTaskAssistantMock.mockResolvedValueOnce(
      makeResponse(TASK_A_ID, {
        answer: "Task Assistant is read-only and cannot transfer PAY-101.",
        answerDisposition: "pure_abstention",
        citations: [],
        evidence: [],
        sections: [
          {
            provenance: "OPERATIONAL_FACT",
            titleKey: "actionRefused",
            content: "Task Assistant is read-only and cannot transfer **PAY-101**.",
            citationNumbers: [],
          },
        ],
        reasonCode: "ACTION_NOT_PERMITTED_FOR_AI",
        suggestedActions: [
          {
            kind: "START_EXISTING_WORKFLOW",
            targetId: TASK_A_ID,
            label: "Open Task Detail workflow",
            requiresUserAction: true,
          },
        ],
      }),
    );

    renderWithQueryClient(
      <TaskAssistantPanel
        isOpen
        onClose={vi.fn()}
        projectId={PROJECT_ID}
        taskId={TASK_A_ID}
        taskKey="PAY-101"
        taskTitle="Task A"
        returnUrl={`/projects/${PROJECT_ID}/work`}
        clientTaskVersionHint="IN_PROGRESS|user|1"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("task-assistant-context-header")).toHaveTextContent(
        "Binh Successor",
      );
    });
    fireEvent.change(screen.getByTestId("task-assistant-input"), {
      target: { value: "Transfer this task to Binh" },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("task-assistant-send-btn"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("task-assistant-turn-completed")).toBeTruthy();
    });
    expect(screen.getByText(/read-only and cannot transfer/i)).toBeTruthy();
    expect(screen.queryByTestId("task-assistant-sources")).toBeNull();
  });

  it("renders unauthorized error cleanly when context endpoint returns 404", async () => {
    fetchTaskAssistantContextMock.mockRejectedValueOnce(
      new ApiError(404, "TASK_NOT_FOUND", "Task not found."),
    );

    renderWithQueryClient(
      <TaskAssistantPanel
        isOpen
        onClose={vi.fn()}
        projectId={PROJECT_ID}
        taskId={TASK_A_ID}
        taskKey="PAY-101"
        taskTitle="Task A"
        returnUrl={`/projects/${PROJECT_ID}/work`}
        clientTaskVersionHint="IN_PROGRESS|user|1"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("task-assistant-unauthorized")).toBeTruthy();
    });
    expect(screen.getByTestId("task-assistant-input")).toBeDisabled();
  });

  it("F02 & F03: traps Tab/Shift+Tab inside modal dialog, disables background siblings, closes only drawer on Escape, restores focus to Ask AI trigger, and uses >=4.5:1 placeholder contrast tokens", async () => {
    fetchProjectAiFeaturesMock.mockResolvedValue({
      projectId: PROJECT_ID,
      features: {
        KNOWLEDGE_SEARCH: false,
        TASK_ASSISTANT: true,
        KNOWLEDGE_GAP: false,
        KNOWLEDGE_GAP_EXPLANATION: false,
        WORK_NOTE_ASSISTANT: false,
        WORK_REPORT_ASSISTANT: false,
        HANDOVER_COPILOT: false,
      },
    });
    fetchTaskAssistantContextMock.mockResolvedValue(makeContext(TASK_A_ID));
    const parentEscapeSpy = vi.fn();

    renderWithQueryClient(
      <div
        data-testid="parent-task-modal"
        onKeyDown={(e) => {
          if (e.key === "Escape") parentEscapeSpy();
        }}
      >
        <button type="button" data-testid="background-copy-link">
          Copy link
        </button>
        <TaskAssistantEntry
          projectId={PROJECT_ID}
          taskId={TASK_A_ID}
          taskKey="PAY-101"
          taskTitle="Webhook confirmation"
          returnUrl={`/projects/${PROJECT_ID}/work`}
          isPreview={false}
          clientTaskVersionHint="IN_PROGRESS|user|1"
        />
        <button type="button" data-testid="background-close-modal">
          Close work item details
        </button>
      </div>,
    );

    const openBtn = await screen.findByTestId("task-assistant-open-btn");
    openBtn.focus();
    fireEvent.click(openBtn);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("data-testid", "task-assistant-panel");

    // F03: Verify >= 4.5:1 placeholder tokens in both light and dark themes
    const input = screen.getByTestId("task-assistant-input");
    const inputClasses = input.className.split(/\s+/);
    expect(inputClasses).toContain("placeholder:text-gray-500");
    expect(inputClasses).toContain("dark:placeholder:text-gray-400");
    expect(inputClasses).not.toContain("placeholder:text-gray-400");
    expect(inputClasses).not.toContain("dark:placeholder:text-gray-500");

    // F02: Background root sibling marked inert & aria-hidden while drawer is open
    const parentModal = screen.getByTestId("parent-task-modal");
    expect(parentModal.closest('[aria-hidden="true"]')).not.toBeNull();

    // F02: Tab / Shift+Tab cycle stays strictly inside dialog (wraps last <-> first)
    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    expect(focusables.length).toBeGreaterThan(1);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    last.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    // F02: Escape closes ONLY the drawer (never bubbles to parent modal) and returns focus to trigger
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("task-assistant-panel")).toBeNull();
    });
    expect(parentEscapeSpy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(openBtn);
    expect(parentModal.closest('[aria-hidden="true"]')).toBeNull();
  });
});
