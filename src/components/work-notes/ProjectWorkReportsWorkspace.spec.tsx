import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { ApiError, apiClient } from "@/lib/api-client";
import type { WorkReport } from "@/lib/queries/work-notes/useWorkNotes";
import ProjectWorkReportsWorkspace from "./ProjectWorkReportsWorkspace";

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
vi.mock("./WorkNotesPageHeader", () => ({
  default: () => <header>Project Work Note navigation</header>,
}));

const api = vi.mocked(apiClient);
const projectId = "651a2b3c4d5e6f7a8b9c0d21";
const reportId = "751a2b3c4d5e6f7a8b9c0d21";

const report = {
  id: reportId,
  projectId,
  memberId: "851a2b3c4d5e6f7a8b9c0d21",
  memberName: "Jordan Lee",
  frequency: "WEEKLY" as const,
  periodStart: new Date(Date.now() - 86_400_000).toISOString(),
  periodEnd: new Date(Date.now() + 86_400_000).toISOString(),
  dueAt: new Date(Date.now() + 86_400_000).toISOString(),
  status: "DRAFT" as const,
  createdAt: "2026-10-24T09:00:00.000Z",
  updatedAt: "2026-10-24T10:30:00.000Z",
  title: "Sprint 10 Invitation Flow",
  content:
    "Completed the invitation route using an outbox transaction to avoid duplicate sends. Next: delivery metrics.",
  reviewHistory: [],
  permissions: {
    canCreate: true,
    canEdit: true,
    canSubmit: true,
    canReview: false,
    canConfigure: false,
  },
};

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectWorkReportsWorkspace projectId={projectId} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it("keeps freeform canonical v2 Report content without wiping document links and surfaces submit errors", async () => {
  const canonical = {
    ...report,
    title: "Investigation",
    content: "",
    contentSchemaVersion: 2 as const,
    contentMarkdown: "Chưa xác định nguyên nhân.",
    currentVersionNumber: 2,
    documentIds: ["951a2b3c4d5e6f7a8b9c0d21"],
  };
  let shouldFailSubmit = true;
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/work-report-settings")) {
      return {
        projectId,
        actorRole: "MEMBER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: false },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        data: [canonical],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (path.endsWith("/submit") && options?.method === "POST") {
      if (shouldFailSubmit) {
        shouldFailSubmit = false;
        throw new Error("Submission temporarily unavailable");
      }
      return { ...canonical, status: "PENDING_REVIEW" } as never;
    }
    throw new Error(`Unexpected request: ${options?.method ?? "GET"} ${path}`);
  });

  mount();
  expect(
    await screen.findByRole("heading", { name: "Jordan Lee" }),
  ).toBeVisible();
  expect(screen.getByRole("heading", { name: "Investigation" })).toBeVisible();
  expect(screen.getAllByText(canonical.contentMarkdown).length).toBeGreaterThan(
    0,
  );

  fireEvent.click(screen.getByRole("button", { name: "Edit report" }));
  expect(
    screen.queryByRole("button", { name: "Edit text with Agent" }),
  ).not.toBeInTheDocument();
  expect(screen.getByLabelText(/Title/i)).toHaveValue("Investigation");
  expect(screen.getByRole("button", { name: "Save draft" })).toBeVisible();

  // First submit rejects -> alert error is surfaced and editor stays open
  fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
  await waitFor(() =>
    expect(
      screen
        .getAllByRole("alert")
        .some((el) =>
          el.textContent?.includes("Submission temporarily unavailable"),
        ),
    ).toBe(true),
  );

  // Retry submit succeeds -> calls POST /submit without PUT /document-links or POST /work-reports
  fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.stringContaining("/submit"),
      expect.objectContaining({ method: "POST" }),
    ),
  );
  expect(
    api.mock.calls.some(
      ([path, options]) =>
        (path.endsWith("/document-links") && options?.method === "PUT") ||
        (path === `/capture/projects/${projectId}/work-reports` &&
          options?.method === "POST"),
    ),
  ).toBe(false);
});

it("shows mandatory read-only schedule for a Member and saves the current Periodic Work Report through the Split-View editor", async () => {
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/work-report-settings")) {
      return {
        projectId,
        actorRole: "MEMBER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: false },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        data: [report],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (
      path === `/capture/projects/${projectId}/work-reports` &&
      options?.method === "POST"
    )
      return report as never;
    throw new Error(
      `Unexpected API request: ${options?.method ?? "GET"} ${path}`,
    );
  });

  mount();
  expect(await screen.findByText("Mandatory reporting cadence")).toBeVisible();
  expect(
    await screen.findByRole("heading", { name: "Jordan Lee" }),
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Sprint 10 Invitation Flow" }),
  ).toBeVisible();
  expect(
    screen.getByText(
      /Completed the invitation route using an outbox transaction/,
    ),
  ).toBeVisible();
  expect(screen.queryByText("Author: Jordan Lee")).not.toBeInTheDocument();
  expect(screen.queryByText("What was done")).not.toBeInTheDocument();
  expect(screen.queryByText("Attach file")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Edit report" }));
  expect(
    screen.queryByRole("button", { name: /Attach file/i }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("What was done")).not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText(/Title/i), {
    target: { value: "Sprint 10 Invitation Flow (Updated)" },
  });
  fireEvent.change(screen.getByLabelText(/Content/i), {
    target: { value: "Free-form note with updated delivery status." },
  });
  fireEvent.click(screen.getByRole("tab", { name: "Preview .md" }));
  expect(
    screen.getByRole("heading", {
      name: "Sprint 10 Invitation Flow (Updated)",
    }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Write" }));
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      `/capture/projects/${projectId}/work-reports`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          title: "Sprint 10 Invitation Flow (Updated)",
          content: "Free-form note with updated delivery status.",
        }),
      }),
    ),
  );
});

