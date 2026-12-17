"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Columns2,
  FileSearch,
  HelpCircle,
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
  computeWorkNoteHashSync,
  createOperationUuid,
  type CaptureAssistantLanguage,
  type WorkNoteAssistantAction,
  type WorkNoteDraftPayload,
  type WorkNoteDraftSnapshotView,
  type WorkNoteEditorSchema,
  type WorkNoteProposeResponse,
  type WorkNoteSectionId,
} from "@/lib/queries/work-notes/capture-assistant.api";

export interface WorkNoteAssistantPanelProps {
  projectId: string;
  taskId: string;
  noteId?: string;
  draftId?: string;
  editorSchema: WorkNoteEditorSchema;
  draftRevision: number;
  currentDraft: WorkNoteDraftPayload;
  onApplyMergedDraft: (
    merged: WorkNoteDraftSnapshotView,
    nextRevision: number,
    meta?: Readonly<{
      expectedContentHash: string;
      expectedDraftRevision: number;
    }>,
  ) => void;
  onClose?: () => void;
}

export default function WorkNoteAssistantPanel({
  projectId,
  taskId,
  noteId,
  draftId,
  editorSchema,
  draftRevision,
  currentDraft,
  onApplyMergedDraft,
  onClose,
}: Readonly<WorkNoteAssistantPanelProps>) {
  const t = useTranslations("captureAssistant");
  const locale = useLocale();
  const preferredLanguage: CaptureAssistantLanguage = locale.startsWith("vi")
    ? "vi"
    : "en";

  const [proposal, setProposal] = useState<WorkNoteProposeResponse | null>(null);
  const [lastAction, setLastAction] =
    useState<WorkNoteAssistantAction>("structure");
  const [selectedSections, setSelectedSections] = useState<
    Set<WorkNoteSectionId>
  >(new Set());
  const [selectedRefs, setSelectedRefs] = useState<Set<string>>(new Set());
  const [applyTitle, setApplyTitle] = useState(false);
  const [showCompare, setShowCompare] = useState(true);
  const [busyMode, setBusyMode] = useState<"idle" | "proposing" | "applying">(
    "idle",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const contextKey = `${projectId}:${taskId}:${noteId ?? "new"}:${draftId ?? "none"}`;
  const lastContextKeyRef = useRef(contextKey);

  // Abort in-flight requests and drop stale proposals on project/task/note switch (§16.8, §9)
  useEffect(() => {
    if (lastContextKeyRef.current !== contextKey) {
      lastContextKeyRef.current = contextKey;
      abortRef.current?.abort();
      abortRef.current = null;
      setProposal(null);
      setSelectedSections(new Set());
      setSelectedRefs(new Set());
      setApplyTitle(false);
      setBusyMode("idle");
      setErrorMessage(null);
      setStatusMessage(null);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [contextKey]);

  const currentContentHash = useMemo(
    () => computeWorkNoteHashSync(currentDraft, editorSchema),
    [currentDraft, editorSchema],
  );

  // F01: Track live draft hash, revision, and monotonic edit generation so a
  // delayed Apply response can never overwrite edits made while Apply was pending.
  const latestDraftHashRef = useRef(currentContentHash);
  const latestDraftRevisionRef = useRef(draftRevision);
  const editSeqRef = useRef(0);
  useLayoutEffect(() => {
    if (
      latestDraftHashRef.current !== currentContentHash ||
      latestDraftRevisionRef.current !== draftRevision
    ) {
      latestDraftHashRef.current = currentContentHash;
      latestDraftRevisionRef.current = draftRevision;
      editSeqRef.current += 1;
    }
  }, [currentContentHash, draftRevision]);

  const isStale = Boolean(
    proposal &&
      (proposal.baseContentHash !== currentContentHash ||
        proposal.baseDraftRevision !== draftRevision),
  );

  const hasDraftText = Boolean(
    currentDraft.title.trim() ||
      (editorSchema === "v1_fields"
        ? (currentDraft.accomplishments ?? "").trim() ||
          (currentDraft.approach ?? "").trim() ||
          (currentDraft.reason ?? "").trim()
        : (currentDraft.contentMarkdown ?? "").trim()),
  );

  function mapErrorMessage(err: unknown): string {
    if (err instanceof DOMException && err.name === "AbortError") {
      return t("common.cancelledBanner");
    }
    if (err instanceof ApiError) {
      if (err.code === "STALE_CONTEXT" || err.status === 409) {
        return t("common.staleWarning");
      }
      if (err.code === "AGENT_DEADLINE" || err.status === 504) {
        return t("common.timeoutError");
      }
      if (err.status === 403) {
        return t("common.forbiddenError");
      }
      if (err.code === "AI_FEATURE_DISABLED") {
        return t("common.featureUnavailable");
      }
      if (err.message) return err.message;
    }
    return t("common.requestFailed");
  }

  async function handlePropose(action: WorkNoteAssistantAction) {
    if (!hasDraftText && action !== "suggest_references") {
      setErrorMessage(t("workNote.emptyDraftHint"));
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLastAction(action);
    setBusyMode("proposing");
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await captureAssistantApi.proposeWorkNote(
        projectId,
        {
          operationId: createOperationUuid(),
          taskId,
          ...(noteId ? { noteId } : {}),
          ...(draftId ? { draftId } : {}),
          baseDraftRevision: draftRevision,
          baseContentHash: currentContentHash,
          action,
          editorSchema,
          draft: currentDraft,
          language: preferredLanguage,
          includeReferenceSuggestions:
            action === "structure" || action === "suggest_references",
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;

      setProposal(result);
      // Pre-select sections that have actual user facts or structured updates; references are NEVER pre-selected!
      const initialSelected = new Set<WorkNoteSectionId>(
        result.sections
          .filter((s) => s.changed || s.hasUserFact)
          .map((s) => s.sectionId),
      );
      setSelectedSections(initialSelected);
      setSelectedRefs(new Set());
      setApplyTitle(false);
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

  function toggleSection(id: WorkNoteSectionId) {
    setSelectedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleReference(id: string) {
    setSelectedRefs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleApplySelected() {
    if (!proposal || isStale) return;
    if (
      selectedSections.size === 0 &&
      selectedRefs.size === 0 &&
      !applyTitle
    ) {
      setErrorMessage(t("common.selectAtLeastOne"));
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const sentHash = currentContentHash;
    const sentRevision = draftRevision;
    const sentEditSeq = editSeqRef.current;
    setBusyMode("applying");
    setErrorMessage(null);

    try {
      const applied = await captureAssistantApi.applyWorkNoteProposal(
        projectId,
        proposal.proposalId,
        {
          operationId: createOperationUuid(),
          expectedBaseDraftRevision: proposal.baseDraftRevision,
          currentDraftRevision: sentRevision,
          currentContentHash: sentHash,
          selectedSectionIds: Array.from(selectedSections),
          ...(selectedRefs.size > 0
            ? { selectedReferenceIds: Array.from(selectedRefs) }
            : {}),
          applyTitle,
          currentDraft,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;

      // F01: Re-verify live hash, revision, and edit sequence at commit time.
      // If the user edited the draft while Apply was in flight, preserve their
      // newer edit and surface a conflict warning instead of overwriting.
      if (
        latestDraftHashRef.current !== sentHash ||
        latestDraftRevisionRef.current !== sentRevision ||
        editSeqRef.current !== sentEditSeq
      ) {
        setErrorMessage(t("common.staleWarning"));
        return;
      }

      onApplyMergedDraft(applied.mergedDraft, applied.nextDraftRevision, {
        expectedContentHash: sentHash,
        expectedDraftRevision: sentRevision,
      });
      setProposal(null);
      setSelectedSections(new Set());
      setSelectedRefs(new Set());
      setApplyTitle(false);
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
    setSelectedRefs(new Set());
    setApplyTitle(false);
    setErrorMessage(null);
    setStatusMessage(t("common.discardedBanner"));
    if (activeId) {
      try {
        await captureAssistantApi.discardWorkNoteProposal(projectId, activeId);
      } catch {
        // Proposal already cleared locally; server TTL cleans up safely.
      }
    }
  }

  return (
    <section
      aria-label={t("workNote.title")}
      data-testid="work-note-assistant-panel"
      className="rounded-xl border border-brand-200/80 bg-gray-50 p-4 text-start dark:border-brand-500/30 dark:bg-gray-950"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h4 className="text-xs font-semibold text-gray-900 dark:text-white">
              {t("workNote.title")}
            </h4>
            <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
              <ShieldCheck className="h-3 w-3 text-success-600 dark:text-success-400" aria-hidden="true" />
              <span>{t("workNote.nonFabricationBadge")}</span>
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-400">
            {t("workNote.subtitle")}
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

      {/* Action buttons */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={busyMode !== "idle"}
          onClick={() => void handlePropose("structure")}
          data-testid="wn-assist-structure-btn"
        >
          <Columns2 className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {t("workNote.actions.structure")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busyMode !== "idle"}
          onClick={() => void handlePropose("clarify")}
          data-testid="wn-assist-clarify-btn"
        >
          <Wand2 className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {t("workNote.actions.clarify")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busyMode !== "idle"}
          onClick={() => void handlePropose("detect_missing")}
          data-testid="wn-assist-missing-btn"
        >
          <FileSearch className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {t("workNote.actions.detectMissing")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busyMode !== "idle"}
          onClick={() => void handlePropose("suggest_references")}
          data-testid="wn-assist-refs-btn"
        >
          <BookOpen className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {t("workNote.actions.suggestReferences")}
        </Button>

        {busyMode !== "idle" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCancel}
            data-testid="wn-assist-cancel-btn"
          >
            {t("common.cancel")}
          </Button>
        )}
      </div>

      {/* Human Authority Notice */}
      <p className="mt-2.5 text-[11px] text-gray-500 dark:text-gray-400">
        {t("common.humanReviewNotice")}
      </p>

      {/* Loading */}
      {busyMode !== "idle" && (
        <div
          role="status"
          data-testid="wn-assist-loading"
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

      {/* Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          data-testid="wn-assist-error"
          className="mt-3 flex items-start gap-2 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Status Banner */}
      {statusMessage && !errorMessage && (
        <div
          role="status"
          data-testid="wn-assist-status"
          className="mt-3 rounded-lg border border-success-200 bg-success-50/80 px-3 py-2 text-xs text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
        >
          {statusMessage}
        </div>
      )}

      {/* Proposal Body */}
      {proposal && (
        <div
          data-testid="wn-assist-proposal"
          className="mt-3 space-y-3 border-t border-gray-200 pt-3 dark:border-gray-800"
        >
          {/* Mode + Stale Warning */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md border border-gray-200 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
                {proposal.mode === "LLM_HYBRID"
                  ? t("common.modeLlmHybrid")
                  : t("common.modeDeterministic")}
              </span>
              <span className="rounded-md border border-blue-light-200 bg-blue-light-50 px-2 py-0.5 text-[10px] font-medium text-blue-light-700 dark:border-blue-light-500/30 dark:bg-blue-light-500/10 dark:text-blue-light-300">
                {t("common.provenance.USER_PROVIDED")}
              </span>
            </div>

            {proposal.sections.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCompare((prev) => !prev)}
                className="text-[11px] font-medium text-brand-600 hover:underline dark:text-brand-400"
              >
                {t("common.compareTitle")}
              </button>
            )}
          </div>

          {isStale && (
            <div
              role="status"
              data-testid="wn-assist-stale-warning"
              className="flex items-start gap-2 rounded-lg border border-warning-300 bg-warning-50 px-3 py-2 text-xs text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t("common.staleWarning")}</span>
            </div>
          )}

          {/* Missing Information */}
          {proposal.missingInformation.length > 0 && (
            <div
              data-testid="wn-assist-missing-info"
              className="rounded-lg border border-warning-200 bg-white p-3 dark:border-warning-500/30 dark:bg-gray-900"
            >
              <h5 className="text-xs font-semibold text-gray-900 dark:text-white">
                {t("workNote.missingInfoHeading", {
                  count: proposal.missingInformation.length,
                })}
              </h5>
              <ul className="mt-2 space-y-1.5">
                {proposal.missingInformation.map((item) => (
                  <li
                    key={item.code}
                    className="flex items-start justify-between gap-2 text-xs text-gray-700 dark:text-gray-300"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-gray-900 dark:text-white">
                        {item.label}
                      </span>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        {item.detail}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-warning-50 px-1.5 py-0.5 text-[10px] font-medium text-warning-700 dark:bg-warning-500/15 dark:text-warning-300">
                      {t(`workNote.severity.${item.severity}`)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Clarification Questions */}
          {proposal.clarificationQuestions.length > 0 && (
            <div
              data-testid="wn-assist-questions"
              className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
            >
              <h5 className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 dark:text-white">
                <HelpCircle className="h-3.5 w-3.5 text-brand-500" aria-hidden="true" />
                <span>
                  {t("workNote.questionsHeading", {
                    count: proposal.clarificationQuestions.length,
                  })}
                </span>
              </h5>
              <ul className="mt-2 space-y-2">
                {proposal.clarificationQuestions.map((q) => (
                  <li key={q.id} className="text-xs">
                    <p className="font-medium text-gray-900 dark:text-white">
                      {q.question}
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      {q.reason}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Compare Original vs Proposed */}
          {showCompare && proposal.sections.length > 0 && (
            <div
              data-testid="wn-assist-compare"
              className="grid gap-3 md:grid-cols-2"
            >
              <div className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
                <h5 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {t("common.originalLabel")}
                </h5>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-sans text-xs text-gray-700 dark:text-gray-300">
                  {proposal.original.contentMarkdown || proposal.original.title}
                </pre>
              </div>
              <div className="rounded-lg border border-brand-200 bg-brand-50/40 p-3 dark:border-brand-500/30 dark:bg-brand-500/10">
                <h5 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
                  {t("common.proposedLabel")}
                </h5>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-sans text-xs text-gray-800 dark:text-gray-200">
                  {proposal.proposed.contentMarkdown}
                </pre>
              </div>
            </div>
          )}

          {/* Per-section selective checkboxes */}
          {proposal.sections.length > 0 && (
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
                      data-testid={`wn-assist-section-${sec.sectionId}`}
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
                            {t(`common.provenance.${sec.provenance}`)}
                          </span>
                          {!sec.hasUserFact && (
                            <span className="rounded bg-warning-50 px-1.5 py-0.5 text-[10px] font-medium text-warning-700 dark:bg-warning-500/15 dark:text-warning-300">
                              {t("common.sectionNotProvided")}
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap break-words text-[11px] text-gray-700 dark:text-gray-300">
                          {sec.proposedContent}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              {proposal.proposed.title &&
                proposal.proposed.title !== proposal.original.title && (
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
          )}

          {/* Authorized Reference Suggestions (never auto-attached) */}
          {(proposal.suggestedReferences.length > 0 ||
            proposal.action === "suggest_references") && (
            <div
              data-testid="wn-assist-references"
              className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
            >
              <h5 className="text-xs font-semibold text-gray-900 dark:text-white">
                {t("workNote.referencesHeading", {
                  count: proposal.suggestedReferences.length,
                })}
              </h5>
              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                {t("workNote.referencesNotice")}
              </p>
              {proposal.suggestedReferences.length === 0 ? (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  {t("workNote.noReferences")}
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {proposal.suggestedReferences.map((ref) => {
                    const checked = selectedRefs.has(ref.id);
                    return (
                      <label
                        key={ref.id}
                        data-testid={`wn-assist-ref-${ref.id}`}
                        className="flex cursor-pointer items-start gap-2 rounded-md border border-gray-200 bg-gray-50/70 p-2 text-xs dark:border-gray-800 dark:bg-gray-950/50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isStale || busyMode !== "idle"}
                          onChange={() => toggleReference(ref.id)}
                          className="mt-0.5 h-3.5 w-3.5 rounded border-gray-300 text-brand-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-gray-900 dark:text-white">
                              {ref.title}
                            </span>
                            <span className="rounded bg-success-50 px-1.5 py-0.5 text-[10px] font-medium text-success-700 dark:bg-success-500/15 dark:text-success-300">
                              {t("common.provenance.VERIFIED_KNOWLEDGE")}
                            </span>
                            {ref.versionNo !== null && (
                              <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                                {t("workNote.referenceVersion", {
                                  version: ref.versionNo,
                                })}
                              </span>
                            )}
                          </div>
                          {ref.snippet && (
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-600 dark:text-gray-400">
                              {ref.snippet}
                            </p>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyMode !== "idle"}
              onClick={() => void handleDiscard()}
              data-testid="wn-assist-discard-btn"
            >
              {t("common.discard")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyMode !== "idle"}
              onClick={() => void handlePropose(lastAction)}
              data-testid="wn-assist-regenerate-btn"
            >
              <RotateCw className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t("common.regenerate")}
            </Button>
            {(proposal.sections.length > 0 ||
              proposal.suggestedReferences.length > 0) && (
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={
                  busyMode !== "idle" ||
                  isStale ||
                  (selectedSections.size === 0 &&
                    selectedRefs.size === 0 &&
                    !applyTitle)
                }
                onClick={() => void handleApplySelected()}
                data-testid="wn-assist-apply-btn"
              >
                <Check className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {t("common.applySelected")}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
