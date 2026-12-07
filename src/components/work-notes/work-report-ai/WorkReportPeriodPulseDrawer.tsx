"use client";

import { useEffect } from "react";
import {
  Activity,
  AlertTriangle,
  FilePlus2,
  Layers,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import { cn } from "@/utils";
import { MarkdownDocumentView } from "../MarkdownArtifactStrip";
import {
  useRefreshWorkReportPeriodPulseMutation,
  useWorkReportPeriodPulseQuery,
  type WorkReportAiLanguage,
} from "@/lib/queries/work-notes/work-report-ai.api";

export interface WorkReportPeriodPulseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  periodStart?: string;
  actorRole?: "MANAGER" | "LEADER" | "MEMBER";
  onSeedLeaderDraft?: (seed: { title: string; content: string }) => void;
}

export default function WorkReportPeriodPulseDrawer({
  isOpen,
  onClose,
  projectId,
  periodStart,
  actorRole,
  onSeedLeaderDraft,
}: Readonly<WorkReportPeriodPulseDrawerProps>) {
  const t = useTranslations("workNotes.reports.ai");
  const locale = useLocale();
  const language: WorkReportAiLanguage = locale.startsWith("en") ? "en" : "vi";

  const pulseQuery = useWorkReportPeriodPulseQuery(
    projectId,
    periodStart,
    language,
    isOpen,
  );
  const refreshMutation = useRefreshWorkReportPeriodPulseMutation(
    projectId,
    periodStart,
    language,
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const pulse = refreshMutation.data ?? pulseQuery.data ?? null;
  const isBusy = pulseQuery.isPending || refreshMutation.isPending;

  return (
    <div
      className="fixed inset-0 z-9999 flex justify-end bg-gray-950/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={t("periodPulseTitle")}
      data-testid="work-report-period-pulse-drawer"
    >
      <button
        type="button"
        aria-label={t("dismiss")}
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside className="flex h-full w-full max-w-lg flex-col border-s border-gray-200 bg-white shadow-theme-xl dark:border-gray-800 dark:bg-gray-900">
        {/* Drawer Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 px-5 py-3.5 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200/80 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                {t("periodPulseTitle")}
              </h2>
              {pulse && (
                <p className="font-mono text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                  {pulse.periodStart.slice(0, 10)} →{" "}
                  {pulse.periodEnd.slice(0, 10)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void refreshMutation.mutateAsync()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", isBusy && "animate-spin")}
                aria-hidden="true"
              />
              <span>{t("refreshPulse")}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("dismiss")}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {pulseQuery.isPending && !pulse ? (
            <div className="space-y-3" role="status">
              <div className="h-16 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
              <div className="h-28 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
              <div className="h-28 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
            </div>
          ) : pulseQuery.isError && !pulse ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {pulseQuery.error instanceof Error
                ? pulseQuery.error.message
                : t("periodPulseError")}
            </div>
          ) : pulse ? (
            <>
              {/* Coverage cards */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3 dark:border-gray-800 dark:bg-gray-950/40">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {t("coverageSubmitted")}
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold tabular-nums text-gray-900 dark:text-white">
                    {pulse.coverage.submittedCount}/{pulse.coverage.totalReports}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3 dark:border-gray-800 dark:bg-gray-950/40">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {t("coverageBlockerClusters")}
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold tabular-nums text-gray-900 dark:text-white">
                    {pulse.blockerClusters.length}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3 dark:border-gray-800 dark:bg-gray-950/40">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {t("coverageDriftAlerts")}
                  </p>
                  <p
                    className={cn(
                      "mt-1 font-mono text-base font-semibold tabular-nums",
                      pulse.driftHighlights.length > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400",
                    )}
                  >
                    {pulse.driftHighlights.length}
                  </p>
                </div>
              </div>

              {/* Semantic Blocker Clusters */}
              <section className="space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <Layers
                    className="h-3.5 w-3.5 text-gray-400"
                    aria-hidden="true"
                  />
                  <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    {t("blockerClustersTitle")}
                  </h3>
                </div>

                {pulse.blockerClusters.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-gray-200 px-3.5 py-4 text-center text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    {t("noBlockerClusters")}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {pulse.blockerClusters.map((cluster) => (
                      <div
                        key={cluster.id}
                        className="rounded-xl border border-gray-200 bg-white p-3.5 dark:border-gray-800 dark:bg-gray-950/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={cn(
                              "rounded border px-1.5 py-0.2 font-mono text-[10px] font-semibold",
                              cluster.severity === "HIGH"
                                ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                                : cluster.severity === "MEDIUM"
                                  ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                                  : "border-gray-200 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300",
                            )}
                          >
                            {cluster.severity}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-600 dark:text-gray-300">
                            <Users
                              className="h-3 w-3 text-gray-400"
                              aria-hidden="true"
                            />
                            <span>
                              {t("affectedMembersCount", {
                                count: cluster.memberCount,
                              })}
                            </span>
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs font-medium text-gray-900 dark:text-white">
                          {cluster.clusterTitle}
                        </p>
                        {cluster.relatedTasks.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {cluster.relatedTasks.map((task) => (
                              <span
                                key={task.taskId}
                                className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[10px] text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                              >
                                [{task.taskKey}] {task.status}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
                          {cluster.affectedMembers
                            .map((m) => m.memberName)
                            .join(", ")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Team Drift Highlights */}
              {pulse.driftHighlights.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle
                      className="h-3.5 w-3.5 text-rose-500"
                      aria-hidden="true"
                    />
                    <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                      {t("driftHighlightsTitle")}
                    </h3>
                  </div>
                  <div className="space-y-1.5">
                    {pulse.driftHighlights.map((item) => (
                      <div
                        key={item.reportId}
                        className="rounded-xl border border-rose-200/80 bg-rose-50/40 px-3.5 py-2.5 text-xs dark:border-rose-500/25 dark:bg-rose-500/10"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-gray-900 dark:text-white">
                            {item.memberName}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-rose-700 dark:text-rose-300">
                            {item.statusConflictCount} {t("shortConflict")} ·{" "}
                            {item.hiddenBlockerCount} {t("shortHiddenBlocker")}
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] text-gray-600 dark:text-gray-300">
                          {item.topIssue}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Executive summary preview */}
              <section className="space-y-2">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  {t("periodSummaryHeading")}
                </h3>
                <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4 dark:border-gray-800 dark:bg-gray-950/40">
                  <MarkdownDocumentView
                    markdown={pulse.summaryMarkdown}
                    compact
                    className="text-xs leading-relaxed"
                  />
                </div>
              </section>
            </>
          ) : null}
        </div>

        {/* Footer with Leader Draft Seed CTA (Team Leader only) */}
        {actorRole === "LEADER" && pulse && onSeedLeaderDraft && (
          <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-gray-200 bg-gray-50/80 px-5 py-3 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              {t("leaderSeedHint")}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onSeedLeaderDraft({
                  title: pulse.leaderDraftSeed.title,
                  content: pulse.leaderDraftSeed.contentMarkdown,
                });
                onClose();
              }}
            >
              <FilePlus2 className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t("seedLeaderDraftCta")}
            </Button>
          </footer>
        )}
      </aside>
    </div>
  );
}