it("supports all 1-7 day reporting frequencies in the cadence popover and asks a Leader to confirm a schedule change before saving it", async () => {
  let nextFrequency: string | undefined;
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/work-report-settings") && options?.method === "PATCH") {
      const requestedFrequency = JSON.parse(String(options.body))
        .frequency as string;
      nextFrequency =
        requestedFrequency === "WEEKLY" ? undefined : requestedFrequency;
      return {
        projectId,
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        ...(nextFrequency
          ? { nextFrequency, nextEffectiveAt: report.periodEnd }
          : {}),
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.endsWith("/work-report-settings")) {
      return {
        projectId,
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        ...(nextFrequency
          ? { nextFrequency, nextEffectiveAt: report.periodEnd }
          : {}),
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.includes("/work-reports?"))
      return {
        data: [],
        pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 },
      } as never;
    throw new Error(
      `Unexpected API request: ${options?.method ?? "GET"} ${path}`,
    );
  });

  mount();
  const cadenceButton = await screen.findByRole("button", {
    name: /Cadence: 7d/i,
  });
  fireEvent.click(cadenceButton);

  const select = (await screen.findByLabelText(
    "Reporting frequency",
  )) as HTMLSelectElement;
  expect(Array.from(select.options).map((option) => option.value)).toEqual([
    "DAILY",
    "EVERY_2_DAYS",
    "EVERY_3_DAYS",
    "EVERY_4_DAYS",
    "EVERY_5_DAYS",
    "EVERY_6_DAYS",
    "WEEKLY",
  ]);
  fireEvent.change(select, {
    target: { value: "EVERY_3_DAYS" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Schedule frequency change" }),
  );
  expect(
    await screen.findByRole("group", {
      name: "Confirm reporting schedule change",
    }),
  ).toHaveTextContent(
    "Existing reports and their history will remain unchanged.",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Apply schedule change" }),
  );

  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      `/capture/projects/${projectId}/work-report-settings`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ frequency: "EVERY_3_DAYS" }),
      }),
    ),
  );
  expect(
    await screen.findByText(
      /Every 3 days starts with the reporting period on/i,
    ),
  ).toBeVisible();
  expect(screen.getByRole("button", { name: /Cadence: 7d/i })).toBeVisible();

  // A scheduled change can be canceled by selecting the active cadence.
  fireEvent.change(select, { target: { value: "WEEKLY" } });
  fireEvent.click(
    screen.getByRole("button", { name: "Cancel scheduled change" }),
  );
  expect(
    await screen.findByRole("group", {
      name: "Confirm reporting schedule change",
    }),
  ).toHaveTextContent("The current cadence remains Every week.");
  fireEvent.click(
    screen.getByRole("button", { name: "Cancel scheduled change" }),
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      `/capture/projects/${projectId}/work-report-settings`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ frequency: "WEEKLY" }),
      }),
    ),
  );
  await waitFor(() =>
    expect(
      screen.queryByText(/Every 3 days starts with the reporting period on/i),
    ).not.toBeInTheDocument(),
  );
});

it("allows a Manager to configure Leader cadence and reminders without losing the tier scope", async () => {
  api.mockImplementation(async (path, options) => {
    if (
      path === `/capture/projects/${projectId}/work-report-settings` &&
      options?.method === "PATCH"
    ) {
      return {
        projectId,
        scope: "LEADER",
        actorRole: "MANAGER",
        frequency: "EVERY_4_DAYS",
        effectiveAt: report.periodEnd,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.includes("/work-report-settings?scope=LEADER")) {
      return {
        projectId,
        scope: "LEADER",
        actorRole: "MANAGER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.endsWith("/work-report-settings")) {
      return {
        projectId,
        scope: "MEMBER",
        actorRole: "MANAGER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
        leaderSettings: {
          frequency: "WEEKLY",
          effectiveAt: report.periodStart,
          updatedBy: report.memberId,
          history: [],
          permissions: { canConfigure: true },
        },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        data: [],
        pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 },
      } as never;
    }
    throw new Error(
      `Unexpected API request: ${options?.method ?? "GET"} ${path}`,
    );
  });

  mount();
  const leaderTab = await screen.findByRole("button", {
    name: /Leader Reports & Schedule/i,
  });
  fireEvent.click(leaderTab);

  const cadenceButton = await screen.findByRole("button", {
    name: /Cadence: 7d/i,
  });
  fireEvent.click(cadenceButton);

  expect(
    await screen.findByRole("heading", {
      name: "Project Leader reporting schedule (Manager setting)",
    }),
  ).toBeVisible();

  fireEvent.change(await screen.findByLabelText("Reporting frequency"), {
    target: { value: "EVERY_4_DAYS" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Schedule frequency change" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Apply schedule change" }),
  );

  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      `/capture/projects/${projectId}/work-report-settings`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ frequency: "EVERY_4_DAYS", scope: "LEADER" }),
      }),
    ),
  );

  fireEvent.change(await screen.findByLabelText("Remind before deadline"), {
    target: { value: "120" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save reminder" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      `/capture/projects/${projectId}/work-report-settings`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ reminderLeadMinutes: 120, scope: "LEADER" }),
      }),
    ),
  );
});

it("never shows the false no-report-obligation alert for a Manager viewing active in-period Draft member reports, separates Draft from Overdue, and switches members in the Split-View roster", async () => {
  const activeDraftInProgress = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d31",
    memberId: "851a2b3c4d5e6f7a8b9c0d31",
    memberName: "Le Hoang Member 1",
    title: "OAuth Callback Note",
    content: "Implemented OAuth callback handler.",
    permissions: {
      canCreate: false,
      canEdit: false,
      canSubmit: false,
      canReview: false,
      canConfigure: false,
    },
  };
  const unstartedDraft = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d32",
    memberId: "851a2b3c4d5e6f7a8b9c0d32",
    memberName: "Vo Khoa Member 2",
    title: "",
    content: "",
    permissions: {
      canCreate: false,
      canEdit: false,
      canSubmit: false,
      canReview: false,
      canConfigure: false,
    },
  };

  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/work-report-settings")) {
      return {
        projectId,
        scope: "MEMBER",
        actorRole: "MANAGER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: false },
        leaderSettings: {
          frequency: "WEEKLY",
          effectiveAt: report.periodStart,
          updatedBy: report.memberId,
          history: [],
          permissions: { canConfigure: true },
        },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        data: [unstartedDraft, activeDraftInProgress],
        pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      } as never;
    }
    throw new Error(
      `Unexpected API request: ${options?.method ?? "GET"} ${path}`,
    );
  });

  mount();

  expect(
    await screen.findByRole("heading", { name: "Le Hoang Member 1" }),
  ).toBeVisible();
  expect(screen.getByText("Implemented OAuth callback handler.")).toBeVisible();

  // Regression check 1: No contradictory "no report obligation" alert when active period reports exist
  expect(
    screen.queryByText(
      "There is no report obligation for the current period in this project.",
    ),
  ).not.toBeInTheDocument();

  // Regression check 2: "Draft / Overdue" merged label is gone; Draft (2) and Overdue (0) are separated
  expect(screen.queryByText(/Draft \/ Overdue/i)).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /Draft\s+2/i })).toBeVisible();
  expect(screen.getByRole("tab", { name: /Overdue\s+0/i })).toBeVisible();

  // Unstarted draft is grouped cleanly in the left roster and selectable
  expect(screen.getByText("Not started (1)")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Vo Khoa Member 2/i }));
  expect(
    await screen.findByRole("heading", { name: "Vo Khoa Member 2" }),
  ).toBeVisible();
  expect(
    screen.getByText("No report content submitted for this period yet."),
  ).toBeVisible();
});

