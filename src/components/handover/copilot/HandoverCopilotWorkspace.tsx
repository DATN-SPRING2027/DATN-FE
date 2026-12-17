"use client";

import { useTranslations } from "next-intl";
import { isAccessOrResourceUnavailableError } from "@/lib/api-client";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  InfoIcon,
  LockIcon,
  RefreshIcon,
} from "@/icons";
import type { HandoverSummaryDto } from "@/lib/queries/handovers/handover.types";
import { useHandoverCopilotWorkspaceQuery } from "@/lib/queries/handovers/useHandoverCopilot";
import { extractHandoverErrorMessage } from "../handover-ui.utils";
import HandoverKnowledgeGapsPanel from "@/components/knowledge-gap/HandoverKnowledgeGapsPanel";
import HandoverCopilotAskAi from "./HandoverCopilotAskAi";
import HandoverCopilotClarifications from "./HandoverCopilotClarifications";
import HandoverCopilotGapsSection from "./HandoverCopilotGapsSection";
import HandoverCopilotOverviewCard from "./HandoverCopilotOverviewCard";
import HandoverCopilotReadingPlan from "./HandoverCopilotReadingPlan";

export default function HandoverCopilotWorkspace({
  userId,
  organizationId,
  projectId,
  handover,
  localeCode,
  onJumpToAccept,
  onJumpToTasks,
}: {
  userId: string;
  organizationId: string;
  projectId: string;
  handover: HandoverSummaryDto;
  localeCode: string;
  onJumpToAccept?: () => void;
  onJumpToTasks?: () => void;
  onJumpToChecklist?: () => void;
  onJumpToFollowUps?: () => void;
}) {
  const t = useTranslations("handoverCopilot");

  const workspaceQuery = useHandoverCopilotWorkspaceQuery({
    userId: userId || "anonymous",
    organizationId: organizationId || "unknown-org",
    projectId,
    handoverId: handover.id,
    revisionId: handover.publishedRevisionId,
    assignmentVersion: handover.assignmentVersion,
    enabled: Boolean(projectId && handover.id),
  });

  if (workspaceQuery.isLoading) {
    return (
      <section
        aria-busy="true"
        aria-live="polite"
        className="min-w-0 space-y-4 rounded-xl border border-gray-200/90 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
      >
        <div className="space-y-2">
          <div className="h-5 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800/70" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-16 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800/60"
            />
          ))}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("loadingBody")}
        </p>
      </section>
    );
  }

  if (workspaceQuery.isError) {
    const isDenied = isAccessOrResourceUnavailableError(workspaceQuery.error);
    return (
      <section
        role="alert"
        className="min-w-0 rounded-xl border border-gray-200/90 bg-white p-6 text-center shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
      >
        <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-400">
          {isDenied ? (
            <LockIcon className="size-5" aria-hidden="true" />
          ) : (
            <AlertIcon className="size-5" aria-hidden="true" />
          )}
        </div>
        <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-white">
          {isDenied ? t("deniedTitle") : t("loadErrorTitle")}
        </h2>
        <p className="mx-auto mt-1 max-w-lg text-xs text-gray-600 dark:text-gray-400">
          {isDenied
            ? t("deniedBody")
            : extractHandoverErrorMessage(
                workspaceQuery.error,
                t("loadErrorFallback"),
              )}
        </p>
        {!isDenied && (
          <div className="mt-4">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void workspaceQuery.refetch()}
            >
              {t("retry")}
            </Button>
          </div>
        )}
      </section>
    );
  }

  const workspace = workspaceQuery.data;
  if (!workspace) {
    return null;
  }

  const isUnpublished = !workspace.context.publishedRevisionId;
  const isCancelled =
    workspace.overview.operational.handoverStatus === "CANCELLED";
  const isCompleted =
    workspace.overview.operational.handoverStatus === "COMPLETED";
  const isRefreshing = workspaceQuery.isFetching && !workspaceQuery.isLoading;

  return (
    <div className="min-w-0 space-y-4">
      {/* Minimal Single-Line Header (direct on canvas, no hero card wrapper) */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold tracking-tight text-gray-900 sm:text-xl dark:text-white">
            {t("title")}
          </h1>
          <Badge color="primary" size="sm">
            {t(`roleBadge.${workspace.context.copilotRole}`)}
          </Badge>
          {workspace.overview.publishedRevision && (
            <span className="text-xs font-medium tabular-nums text-gray-500 dark:text-gray-400">
              {t("overview.revisionLabel", {
                number: String(
                  workspace.overview.publishedRevision.revisionNumber,
                ),
              })}
            </span>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label={t("refresh")}
            title={t("refresh")}
            disabled={workspaceQuery.isFetching}
            aria-busy={workspaceQuery.isFetching ? "true" : undefined}
            onClick={() => void workspaceQuery.refetch()}
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
          >
            <RefreshIcon
              aria-hidden="true"
              className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
          </button>

          {workspace.capabilities.canAcceptHandover && onJumpToAccept && (
            <Button
              size="sm"
              variant="primary"
              onClick={onJumpToAccept}
              className="h-8 px-3.5 py-0 text-xs font-semibold"
            >
              <span>{t("overview.jumpAccept")}</span>
              <ArrowRightIcon
                className="size-3.5 rtl:rotate-180"
                aria-hidden="true"
              />
            </Button>
          )}
        </div>
      </header>

      {/* Post-Completion Read-Only Notice */}
      {isCompleted && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success-200/80 bg-success-50/50 px-3.5 py-2.5 text-xs text-success-900 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-200"
        >
          <CheckCircleIcon className="size-4 shrink-0" aria-hidden="true" />
          <span>{t("completedBanner")}</span>
        </div>
      )}

      {/* Cancelled Notice */}
      {isCancelled && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-warning-200 bg-warning-50/60 px-3.5 py-2.5 text-xs text-warning-900 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-200"
        >
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">{t("cancelledTitle")}</p>
            <p>{t("cancelledBody")}</p>
          </div>
        </div>
      )}

      {/* Handover Overview */}
      <HandoverCopilotOverviewCard
        projectId={projectId}
        workspace={workspace}
        localeCode={localeCode}
      />

      {/* Unpublished Gate */}
      {isUnpublished && !isCancelled ? (
        <section className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-10 text-center dark:border-gray-700 dark:bg-gray-900">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            {t("unpublishedTitle")}
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-xs text-gray-600 dark:text-gray-400">
            {t("unpublishedBody")}
          </p>
        </section>
      ) : (
        <>
          {/* Recommended Reading Plan + Optional Coordinator Review */}
          {!isCancelled && (
            <HandoverCopilotReadingPlan
              userId={userId || "anonymous"}
              organizationId={organizationId || "unknown-org"}
              projectId={projectId}
              workspace={workspace}
              localeCode={localeCode}
            />
          )}

          {/* G09 Knowledge Gaps (Single source of truth) */}
          {workspace.knowledgeGaps.featureEnabled &&
          workspace.knowledgeGaps.evaluationStatus !== "UNAVAILABLE" ? (
            <HandoverKnowledgeGapsPanel
              projectId={projectId}
              handoverId={handover.id}
              compact
            />
          ) : (
            <HandoverCopilotGapsSection
              projectId={projectId}
              gaps={workspace.knowledgeGaps}
            />
          )}

          {/* Clarifications & Existing Follow-Ups */}
          <HandoverCopilotClarifications
            userId={userId || "anonymous"}
            organizationId={organizationId || "unknown-org"}
            projectId={projectId}
            workspace={workspace}
            localeCode={localeCode}
          />

          {/* Private Grounded Ask-AI Session */}
          {!isCancelled && (
            <HandoverCopilotAskAi
              userId={userId || "anonymous"}
              organizationId={organizationId || "unknown-org"}
              projectId={projectId}
              workspace={workspace}
              localeCode={localeCode}
              onJumpToWorkflow={onJumpToAccept ?? onJumpToTasks}
            />
          )}
        </>
      )}
    </div>
  );
}
