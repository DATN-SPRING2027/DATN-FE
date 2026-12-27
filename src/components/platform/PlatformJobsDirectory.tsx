"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import ConfirmActionModal from "@/components/common/ConfirmActionModal";
import Button from "@/components/ui/button/Button";
import PlatformPagination from "@/components/platform/PlatformPagination";
import EmptyState from "@/components/platform/ui/EmptyState";
import StatusBadge from "@/components/platform/ui/StatusBadge";
import { ApiError } from "@/lib/api-client";
import {
  DirectoryTable,
  DirectoryToolbar,
  ErrorState,
  Loading,
  QueryRefreshStatus,
  box,
  cell,
  input,
  isReadAccessLost,
} from "./PlatformOperationsUi";
import type { PlatformOperationsViewModel } from "./usePlatformOperationsViewModel";

type PendingJobAction =
  | Readonly<{
      action: "retry";
      queueId: string;
      jobId: string;
      expectedStatus: "FAILED";
    }>
  | Readonly<{
      action: "cancel";
      queueId: string;
      jobId: string;
      expectedStatus: "WAITING" | "DELAYED";
    }>;

export default function PlatformJobsDirectory({
  model,
}: {
  model: PlatformOperationsViewModel;
}) {
  const t = useTranslations("platformConsole");
  const [pendingAction, setPendingAction] = useState<PendingJobAction | null>(
    null,
  );
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const {
    canReadJobs,
    queues,
    jobs,
    status,
    setStatus,
    setPage,
    canManageJobs,
    jobCommand,
    setFormMessage,
    formMessage,
  } = model;

  function resolveSafeJobError(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.status === 401) return t("jobConfirm.errors.unauthorized");
      if (error.status === 403) return t("jobConfirm.errors.forbidden");
      if (error.status >= 500) return t("jobConfirm.errors.unavailable");
    }
    return t("jobConfirm.errors.fallback");
  }

  function handleOpenJobConfirm(next: PendingJobAction) {
    setConfirmError(null);
    setFormMessage("");
    setPendingAction(next);
  }

  function handleCancelJobConfirm() {
    if (jobCommand.isPending) return;
    setPendingAction(null);
    setConfirmError(null);
  }

  async function handleConfirmJobCommand() {
    if (!pendingAction || jobCommand.isPending) return;
    setConfirmError(null);
    setFormMessage("");
    try {
      await jobCommand.mutateAsync({
        queueId: pendingAction.queueId,
        jobId: pendingAction.jobId,
        action: pendingAction.action,
        expectedStatus: pendingAction.expectedStatus,
      });
      setPendingAction(null);
      setConfirmError(null);
    } catch (error) {
      const safeMessage = resolveSafeJobError(error);
      setConfirmError(safeMessage);
      setFormMessage(safeMessage);
    }
  }
  return !canReadJobs ? (
    <p role="status" className={`${box} p-6 text-xs text-amber-700`}>
      Your Platform session does not grant platform.jobs.job.read.
    </p>
  ) : (
    <div className="space-y-6">
      <section className={`${box} overflow-hidden`}>
        <DirectoryToolbar title="Jobs">
          <select
            className={input}
            aria-label="Job status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All states</option>
            {[
              "WAITING",
              "ACTIVE",
              "COMPLETED",
              "FAILED",
              "DELAYED",
              "PAUSED",
              "WAITING_CHILDREN",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </DirectoryToolbar>
        {jobs.data !== undefined &&
          !isReadAccessLost(jobs.error) &&
          (jobs.isFetching || jobs.isRefetchError) && (
            <div className="border-b border-gray-100 px-5 py-3 dark:border-gray-800">
              <QueryRefreshStatus
                hasData
                isFetching={jobs.isFetching}
                isRefetchError={jobs.isRefetchError}
                onRetry={() => void jobs.refetch()}
              />
            </div>
          )}
        {jobs.isPending && !jobs.data ? (
          <Loading />
        ) : jobs.isError && (!jobs.data || isReadAccessLost(jobs.error)) ? (
          <ErrorState retry={() => void jobs.refetch()} />
        ) : jobs.data?.data.length ? (
          <DirectoryTable
            headers={[
              "Job",
              "Queue",
              "Status",
              "Attempts",
              "Failure summary",
              "Action",
            ]}
          >
            {jobs.data.data.map((job) => (
              <tr key={`${job.queueId}-${job.id}`}>
                <td className={`${cell} font-mono`}>{job.id}</td>
                <td className={cell}>{job.queueId}</td>
                <td className={cell}>
                  <StatusBadge status={job.status} label={job.status} />
                </td>
                <td className={cell}>
                  {job.attemptsMade}/{job.attempts}
                </td>
                <td className={cell}>{job.failureSummary ?? "—"}</td>
                <td className={cell}>
                  {canManageJobs && job.status === "FAILED" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={jobCommand.isPending}
                      onClick={() =>
                        handleOpenJobConfirm({
                          action: "retry",
                          queueId: job.queueId,
                          jobId: job.id,
                          expectedStatus: "FAILED",
                        })
                      }
                    >
                      Retry
                    </Button>
                  ) : canManageJobs &&
                    ["WAITING", "DELAYED"].includes(job.status) ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={jobCommand.isPending}
                      onClick={() =>
                        handleOpenJobConfirm({
                          action: "cancel",
                          queueId: job.queueId,
                          jobId: job.id,
                          expectedStatus: job.status as "WAITING" | "DELAYED",
                        })
                      }
                    >
                      Cancel
                    </Button>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </DirectoryTable>
        ) : (
          <EmptyState
            title="No jobs found"
            body="The Platform API returned no jobs for these filters."
          />
        )}
        {jobs.data?.pagination && !isReadAccessLost(jobs.error) && (
          <PlatformPagination
            ariaLabel="Jobs"
            page={jobs.data.pagination.page}
            totalPages={jobs.data.pagination.totalPages}
            totalItems={jobs.data.pagination.totalItems}
            alwaysShow
            pageSize={jobs.data.pagination.pageSize}
            returnedItems={jobs.data.data.length}
            disabled={jobs.isFetching}
            onPageChange={setPage}
          />
        )}
      </section>
      <details className="border-t border-gray-200 pt-3 dark:border-gray-800">
        <summary className="cursor-pointer text-xs font-medium">
          {t("operations.queues")}
        </summary>
        <section className={`${box} overflow-hidden`}>
          <DirectoryToolbar title="Queues" />
          {queues.data !== undefined &&
            !isReadAccessLost(queues.error) &&
            (queues.isFetching || queues.isRefetchError) && (
              <div className="border-b border-gray-100 px-5 py-3 dark:border-gray-800">
                <QueryRefreshStatus
                  hasData
                  isFetching={queues.isFetching}
                  isRefetchError={queues.isRefetchError}
                  onRetry={() => void queues.refetch()}
                />
              </div>
            )}
          {queues.isPending && !queues.data ? (
            <Loading columns={4} />
          ) : queues.isError &&
            (!queues.data || isReadAccessLost(queues.error)) ? (
            <ErrorState retry={() => void queues.refetch()} />
          ) : queues.data?.length ? (
            <DirectoryTable
              headers={["Queue", "Status", "Paused", "Workers", "Depth"]}
            >
              {queues.data.map((queue) => (
                <tr key={queue.id}>
                  <td className={cell}>{queue.id}</td>
                  <td className={cell}>
                    <StatusBadge status={queue.status} label={queue.status} />
                  </td>
                  <td className={cell}>
                    {queue.paused === null
                      ? "Unknown"
                      : queue.paused
                        ? "Yes"
                        : "No"}
                  </td>
                  <td className={cell}>{queue.workers ?? "—"}</td>
                  <td className={cell}>{queue.depth ?? "—"}</td>
                </tr>
              ))}
            </DirectoryTable>
          ) : (
            <EmptyState
              title="No queue data"
              body="The configured queue runtime returned no queue projections."
            />
          )}
        </section>
      </details>
      {formMessage && (
        <p role="status" className="text-xs">
          {formMessage}
        </p>
      )}
      <ConfirmActionModal
        isOpen={Boolean(pendingAction) && canManageJobs}
        tone={pendingAction?.action === "cancel" ? "danger" : "warning"}
        title={
          pendingAction?.action === "cancel"
            ? t("jobConfirm.cancelTitle")
            : t("jobConfirm.retryTitle")
        }
        targetLabel={
          pendingAction
            ? `${pendingAction.queueId} · ${pendingAction.jobId}`
            : undefined
        }
        description={
          pendingAction
            ? pendingAction.action === "cancel"
              ? t("jobConfirm.cancelDescription", {
                  jobId: pendingAction.jobId,
                  queueId: pendingAction.queueId,
                })
              : t("jobConfirm.retryDescription", {
                  jobId: pendingAction.jobId,
                  queueId: pendingAction.queueId,
                })
            : ""
        }
        consequence={
          pendingAction?.action === "cancel"
            ? t("jobConfirm.cancelConsequence")
            : t("jobConfirm.retryConsequence")
        }
        confirmLabel={
          pendingAction?.action === "cancel"
            ? t("jobConfirm.cancelConfirm")
            : t("jobConfirm.retryConfirm")
        }
        pendingLabel={
          pendingAction?.action === "cancel"
            ? t("jobConfirm.cancelling")
            : t("jobConfirm.retrying")
        }
        cancelLabel={t("cancel")}
        pending={jobCommand.isPending}
        error={confirmError}
        testId="platform-job-confirm-modal"
        onConfirm={() => void handleConfirmJobCommand()}
        onCancel={handleCancelJobConfirm}
      />
    </div>
  );
}