it("allows a Reviewer to approve a submitted Pending Review report from the Split-View inline review bar", async () => {
  const pendingReviewReport = {
    ...report,
    status: "PENDING_REVIEW" as const,
    permissions: {
      canCreate: false,
      canEdit: false,
      canSubmit: false,
      canReview: true,
      canConfigure: true,
    },
  };

  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/work-report-settings")) {
      return {
        projectId,
        scope: "MEMBER",
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        data: [pendingReviewReport],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (
      path ===
        `/capture/projects/${projectId}/work-reports/${reportId}/approve` &&
      options?.method === "POST"
    ) {
      return {
        ...pendingReviewReport,
        status: "APPROVED",
        reviewComment: "Clean implementation, verified.",
      } as never;
    }
    throw new Error(
      `Unexpected API request: ${options?.method ?? "GET"} ${path}`,
    );
  });

  mount();

  expect(
    await screen.findByRole("heading", { name: "Jordan Lee" }),
  ).toBeVisible();
  expect(
    screen.queryByText(
      "There is no report obligation for the current period in this project.",
    ),
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Add feedback" }));
  fireEvent.change(screen.getByLabelText("Review comment"), {
    target: { value: "Clean implementation, verified." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Approve" }));

  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      `/capture/projects/${projectId}/work-reports/${reportId}/approve`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ comment: "Clean implementation, verified." }),
      }),
    ),
  );
});

it("carries unsaved ReportEditor title and content into WorkNoteComposer when switching to Edit text with Agent", async () => {
  vi.stubEnv("NEXT_PUBLIC_WORKNOTE_SHARED_EDITOR_ENABLED", "true");
  const draftId = "f081a006-489c-4a50-a0df-a54567fdc01b";
  let currentReport = {
    ...report,
    title: "Original Title",
    content: "Original body",
  };
  let serverDraft = {
    id: draftId,
    workflow: "WORK_REPORT" as const,
    resourceId: reportId,
    baseVersion: 1,
    revision: 1,
    title: currentReport.title,
    contentMarkdown: currentReport.content,
    expiresAt: "2026-11-01T00:00:00.000Z",
    hasAppliedRewrite: false,
    conversation: [],
    pendingQuestion: null,
    suggestion: null,
  };

  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/work-report-settings")) {
      return {
        projectId,
        actorRole: "MEMBER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: false },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        data: [currentReport],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (
      path ===
        `/capture/projects/${projectId}/editor-drafts?workflow=WORK_REPORT&resourceId=${reportId}` &&
      (!options?.method || options.method === "GET")
    ) {
      return serverDraft as never;
    }
    if (
      path === `/capture/projects/${projectId}/editor-drafts/${draftId}` &&
      options?.method === "PATCH"
    ) {
      const body = JSON.parse(String(options.body)) as {
        title: string;
        contentMarkdown: string;
      };
      serverDraft = {
        ...serverDraft,
        title: body.title,
        contentMarkdown: body.contentMarkdown,
        revision: serverDraft.revision + 1,
      };
      return serverDraft as never;
    }
    if (
      path === `/capture/projects/${projectId}/editor-drafts/${draftId}/save` &&
      options?.method === "POST"
    ) {
      currentReport = {
        ...currentReport,
        title: serverDraft.title,
        content: "",
        contentSchemaVersion: 2,
        contentMarkdown: serverDraft.contentMarkdown,
        updatedAt: "2026-10-25T11:00:00.000Z",
      } as typeof currentReport;
      return currentReport as never;
    }
    throw new Error(`Unexpected request: ${options?.method ?? "GET"} ${path}`);
  });

  mount();
  expect(
    await screen.findByRole("heading", { name: "Jordan Lee" }),
  ).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Edit report" }));
  fireEvent.change(screen.getByLabelText(/Title/i), {
    target: { value: "Unsaved Agent Report Title" },
  });
  fireEvent.change(screen.getByLabelText(/Content/i), {
    target: { value: "New report text not saved yet" },
  });

  fireEvent.click(screen.getByRole("button", { name: "Edit text with Agent" }));

  const dialog = await screen.findByRole("dialog", {
    name: "Edit work report",
  });
  const composerContent = await within(dialog).findByLabelText("Content");
  const composerTitle = within(dialog).getByLabelText("Title");
  expect(composerTitle).toHaveValue("Unsaved Agent Report Title");
  expect(composerContent).toHaveValue("New report text not saved yet");

  // Closing the composer keeps the latest draft synchronized back in ReportEditor
  fireEvent.click(within(dialog).getByRole("button", { name: "Close editor" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Edit work report" }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.getByLabelText(/Content/i)).toHaveValue(
    "New report text not saved yet",
  );

  // Reopening Agent and saving commits the new report text instead of the stale Original body
  fireEvent.click(screen.getByRole("button", { name: "Edit text with Agent" }));
  const reopenedDialog = await screen.findByRole("dialog", {
    name: "Edit work report",
  });
  expect(await within(reopenedDialog).findByLabelText("Content")).toHaveValue(
    "New report text not saved yet",
  );
  fireEvent.click(
    within(reopenedDialog).getByRole("button", { name: "Save draft" }),
  );

  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Edit work report" }),
    ).not.toBeInTheDocument(),
  );
  expect(serverDraft.contentMarkdown).toBe("New report text not saved yet");
  expect(
    (await screen.findAllByText("Unsaved Agent Report Title")).length,
  ).toBeGreaterThan(0);
  expect(
    screen.getAllByText("New report text not saved yet").length,
  ).toBeGreaterThan(0);
});

