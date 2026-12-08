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

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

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
      periodStart: "2026-12-01T00:00:00.000Z",
      periodEnd: "2026-12-07T23:59:59.000Z",
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("displays the newly selected period's Period Pulse data after refreshing a previous period while mounted", async () => {
    const periodAStart = "2026-12-07T00:00:00.000Z";
    const periodBStart = "2026-11-30T00:00:00.000Z";

    const makePulse = (start: string, end: string, title: string) => ({
      projectId,
      periodStart: start,
      periodEnd: end,
      mode: "SYMBOLIC_FALLBACK",
      embeddingBackend: "LOCAL_HASHED_NGRAM",
      coverage: {
        totalReports: 2,
        submittedCount: 2,
        approvedCount: 1,
        pendingReviewCount: 1,
        overdueOrDraftCount: 0,
        verifiedReportsCount: 2,
      },
      blockerClusters: [
        {
          id: `cluster-${start}`,
          clusterTitle: title,
          severity: "HIGH",
          memberCount: 2,
          affectedMembers: [],
          relatedTasks: [],
          similarityScore: 0.8,
        },
      ],
      driftHighlights: [],
      summaryMarkdown: `### Summary for ${start.slice(0, 10)}`,
      leaderDraftSeed: { title, contentMarkdown: `## ${title}` },
      generatedAt: "2026-12-07T12:00:00.000Z",
    });

    api.mockImplementation(async (path, options) => {
      if (path.includes("period-pulse/refresh") && options?.method === "POST") {
        return makePulse(
          periodAStart,
          "2026-12-14T00:00:00.000Z",
          "Refreshed Dec 07 Blocker",
        ) as never;
      }
      if (path.includes(encodeURIComponent(periodBStart))) {
        return makePulse(
          periodBStart,
          "2026-12-07T00:00:00.000Z",
          "Nov 30 Historical Blocker",
        ) as never;
      }
      return makePulse(
        periodAStart,
        "2026-12-14T00:00:00.000Z",
        "Initial Dec 07 Blocker",
      ) as never;
    });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const renderDrawer = (isOpen: boolean, periodStart: string) => (
      <QueryClientProvider client={client}>
        <NextIntlClientProvider locale="en" messages={enMessages}>
          <WorkReportPeriodPulseDrawer
            isOpen={isOpen}
            onClose={vi.fn()}
            projectId={projectId}
            periodStart={periodStart}
            actorRole="MANAGER"
          />
        </NextIntlClientProvider>
      </QueryClientProvider>
    );

    const { rerender } = render(renderDrawer(true, periodAStart));
    expect(await screen.findByText("Initial Dec 07 Blocker")).toBeVisible();

    // Refresh period A (writes to period A cache)
    fireEvent.click(screen.getByRole("button", { name: /Refresh/i }));
    expect(await screen.findByText("Refreshed Dec 07 Blocker")).toBeVisible();

    // Close drawer, switch to period B, reopen drawer while still mounted
    rerender(renderDrawer(false, periodAStart));
    rerender(renderDrawer(true, periodBStart));

    expect(await screen.findByText("Nov 30 Historical Blocker")).toBeVisible();
    expect(
      screen.queryByText("Refreshed Dec 07 Blocker"),
    ).not.toBeInTheDocument();
  });

  it("shows an error alert with retry when Period Pulse refresh fails with 503 while preserving cached data", async () => {
    const periodStart = "2026-12-07T00:00:00.000Z";
    const pulse = {
      projectId,
      periodStart,
      periodEnd: "2026-12-14T00:00:00.000Z",
      mode: "SYMBOLIC_FALLBACK",
      embeddingBackend: "LOCAL_HASHED_NGRAM",
      coverage: {
        totalReports: 3,
        submittedCount: 2,
        approvedCount: 1,
        pendingReviewCount: 1,
        overdueOrDraftCount: 1,
        verifiedReportsCount: 2,
      },
      blockerClusters: [],
      driftHighlights: [],
      summaryMarkdown: "### Cached Period Pulse",
      leaderDraftSeed: { title: "Seed", contentMarkdown: "## Seed" },
      generatedAt: "2026-12-07T12:00:00.000Z",
    };

    let refreshAttempts = 0;
    api.mockImplementation(async (path, options) => {
      if (path.includes("period-pulse/refresh") && options?.method === "POST") {
        refreshAttempts += 1;
        if (refreshAttempts === 1) {
          throw new Error("Service Unavailable (503)");
        }
        return {
          ...pulse,
          summaryMarkdown: "### Refreshed After Retry",
        } as never;
      }
      return pulse as never;
    });

    renderWithProviders(
      <WorkReportPeriodPulseDrawer
        isOpen={true}
        onClose={vi.fn()}
        projectId={projectId}
        periodStart={periodStart}
        actorRole="MANAGER"
      />,
    );

    expect(await screen.findByText("Cached Period Pulse")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Refresh/i }));

    const alert = await screen.findByTestId(
      "work-report-period-pulse-refresh-error",
    );
    expect(alert).toBeVisible();
    expect(alert).toHaveTextContent(
      /Could not refresh Period Pulse|Service Unavailable/i,
    );
    // Previous cached data stays visible
    expect(screen.getByText("Cached Period Pulse")).toBeVisible();

    // Clicking Retry inside alert recovers
    fireEvent.click(screen.getByRole("button", { name: /^Retry$/i }));
    expect(await screen.findByText("Refreshed After Retry")).toBeVisible();
    expect(
      screen.queryByTestId("work-report-period-pulse-refresh-error"),
    ).not.toBeInTheDocument();
  });

  it("renders Period Pulse drawer in a portal, traps focus inside while open, and restores focus to trigger on close", async () => {
    api.mockResolvedValue({
      projectId,
      periodStart: "2026-12-01T00:00:00.000Z",
      periodEnd: "2026-12-07T23:59:59.000Z",
      mode: "SYMBOLIC_FALLBACK",
      embeddingBackend: "LOCAL_HASHED_NGRAM",
      coverage: {
        totalReports: 1,
        submittedCount: 1,
        approvedCount: 1,
        pendingReviewCount: 0,
        overdueOrDraftCount: 0,
        verifiedReportsCount: 1,
      },
      blockerClusters: [],
      driftHighlights: [],
      summaryMarkdown: "### Summary",
      leaderDraftSeed: { title: "Seed", contentMarkdown: "## Seed" },
      generatedAt: "2026-12-07T12:00:00.000Z",
    } as never);

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const onClose = vi.fn();
    const renderTree = (isOpen: boolean) => (
      <QueryClientProvider client={client}>
        <NextIntlClientProvider locale="en" messages={enMessages}>
          <div data-testid="app-root">
            <button type="button">Open Pulse</button>
            <WorkReportPeriodPulseDrawer
              isOpen={isOpen}
              onClose={onClose}
              projectId={projectId}
              periodStart="2026-12-01T00:00:00.000Z"
              actorRole="LEADER"
              onSeedLeaderDraft={vi.fn()}
            />
          </div>
        </NextIntlClientProvider>
      </QueryClientProvider>
    );

    const { rerender } = render(renderTree(false));
    const trigger = screen.getByRole("button", { name: "Open Pulse" });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    rerender(renderTree(true));
    const dialog = screen.getByTestId("work-report-period-pulse-drawer");
    // Rendered into document.body portal (outside app-root)
    expect(dialog.parentElement).toBe(document.body);
    // Focus moved inside drawer on open
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Tabbing wraps inside drawer
    fireEvent.keyDown(window, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Closing restores focus back to trigger
    rerender(renderTree(false));
    expect(document.activeElement).toBe(trigger);
  });

  it("renders FAILED and EVIDENCE_UNAVAILABLE verification records as explicit error states (never green checkmark) and handles first-run mutation failure", async () => {
    // 1. Persisted FAILED record with 0 counts must NOT show green checkmark
    api.mockResolvedValueOnce({
      verification: {
        id: "650000000000000000005099",
        organizationId: "650000000000000000000001",
        projectId,
        reportId,
        memberUserId: "650000000000000000000101",
        reportVersion: 1,
        status: "FAILED",
        overallVerdict: "NEEDS_ATTENTION",
        counts: {
          verified: 0,
          statusConflict: 0,
          hiddenBlocker: 0,
          lowEvidence: 0,
        },
        claims: [],
        hiddenBlockers: [],
        verifiedTaskIds: [],
        evidenceSummary: {
          tasksTouchedCount: 0,
          tasksCompletedCount: 0,
          tasksInProgressCount: 0,
          tasksBlockedCount: 0,
          tasksOverdueCount: 0,
          eventsCount: 0,
          worklogsCount: 0,
          totalLoggedMinutes: 0,
          taskNotesCount: 0,
        },
        embeddingBackend: "LOCAL_HASHED_NGRAM",
        errorCode: "EVIDENCE_COLLECTION_FAILED",
        createdAt: "2026-12-07T12:00:00.000Z",
        updatedAt: "2026-12-07T12:00:00.000Z",
      },
    } as never);

    const { unmount } = renderWithProviders(
      <WorkReportDriftPanel
        projectId={projectId}
        reportId={reportId}
        reportStatus="PENDING_REVIEW"
        summary={{
          reportVersion: 1,
          status: "FAILED",
          overallVerdict: "NEEDS_ATTENTION",
          counts: {
            verified: 0,
            statusConflict: 0,
            hiddenBlocker: 0,
            lowEvidence: 0,
          },
          verifiedTaskIds: [],
          errorCode: "EVIDENCE_COLLECTION_FAILED",
        }}
      />,
    );

    expect(
      await screen.findByTestId("work-report-drift-failed-icon"),
    ).toBeVisible();
    expect(
      screen.queryByTestId("work-report-drift-aligned-icon"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Verification Failed")).toBeVisible();
    expect(
      screen.getByTestId("work-report-drift-error-alert"),
    ).toHaveTextContent("EVIDENCE_COLLECTION_FAILED");
    unmount();

    // 2. First on-demand verification click fails -> stays in error state with Retry (does NOT revert to empty strip)
    api.mockImplementation(async (path, options) => {
      if (path.endsWith("/ai/verification/run") && options?.method === "POST") {
        throw new Error("Backend 503");
      }
      return { verification: null } as never;
    });

    renderWithProviders(
      <WorkReportDriftPanel
        projectId={projectId}
        reportId={reportId}
        reportStatus="PENDING_REVIEW"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Verify now/i }));

    const errAlert = await screen.findByTestId("work-report-drift-error-alert");
    expect(errAlert).toBeVisible();
    expect(errAlert).toHaveTextContent("Backend 503");
    expect(
      screen.queryByTestId("work-report-drift-empty-strip"),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /Retry verification/i }).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders error/warning icons on WorkReportDriftBadge for FAILED and EVIDENCE_UNAVAILABLE", () => {
    const { rerender } = renderWithProviders(
      <WorkReportDriftBadge
        summary={{
          reportVersion: 1,
          status: "FAILED",
          overallVerdict: "NEEDS_ATTENTION",
          counts: {
            verified: 0,
            statusConflict: 0,
            hiddenBlocker: 0,
            lowEvidence: 0,
          },
          verifiedTaskIds: [],
        }}
      />,
    );
    expect(
      screen.getByLabelText("AI evidence verification failed"),
    ).toBeVisible();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <NextIntlClientProvider locale="en" messages={enMessages}>
          <WorkReportDriftBadge
            summary={{
              reportVersion: 1,
              status: "EVIDENCE_UNAVAILABLE",
              overallVerdict: "NEEDS_ATTENTION",
              counts: {
                verified: 0,
                statusConflict: 0,
                hiddenBlocker: 0,
                lowEvidence: 0,
              },
              verifiedTaskIds: [],
            }}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
    expect(
      screen.getByLabelText("Task evidence unavailable for verification"),
    ).toBeVisible();
  });

  it("renders clickable task and report links with returnUrl in WorkReportDriftPanel and WorkReportPeriodPulseDrawer", async () => {
    const returnUrl = `/projects/${projectId}/work-reports?reportId=${reportId}`;
    const expectedEncodedReturn = encodeURIComponent(returnUrl);

    api.mockImplementation(async (path) => {
      if (path.endsWith("/ai/verification")) {
        return {
          verification: {
            reportId,
            reportVersion: 2,
            status: "COMPLETED",
            overallVerdict: "NEEDS_ATTENTION",
            counts: {
              verified: 1,
              statusConflict: 1,
              hiddenBlocker: 1,
              lowEvidence: 0,
            },
            hiddenBlockers: [
              {
                taskId: "task-hb-1",
                taskKey: "CNT-301",
                title: "Database pool exhaustion",
                status: "BLOCKED",
                reason: "Pool limit hit",
                staleDays: 4,
              },
            ],
            claims: [
              {
                id: "claim-1",
                claimText: "Wrapped up webhook retry worker",
                verdict: "STATUS_CONFLICT",
                similarityScore: 0.88,
                explanation: "Task is still IN_PROGRESS",
                matchedTaskId: "task-fc-1",
                matchedTaskKey: "CNT-302",
                matchedTaskStatus: "IN_PROGRESS",
              },
              {
                id: "claim-2",
                claimText: "Shipped JWT key rotation",
                verdict: "VERIFIED",
                similarityScore: 0.96,
                explanation: "Task marked DONE",
                matchedTaskId: "task-vc-1",
                matchedTaskKey: "CNT-303",
                matchedTaskStatus: "DONE",
              },
            ],
            verifiedAt: "2026-12-07T12:00:00.000Z",
          },
        } as never;
      }
      if (path.includes("/ai/period-pulse")) {
        return {
          projectId,
          periodStart: "2026-12-01T00:00:00.000Z",
          periodEnd: "2026-12-07T23:59:59.000Z",
          mode: "SYMBOLIC_FALLBACK",
          embeddingBackend: "LOCAL_HASHED_NGRAM",
          coverage: {
            totalReports: 2,
            submittedCount: 2,
            approvedCount: 1,
            pendingReviewCount: 1,
            overdueOrDraftCount: 0,
            verifiedReportsCount: 2,
          },
          blockerClusters: [
            {
              id: "cluster-1",
              clusterTitle: "Staging OAuth callback failures",
              severity: "HIGH",
              memberCount: 2,
              memberIds: ["m1", "m2"],
              memberNames: ["Minh", "Lan"],
              affectedMembers: [
                { memberId: "m1", memberName: "Minh" },
                { memberId: "m2", memberName: "Lan" },
              ],
              relatedTasks: [
                {
                  taskId: "task-cl-1",
                  taskKey: "CNT-401",
                  title: "Fix OAuth callback redirect",
                  status: "BLOCKED",
                },
              ],
            },
          ],
          driftHighlights: [
            {
              reportId: "rep-drift-9",
              memberId: "m1",
              memberName: "Minh",
              statusConflictCount: 1,
              hiddenBlockerCount: 1,
              lowEvidenceCount: 0,
            },
          ],
          summaryMarkdown: "### Team Pulse",
          leaderDraftSeed: {
            title: "Leader Summary",
            contentMarkdown: "## Summary",
          },
          generatedAt: "2026-12-07T12:00:00.000Z",
        } as never;
      }
      return { verification: null } as never;
    });

    const { unmount } = renderWithProviders(
      <WorkReportDriftPanel
        projectId={projectId}
        reportId={reportId}
        reportStatus="PENDING_REVIEW"
        returnUrl={returnUrl}
        summary={{
          reportVersion: 2,
          status: "COMPLETED",
          overallVerdict: "NEEDS_ATTENTION",
          counts: {
            verified: 1,
            statusConflict: 1,
            hiddenBlocker: 1,
            lowEvidence: 0,
          },
          verifiedTaskIds: ["task-vc-1"],
        }}
      />,
    );

    const hiddenBlockerLink = await screen.findByRole("link", {
      name: /CNT-301/i,
    });
    expect(hiddenBlockerLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/work/CNT-301?returnUrl=${expectedEncodedReturn}`,
    );

    const conflictTaskLink = screen.getByRole("link", { name: /CNT-302/i });
    expect(conflictTaskLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/work/CNT-302?returnUrl=${expectedEncodedReturn}`,
    );

    const verifiedTaskLink = screen.getByRole("link", { name: /CNT-303/i });
    expect(verifiedTaskLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/work/CNT-303?returnUrl=${expectedEncodedReturn}`,
    );

    unmount();

    // Verify PeriodPulseDrawer task & report links
    renderWithProviders(
      <WorkReportPeriodPulseDrawer
        projectId={projectId}
        periodStart="2026-12-01T00:00:00.000Z"
        isOpen={true}
        returnUrl={returnUrl}
        onClose={vi.fn()}
      />,
    );

    const pulseTaskLink = await screen.findByRole("link", { name: /CNT-401/i });
    expect(pulseTaskLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/work/CNT-401?returnUrl=${expectedEncodedReturn}`,
    );

    const driftReportLink = screen.getByRole("link", { name: /Minh/i });
    expect(driftReportLink).toHaveAttribute(
      "href",
      `/projects/${projectId}/work-reports?reportId=rep-drift-9&returnUrl=${expectedEncodedReturn}`,
    );
  });
});
