import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ApiError } from "@/lib/api-client";
import type {
  KnowledgeGapFindingDto,
  KnowledgeGapListResponseDto,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";

const mockAvailability = vi.fn();
const mockFindings = vi.fn();
const mockRecords = vi.fn();
const mockDetectMutate = vi.fn();
const mockRemediateMutate = vi.fn();
const mockCreateRecordMutate = vi.fn();
const mockUpdateRecordMutate = vi.fn();
const mockResolveRecordMutate = vi.fn();
const mockRecheckMutate = vi.fn();
const mockExplainMutate = vi.fn();

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, params?: Record<string, unknown>) => {
    const base = ns ? `${ns}.${key}` : key;
    if (!params) return base;
    return `${base}:${JSON.stringify(params)}`;
  },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/chat/AssistantMarkdownContent", () => ({
  default: ({ content }: { content: string }) => (
    <div data-testid="safe-markdown">{content}</div>
  ),
}));

vi.mock("@/lib/queries/knowledge-gap/useKnowledgeGaps", () => ({
  useKnowledgeGapAvailabilityQuery: () => mockAvailability(),
  useKnowledgeGapFindingsQuery: () => mockFindings(),
  useHandoverKnowledgeGapsQuery: () => mockFindings(),
  useKnowledgeGapRecordsQuery: () => mockRecords(),
  useRunKnowledgeGapDetectionMutation: () => ({
    mutateAsync: mockDetectMutate,
    isPending: false,
  }),
  useRemediateKnowledgeGapFindingMutation: () => ({
    mutateAsync: mockRemediateMutate,
    isPending: false,
  }),
  useCreateKnowledgeGapRecordMutation: () => ({
    mutateAsync: mockCreateRecordMutate,
    isPending: false,
  }),
  useUpdateKnowledgeGapRecordMutation: () => ({
    mutateAsync: mockUpdateRecordMutate,
    isPending: false,
  }),
  useResolveKnowledgeGapRecordMutation: () => ({
    mutateAsync: mockResolveRecordMutate,
    isPending: false,
  }),
  useRecheckKnowledgeGapFindingMutation: () => ({
    mutateAsync: mockRecheckMutate,
    isPending: false,
  }),
  useExplainKnowledgeGapFindingMutation: () => ({
    mutateAsync: mockExplainMutate,
    isPending: false,
  }),
}));

import KnowledgeGapWorkspace from "../KnowledgeGapWorkspace";
import HandoverKnowledgeGapsPanel from "../HandoverKnowledgeGapsPanel";

const PROJECT_ID = "507f1f77bcf86cd799439012";
const HANDOVER_ID = "507f1f77bcf86cd799439020";

const SAMPLE_FINDING: KnowledgeGapFindingDto = {
  id: "507f1f77bcf86cd799439071",
  findingKey: "a".repeat(64),
  organizationId: "507f1f77bcf86cd799439011",
  projectId: PROJECT_ID,
  handoverId: HANDOVER_ID,
  ruleId: "GAP-01",
  ruleVersion: "1.0.0",
  category: "MISSING_REQUIRED_WORK_NOTE",
  entityType: "TASK",
  entityId: "507f1f77bcf86cd799439031",
  entityDisplayLabel: "DEV-101 — Auth Migration",
  statusClass: "CONFIRMED_VIOLATION",
  severity: "HIGH",
  severityReasonCode: "OPEN_HANDOVER_HIGH_PRIORITY_TASK_NO_NOTE",
  lifecycleState: "ACTIVE",
  triggeringFacts: [
    {
      code: "CONFIRMED_NOTE_COUNT_ZERO",
      field: "confirmedNoteCount",
      value: 0,
      expected: 1,
      observedAt: "2026-12-16T08:00:00.000Z",
    },
  ],
  evidenceRefs: [{ kind: "TASK", id: "507f1f77bcf86cd799439031", status: "IN_PROGRESS" }],
  explanationCode: "GAP_01_HIGH_PRIORITY_HANDOVER_TASK_NO_NOTE",
  explanationParams: { taskKey: "DEV-101", priority: "HIGH", confirmedNoteCount: 0 },
  explanation: "Task DEV-101 (priority HIGH) is included in an open Handover but has 0 confirmed Work Notes.",
  recommendedRemediationCode: "ADD_TASK_WORK_NOTE",
  recommendedRemediation: "Open the Capture Work Notes editor for this task.",
  firstDetectedAt: "2026-12-16T08:00:00.000Z",
  lastDetectedAt: "2026-12-16T08:00:00.000Z",
  clearedAt: null,
  reopenedAt: null,
  occurrenceCount: 1,
  version: 1,
  authorizedActions: [
    {
      kind: "OPEN_TASK",
      labelKey: "actions.openTask",
      targetId: "507f1f77bcf86cd799439031",
      targetKind: "TASK",
      requiresUserAction: true,
      isMutation: false,
    },
    {
      kind: "CREATE_GAP_RECORD",
      labelKey: "actions.createGapRecord",
      targetId: "507f1f77bcf86cd799439071",
      targetKind: "TASK",
      requiresUserAction: true,
      isMutation: true,
    },
  ],
  linkedGapRecord: null,
};