it("hides Download .md before approval and renders Download .md + SAG pipeline & extracted chunks once APPROVED", async () => {
  let currentReport = {
    ...report,
    status: "PENDING_REVIEW" as const,
    contentSchemaVersion: 2 as const,
    contentMarkdown: "## Sprint Summary\n\nShipped R2 markdown sync.",
    permissions: {
      ...report.permissions,
      canEdit: false,
      canSubmit: false,
      canReview: true,
    },
  };

  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/work-report-settings")) {
      return {
        projectId,
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        data: [currentReport],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (
      options?.method === "POST" &&
      path.endsWith(`/work-reports/${reportId}/approve`)
    ) {
      currentReport = {
        ...currentReport,
        status: "APPROVED" as unknown as "PENDING_REVIEW",
        file: {
          name: "work-report-member-sprint-10-v1.md",
          contentType: "text/markdown",
          size: 768,
          sha256: "b".repeat(64),
        },
        knowledgeSync: {
          documentId: reportId,
          version: 1,
          status: "KNOWLEDGE_READY",
          knowledgeReady: true,
          searchReady: true,
          progress: 100,
          chunkCount: 1,
        },
      } as typeof currentReport;
      return currentReport as never;
    }
    if (path.endsWith(`/work-reports/${reportId}/knowledge-status`)) {
      return {
        documentId: reportId,
        version: 1,
        status: "KNOWLEDGE_READY",
        knowledgeReady: true,
        searchReady: true,
        progress: 100,
        chunkCount: 1,
      } as never;
    }
    if (path.includes(`/work-reports/${reportId}/knowledge-chunks`)) {
      return {
        documentId: reportId,
        version: 1,
        sourceStage: "SEARCH_UNITS",
        totalChunks: 1,
        totalTokens: 52,
        items: [
          {
            chunkId: "wr-chunk-1",
            ordinal: 1,
            sectionPath: "Sprint Summary",
            blockType: "paragraph",
            pageFrom: 0,
            pageTo: 0,
            tokenCount: 52,
            content: "Shipped R2 markdown sync.",
          },
        ],
      } as never;
    }
    throw new Error(`Unexpected request: ${options?.method ?? "GET"} ${path}`);
  });

  mount();
  expect(
    await screen.findByRole("heading", { name: "Jordan Lee" }),
  ).toBeVisible();

  // While PENDING_REVIEW -> NO Download .md button & NO fake SAG stepper!
  expect(
    screen.queryByRole("button", { name: /Download \.md/i }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: "Sprint Summary" }),
  ).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Inspect .md & SAG" }));
  const drawer = await screen.findByTestId("knowledge-governance-drawer");
  expect(
    within(drawer).getByText(/Stored in database only/i),
  ).toBeVisible();
  expect(
    screen.getByText("Cloudflare R2 & SAG Governance Gate"),
  ).toBeVisible();
  expect(screen.queryByText("Parse .md")).not.toBeInTheDocument();

  // Reviewer clicks Approve -> transitions to APPROVED, reveals Download .md + 4-stage SAG + Extracted Chunk!
  fireEvent.click(screen.getByRole("button", { name: "Approve" }));

  expect(
    (await screen.findAllByRole("button", { name: /Download \.md/i }))[0],
  ).toBeVisible();
  expect(
    await screen.findByText("work-report-member-sprint-10-v1.md"),
  ).toBeVisible();
  expect(screen.getByText("Parse .md")).toBeVisible();
  const chunksSection = await screen.findByLabelText("Extracted chunks");
  expect(within(chunksSection).getByText("Sprint Summary")).toBeVisible();
});

it("supports bulk batch approval and R2 purge + reopen on Periodic Work Reports", async () => {
  const secondReportId = "751a2b3c4d5e6f7a8b9c0d98";
  let r1: WorkReport = {
    ...report,
    id: reportId,
    memberName: "Jordan Lee",
    status: "PENDING_REVIEW",
    permissions: {
      canCreate: false,
      canEdit: false,
      canSubmit: false,
      canReview: true,
      canConfigure: true,
      canControlKnowledge: true,
      canPurgeArtifact: true,
    },
  };
  let r2: WorkReport = {
    ...report,
    id: secondReportId,
    memberId: "851a2b3c4d5e6f7a8b9c0d99",
    memberName: "Minh Tran",
    title: "Sprint 10 QA Matrix",
    status: "PENDING_REVIEW",
    permissions: {
      canCreate: false,
      canEdit: false,
      canSubmit: false,
      canReview: true,
      canConfigure: true,
      canControlKnowledge: true,
      canPurgeArtifact: true,
    },
  };
  const requests: Array<{ method: string; path: string; body?: string }> = [];

  api.mockImplementation(async (path, options) => {
    requests.push({
      method: options?.method ?? "GET",
      path,
      body: typeof options?.body === "string" ? options.body : undefined,
    });

    if (path.includes("/work-reports/settings")) {
      return {
        projectId,
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }

    if (path.includes("/work-reports?")) {
      return {
        data: [r1, r2],
        pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      } as never;
    }

    if (
      options?.method === "POST" &&
      path.endsWith("/work-reports/bulk-action")
    ) {
      r1 = {
        ...r1,
        status: "APPROVED",
        file: {
          name: "work-report-member-jordan-v1.md",
          contentType: "text/markdown",
          size: 512,
          sha256: "d".repeat(64),
        },
        storageReference: {
          provider: "CLOUDFLARE_R2",
          objectCount: 1,
          deletableObjectCount: 0,
          sharedObjectCount: 1,
          refCount: 2,
          externalDocumentRefs: 1,
          willDeleteFromStorage: false,
        },
        knowledgeSync: {
          documentId: r1.id,
          sagDocumentId: "sag-wr-1",
          version: 1,
          status: "KNOWLEDGE_READY",
          knowledgeReady: true,
          searchReady: true,
          progress: 100,
          chunkCount: 0,
        },
      };
      r2 = {
        ...r2,
        status: "APPROVED",
      };
      return {
        action: "APPROVE",
        requestedCount: 2,
        succeededIds: [r1.id, r2.id],
        failed: [],
      } as never;
    }

    if (path.endsWith(`/work-reports/${r1.id}/knowledge-status`)) {
      return r1.knowledgeSync as never;
    }

    if (path.includes(`/work-reports/${r1.id}/knowledge-chunks`)) {
      return {
        documentId: r1.id,
        version: 1,
        sourceStage: "SEARCH_UNITS",
        totalChunks: 0,
        totalTokens: 0,
        items: [],
      } as never;
    }

    if (
      options?.method === "DELETE" &&
      path.includes(`/work-reports/${r1.id}/file`)
    ) {
      r1 = {
        ...r1,
        status: "CHANGES_REQUESTED",
        file: undefined,
      };
      return {
        entityId: r1.id,
        purgedFromR2: false,
        retainedSharedR2: true,
        revokedSag: true,
        status: "CHANGES_REQUESTED",
      } as never;
    }

    throw new Error(`Unexpected request: ${options?.method ?? "GET"} ${path}`);
  });

  mount();
  expect(
    await screen.findByRole("heading", { name: "Jordan Lee" }),
  ).toBeVisible();

  // Select all in roster -> Bulk Approve & Sync (2)
  fireEvent.click(screen.getByLabelText("Select all (2)"));
  fireEvent.click(
    await screen.findByRole("button", { name: "Approve & Sync (2)" }),
  );

  expect(
    await screen.findByText("Processed 2/2 items successfully."),
  ).toBeVisible();
  expect(await screen.findByText("R2 · Shared (2)")).toBeVisible();

  // Open slide-over inspector -> R2 & Remove… modal -> verify shared R2 badge -> Purge R2 & Reopen
  fireEvent.click(
    await screen.findByRole("button", { name: "Inspect .md & SAG" }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "R2 & Remove…" }));
  expect(
    await screen.findByText(/Cloudflare R2 · Deduplicated \(2 refs\)/i),
  ).toBeVisible();

  fireEvent.click(
    screen.getByLabelText(
      "Also reopen for author editing (move status to Changes Requested)",
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Purge R2 & Reopen" }));

  await waitFor(() => {
    expect(
      requests.some(
        (req) =>
          req.method === "DELETE" &&
          req.path.includes(`/work-reports/${r1.id}/file?reopen=true`),
      ),
    ).toBe(true);
  });
});

it("never renders an auto-approve toggle for Leader submitting a Work Report, shows truthful review routing, and omits autoApprove from submit requests", async () => {
  const leaderReport = {
    ...report,
    reportScope: "LEADER" as const,
    title: "Weekly leader progress report",
    content: "Completed gateway parity checks and verified RAG trace diagnostics.",
    permissions: {
      canCreate: true,
      canEdit: true,
      canSubmit: true,
      canReview: true,
      canConfigure: true,
    },
  };

  api.mockImplementation(async (path, options) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        data: [leaderReport],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (
      path === `/capture/projects/${projectId}/work-reports` &&
      options?.method === "POST"
    ) {
      return leaderReport as never;
    }
    if (path.endsWith("/submit") && options?.method === "POST") {
      return { ...leaderReport, status: "PENDING_REVIEW" } as never;
    }
    throw new Error(`Unexpected request: ${options?.method ?? "GET"} ${path}`);
  });

  mount();
  expect(
    await screen.findByRole("heading", { name: "Jordan Lee" }),
  ).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Edit report" }));

  expect(
    screen.queryByTestId("report-auto-approve-toggle"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByTestId("report-short-content-nudge"),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(
      /Submitting sends this Leader report as Pending Review for Organization Manager review/i,
    ),
  ).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Submit report" }));

  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      `/capture/projects/${projectId}/work-reports/${reportId}/submit`,
      expect.objectContaining({
        method: "POST",
      }),
    ),
  );
  const submitCall = api.mock.calls.find(
    ([path, options]) =>
      path === `/capture/projects/${projectId}/work-reports/${reportId}/submit` &&
      options?.method === "POST",
  );
  expect(submitCall?.[1]?.body).toBeUndefined();
});

