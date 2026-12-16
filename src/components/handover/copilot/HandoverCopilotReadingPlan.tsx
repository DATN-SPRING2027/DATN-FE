"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  AlertIcon,
  ArrowRightIcon,
  BookOpenIcon,
  DocsIcon,
  InfoIcon,
} from "@/icons";
import type {
  CopilotReadingState,
  HandoverCopilotReadingPlanItemDto,
  HandoverCopilotWorkspaceDto,
} from "@/lib/queries/handovers/handover-copilot.types";
import {
  useGenerateHandoverCopilotPlanMutation,
  useUpdateCopilotReadingProgressMutation,
} from "@/lib/queries/handovers/useHandoverCopilot";
import {
  buildHandoverReturnUrl,
  buildSourceWorkspaceHref,
  extractHandoverErrorMessage,
  formatHandoverSourceKind,
} from "../handover-ui.utils";
import HandoverCopilotCoordinatorReview from "./HandoverCopilotCoordinatorReview";

export default function HandoverCopilotReadingPlan({
  userId,
  organizationId,
  projectId,
  workspace,
  localeCode,
}: {
  userId: string;
  organizationId: string;
  projectId: string;
  workspace: HandoverCopilotWorkspaceDto;
  localeCode: string;
}) {
  const t = useTranslations("handoverCopilot");
  const { context, capabilities, readingPlan } = workspace;
  const activePlan = readingPlan.activePlan;

  const [actionError, setActionError] = useState<string | null>(null);
  const [busyStepId, setBusyStepId] = useState<string | null>(null);

  const generateMutation = useGenerateHandoverCopilotPlanMutation({
    userId,
    organizationId,
    projectId,
    handoverId: context.handoverId,
  });

  const progressMutation = useUpdateCopilotReadingProgressMutation({
    userId,
    organizationId,
    projectId,
    handoverId: context.handoverId,
  });

  const returnUrl = buildHandoverReturnUrl(projectId, context.handoverId, {
    section: "copilot",
  });

  const handleGenerate = async () => {
    if (!context.publishedRevisionId) return;
    setActionError(null);
    try {
      await generateMutation.mutateAsync({
        input: {
          expectedRevisionId: context.publishedRevisionId,
          expectedAssignmentVersion: context.assignmentVersion,
          includeProjectSearchEnrichment: true,
        },
      });
    } catch (err) {
      setActionError(
        extractHandoverErrorMessage(err, t("readingPlan.errorFallback")),
      );
    }
  };

  const handleProgressChange = async (
    item: HandoverCopilotReadingPlanItemDto,
    nextState: CopilotReadingState,
  ) => {
    if (!activePlan || !capabilities.canTrackReadingProgress) return;
    setActionError(null);
    setBusyStepId(item.stepId);
    try {
      await progressMutation.mutateAsync({
        planId: activePlan.planId,
        input: {
          expectedRevisionId: activePlan.revisionId,
          expectedAssignmentVersion: activePlan.assignmentVersion,
          stepId: item.stepId,
          state: nextState,
        },
      });
    } catch (err) {
      setActionError(
        extractHandoverErrorMessage(err, t("readingPlan.errorFallback")),
      );
    } finally {
      setBusyStepId(null);
    }
  };

  const readCount = activePlan
    ? activePlan.items.filter((it) => it.readingState === "READ").length
    : 0;

  return (
    <section
      aria-label={t("readingPlan.heading")}
      className="min-w-0 space-y-4 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      {/* Header + Generate / Regenerate CTA */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <BookOpenIcon
              className="size-4.5 shrink-0 text-brand-600 dark:text-brand-400"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
              {t("readingPlan.heading")}
            </h2>
            {activePlan && (
              <Badge color="light" size="sm">
                <span className="tabular-nums">
                  {t("readingPlan.boundMeta", {
                    revision: String(activePlan.revisionNumber),
                    assignment: String(activePlan.assignmentVersion),
                    planVersion: String(activePlan.planVersion),
                  })}
                </span>
              </Badge>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t("readingPlan.subtitle")}
          </p>
        </div>

        {capabilities.canGeneratePlan && (
          <Button
            size="sm"
            variant={
              !activePlan || readingPlan.staleness.isStale
                ? "primary"
                : "outline"
            }
            disabled={generateMutation.isPending}
            aria-busy={generateMutation.isPending ? "true" : undefined}
            onClick={() => void handleGenerate()}
          >
            {generateMutation.isPending
              ? t("readingPlan.generating")
              : activePlan || readingPlan.staleness.isStale
                ? t("readingPlan.regenerateCta")
                : t("readingPlan.generateCta")}
          </Button>
        )}
      </div>

      {/* Staleness Warning Banner */}
      {readingPlan.staleness.isStale && (
        <div
          role="status"
          className="rounded-xl border border-warning-200/90 bg-warning-50/70 p-3.5 text-xs dark:border-warning-500/30 dark:bg-warning-500/10"
        >
          <div className="flex items-start gap-2.5">
            <AlertIcon
              className="mt-0.5 size-4 shrink-0 text-warning-600 dark:text-warning-400"
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-1">
              <p className="font-semibold text-warning-900 dark:text-warning-200">
                {t("staleBannerTitle")}
              </p>
              <p className="text-warning-800 dark:text-warning-300">
                {capabilities.canGeneratePlan
                  ? t("staleBannerBody")
                  : t.has("staleBannerBodyReadOnly")
                    ? t("staleBannerBodyReadOnly")
                    : t("staleBannerBody")}
              </p>
              {readingPlan.staleness.reasons.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 ps-4 text-warning-800 dark:text-warning-300">
                  {readingPlan.staleness.reasons.map((reason) => (
                    <li key={reason}>{t(`staleReason.${reason}`)}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Personal Reading Progress Disclaimer (STRICT separation from Acceptance) */}
      {capabilities.canTrackReadingProgress && activePlan && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200/80 bg-gray-50/70 px-3.5 py-2.5 text-xs dark:border-gray-800 dark:bg-gray-800/40">
          <div className="flex min-w-0 items-center gap-2 text-gray-700 dark:text-gray-300">
            <InfoIcon className="size-4 shrink-0 text-gray-500" aria-hidden="true" />
            <span>{t("readingPlan.progressNotice")}</span>
          </div>
          <Badge color="light" size="sm">
            <span className="tabular-nums">
              {t("readingPlan.progressSummary", {
                read: String(readCount),
                total: String(activePlan.items.length),
              })}
            </span>
          </Badge>
        </div>
      )}

      {actionError && (
        <p role="alert" className="text-xs text-error-600 dark:text-error-400">
          {actionError}
        </p>
      )}

      {/* Empty Plan State */}
      {!activePlan ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/40 px-5 py-8 text-center dark:border-gray-700 dark:bg-gray-800/20">
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
            {t("readingPlan.emptyTitle")}
          </p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {capabilities.canGeneratePlan
              ? t("readingPlan.emptyBody")
              : t("readingPlan.emptyNoPermission")}
          </p>
        </div>
      ) : activePlan.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/40 px-5 py-6 text-center text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-800/20 dark:text-gray-400">
          {t("readingPlan.emptyNoSources")}
        </div>
      ) : (
        <>
          {activePlan.degraded && (
            <p className="rounded-lg border border-info-200/80 bg-blue-light-50/60 px-3 py-2 text-xs text-blue-light-800 dark:border-blue-light-500/30 dark:bg-blue-light-500/10 dark:text-blue-light-200">
              {t("readingPlan.degradedNotice")}
            </p>
          )}

          {/* Ordered Reading Steps */}
          <ol className="space-y-3">
            {activePlan.items.map((item) => {
              const sourceHref = buildSourceWorkspaceHref(
                projectId,
                item.navigationRef.sourceKind,
                item.navigationRef.sourceId,
                {
                  version: item.navigationRef.version,
                  returnUrl,
                },
              );
              const priorityColor =
                item.priority === "CRITICAL"
                  ? "error"
                  : item.priority === "HIGH"
                    ? "warning"
                    : item.priority === "MEDIUM"
                      ? "info"
                      : "light";
              const availColor =
                item.availability.status === "AVAILABLE_CURRENT"
                  ? "success"
                  : item.availability.status === "INDEX_FAILED"
                    ? "error"
                    : "warning";
              const isItemBusy = busyStepId === item.stepId;

              return (
                <li
                  key={item.stepId}
                  className="min-w-0 rounded-xl border border-gray-200/90 bg-white p-3.5 transition-colors hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-gray-100 font-mono text-xs font-semibold tabular-nums text-gray-800 dark:bg-gray-800 dark:text-gray-200">
                          {item.order}
                        </span>
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                          {t(`readingPlan.categories.${item.category}`)}
                        </span>
                        <Badge color={priorityColor} size="sm">
                          {t(`readingPlan.priorities.${item.priority}`)}
                        </Badge>
                        <Badge color={availColor} size="sm">
                          {t(
                            `readingPlan.availability.${item.availability.status}`,
                          )}
                        </Badge>
                        <Badge color="light" size="sm">
                          {item.isPinnedInRevision
                            ? t("readingPlan.pinnedBadge")
                            : t("readingPlan.projectRelatedBadge")}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <DocsIcon
                          className="size-4 shrink-0 text-gray-400"
                          aria-hidden="true"
                        />
                        <p className="min-w-0 text-sm font-semibold text-gray-900 [overflow-wrap:anywhere] dark:text-white">
                          {item.source.title}
                        </p>
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                          {formatHandoverSourceKind(
                            item.source.kind,
                            localeCode,
                          )}{" "}
                          · v{item.source.version}
                        </span>
                        {!item.source.isCurrent &&
                          item.source.currentVersion !== null && (
                            <Badge color="warning" size="sm">
                              <span className="tabular-nums">
                                {t("readingPlan.outdatedBadge", {
                                  current: String(item.source.currentVersion),
                                })}
                              </span>
                            </Badge>
                          )}
                      </div>

                      <p className="text-xs text-gray-600 dark:text-gray-400">
                        {t(`readingPlan.reasons.${item.reasonCode}`)}
                        {item.relatedItemTitle
                          ? ` · ${item.relatedItemTitle}`
                          : ""}
                      </p>

                      {item.relatedTasks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {item.relatedTasks.map((task) => (
                            <span
                              key={task.taskId}
                              className="inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 font-mono text-[11px] tabular-nums text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                            >
                              {task.key}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Authorized Navigation + Personal Reading State */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {sourceHref && (
                        <Link
                          href={sourceHref}
                          onClick={() => {
                            if (
                              capabilities.canTrackReadingProgress &&
                              item.readingState === "UNREAD"
                            ) {
                              void handleProgressChange(item, "OPENED");
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
                        >
                          <span className="tabular-nums">
                            {t("readingPlan.openSource", {
                              version: item.source.version,
                            })}
                          </span>
                          <ArrowRightIcon
                            className="size-3.5 rtl:rotate-180"
                            aria-hidden="true"
                          />
                        </Link>
                      )}

                      {capabilities.canTrackReadingProgress &&
                        item.readingState !== null &&
                        !activePlan.isStale && (
                          <select
                            aria-label={`${item.source.title} reading progress`}
                            value={item.readingState}
                            disabled={isItemBusy}
                            aria-busy={isItemBusy ? "true" : undefined}
                            onChange={(e) =>
                              void handleProgressChange(
                                item,
                                e.target.value as CopilotReadingState,
                              )
                            }
                            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                          >
                            <option value="UNREAD">
                              {t("readingPlan.readingStates.UNREAD")}
                            </option>
                            <option value="OPENED">
                              {t("readingPlan.readingStates.OPENED")}
                            </option>
                            <option value="READ">
                              {t("readingPlan.readingStates.READ")}
                            </option>
                          </select>
                        )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          {/* Optional Coordinator Review Section (OD-G10-02) */}
          {(capabilities.canReviewPlan ||
            activePlan.review.status !== "NOT_REVIEWED") && (
            <HandoverCopilotCoordinatorReview
              userId={userId}
              organizationId={organizationId}
              projectId={projectId}
              handoverId={context.handoverId}
              plan={activePlan}
              canReviewPlan={capabilities.canReviewPlan}
              localeCode={localeCode}
            />
          )}
        </>
      )}
    </section>
  );
}