function makeListResponse(
  overrides: Partial<KnowledgeGapListResponseDto> = {},
): KnowledgeGapListResponseDto {
  return {
    projectId: PROJECT_ID,
    handoverId: null,
    scopeLevel: "PROJECT",
    evaluationStatus: "VERIFIED",
    lastEvaluatedAt: "2026-12-16T08:00:00.000Z",
    canRunDetection: true,
    explanationFeatureEnabled: true,
    projectSummary: {
      total: 1,
      active: 1,
      reopened: 0,
      cleared: 0,
      byStatusClass: {
        CONFIRMED_VIOLATION: 1,
        POTENTIAL_IMPROVEMENT: 0,
        INSUFFICIENT_INFORMATION: 0,
        EVALUATION_UNAVAILABLE: 0,
      },
      bySeverity: { CRITICAL: 0, HIGH: 1, MEDIUM: 0, LOW: 0 },
      byRuleId: { "GAP-01": 1 },
    },
    visibleSummary: {
      total: 1,
      active: 1,
      reopened: 0,
      cleared: 0,
      byStatusClass: {
        CONFIRMED_VIOLATION: 1,
        POTENTIAL_IMPROVEMENT: 0,
        INSUFFICIENT_INFORMATION: 0,
        EVALUATION_UNAVAILABLE: 0,
      },
      bySeverity: { CRITICAL: 0, HIGH: 1, MEDIUM: 0, LOW: 0 },
      byRuleId: { "GAP-01": 1 },
    },
    supportedRules: [
      {
        ruleId: "GAP-01",
        ruleVersion: "1.0.0",
        category: "MISSING_REQUIRED_WORK_NOTE",
        supportStatus: "SUPPORTED",
        rationale: "Open handover task without note.",
      },
      {
        ruleId: "GAP-10",
        ruleVersion: null,
        category: "CRITICAL_KNOWLEDGE_CONCENTRATION",
        supportStatus: "NOT_IMPLEMENTED",
        rationale: "No employee risk scoring.",
      },
    ],
    findings: [SAMPLE_FINDING],
    ...overrides,
  };
}