it("seeds Leader draft into the matching period report and warns without overwriting another period when no editable draft exists for that period", async () => {
  const currentPeriodStart = "2026-12-07T00:00:00.000Z";
  const currentPeriodEnd = "2026-12-14T00:00:00.000Z";
  const olderPeriodStart = "2026-11-30T00:00:00.000Z";
  const olderPeriodEnd = "2026-12-07T00:00:00.000Z";

  const memberCurrentReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0e01",
    periodStart: currentPeriodStart,
    periodEnd: currentPeriodEnd,
    status: "APPROVED" as const,
    permissions: {
      canCreate: false,
      canEdit: false,
      canSubmit: false,
      canReview: false,
      canConfigure: true,
    },
  };
  const memberOlderReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0e02",
    periodStart: olderPeriodStart,
    periodEnd: olderPeriodEnd,
    status: "APPROVED" as const,
    permissions: {
      canCreate: false,
      canEdit: false,
      canSubmit: false,
      canReview: false,
      canConfigure: true,
    },
  };
  const leaderCurrentEditable = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0f01",
    reportScope: "LEADER" as const,
    periodStart: currentPeriodStart,
    periodEnd: currentPeriodEnd,
    title: "Current Dec 07 Leader Draft",
    content: "Original Dec 07 content",
    status: "DRAFT" as const,
    permissions: {
      canCreate: true,
      canEdit: true,
      canSubmit: true,
      canReview: false,
      canConfigure: true,
    },
  };

  api.mockImplementation(async (path) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        scope: path.includes("scope=LEADER") ? "LEADER" : "MEMBER",
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: olderPeriodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.includes("/ai/period-pulse")) {
      return {
        projectId,
        periodStart: olderPeriodStart,
        periodEnd: olderPeriodEnd,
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
        summaryMarkdown: "### Nov 30 Pulse",
        leaderDraftSeed: {
          title: "Leader Summary (2026-11-30 → 2026-12-07)",
          contentMarkdown: "## Nov 30 Seed Body",
        },
        generatedAt: "2026-12-07T12:00:00.000Z",
      } as never;
    }
    if (path.includes("/work-reports?") && path.includes("scope=LEADER")) {
      return {
        scope: "LEADER",
        data: [leaderCurrentEditable],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        scope: "MEMBER",
        data: [memberCurrentReport, memberOlderReport],
        pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      } as never;
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  mount();

  // Open Period Pulse and seed from older period (2026-11-30) where Leader has NO editable draft
  fireEvent.click(
    await screen.findByTestId("work-report-period-pulse-trigger"),
  );
  const seedBtn = await screen.findByRole("button", {
    name: /Seed Leader Draft/i,
  });
  fireEvent.click(seedBtn);

  // Must display clear warning notice and NOT overwrite the Dec 07 Leader draft!
  const notice = await screen.findByTestId("work-report-leader-seed-notice");
  expect(notice).toBeVisible();
  expect(notice).toHaveTextContent("2026-11-30");
  expect(screen.queryByText("## Nov 30 Seed Body")).not.toBeInTheDocument();
  expect(screen.getByText("Original Dec 07 content")).toBeVisible();
});

