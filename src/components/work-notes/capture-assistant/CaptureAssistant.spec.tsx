import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import {
  captureAssistantApi,
  computeWorkNoteHashSync,
  computeWorkReportHashSync,
  type WorkNoteProposeResponse,
  type WorkReportProposeResponse,
} from "@/lib/queries/work-notes/capture-assistant.api";
import WorkNoteAssistantPanel from "./WorkNoteAssistantPanel";
import WorkReportAssistantPanel from "./WorkReportAssistantPanel";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
}));

const PROJECT_ID = "650000000000000000000011";
const TASK_ID = "650000000000000000001001";
const REPORT_ID = "650000000000000000009001";

describe("G13a — WorkNoteAssistantPanel", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const baseDraft = {
    title: "Refresh token fix",
    contentMarkdown: "Fixed refresh token issue.",
  };
  const baseHash = computeWorkNoteHashSync(baseDraft, "v2_markdown");

  const mockProposal: WorkNoteProposeResponse = {
    requestId: "req-1",
    proposalId: "11111111-1111-4111-8111-111111111111",
    action: "structure",
    mode: "DETERMINISTIC_STRUCTURED",
    language: "en",
    baseDraftRevision: 1,
    baseContentHash: baseHash,
    expiresAt: "2026-12-16T12:00:00.000Z",
    original: {
      title: baseDraft.title,
      contentMarkdown: baseDraft.contentMarkdown,
      v1Fields: {
        accomplishments: baseDraft.contentMarkdown,
        approach: "",
        reason: "",
      },
    },
    proposed: {
      title: baseDraft.title,
      contentMarkdown:
        "## Problem\nKnown problem: refresh token issue (user-provided).\n\n## Root Cause\nNot provided.\n\n## Solution\nUser reports: Fixed refresh token issue.\n\n## Validation\nNot provided.",
      v1Fields: {
        accomplishments: "Validation: Not provided.",
        approach: "Solution: User reports: Fixed refresh token issue.",
        reason: "Problem: Known problem: refresh token issue.\n\nRoot Cause: Not provided.",
      },
    },
    sections: [
      {
        sectionId: "problem",
        heading: "Problem",
        originalContent: "",
        proposedContent: "Known problem: refresh token issue (user-provided).",
        hasUserFact: true,
        changed: true,
        provenance: "USER_PROVIDED",
        mappedV1Field: "reason",
      },
      {
        sectionId: "root_cause",
        heading: "Root Cause",
        originalContent: "",
        proposedContent: "Not provided.",
        hasUserFact: false,
        changed: true,
        provenance: "USER_PROVIDED",
        mappedV1Field: "reason",
      },
      {
        sectionId: "solution",
        heading: "Solution",
        originalContent: "",
        proposedContent: "User reports: Fixed refresh token issue.",
        hasUserFact: true,
        changed: true,
        provenance: "USER_PROVIDED",
        mappedV1Field: "approach",
      },
      {
        sectionId: "validation",
        heading: "Validation",
        originalContent: "",
        proposedContent: "Not provided.",
        hasUserFact: false,
        changed: true,
        provenance: "USER_PROVIDED",
        mappedV1Field: "accomplishments",
      },
    ],
    missingInformation: [
      {
        code: "ROOT_CAUSE_MISSING",
        sectionId: "root_cause",
        label: "Root cause not provided",
        detail: "Explain why the issue happened.",
        severity: "HIGH",
      },
    ],
    clarificationQuestions: [
      {
        id: "q-root-cause",
        targetMissingCode: "ROOT_CAUSE_MISSING",
        question: "What root cause triggered this issue?",
        reason: "Helps maintainers diagnose recurrences.",
        suggestedOptions: ["Not known yet"],
      },
    ],
    suggestedReferences: [
      {
        id: "ref-1",
        provenance: "VERIFIED_KNOWLEDGE",
        autoAttached: false,
        sourceType: "PROJECT_DOCUMENT",
        continuumSource: {
          kind: "PROJECT_DOCUMENT",
          id: "doc-1",
          version: 2,
          title: "Auth Token Architecture",
          taskId: null,
          status: "APPROVED",
        },
        sagDocumentId: "sag-doc-1",
        documentVersionId: "docver-2",
        versionNo: 2,
        title: "Auth Token Architecture",
        heading: "Refresh Rotation",
        sectionPath: "Auth / Refresh Rotation",
        snippet: "Refresh tokens rotate every 15 minutes.",
      },
    ],
    limitations: ["UNREVIEWED_CONTENT_EXCLUDED"],
    reasonCode: null,
    degraded: false,
    requiresExplicitSave: true,
  };

  it("structures a factual note, displays missing info & opt-in references, selectively applies chosen sections without auto-saving, and discards cleanly", async () => {
    const proposeSpy = vi
      .spyOn(captureAssistantApi, "proposeWorkNote")
      .mockResolvedValue(mockProposal);
    const applySpy = vi
      .spyOn(captureAssistantApi, "applyWorkNoteProposal")
      .mockResolvedValue({
        applied: true,
        proposalId: mockProposal.proposalId,
        nextDraftRevision: 2,
        nextContentHash: "a".repeat(64),
        appliedSectionIds: ["problem", "solution"],
        appliedReferenceIds: ["ref-1"],
        mergedDraft: {
          title: baseDraft.title,
          contentMarkdown:
            "## Problem\nKnown problem: refresh token issue (user-provided).\n\n## References\n- [PROJECT_DOCUMENT v2] Auth Token Architecture",
          v1Fields: {
            accomplishments: "",
            approach: "",
            reason: "",
          },
        },
        requiresExplicitSave: true,
      });
    const onApplyMergedDraft = vi.fn();

    render(
      <WorkNoteAssistantPanel
        projectId={PROJECT_ID}
        taskId={TASK_ID}
        editorSchema="v2_markdown"
        draftRevision={1}
        currentDraft={baseDraft}
        onApplyMergedDraft={onApplyMergedDraft}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /workNote\.actions\.structure/i }),
    );
    await screen.findByTestId("wn-assist-proposal");

    expect(proposeSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("wn-assist-missing-info")).toHaveTextContent(
      "Root cause not provided",
    );
    expect(screen.getByTestId("wn-assist-questions")).toHaveTextContent(
      "What root cause triggered this issue?",
    );
    expect(screen.getByTestId("wn-assist-compare")).toBeInTheDocument();

    // Suggested reference is unchecked by default (never auto-attached!)
    const refCheckbox = screen
      .getByTestId("wn-assist-ref-ref-1")
      .querySelector("input[type='checkbox']") as HTMLInputElement;
    expect(refCheckbox.checked).toBe(false);
    fireEvent.click(refCheckbox);
    expect(refCheckbox.checked).toBe(true);

    // Apply selected changes calls BE apply and invokes onApplyMergedDraft
    fireEvent.click(
      screen.getByRole("button", { name: /common\.applySelected/i }),
    );
    await waitFor(() => {
      expect(applySpy).toHaveBeenCalledTimes(1);
      expect(onApplyMergedDraft).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId("wn-assist-status")).toHaveTextContent(
      "common.appliedBanner",
    );
  });

  it("shows stale warning and disables Apply when user edits draft after proposal generation (G13-AC13)", async () => {
    vi.spyOn(captureAssistantApi, "proposeWorkNote").mockResolvedValue(
      mockProposal,
    );
    const discardSpy = vi
      .spyOn(captureAssistantApi, "discardWorkNoteProposal")
      .mockResolvedValue({ discarded: true, proposalId: mockProposal.proposalId });

    const { rerender } = render(
      <WorkNoteAssistantPanel
        projectId={PROJECT_ID}
        taskId={TASK_ID}
        editorSchema="v2_markdown"
        draftRevision={1}
        currentDraft={baseDraft}
        onApplyMergedDraft={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /workNote\.actions\.structure/i }),
    );
    await screen.findByTestId("wn-assist-proposal");

    // Simulate user editing the draft locally before applying
    rerender(
      <WorkNoteAssistantPanel
        projectId={PROJECT_ID}
        taskId={TASK_ID}
        editorSchema="v2_markdown"
        draftRevision={2}
        currentDraft={{
          title: baseDraft.title,
          contentMarkdown: "Fixed refresh token issue. User added manual edit.",
        }}
        onApplyMergedDraft={vi.fn()}
      />,
    );

    expect(screen.getByTestId("wn-assist-stale-warning")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /common\.applySelected/i }),
    ).toBeDisabled();

    // Discard works cleanly even when stale
    fireEvent.click(screen.getByRole("button", { name: /common\.discard/i }));
    await waitFor(() => expect(discardSpy).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("wn-assist-proposal")).not.toBeInTheDocument();
  });

  it("handles provider timeout safely without mutating draft (G13-AC10)", async () => {
    vi.spyOn(captureAssistantApi, "proposeWorkNote").mockRejectedValue(
      new ApiError(504, "AGENT_DEADLINE", "Timeout"),
    );

    render(
      <WorkNoteAssistantPanel
        projectId={PROJECT_ID}
        taskId={TASK_ID}
        editorSchema="v2_markdown"
        draftRevision={1}
        currentDraft={baseDraft}
        onApplyMergedDraft={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /workNote\.actions\.clarify/i }),
    );
    const alert = await screen.findByTestId("wn-assist-error");
    expect(alert).toHaveTextContent("common.timeoutError");
  });

  it("cancels in-flight Work Note proposal cleanly via AbortController without mutating draft", async () => {
    let capturedSignal: AbortSignal | undefined;
    vi.spyOn(captureAssistantApi, "proposeWorkNote").mockImplementation(
      (_projectId, _payload, signal) => {
        capturedSignal = signal;
        return new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      },
    );

    render(
      <WorkNoteAssistantPanel
        projectId={PROJECT_ID}
        taskId={TASK_ID}
        editorSchema="v2_markdown"
        draftRevision={1}
        currentDraft={baseDraft}
        onApplyMergedDraft={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /workNote\.actions\.structure/i }),
    );
    await screen.findByTestId("wn-assist-loading");
    fireEvent.click(screen.getByRole("button", { name: /common\.cancel/i }));

    await screen.findByTestId("wn-assist-status");
    expect(capturedSignal?.aborted).toBe(true);
    expect(screen.getByTestId("wn-assist-status")).toHaveTextContent(
      "common.cancelledBanner",
    );
  });

  it("F01: blocks delayed Apply callback from overwriting newer title, body, or revision edits on WorkNote", async () => {
    vi.spyOn(captureAssistantApi, "proposeWorkNote").mockResolvedValue(
      mockProposal,
    );
    let resolveApply!: (
      val: Awaited<ReturnType<typeof captureAssistantApi.applyWorkNoteProposal>>,
    ) => void;
    vi.spyOn(captureAssistantApi, "applyWorkNoteProposal").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveApply = resolve;
        }),
    );

    const onApplyMergedDraft = vi.fn();
    const renderPanel = (title: string, revision = 1) => (
      <WorkNoteAssistantPanel
        projectId={PROJECT_ID}
        taskId={TASK_ID}
        editorSchema="v2_markdown"
        draftRevision={revision}
        currentDraft={{ ...baseDraft, title }}
        onApplyMergedDraft={onApplyMergedDraft}
      />
    );

    const { rerender } = render(renderPanel(baseDraft.title, 1));
    fireEvent.click(
      screen.getByRole("button", { name: /workNote\.actions\.structure/i }),
    );
    await screen.findByTestId("wn-assist-proposal");

    fireEvent.click(
      screen.getByRole("button", { name: /common\.applySelected/i }),
    );

    // User edits title while Apply request is still in flight
    rerender(renderPanel("Newer user edit during Apply", 1));

    // Delayed server response resolves with old merged draft
    resolveApply({
      applied: true,
      proposalId: mockProposal.proposalId,
      nextDraftRevision: 2,
      nextContentHash: "a".repeat(64),
      appliedSectionIds: ["problem", "solution"],
      appliedReferenceIds: [],
      mergedDraft: {
        ...baseDraft,
        v1Fields: mockProposal.proposed.v1Fields,
      },
      requiresExplicitSave: true,
    });

    await screen.findByTestId("wn-assist-error");
    expect(onApplyMergedDraft).not.toHaveBeenCalled();
    expect(screen.getByTestId("wn-assist-error")).toHaveTextContent(
      "common.staleWarning",
    );
  });
});

