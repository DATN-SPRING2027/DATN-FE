import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { ApiError, apiClient } from "@/lib/api-client";
import type { PlatformPermission } from "@/lib/queries/platform/usePlatformConsole";
import messages from "@/messages/en.json";
import { usePlatformOperationsViewModel } from "./usePlatformOperationsViewModel";
import PlatformJobsDirectory from "./PlatformJobsDirectory";

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiClient: vi.fn(),
}));

const mockApi = vi.mocked(apiClient);

const failedJob = {
  id: "job-failed-101",
  queueId: "ingestion",
  status: "FAILED",
  attemptsMade: 3,
  attempts: 3,
  createdAt: "2026-10-28T00:00:00.000Z",
  processedAt: "2026-10-28T00:01:00.000Z",
  finishedAt: "2026-10-28T00:02:00.000Z",
  failureSummary: "Parser timeout",
};

const waitingJob = {
  id: "job-waiting-202",
  queueId: "notifications",
  status: "WAITING",
  attemptsMade: 0,
  attempts: 3,
  createdAt: "2026-10-28T00:00:00.000Z",
  processedAt: null,
  finishedAt: null,
};

const jobsPage = {
  data: [failedJob, waitingJob],
  pagination: { page: 1, pageSize: 10, totalItems: 2, totalPages: 1 },
};

beforeEach(() => {
  mockApi.mockReset().mockImplementation(async (path) => {
    if (path.startsWith("/iam/platform/queues")) return { data: [] };
    return jobsPage;
  });
  vi.spyOn(document, "cookie", "get").mockReturnValue(
    "__Host-csrf=csrf-test-token",
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

function Content({ manage }: { manage: boolean }) {
  const permissions: PlatformPermission[] = ["platform.jobs.job.read"];
  if (manage) permissions.push("platform.jobs.job.manage");
  const model = usePlatformOperationsViewModel({
    section: "jobs",
    permissions,
    operatorId: "651a2b3c4d5e6f7a8b9c0d1e",
  });
  return <PlatformJobsDirectory model={model} />;
}

function setup(manage = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <Content manage={manage} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

it("confirms failed job retry through ConfirmActionModal with cancel, pending state, and exact mutation payload", async () => {
  let settleRetry: ((value: unknown) => void) | undefined;
  mockApi.mockImplementation(async (path, options) => {
    if (
      path === `/iam/platform/jobs/${failedJob.queueId}/${failedJob.id}/retry` &&
      options?.method === "POST"
    ) {
      return await new Promise((resolve) => {
        settleRetry = resolve;
      });
    }
    if (path.startsWith("/iam/platform/queues")) return { data: [] };
    return jobsPage;
  });

  setup();
  const retryButton = await screen.findByRole("button", { name: "Retry" });
  fireEvent.click(retryButton);

  const dialog = screen.getByRole("dialog", { name: "Retry failed job?" });
  expect(
    within(dialog).getByText(`${failedJob.queueId} · ${failedJob.id}`),
  ).toBeVisible();
  expect(mockApi.mock.calls.some(([path]) => path.endsWith("/retry"))).toBe(
    false,
  );

  // Cancel closes without triggering mutation
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByRole("dialog", { name: "Retry failed job?" }),
  ).not.toBeInTheDocument();
  expect(mockApi.mock.calls.some(([path]) => path.endsWith("/retry"))).toBe(
    false,
  );

  // Reopen and confirm retry
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  const reopened = screen.getByRole("dialog", { name: "Retry failed job?" });
  fireEvent.click(within(reopened).getByRole("button", { name: "Retry job" }));

  await waitFor(() =>
    expect(mockApi).toHaveBeenCalledWith(
      `/iam/platform/jobs/${failedJob.queueId}/${failedJob.id}/retry`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ expectedStatus: "FAILED" }),
      }),
    ),
  );

  await waitFor(() =>
    expect(
      within(reopened).getByRole("button", { name: "Retrying…" }),
    ).toBeDisabled(),
  );
  expect(
    within(reopened).getByRole("button", { name: "Cancel" }),
  ).toBeDisabled();

  settleRetry?.({
    queueId: failedJob.queueId,
    jobId: failedJob.id,
    command: "RETRY",
    outcome: "RETRY_QUEUED",
    completedAt: "2026-10-28T00:05:00.000Z",
  });

  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Retry failed job?" }),
    ).not.toBeInTheDocument(),
  );
});

it("confirms queued job cancellation and keeps the modal open with a safe error when the command fails", async () => {
  mockApi.mockImplementation(async (path, options) => {
    if (
      path ===
        `/iam/platform/jobs/${waitingJob.queueId}/${waitingJob.id}/cancel` &&
      options?.method === "POST"
    ) {
      throw new ApiError(409, "CONFLICT", "raw worker lock diagnostic");
    }
    if (path.startsWith("/iam/platform/queues")) return { data: [] };
    return jobsPage;
  });

  setup();
  const cancelButton = await screen.findByRole("button", { name: "Cancel" });
  fireEvent.click(cancelButton);

  const dialog = screen.getByRole("dialog", { name: "Cancel queued job?" });
  expect(
    within(dialog).getByText(`${waitingJob.queueId} · ${waitingJob.id}`),
  ).toBeVisible();
  expect(mockApi.mock.calls.some(([path]) => path.endsWith("/cancel"))).toBe(
    false,
  );

  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel job" }));

  await waitFor(() =>
    expect(mockApi).toHaveBeenCalledWith(
      `/iam/platform/jobs/${waitingJob.queueId}/${waitingJob.id}/cancel`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ expectedStatus: "WAITING" }),
      }),
    ),
  );

  await waitFor(() =>
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Job state changed or the operation was blocked. Refreshed Platform data is required.",
    ),
  );
  expect(
    within(dialog).queryByText("raw worker lock diagnostic"),
  ).not.toBeInTheDocument();
  expect(dialog).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByRole("dialog", { name: "Cancel queued job?" }),
  ).not.toBeInTheDocument();
});