it("seeds Leader draft into the exact matching period when multiple editable Leader drafts exist", async () => {
  const currentPeriodStart = "2026-12-07T00:00:00.000Z";
  const currentPeriodEnd = "2026-12-14T00:00:00.000Z";
  const olderPeriodStart = "2026-11-30T00:00:00.000Z";
  const olderPeriodEnd = "2026-12-07T00:00:00.000Z";

  const leaderCurrentEditable = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0f11",
    reportScope: "LEADER" as const,
    periodStart: currentPeriodStart,
    periodEnd: currentPeriodEnd,
    title: "Current Dec 07 Leader Draft",
    content: "Original Dec 07 content",
    status: "DRAFT" as const,
    permissions: {
      canCreate: true,
      canEdit: true,
      canSubmit: true,
      canReview: false,
      canConfigure: true,
    },
  };
  const leaderOlderEditable = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0f12",
    reportScope: "LEADER" as const,
    periodStart: olderPeriodStart,
    periodEnd: olderPeriodEnd,
    title: "Older Nov 30 Leader Draft",
    content: "Original Nov 30 content",
    status: "DRAFT" as const,
    permissions: {
      canCreate: true,
      canEdit: true,
      canSubmit: true,
      canReview: false,
      canConfigure: true,
    },
  };

  api.mockImplementation(async (path, options) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        scope: path.includes("scope=LEADER") ? "LEADER" : "MEMBER",
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: olderPeriodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path.includes("/ai/period-pulse")) {
      return {
        projectId,
        periodStart: olderPeriodStart,
        periodEnd: olderPeriodEnd,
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
        summaryMarkdown: "### Nov 30 Pulse",
        leaderDraftSeed: {
          title: "Leader Summary (2026-11-30 → 2026-12-07)",
          contentMarkdown: "## Nov 30 Seed Body",
        },
        generatedAt: "2026-12-07T12:00:00.000Z",
      } as never;
    }
    if (path.includes("/work-reports?") && path.includes("scope=LEADER")) {
      return {
        scope: "LEADER",
        data: [leaderCurrentEditable, leaderOlderEditable],
        pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      } as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        scope: "MEMBER",
        data: [
          {
            ...report,
            periodStart: currentPeriodStart,
            periodEnd: currentPeriodEnd,
          },
        ],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (
      path ===
        `/capture/projects/${projectId}/work-reports/${leaderOlderEditable.id}` &&
      options?.method === "PATCH"
    ) {
      return {
        ...leaderOlderEditable,
        title: "Leader Summary (2026-11-30 → 2026-12-07)",
        content: "## Nov 30 Seed Body",
      } as never;
    }
    throw new Error(`Unexpected API request: ${options?.method ?? "GET"} ${path}`);
  });

  mount();

  fireEvent.click(
    await screen.findByTestId("work-report-period-pulse-trigger"),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: /Seed Leader Draft/i }),
  );

  await waitFor(() => {
    expect(
      screen.getByDisplayValue("Leader Summary (2026-11-30 → 2026-12-07)"),
    ).toBeVisible();
  });
  expect(
    screen.queryByTestId("work-report-leader-seed-notice"),
  ).not.toBeInTheDocument();

  // Saving MUST PATCH leaderOlderEditable (2026-11-30), NOT leaderCurrentEditable (2026-12-07)!
  fireEvent.click(screen.getByRole("button", { name: /Save draft/i }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      `/capture/projects/${projectId}/work-reports/${leaderOlderEditable.id}`,
      expect.objectContaining({ method: "PATCH" }),
    ),
  );
});

it("resolves ?reportId= past-period deep-link via single GET, renders REVOKED/PAUSED/QUEUED badges, clickable documentIds links, and safe returnUrl Back chip", async () => {
  const pastReport: WorkReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d88",
    title: "Q3 Archived Release Report",
    status: "APPROVED",
    periodStart: "2026-08-01T00:00:00.000Z",
    periodEnd: "2026-08-07T23:59:59.000Z",
    dueAt: "2026-08-07T23:59:59.000Z",
    documentIds: ["doc-ref-101"],
    knowledgeSync: {
      documentId: "751a2b3c4d5e6f7a8b9c0d88",
      version: 1,
      status: "REVOKED",
      sagDocumentId: "sag-rep-88",
    },
    knowledgeAvailability: {
      reviewVerdict: "APPROVED",
      indexState: "REVOKED",
      currentVersion: 1,
      approvedVersion: 1,
      activeIndexedVersion: null,
      pendingVersion: null,
      progress: 0,
      lastAttemptAt: "2026-08-08T10:00:00.000Z",
      attemptCount: 1,
      nextAttemptAt: null,
      outboxStatus: null,
      sanitizedErrorCode: null,
      canRetry: false,
      canRevoke: false,
    },
    permissions: {
      ...report.permissions,
      canReview: true,
      canControlKnowledge: true,
    },
  };

  const pausedListReport: WorkReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d89",
    title: "Current Sprint Paused Report",
    status: "APPROVED",
    knowledgeAvailability: {
      reviewVerdict: "APPROVED",
      indexState: "PAUSED",
      currentVersion: 1,
      approvedVersion: 1,
      activeIndexedVersion: null,
      pendingVersion: null,
      progress: 40,
      lastAttemptAt: null,
      attemptCount: 1,
      nextAttemptAt: null,
      outboxStatus: null,
      sanitizedErrorCode: null,
      canRetry: false,
      canRevoke: true,
    },
  };

  api.mockImplementation(async (path) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        scope: path.includes("scope=LEADER") ? "LEADER" : "MEMBER",
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: "2026-08-01T00:00:00.000Z",
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path === `/capture/projects/${projectId}/work-reports/${pastReport.id}`) {
      return pastReport as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        scope: "MEMBER",
        data: [pausedListReport],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    if (path.includes("/ai/verification")) {
      return { verification: null } as never;
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectWorkReportsWorkspace
          projectId={projectId}
          initialReportId={pastReport.id}
          returnUrl={`/projects/${projectId}/documents?documentId=doc-ref-101`}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  // Safe contextual Back link
  const backLink = await screen.findByTestId("work-reports-back-context-link");
  expect(backLink).toHaveAttribute(
    "href",
    `/projects/${projectId}/documents?documentId=doc-ref-101`,
  );

  // Past-period report resolved via GET /work-reports/:reportId renders title & REVOKED badge
  expect(
    await screen.findByRole("heading", { name: "Q3 Archived Release Report" }),
  ).toBeVisible();
  expect(screen.getAllByText("Revoked").length).toBeGreaterThanOrEqual(1);

  // Referenced documentId rendered as clickable link to Project Documents with returnUrl
  const refSection = screen.getByTestId("work-report-referenced-documents");
  const docLink = within(refSection).getByRole("link");
  expect(docLink).toHaveAttribute(
    "href",
    `/projects/${projectId}/documents?documentId=doc-ref-101&returnUrl=%2Fprojects%2F${projectId}%2Fwork-reports%3FreportId%3D${pastReport.id}`,
  );
});

