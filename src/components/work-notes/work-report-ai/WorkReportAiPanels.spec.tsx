import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "@/messages/en.json";
import { apiClient } from "@/lib/api-client";
import WorkReportAutoDraftPanel from "./WorkReportAutoDraftPanel";
import WorkReportDriftBadge from "./WorkReportDriftBadge";
import WorkReportDriftPanel from "./WorkReportDriftPanel";
import WorkReportPeriodPulseDrawer from "./WorkReportPeriodPulseDrawer";

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiClient: vi.fn(),
}));

const api = vi.mocked(apiClient);
const projectId = "651a2b3c4d5e6f7a8b9c0d21";
const reportId = "751a2b3c4d5e6f7a8b9c0d21";

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={enMessages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.mockReset();
});

describe("Work Report AI UI components", () => {
  it("renders Auto-Draft preview with grounded citations and triggers replace/append apply callbacks", () => {
    const onApply = vi.fn();
    const onDismiss = vi.fn();

    renderWithProviders(
      <WorkReportAutoDraftPanel
        isLoading={false}
        error={null}
        hasExistingContent={true}
        onApply={onApply}
        onDismiss={onDismiss}
        draft={{
          reportId,
          projectId,
          periodStart: "2026-12-01T00:00:00.000Z",
          periodEnd: "2026-12-07T23:59:59.000Z",
          title: "Periodic Work Report (2026-12-01 → 2026-12-07)",
          contentMarkdown: "## Completed Work\n- [CNT-101] OAuth login",
          citations: [
            {
              code: "CNT-101",
              kind: "TASK",
              refId: "650000000000000000001001",
              label: "OAuth login",
              status: "DONE",
            },
          ],
          evidenceSummary: {
            tasksTouchedCount: 3,
            tasksCompletedCount: 1,
            tasksInProgressCount: 1,
            tasksBlockedCount: 1,
            tasksOverdueCount: 0,
            eventsCount: 4,
            worklogsCount: 2,
            totalLoggedMinutes: 180,
            taskNotesCount: 1,
          },
          mode: "SYMBOLIC_FALLBACK",
          language: "en",
          generatedAt: "2026-12-07T12:00:00.000Z",
        }}
      />,
    );

    expect(screen.getByText("[CNT-101]")).toBeVisible();
    expect(screen.getByText("3h logged")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Apply to draft/i }));
    expect(onApply).toHaveBeenCalledWith("replace");

    fireEvent.click(screen.getByRole("button", { name: /Append below/i }));
    expect(onApply).toHaveBeenCalledWith("append");
  });

  it("renders Drift Verification panel showing STATUS_CONFLICT and HIDDEN_BLOCKER details", async () => {
    api.mockResolvedValueOnce({
      verification: {
        id: "650000000000000000005001",
        organizationId: "650000000000000000000001",
        projectId,
        reportId,
        memberUserId: "650000000000000000000101",
        reportVersion: 1,
        status: "COMPLETED",
        overallVerdict: "HIGH_DRIFT",
        mode: "SYMBOLIC_FALLBACK",
        counts: {
          verified: 1,
          statusConflict: 1,
          hiddenBlocker: 1,
          lowEvidence: 0,
        },
        claims: [
          {
            id: "claim-1",
            claimText: "Completed invoice optimization",
            section: "accomplishments",
            verdict: "STATUS_CONFLICT",
            confidence: 0.9,
            explanation: "Task [CNT-102] is still IN_PROGRESS.",
            matchedTaskId: "650000000000000000001002",
            matchedTaskKey: "CNT-102",
            matchedTaskStatus: "IN_PROGRESS",
            similarityScore: 0.88,
          },
        ],
        hiddenBlockers: [
          {
            taskId: "650000000000000000001003",
            taskKey: "CNT-103",
            title: "Fix Stripe staging webhook",
            status: "BLOCKED",
            priority: "HIGH",
            dueDate: "2026-12-03T00:00:00.000Z",
            isBlocked: true,
            isOverdue: true,
            reason: "Assigned task [CNT-103] is BLOCKED and omitted.",
          },
        ],
        verifiedTaskIds: ["650000000000000000001001"],
        evidenceSummary: {
          tasksTouchedCount: 3,
          tasksCompletedCount: 1,
          tasksInProgressCount: 1,
          tasksBlockedCount: 1,
          tasksOverdueCount: 1,
          eventsCount: 2,
          worklogsCount: 1,
          totalLoggedMinutes: 120,
          taskNotesCount: 0,
        },
        embeddingBackend: "LOCAL_HASHED_NGRAM",
        createdAt: "2026-12-07T12:00:00.000Z",
        updatedAt: "2026-12-07T12:00:00.000Z",
      },
    } as never);

    renderWithProviders(
      <WorkReportDriftPanel
        projectId={projectId}
        reportId={reportId}
        reportStatus="PENDING_REVIEW"
        summary={{
          reportVersion: 1,
          status: "COMPLETED",
          overallVerdict: "HIGH_DRIFT",
          counts: {
            verified: 1,
            statusConflict: 1,
            hiddenBlocker: 1,
            lowEvidence: 0,
          },
          verifiedTaskIds: ["650000000000000000001001"],
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("High Drift")).toBeVisible();
      expect(screen.getByText("[CNT-103]")).toBeVisible();
      expect(screen.getByText("Task [CNT-102] is still IN_PROGRESS.")).toBeVisible();
    });
  });

  it("renders compact roster Drift Badge when conflicts or hidden blockers exist", () => {
    renderWithProviders(
      <WorkReportDriftBadge
        summary={{
          reportVersion: 1,
          status: "COMPLETED",
          overallVerdict: "HIGH_DRIFT",
          counts: {
            verified: 1,
            statusConflict: 1,
            hiddenBlocker: 2,
            lowEvidence: 0,
          },
          verifiedTaskIds: [],
        }}
      />,
    );
    expect(screen.getByText("3")).toBeVisible();
  });

  it("loads Period Pulse drawer for Leader and triggers Seed Leader Draft", async () => {
    const onSeed = vi.fn();
    const onClose = vi.fn();
    api.mockResolvedValueOnce({
      projectId,
      periodStart: "2026-12-01T00:00:00.000Z",
      periodEnd: "2026-12-07T23:59:59.000Z",
      mode: "SYMBOLIC_FALLBACK",
      embeddingBackend: "LOCAL_HASHED_NGRAM",
      coverage: {
        totalReports: 4,
        submittedCount: 3,
        approvedCount: 2,
        pendingReviewCount: 1,
        overdueOrDraftCount: 1,
        verifiedReportsCount: 3,
      },
      blockerClusters: [
        {
          id: "cluster-1",
          clusterTitle: "Staging Stripe webhook timeout",
          severity: "HIGH",
          memberCount: 2,
          affectedMembers: [
            {
              memberId: "u1",
              memberName: "An Nguyen",
              reportId: "r1",
              snippet: "Timeout on staging Stripe webhook",
            },
            {
              memberId: "u2",
              memberName: "Binh Tran",
              reportId: "r2",
              snippet: "Stripe webhook failing on staging",
            },
          ],
          relatedTasks: [
            {
              taskId: "t1",
              taskKey: "CNT-103",
              title: "Fix Stripe staging webhook",
              status: "BLOCKED",
            },
          ],
          similarityScore: 0.78,
        },
      ],
      driftHighlights: [],
      summaryMarkdown: "### Period Pulse\n- 3/4 submitted",
      leaderDraftSeed: {
        title: "Leader Summary Report (2026-12-01 → 2026-12-07)",
        contentMarkdown: "## Team Delivery Overview\n- 3/4 submitted",
      },
      generatedAt: "2026-12-07T12:00:00.000Z",
    } as never);

    renderWithProviders(
      <WorkReportPeriodPulseDrawer
        isOpen={true}
        onClose={onClose}
        projectId={projectId}
        periodStart="2026-12-01T00:00:00.000Z"
        actorRole="LEADER"
        onSeedLeaderDraft={onSeed}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Staging Stripe webhook timeout")).toBeVisible();
      expect(screen.getByText("An Nguyen, Binh Tran")).toBeVisible();
      expect(
        screen.getByRole("heading", { name: "Period Pulse" }),
      ).toBeVisible();
    });

    fireEvent.click(screen.getByRole("button", { name: /Seed Leader Draft/i }));
    expect(onSeed).toHaveBeenCalledWith({
      title: "Leader Summary Report (2026-12-01 → 2026-12-07)",
      content: "## Team Delivery Overview\n- 3/4 submitted",
    });
    expect(onClose).toHaveBeenCalled();
  });
});