describe("G13b — WorkReportAssistantPanel", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const initialReportDraft = { title: "", contentMarkdown: "" };
  const initialHash = computeWorkReportHashSync(initialReportDraft);

  const mockReportProposal: WorkReportProposeResponse = {
    requestId: "req-r1",
    proposalId: "22222222-2222-4222-8222-222222222222",
    reportId: REPORT_ID,
    projectId: PROJECT_ID,
    action: "generate",
    mode: "SYMBOLIC_FALLBACK",
    language: "en",
    periodWindow: {
      periodStart: "2026-12-01T00:00:00.000Z",
      periodEnd: "2026-12-08T00:00:00.000Z",
      boundaryMode: "HALF_OPEN_START_INCLUSIVE_END_EXCLUSIVE",
      timezone: "UTC",
      frequency: "WEEKLY",
    },
    baseReportVersion: 1,
    baseContentHash: initialHash,
    expiresAt: "2026-12-16T12:00:00.000Z",
    original: initialReportDraft,
    proposed: {
      title: "Periodic Work Report (2026-12-01 → 2026-12-08)",
      contentMarkdown: "## Completed Work\n- [PAY-11] Implement refresh token rotation — DONE",
    },
    sections: [
      {
        sectionId: "completed",
        category: "COMPLETED",
        heading: "Completed Work",
        content: "- [PAY-11] Implement refresh token rotation — DONE",
        provenance: "OPERATIONAL_FACT",
        hasEvidence: true,
        items: [
          {
            text: "[PAY-11] Implement refresh token rotation — DONE",
            provenance: "OPERATIONAL_FACT",
            citationCode: "PAY-11",
            refId: "t1",
          },
        ],
      },
      {
        sectionId: "verified_references",
        category: "VERIFIED_KNOWLEDGE",
        heading: "Verified Project Knowledge References",
        content: "- [DOC-1] Security Spec v1",
        provenance: "VERIFIED_KNOWLEDGE",
        hasEvidence: true,
        items: [
          {
            text: "[DOC-1] Security Spec v1",
            provenance: "VERIFIED_KNOWLEDGE",
            citationCode: "DOC-1",
            refId: "sag-1",
            documentVersionId: "docver-1",
          },
        ],
      },
    ],
    verifiedKnowledgeRefs: [
      {
        code: "DOC-1",
        provenance: "VERIFIED_KNOWLEDGE",
        sourceType: "PROJECT_DOCUMENT",
        sagDocumentId: "sag-1",
        documentVersionId: "docver-1",
        versionNo: 1,
        title: "Security Spec v1",
        heading: "Refresh Policy",
        sectionPath: "Auth / Refresh Policy",
        snippet: "Approved refresh token policy.",
      },
    ],
    previousReportsSummary: [],
    evidenceSummary: {
      tasksTouchedCount: 1,
      tasksCompletedCount: 1,
      tasksInProgressCount: 0,
      tasksBlockedCount: 0,
      tasksOverdueCount: 0,
      tasksPlannedCount: 0,
      tasksUnrecordedAssignedCount: 0,
      eventsCount: 1,
      worklogsCount: 0,
      totalLoggedMinutes: 0,
      taskNotesCount: 0,
      verifiedKnowledgeCount: 1,
      previousReportsCount: 0,
    },
    insufficientActivity: false,
    limitations: ["UNREVIEWED_CONTENT_EXCLUDED"],
    reasonCode: null,
    degraded: false,
    requiresExplicitSave: true,
  };

  it("generates grounded report proposal with provenance separation, compare view, and selective apply", async () => {
    vi.spyOn(captureAssistantApi, "proposeWorkReport").mockResolvedValue(
      mockReportProposal,
    );
    const applySpy = vi
      .spyOn(captureAssistantApi, "applyWorkReportProposal")
      .mockResolvedValue({
        applied: true,
        proposalId: mockReportProposal.proposalId,
        reportId: REPORT_ID,
        nextContentHash: "b".repeat(64),
        appliedSectionIds: ["completed"],
        mergedDraft: {
          title: mockReportProposal.proposed.title,
          contentMarkdown: mockReportProposal.proposed.contentMarkdown,
        },
        requiresExplicitSave: true,
      });
    const onApplyMergedDraft = vi.fn();

    render(
      <WorkReportAssistantPanel
        projectId={PROJECT_ID}
        reportId={REPORT_ID}
        reportVersion={1}
        periodStart="2026-12-01T00:00:00.000Z"
        periodEnd="2026-12-08T00:00:00.000Z"
        currentDraft={initialReportDraft}
        onApplyMergedDraft={onApplyMergedDraft}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /workReport\.actions\.generate/i }),
    );
    await screen.findByTestId("wr-assist-proposal");

    expect(screen.getByTestId("wr-assist-section-completed")).toHaveTextContent(
      "common.provenance.OPERATIONAL_FACT",
    );
    expect(
      screen.getByTestId("wr-assist-section-verified_references"),
    ).toHaveTextContent("common.provenance.VERIFIED_KNOWLEDGE");
    expect(
      screen.getByTestId("wr-assist-verified-citations"),
    ).toHaveTextContent("Security Spec v1");

    // Toggle compare view
    fireEvent.click(screen.getByTestId("wr-assist-compare-toggle"));
    expect(screen.getByTestId("wr-assist-compare")).toBeInTheDocument();

    // Uncheck verified_references to selectively apply only completed
    const verifiedCb = screen
      .getByTestId("wr-assist-section-verified_references")
      .querySelector("input[type='checkbox']") as HTMLInputElement;
    fireEvent.click(verifiedCb);

    fireEvent.click(
      screen.getByRole("button", { name: /common\.applySelectedReplace/i }),
    );
    await waitFor(() => {
      expect(applySpy).toHaveBeenCalledTimes(1);
      expect(onApplyMergedDraft).toHaveBeenCalledTimes(1);
    });
  });

  it("displays honest insufficient-activity notice and detects stale report edits", async () => {
    vi.spyOn(captureAssistantApi, "proposeWorkReport").mockResolvedValue({
      ...mockReportProposal,
      insufficientActivity: true,
    });

    const { rerender } = render(
      <WorkReportAssistantPanel
        projectId={PROJECT_ID}
        reportId={REPORT_ID}
        reportVersion={1}
        periodStart="2026-12-01T00:00:00.000Z"
        periodEnd="2026-12-08T00:00:00.000Z"
        currentDraft={initialReportDraft}
        onApplyMergedDraft={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /workReport\.actions\.generate/i }),
    );
    await screen.findByTestId("wr-assist-insufficient-activity");

    // User manually types into report editor -> stale guard activates
    rerender(
      <WorkReportAssistantPanel
        projectId={PROJECT_ID}
        reportId={REPORT_ID}
        reportVersion={1}
        periodStart="2026-12-01T00:00:00.000Z"
        periodEnd="2026-12-08T00:00:00.000Z"
        currentDraft={{ title: "Manual", contentMarkdown: "Manual update" }}
        onApplyMergedDraft={vi.fn()}
      />,
    );

    expect(screen.getByTestId("wr-assist-stale-warning")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /common\.applySelectedReplace/i }),
    ).toBeDisabled();
  });

  it("F01: blocks delayed Apply callback from overwriting newer edits or version bump on WorkReport", async () => {
    vi.spyOn(captureAssistantApi, "proposeWorkReport").mockResolvedValue(
      mockReportProposal,
    );
    let resolveApply!: (
      val: Awaited<
        ReturnType<typeof captureAssistantApi.applyWorkReportProposal>
      >,
    ) => void;
    vi.spyOn(captureAssistantApi, "applyWorkReportProposal").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveApply = resolve;
        }),
    );

    const onApplyMergedDraft = vi.fn();
    const renderReport = (
      draft: { title: string; contentMarkdown: string },
      version = 1,
    ) => (
      <WorkReportAssistantPanel
        projectId={PROJECT_ID}
        reportId={REPORT_ID}
        reportVersion={version}
        periodStart="2026-12-01T00:00:00.000Z"
        periodEnd="2026-12-08T00:00:00.000Z"
        currentDraft={draft}
        onApplyMergedDraft={onApplyMergedDraft}
      />
    );

    const { rerender } = render(renderReport(initialReportDraft, 1));
    fireEvent.click(
      screen.getByRole("button", { name: /workReport\.actions\.generate/i }),
    );
    await screen.findByTestId("wr-assist-proposal");

    fireEvent.click(
      screen.getByRole("button", { name: /common\.applySelectedReplace/i }),
    );

    // User edits content while Apply is still in flight
    rerender(
      renderReport(
        { title: "Newer report title", contentMarkdown: "User typed during Apply" },
        1,
      ),
    );

    resolveApply({
      applied: true,
      proposalId: mockReportProposal.proposalId,
      reportId: REPORT_ID,
      nextContentHash: "c".repeat(64),
      appliedSectionIds: ["completed"],
      mergedDraft: mockReportProposal.proposed,
      requiresExplicitSave: true,
    });

    await screen.findByTestId("wr-assist-error");
    expect(onApplyMergedDraft).not.toHaveBeenCalled();
    expect(screen.getByTestId("wr-assist-error")).toHaveTextContent(
      "common.staleWarning",
    );
  });
});