it("shows a safe unavailable banner when ?reportId= returns 404/403", async () => {
  const missingId = "751a2b3c4d5e6f7a8b9c0d99";

  api.mockImplementation(async (path) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        scope: "MEMBER",
        actorRole: "MEMBER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: false },
      } as never;
    }
    if (path === `/capture/projects/${projectId}/work-reports/${missingId}`) {
      throw new ApiError(404, "NOT_FOUND", "Report not found");
    }
    if (path.includes("/work-reports?")) {
      return {
        scope: "MEMBER",
        data: [report],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      } as never;
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectWorkReportsWorkspace
          projectId={projectId}
          initialReportId={missingId}
          returnUrl="https://evil.example/steal"
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  expect(
    await screen.findByTestId("work-report-unavailable-banner"),
  ).toBeVisible();
  // Unsafe external returnUrl must NOT produce a Back link
  expect(
    screen.queryByTestId("work-reports-back-context-link"),
  ).not.toBeInTheDocument();
});

it("FE-3: hides cached copy of deep-linked report when GET /work-reports/:reportId returns 403", async () => {
  const revokedReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d88",
    title: "Confidential Revoked Report Title",
    content: "SECRET_CACHED_REPORT_BODY",
  };
  const otherReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d87",
    memberId: "651a2b3c4d5e6f7a8b9c0e11",
    memberName: "Alex Teammate",
    title: "Visible Teammate Report",
    content: "Safe visible content",
  };

  api.mockImplementation(async (path) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        scope: "MEMBER",
        actorRole: "MEMBER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: false },
      } as never;
    }
    if (
      path === `/capture/projects/${projectId}/work-reports/${revokedReport.id}`
    ) {
      throw new ApiError(403, "FORBIDDEN", "Access revoked");
    }
    if (path.includes("/work-reports?")) {
      // Simulate stale cached list still containing the newly-403 report
      return {
        scope: "MEMBER",
        data: [revokedReport, otherReport],
        pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      } as never;
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectWorkReportsWorkspace
          projectId={projectId}
          initialReportId={revokedReport.id}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  expect(
    await screen.findByTestId("work-report-unavailable-banner"),
  ).toBeVisible();
  expect(
    screen.queryByText("Confidential Revoked Report Title"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText("SECRET_CACHED_REPORT_BODY"),
  ).not.toBeInTheDocument();
});

it("FE-4: stays in the deep-linked past period when selecting a second report in that same past period", async () => {
  const pastPeriodStart = "2026-09-01T00:00:00.000Z";
  const pastPeriodEnd = "2026-09-08T00:00:00.000Z";
  const now = Date.now();
  const activePeriodStart = new Date(now - 2 * 86_400_000).toISOString();
  const activePeriodEnd = new Date(now + 5 * 86_400_000).toISOString();

  const pastReport1 = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d51",
    memberId: "651a2b3c4d5e6f7a8b9c0e01",
    memberName: "Alice Past",
    periodStart: pastPeriodStart,
    periodEnd: pastPeriodEnd,
    dueAt: pastPeriodEnd,
    title: "Past Sprint Report One",
    content: "First past report details",
    status: "APPROVED" as const,
  };
  const pastReport2 = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d52",
    memberId: "651a2b3c4d5e6f7a8b9c0e02",
    memberName: "Bob Past",
    periodStart: pastPeriodStart,
    periodEnd: pastPeriodEnd,
    dueAt: pastPeriodEnd,
    title: "Past Sprint Report Two",
    content: "Second past report details",
    status: "APPROVED" as const,
  };
  const activeReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d53",
    memberId: "651a2b3c4d5e6f7a8b9c0e03",
    memberName: "Carol Current",
    periodStart: activePeriodStart,
    periodEnd: activePeriodEnd,
    dueAt: activePeriodEnd,
    title: "Active Current Period Report",
    content: "Current active sprint report",
    status: "DRAFT" as const,
  };

  api.mockImplementation(async (path) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        scope: "MEMBER",
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: pastPeriodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (
      path === `/capture/projects/${projectId}/work-reports/${pastReport1.id}`
    ) {
      return pastReport1 as never;
    }
    if (path.includes("/work-reports?")) {
      return {
        scope: "MEMBER",
        data: [activeReport, pastReport1, pastReport2],
        pagination: { page: 1, pageSize: 100, totalItems: 3, totalPages: 1 },
      } as never;
    }
    if (path.includes("/ai/verification")) {
      return { verification: null } as never;
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectWorkReportsWorkspace
          projectId={projectId}
          initialReportId={pastReport1.id}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  // Initial deep link opens pastReport1 in the past period
  expect(
    await screen.findByRole("heading", { name: "Past Sprint Report One" }),
  ).toBeVisible();

  // Click the 2nd report (Bob Past) in the same past period
  fireEvent.click(screen.getByRole("button", { name: /Bob Past/i }));

  // Must stay in the past period showing Past Sprint Report Two — NEVER snap back to Active Current Period Report!
  expect(
    await screen.findByRole("heading", { name: "Past Sprint Report Two" }),
  ).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "Active Current Period Report" }),
  ).not.toBeInTheDocument();
});

