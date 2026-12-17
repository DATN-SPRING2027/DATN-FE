"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Columns2,
  FileText,
  Layers,
  Loader2,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import Button from "@/components/ui/button/Button";
import { ApiError } from "@/lib/api-client";
import {
  captureAssistantApi,
  computeWorkReportHashSync,
  createOperationUuid,
  type CaptureAssistantLanguage,
  type WorkReportAssistantAction,
  type WorkReportProposeResponse,
  type WorkReportSectionId,
} from "@/lib/queries/work-notes/capture-assistant.api";

function formatHours(minutes: number): string {
  if (minutes <= 0) return "0h";
  const hrs = minutes / 60;
  return Number.isInteger(hrs) ? `${hrs}h` : `${hrs.toFixed(1)}h`;
}

export interface WorkReportAssistantPanelProps {
  projectId: string;
  reportId: string;
  reportVersion: number;
  periodStart: string;
  periodEnd: string;
  currentDraft: Readonly<{ title: string; contentMarkdown: string }>;
  onApplyMergedDraft: (
    merged: Readonly<{ title: string; contentMarkdown: string }>,
    meta?: Readonly<{
      expectedContentHash: string;
      expectedReportVersion: number;
    }>,
  ) => void;
  onClose?: () => void;
}

export default function WorkReportAssistantPanel({
  projectId,
  reportId,
  reportVersion,
  periodStart,
  periodEnd,
  currentDraft,
  onApplyMergedDraft,
  onClose,
}: Readonly<WorkReportAssistantPanelProps>) {
  const t = useTranslations("captureAssistant");
  const locale = useLocale();
  const preferredLanguage: CaptureAssistantLanguage = locale.startsWith("vi")
    ? "vi"
    : "en";

  const [proposal, setProposal] = useState<WorkReportProposeResponse | null>(
    null,
  );
  const [selectedSections, setSelectedSections] = useState<
    Set<WorkReportSectionId>
  >(new Set());
  const [applyTitle, setApplyTitle] = useState(true);
  const [showCompare, setShowCompare] = useState(false);
  const [busyMode, setBusyMode] = useState<"idle" | "proposing" | "applying">(
    "idle",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const contextKey = `${projectId}:${reportId}`;
  const lastContextKeyRef = useRef(contextKey);

  // Abort and clear stale proposals on project/report switch (§16.8, §9)
  useEffect(() => {
    if (lastContextKeyRef.current !== contextKey) {
      lastContextKeyRef.current = contextKey;
      abortRef.current?.abort();
      abortRef.current = null;
      setProposal(null);
      setSelectedSections(new Set());
      setBusyMode("idle");
      setErrorMessage(null);
      setStatusMessage(null);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [contextKey]);

  const currentContentHash = useMemo(
    () => computeWorkReportHashSync(currentDraft),
    [currentDraft],
  );

  // F01: Track live report hash, version, and edit generation so a delayed
  // Apply response never overwrites newer unsaved edits in the editor.
  const latestDraftHashRef = useRef(currentContentHash);
  const latestReportVersionRef = useRef(reportVersion);
  const editSeqRef = useRef(0);
  useLayoutEffect(() => {
    if (
      latestDraftHashRef.current !== currentContentHash ||
      latestReportVersionRef.current !== reportVersion
    ) {
      latestDraftHashRef.current = currentContentHash;
      latestReportVersionRef.current = reportVersion;
      editSeqRef.current += 1;
    }
  }, [currentContentHash, reportVersion]);

  const isStale = Boolean(
    proposal &&
      (proposal.baseContentHash !== currentContentHash ||
        proposal.baseReportVersion !== reportVersion),
  );

  const hasExistingContent = Boolean(currentDraft.contentMarkdown.trim());

  function mapErrorMessage(err: unknown): string {
    if (err instanceof DOMException && err.name === "AbortError") {
      return t("common.cancelledBanner");
    }
    if (err instanceof ApiError) {
      if (err.code === "STALE_CONTEXT" || err.status === 409) {
        return t("common.staleWarning");
      }
      if (err.status === 403) {
        return t("common.forbiddenError");
      }
      if (err.code === "AI_FEATURE_DISABLED") {
        return t("common.featureUnavailable");
      }
      if (err.status === 504) {
        return t("common.timeoutError");
      }
      if (err.message) return err.message;
    }
    return t("common.requestFailed");
  }

  async function handlePropose(action: WorkReportAssistantAction) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBusyMode("proposing");
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await captureAssistantApi.proposeWorkReport(
        projectId,
        reportId,
        {
          operationId: createOperationUuid(),
          action,
          baseReportVersion: reportVersion,
          baseContentHash: currentContentHash,
          language: preferredLanguage,
          timezone: "UTC",
          currentDraft: {
            title: currentDraft.title,
            contentMarkdown: currentDraft.contentMarkdown,
          },
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;

      setProposal(result);
      setSelectedSections(
        new Set<WorkReportSectionId>(result.sections.map((s) => s.sectionId)),
      );
      setApplyTitle(!currentDraft.title.trim());
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setStatusMessage(t("common.cancelledBanner"));
      } else {
        setErrorMessage(mapErrorMessage(err));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setBusyMode("idle");
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusyMode("idle");
    setStatusMessage(t("common.cancelledBanner"));
  }

  function toggleSection(id: WorkReportSectionId) {
    setSelectedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleApplySelected(mode: "replace_selected" | "append_selected") {
    if (!proposal || isStale) return;
    if (selectedSections.size === 0 && !applyTitle) {
      setErrorMessage(t("common.selectAtLeastOne"));
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const sentHash = currentContentHash;
    const sentVersion = reportVersion;
    const sentEditSeq = editSeqRef.current;
    setBusyMode("applying");
    setErrorMessage(null);

    try {
      const applied = await captureAssistantApi.applyWorkReportProposal(
        projectId,
        reportId,
        proposal.proposalId,
        {
          operationId: createOperationUuid(),
          expectedBaseReportVersion: proposal.baseReportVersion,
          currentReportVersion: sentVersion,
          currentContentHash: sentHash,
          selectedSectionIds: Array.from(selectedSections),
          mode,
          applyTitle,
          currentDraft: {
            title: currentDraft.title,
            contentMarkdown: currentDraft.contentMarkdown,
          },
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;

      // F01: Re-verify live hash, report version, and edit sequence at commit time.
      if (
        latestDraftHashRef.current !== sentHash ||
        latestReportVersionRef.current !== sentVersion ||
        editSeqRef.current !== sentEditSeq
      ) {
        setErrorMessage(t("common.staleWarning"));
        return;
      }

      onApplyMergedDraft(applied.mergedDraft, {
        expectedContentHash: sentHash,
        expectedReportVersion: sentVersion,
      });
      setProposal(null);
      setSelectedSections(new Set());
      setStatusMessage(t("common.appliedBanner"));
    } catch (err) {
      setErrorMessage(mapErrorMessage(err));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setBusyMode("idle");
    }
  }

  async function handleDiscard() {
    const activeId = proposal?.proposalId;
    setProposal(null);
    setSelectedSections(new Set());
    setErrorMessage(null);
    setStatusMessage(t("common.discardedBanner"));
    if (activeId) {
      try {
        await captureAssistantApi.discardWorkReportProposal(
          projectId,
          reportId,
          activeId,
        );
      } catch {
        // Ephemeral server TTL cleans up safely.
      }
    }
  }

  const provenanceBadgeClass = (prov: string) => {
    switch (prov) {
      case "VERIFIED_KNOWLEDGE":
        return "border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300";
      case "USER_PROVIDED":
      case "UNREVIEWED_CONTENT":
        return "border-blue-light-200 bg-blue-light-50 text-blue-light-700 dark:border-blue-light-500/30 dark:bg-blue-light-500/10 dark:text-blue-light-300";
      default:
        return "border-gray-200 bg-gray-100 text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300";
    }
  };

  return (
    <section
      aria-label={t("workReport.title")}
      data-testid="work-report-assistant-panel"
      className="rounded-xl border border-brand-200/80 bg-gray-50 p-4 text-start dark:border-brand-500/30 dark:bg-gray-950"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h3 className="text-xs font-semibold text-gray-900 dark:text-white">
              {t("workReport.title")}
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 font-mono text-[10px] tabular-nums text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
              <Calendar className="h-3 w-3 text-gray-400" aria-hidden="true" />
              <span>
                {periodStart.slice(0, 10)} → {periodEnd.slice(0, 10)}
              </span>
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-400">
            {t("workReport.subtitle")}
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-200/60 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Action Buttons */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={busyMode !== "idle"}
          onClick={() => void handlePropose("generate")}
          data-testid="wr-assist-generate-btn"
        >
          <Sparkles className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {t("workReport.actions.generate")}
        </Button>

        {hasExistingContent && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busyMode !== "idle"}
            onClick={() => void handlePropose("improve")}
            data-testid="wr-assist-improve-btn"
          >
            <Wand2 className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t("workReport.actions.improve")}
          </Button>
        )}

        {busyMode !== "idle" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCancel}
            data-testid="wr-assist-cancel-btn"
          >
            {t("common.cancel")}
          </Button>
        )}
      </div>

      <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
        {t("common.humanReviewNotice")}
      </p>

      {/* Loading */}
      {busyMode !== "idle" && (
        <div
          role="status"
          data-testid="wr-assist-loading"
          className="mt-3 flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-500" aria-hidden="true" />
          <span>
            {busyMode === "applying"
              ? t("common.applying")
              : t("common.loading")}
          </span>
        </div>
      )}

      {/* Error */}
      {errorMessage && (
        <div
          role="alert"
          data-testid="wr-assist-error"
          className="mt-3 flex items-start gap-2 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Status */}
      {statusMessage && !errorMessage && (
        <div
          role="status"
          data-testid="wr-assist-status"
          className="mt-3 rounded-lg border border-success-200 bg-success-50/80 px-3 py-2 text-xs text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
        >
          {statusMessage}
        </div>
      )}

      {/* Proposal Body */}
      {proposal && (
        <div
          data-testid="wr-assist-proposal"
          className="mt-3 space-y-3 border-t border-gray-200 pt-3 dark:border-gray-800"
        >
          {/* Period Window & Mode Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-300">
              <span className="rounded-md border border-gray-200 bg-white px-2 py-0.5 font-mono text-[10px] font-medium dark:border-gray-700 dark:bg-gray-900">
                {proposal.mode === "LLM_HYBRID"
                  ? t("common.modeLlmHybrid")
                  : t("common.modeDeterministic")}
              </span>
              <span className="tabular-nums">
                {t("workReport.periodWindowLabel", {
                  start: proposal.periodWindow.periodStart.slice(0, 10),
                  end: proposal.periodWindow.periodEnd.slice(0, 10),
                  timezone: proposal.periodWindow.timezone,
                })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowCompare((prev) => !prev)}
              data-testid="wr-assist-compare-toggle"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-600 hover:underline dark:text-brand-400"
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("common.compareTitle")}</span>
            </button>
          </div>

          {isStale && (
            <div
              role="status"
              data-testid="wr-assist-stale-warning"
              className="flex items-start gap-2 rounded-lg border border-warning-300 bg-warning-50 px-3 py-2 text-xs text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t("common.staleWarning")}</span>
            </div>
          )}

          {proposal.insufficientActivity && (
            <div
              role="status"
              data-testid="wr-assist-insufficient-activity"
              className="flex items-start gap-2 rounded-lg border border-warning-200 bg-warning-50/70 px-3 py-2 text-xs text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300"
            >
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t("workReport.insufficientActivityBanner")}</span>
            </div>
          )}

          {/* Evidence Counters (tabular-nums) */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums text-gray-700 dark:text-gray-300">
            <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 dark:border-gray-700 dark:bg-gray-900">
              <Layers className="h-3 w-3 text-success-600 dark:text-success-400" aria-hidden="true" />
              {t("workReport.summary.completed", {
                count: proposal.evidenceSummary.tasksCompletedCount,
              })}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 dark:border-gray-700 dark:bg-gray-900">
              {t("workReport.summary.inProgress", {
                count: proposal.evidenceSummary.tasksInProgressCount,
              })}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 dark:border-gray-700 dark:bg-gray-900">
              {t("workReport.summary.planned", {
                count: proposal.evidenceSummary.tasksPlannedCount,
              })}
            </span>
            {(proposal.evidenceSummary.tasksBlockedCount > 0 ||
              proposal.evidenceSummary.tasksOverdueCount > 0) && (
              <span className="inline-flex items-center gap-1 rounded-md border border-error-200 bg-error-50 px-2 py-0.5 font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300">
                {t("workReport.summary.blocked", {
                  count:
                    proposal.evidenceSummary.tasksBlockedCount +
                    proposal.evidenceSummary.tasksOverdueCount,
                })}
              </span>
            )}
            {proposal.evidenceSummary.tasksUnrecordedAssignedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-warning-200 bg-warning-50 px-2 py-0.5 text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300">
                {t("workReport.summary.unrecorded", {
                  count: proposal.evidenceSummary.tasksUnrecordedAssignedCount,
                })}
              </span>
            )}
            {proposal.evidenceSummary.totalLoggedMinutes > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 dark:border-gray-700 dark:bg-gray-900">
                <Clock className="h-3 w-3 text-gray-400" aria-hidden="true" />
                {t("workReport.summary.hours", {
                  hours: formatHours(
                    proposal.evidenceSummary.totalLoggedMinutes,
                  ),
                })}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 dark:border-gray-700 dark:bg-gray-900">
              <FileText className="h-3 w-3 text-gray-400" aria-hidden="true" />
              {t("workReport.summary.notes", {
                count: proposal.evidenceSummary.taskNotesCount,
              })}
            </span>
            {proposal.evidenceSummary.verifiedKnowledgeCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-success-200 bg-success-50 px-2 py-0.5 text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300">
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                {t("workReport.summary.verifiedDocs", {
                  count: proposal.evidenceSummary.verifiedKnowledgeCount,
                })}
              </span>
            )}
          </div>

          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {t("workReport.operationalDisclaimer")}
          </p>

          {/* Compare View */}
          {showCompare && (
            <div
              data-testid="wr-assist-compare"
              className="grid gap-3 md:grid-cols-2"
            >
              <div className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
                <h5 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("common.originalLabel")}
                </h5>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words font-sans text-xs text-gray-700 dark:text-gray-300">
                  {proposal.original.contentMarkdown || proposal.original.title}
                </pre>
              </div>
              <div className="rounded-lg border border-brand-200 bg-brand-50/40 p-3 dark:border-brand-500/30 dark:bg-brand-500/10">
                <h5 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
                  {t("common.proposedLabel")}
                </h5>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words font-sans text-xs text-gray-800 dark:text-gray-200">
                  {proposal.proposed.contentMarkdown}
                </pre>
              </div>
            </div>
          )}

          {/* Selective Section Checkboxes with Provenance Badges */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-900 dark:text-white">
              {t("common.selectSectionsLabel")}
            </p>
            <div className="space-y-1.5">
              {proposal.sections.map((sec) => {
                const checked = selectedSections.has(sec.sectionId);
                return (
                  <label
                    key={sec.sectionId}
                    data-testid={`wr-assist-section-${sec.sectionId}`}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-gray-200 bg-white p-2.5 text-xs hover:border-brand-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isStale || busyMode !== "idle"}
                      onChange={() => toggleSection(sec.sectionId)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-gray-300 text-brand-600"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-gray-900 dark:text-white">
                          {sec.heading}
                        </span>
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                          {t(`workReport.categories.${sec.category}`)}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${provenanceBadgeClass(sec.provenance)}`}
                        >
                          {t(`common.provenance.${sec.provenance}`)}
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap break-words font-sans text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">
                        {sec.content}
                      </pre>
                    </div>
                  </label>
                );
              })}
            </div>

            {proposal.proposed.title && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  checked={applyTitle}
                  disabled={isStale || busyMode !== "idle"}
                  onChange={(e) => setApplyTitle(e.target.checked)}
                />
                <span>
                  {t("common.applyTitleCheckbox", {
                    title: proposal.proposed.title,
                  })}
                </span>
              </label>
            )}
          </div>

          {/* Verified Knowledge Citations Strip */}
          {proposal.verifiedKnowledgeRefs.length > 0 && (
            <div
              data-testid="wr-assist-verified-citations"
              className="rounded-lg border border-success-200/80 bg-white p-2.5 dark:border-success-500/30 dark:bg-gray-900"
            >
              <p className="text-[11px] font-semibold text-gray-900 dark:text-white">
                {t("workReport.verifiedCitationsHeading", {
                  count: proposal.verifiedKnowledgeRefs.length,
                })}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {proposal.verifiedKnowledgeRefs.map((ref) => (
                  <span
                    key={ref.documentVersionId}
                    className="inline-flex items-center gap-1 rounded-md border border-success-200 bg-success-50 px-2 py-0.5 text-[11px] text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
                  >
                    <span className="font-mono font-semibold">[{ref.code}]</span>
                    <span>{ref.title}</span>
                    {ref.versionNo !== null && (
                      <span className="font-mono text-[10px]">
                        v{ref.versionNo}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Previous Authorized Reports Context */}
          {proposal.previousReportsSummary.length > 0 && (
            <div className="rounded-lg border border-gray-200 bg-white p-2.5 dark:border-gray-800 dark:bg-gray-900">
              <p className="text-[11px] font-semibold text-gray-900 dark:text-white">
                {t("workReport.previousReportsHeading", {
                  count: proposal.previousReportsSummary.length,
                })}
              </p>
              <ul className="mt-1 space-y-1 text-[11px] text-gray-600 dark:text-gray-400">
                {proposal.previousReportsSummary.map((prev) => (
                  <li key={prev.reportId} className="tabular-nums">
                    {prev.title} ({prev.periodStart.slice(0, 10)} →{" "}
                    {prev.periodEnd.slice(0, 10)}) · {prev.status}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyMode !== "idle"}
              onClick={() => void handleDiscard()}
              data-testid="wr-assist-discard-btn"
            >
              {t("common.discard")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyMode !== "idle"}
              onClick={() => void handlePropose("regenerate")}
              data-testid="wr-assist-regenerate-btn"
            >
              <RotateCw className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t("workReport.actions.regenerate")}
            </Button>
            {hasExistingContent && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={
                  busyMode !== "idle" ||
                  isStale ||
                  (selectedSections.size === 0 && !applyTitle)
                }
                onClick={() => void handleApplySelected("append_selected")}
                data-testid="wr-assist-apply-append-btn"
              >
                {t("common.applySelectedAppend")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={
                busyMode !== "idle" ||
                isStale ||
                (selectedSections.size === 0 && !applyTitle)
              }
              onClick={() => void handleApplySelected("replace_selected")}
              data-testid="wr-assist-apply-replace-btn"
            >
              <Check className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t("common.applySelectedReplace")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