describe("KnowledgeGapWorkspace & HandoverKnowledgeGapsPanel (G09 FE)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAvailability.mockReturnValue({
      data: { projectId: PROJECT_ID, features: { KNOWLEDGE_GAP: true } },
      isLoading: false,
      error: null,
    });
    mockFindings.mockReturnValue({
      data: makeListResponse(),
      isLoading: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockRecords.mockReturnValue({
      data: { data: [] },
      isLoading: false,
      error: null,
    });
  });

  it("renders Leader view with Run Detection, real counts, finding details, and opaque-ID action link", () => {
    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    expect(screen.getByText("DEV-101 — Auth Migration")).toBeTruthy();
    expect(screen.getByText("knowledgeGap.controls.runDetection")).toBeTruthy();
    const taskLink = screen.getByRole("link", {
      name: /knowledgeGap\.actions\.openTask/,
    });
    expect(taskLink.getAttribute("href")).toBe(
      `/projects/${PROJECT_ID}/work/507f1f77bcf86cd799439031`,
    );
  });

  it("hides Run Detection and displays entity-scoped notice when Member receives projectSummary=null", () => {
    mockFindings.mockReturnValue({
      data: makeListResponse({
        scopeLevel: "ENTITY_SCOPED",
        canRunDetection: false,
        projectSummary: null,
      }),
      isLoading: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    expect(
      screen.queryByText("knowledgeGap.controls.runDetection"),
    ).toBeNull();
    expect(
      screen.getByText("knowledgeGap.controls.scopedNotice"),
    ).toBeTruthy();
  });

  it("renders feature disabled state when KNOWLEDGE_GAP availability is false", () => {
    mockAvailability.mockReturnValue({
      data: { projectId: PROJECT_ID, features: { KNOWLEDGE_GAP: false } },
      isLoading: false,
      error: null,
    });
    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    expect(screen.getByText("knowledgeGap.states.disabledTitle")).toBeTruthy();
  });

  it("renders unauthorized state on 404 PROJECT_NOT_FOUND", () => {
    mockFindings.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: new ApiError(404, "PROJECT_NOT_FOUND", "Project not found"),
      refetch: vi.fn(),
    });
    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    expect(
      screen.getByText("knowledgeGap.states.unauthorizedTitle"),
    ).toBeTruthy();
  });

  it("renders EVALUATION_UNAVAILABLE alert (never reports healthy) when knowledge service is unavailable", () => {
    mockFindings.mockReturnValue({
      data: makeListResponse({
        evaluationStatus: "PARTIAL_UNAVAILABLE",
        findings: [],
      }),
      isLoading: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    expect(
      screen.getByText("knowledgeGap.evaluationStatus.PARTIAL_UNAVAILABLE"),
    ).toBeTruthy();
  });

  it("opens explicit human confirmation modal from the row overflow menu when clicking Create Gap Record", () => {
    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    fireEvent.click(
      screen.getByRole("button", { name: "knowledgeGap.card.moreActions" }),
    );
    fireEvent.click(
      screen.getByRole("menuitem", {
        name: "knowledgeGap.actions.createGapRecord",
      }),
    );
    expect(screen.getByText("knowledgeGap.createModal.title")).toBeTruthy();
    expect(mockRemediateMutate).not.toHaveBeenCalled();
  });

  it("renders HandoverKnowledgeGapsPanel for G10 single source of truth", () => {
    render(
      <HandoverKnowledgeGapsPanel
        projectId={PROJECT_ID}
        handoverId={HANDOVER_ID}
      />,
    );
    expect(screen.getByText("knowledgeGap.handoverPanel.title")).toBeTruthy();
    expect(screen.getByText("DEV-101 — Auth Migration")).toBeTruthy();
  });

  it("localizes explanation on the list row and remediation inside the Detail Drawer with safe unknown-code fallback (V-G09-01)", () => {
    const unknownCodeFinding: KnowledgeGapFindingDto = {
      ...SAMPLE_FINDING,
      id: "507f1f77bcf86cd799439072",
      entityDisplayLabel: "DEV-102 — Fallback Check",
      explanationCode: "GAP_FUTURE_UNKNOWN_CODE",
      explanation: "Fallback deterministic explanation text.",
      recommendedRemediationCode: "FUTURE_UNKNOWN_REMEDIATION",
      recommendedRemediation: "Fallback remediation guidance.",
    };
    mockFindings.mockReturnValue({
      data: makeListResponse({
        findings: [SAMPLE_FINDING, unknownCodeFinding],
      }),
      isLoading: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    expect(
      screen.getByText(
        /knowledgeGap\.explanations\.GAP_01_HIGH_PRIORITY_HANDOVER_TASK_NO_NOTE/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText("Fallback deterministic explanation text."),
    ).toBeTruthy();

    // Open Detail Drawer on known-code finding to inspect localized remediation
    fireEvent.click(
      screen.getByRole("button", { name: "DEV-101 — Auth Migration" }),
    );
    expect(
      screen.getByText(/knowledgeGap\.remediations\.ADD_TASK_WORK_NOTE/),
    ).toBeTruthy();

    // Open Detail Drawer on unknown-code finding to verify graceful fallback remediation
    fireEvent.click(
      screen.getByRole("button", { name: "DEV-102 — Fallback Check" }),
    );
    expect(screen.getByText("Fallback remediation guidance.")).toBeTruthy();
  });

  it("sorts findings severity-first (CRITICAL -> HIGH -> LOW) and hides Pending KPI when count is 0 and healthy", () => {
    const lowFinding: KnowledgeGapFindingDto = {
      ...SAMPLE_FINDING,
      id: "507f1f77bcf86cd799439073",
      entityDisplayLabel: "LOW-1 — Pending Note",
      severity: "LOW",
      statusClass: "POTENTIAL_IMPROVEMENT",
    };
    const criticalFinding: KnowledgeGapFindingDto = {
      ...SAMPLE_FINDING,
      id: "507f1f77bcf86cd799439074",
      entityDisplayLabel: "CRIT-1 — Handover Blocker",
      severity: "CRITICAL",
      statusClass: "CONFIRMED_VIOLATION",
    };
    mockFindings.mockReturnValue({
      data: makeListResponse({
        findings: [lowFinding, SAMPLE_FINDING, criticalFinding],
      }),
      isLoading: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    const articles = screen.getAllByRole("article");
    expect(articles[0]?.textContent).toContain("CRIT-1 — Handover Blocker");
    expect(articles[1]?.textContent).toContain("DEV-101 — Auth Migration");
    expect(articles[2]?.textContent).toContain("LOW-1 — Pending Note");
    expect(
      screen.queryByText("knowledgeGap.summary.insufficientOrUnavailable"),
    ).toBeNull();
  });

  it("supports keyboard tab navigation and interactive KPI statusClass quick-filtering", () => {
    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    const findingsTab = screen.getByRole("tab", {
      name: /knowledgeGap\.tabs\.findings/,
    });
    const recordsTab = screen.getByRole("tab", {
      name: /knowledgeGap\.tabs\.records/,
    });
    expect(findingsTab.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(findingsTab, { key: "ArrowRight" });
    expect(recordsTab.getAttribute("aria-selected")).toBe("true");

    // Clicking the Confirmed Violations metric cell switches back to Findings and toggles filter
    const confirmedMetricBtn = screen.getByRole("button", {
      name: /knowledgeGap\.summary\.confirmedViolations/,
    });
    expect(confirmedMetricBtn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(confirmedMetricBtn);
    expect(confirmedMetricBtn.getAttribute("aria-pressed")).toBe("true");
    expect(findingsTab.getAttribute("aria-selected")).toBe("true");

    // Clicking Reset filters clears active filter
    fireEvent.click(
      screen.getByRole("button", { name: "knowledgeGap.filters.reset" }),
    );
    expect(confirmedMetricBtn.getAttribute("aria-pressed")).toBe("false");
  });

  it("surfaces refetch server error banner alongside existing findings", () => {
    mockFindings.mockReturnValue({
      data: makeListResponse(),
      isLoading: false,
      isFetching: false,
      isError: true,
      error: new ApiError(500, "INTERNAL_ERROR", "Backend unavailable"),
      refetch: vi.fn(),
    });
    render(<KnowledgeGapWorkspace projectId={PROJECT_ID} />);
    expect(screen.getByText("knowledgeGap.states.errorTitle")).toBeTruthy();
    expect(screen.getByText("DEV-101 — Auth Migration")).toBeTruthy();
  });
});