it.each([403, 404])(
  "FE-R2-2: keeps roster visible on mobile when ?reportId= deep link returns %s and still opens authorized reports",
  async (status) => {
    const deniedReportId = "751a2b3c4d5e6f7a8b9c0d77";
    const allowedReport = {
      ...report,
      id: "751a2b3c4d5e6f7a8b9c0d78",
      memberId: "651a2b3c4d5e6f7a8b9c0e78",
      memberName: "Linh Authorized",
      title: "Authorized Weekly Summary",
      content: "Authorized report body content.",
    };

    api.mockImplementation(async (path) => {
      if (path.includes("/work-report-settings")) {
        return {
          projectId,
          scope: "MEMBER",
          actorRole: "MEMBER",
          frequency: "WEEKLY",
          effectiveAt: report.periodStart,
          updatedBy: report.memberId,
          history: [],
          permissions: { canConfigure: false },
        } as never;
      }
      if (
        path ===
        `/capture/projects/${projectId}/work-reports/${deniedReportId}`
      ) {
        throw new ApiError(status, status === 403 ? "FORBIDDEN" : "NOT_FOUND", "Unavailable");
      }
      if (path.includes("/work-reports?")) {
        return {
          scope: "MEMBER",
          data: [allowedReport],
          pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
        } as never;
      }
      if (path.includes("/ai/verification")) {
        return { verification: null } as never;
      }
      throw new Error(`Unexpected API request: ${path}`);
    });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <ProjectWorkReportsWorkspace
            projectId={projectId}
            initialReportId={deniedReportId}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByTestId("work-report-unavailable-banner"),
    ).toBeVisible();

    const rosterPane = screen.getByTestId("work-reports-roster-pane");
    const readerPane = screen.getByTestId("work-reports-reader-pane");

    // On mobile, roster MUST stay visible (flex, NOT hidden!) and empty reader stays hidden on mobile (hidden md:flex)
    expect(rosterPane.className.split(/\s+/)).toContain("flex");
    expect(rosterPane.className.split(/\s+/)).not.toContain("hidden");
    expect(readerPane.className.split(/\s+/)).toContain("hidden");
    expect(readerPane.className.split(/\s+/)).toContain("md:flex");

    // Empty detail pane also keeps a safe mobile back-to-list escape hatch
    expect(
      screen.getByTestId("work-reports-empty-back-to-list"),
    ).toBeInTheDocument();

    // Clicking an authorized report in the roster opens mobile detail cleanly
    fireEvent.click(
      screen.getByRole("button", { name: /Linh Authorized/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Authorized Weekly Summary" }),
    ).toBeVisible();
    expect(rosterPane.className.split(/\s+/)).toContain("hidden");
    expect(readerPane.className.split(/\s+/)).toContain("flex");
    expect(readerPane.className.split(/\s+/)).not.toContain("hidden");
  },
);

it("FE-R2-3: does not open wrong report while ?reportId= is pending or returns 503, and keeps mobile roster visible after period/scope switch following 403", async () => {
  const deepLinkId = "751a2b3c4d5e6f7a8b9c0d66";
  const otherReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d67",
    memberId: "651a2b3c4d5e6f7a8b9c0e67",
    memberName: "Wrong Fallback Member",
    title: "Unrelated Report Should Not Auto Open",
    content: "Unrelated content",
  };
  const olderPeriodStart = "2026-10-01T00:00:00.000Z";
  const olderPeriodEnd = "2026-10-08T00:00:00.000Z";
  const olderReport = {
    ...report,
    id: "751a2b3c4d5e6f7a8b9c0d68",
    memberId: "651a2b3c4d5e6f7a8b9c0e68",
    memberName: "Older Period Member",
    periodStart: olderPeriodStart,
    periodEnd: olderPeriodEnd,
    dueAt: olderPeriodEnd,
    title: "Older Period Report",
    content: "Older content",
  };

  let rejectDeepLink: ((err: Error) => void) | undefined;
  api.mockImplementation(async (path) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        scope: "MEMBER",
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path === `/capture/projects/${projectId}/work-reports/${deepLinkId}`) {
      return new Promise((_resolve, reject) => {
        rejectDeepLink = reject;
      });
    }
    if (path.includes("/work-reports?")) {
      return {
        scope: "MEMBER",
        data: [otherReport, olderReport],
        pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      } as never;
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const first = render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectWorkReportsWorkspace
          projectId={projectId}
          initialReportId={deepLinkId}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  // 1. While deep-link GET is pending: roster stays visible on mobile and unrelated report MUST NOT open!
  const rosterPane = await screen.findByTestId("work-reports-roster-pane");
  expect(rosterPane.className.split(/\s+/)).toContain("flex");
  expect(rosterPane.className.split(/\s+/)).not.toContain("hidden");
  expect(
    screen.queryByRole("heading", {
      name: "Unrelated Report Should Not Auto Open",
    }),
  ).not.toBeInTheDocument();

  // 2. When deep-link GET fails with 503: STILL does NOT open wrong fallback report and keeps roster visible on mobile
  rejectDeepLink?.(new ApiError(503, "SERVICE_UNAVAILABLE", "Temporary error"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /temporary error/i,
  );
  expect(rosterPane.className.split(/\s+/)).toContain("flex");
  expect(rosterPane.className.split(/\s+/)).not.toContain("hidden");
  expect(
    screen.queryByRole("heading", {
      name: "Unrelated Report Should Not Auto Open",
    }),
  ).not.toBeInTheDocument();
  first.unmount();

  // 3. After 403 deep-link failure, switching Period or Scope resets mobileDetailOpen so roster stays visible on mobile!
  api.mockImplementation(async (path) => {
    if (path.includes("/work-report-settings")) {
      return {
        projectId,
        scope: "MEMBER",
        actorRole: "LEADER",
        frequency: "WEEKLY",
        effectiveAt: report.periodStart,
        updatedBy: report.memberId,
        history: [],
        permissions: { canConfigure: true },
      } as never;
    }
    if (path === `/capture/projects/${projectId}/work-reports/${deepLinkId}`) {
      throw new ApiError(403, "FORBIDDEN", "Forbidden");
    }
    if (path.includes("/work-reports?")) {
      return {
        scope: "MEMBER",
        data: [otherReport, olderReport],
        pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      } as never;
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  const client2 = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client2}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectWorkReportsWorkspace
          projectId={projectId}
          initialReportId={deepLinkId}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  expect(
    await screen.findByTestId("work-report-unavailable-banner"),
  ).toBeVisible();
  const rosterAfter403 = screen.getByTestId("work-reports-roster-pane");
  expect(rosterAfter403.className.split(/\s+/)).toContain("flex");

  // Switch period dropdown -> mobile roster MUST remain visible (not snap into detail!)
  const periodSelect = screen.getByLabelText("Select reporting period");
  fireEvent.change(periodSelect, { target: { value: olderPeriodStart } });
  expect(rosterAfter403.className.split(/\s+/)).toContain("flex");
  expect(rosterAfter403.className.split(/\s+/)).not.toContain("hidden");

  // Switch scope tab -> mobile roster MUST remain visible
  fireEvent.click(
    screen.getByRole("button", { name: /Leader Report to Manager/i }),
  );
  await waitFor(() => {
    const pane = screen.getByTestId("work-reports-roster-pane");
    expect(pane.className.split(/\s+/)).toContain("flex");
    expect(pane.className.split(/\s+/)).not.toContain("hidden");
  });
});
