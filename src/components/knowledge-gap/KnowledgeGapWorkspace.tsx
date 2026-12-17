"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  AlertIcon,
  CheckCircleIcon,
  LockIcon,
  PlusIcon,
  RefreshIcon,
} from "@/icons";
import { ApiError } from "@/lib/api-client";
import type {
  Datn413GapReason,
  Datn413GapRecordDto,
  Datn413GapReferenceInput,
  KnowledgeGapAuthorizedAction,
  KnowledgeGapFilters,
  KnowledgeGapFindingDto,
  KnowledgeGapSeverity,
  KnowledgeGapStatusClass,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";
import {
  useCreateKnowledgeGapRecordMutation,
  useKnowledgeGapAvailabilityQuery,
  useKnowledgeGapFindingsQuery,
  useKnowledgeGapRecordsQuery,
  useRemediateKnowledgeGapFindingMutation,
  useResolveKnowledgeGapRecordMutation,
  useRunKnowledgeGapDetectionMutation,
  useUpdateKnowledgeGapRecordMutation,
} from "@/lib/queries/knowledge-gap/useKnowledgeGaps";
import CreateGapRecordModal from "./CreateGapRecordModal";
import KnowledgeGapFiltersBar from "./KnowledgeGapFiltersBar";
import KnowledgeGapFindingCard from "./KnowledgeGapFindingCard";
import KnowledgeGapFindingDrawer from "./KnowledgeGapFindingDrawer";
import KnowledgeGapRecordsPanel from "./KnowledgeGapRecordsPanel";
import KnowledgeGapSummaryCards from "./KnowledgeGapSummaryCards";
import ResolveGapRecordModal from "./ResolveGapRecordModal";
import {
  formatShortTimestamp,
  resolveLocalizedRuleRationale,
} from "./knowledge-gap-ui.utils";

type ActiveTab = "findings" | "records" | "rules";

const TAB_ORDER: readonly ActiveTab[] = ["findings", "records", "rules"];

const SEVERITY_PRIORITY: Readonly<Record<KnowledgeGapSeverity, number>> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const STATUS_CLASS_PRIORITY: Readonly<Record<KnowledgeGapStatusClass, number>> =
  {
    CONFIRMED_VIOLATION: 0,
    EVALUATION_UNAVAILABLE: 1,
    INSUFFICIENT_INFORMATION: 2,
    POTENTIAL_IMPROVEMENT: 3,
  };

interface KnowledgeGapWorkspaceProps {
  readonly projectId: string;
}

export default function KnowledgeGapWorkspace({
  projectId,
}: KnowledgeGapWorkspaceProps) {
  const t = useTranslations("knowledgeGap");
  const tShared = useTranslations("aiShared");

  const [activeTab, setActiveTab] = useState<ActiveTab>("findings");
  const [filters, setFilters] = useState<KnowledgeGapFilters>({
    ruleId: "",
    severity: "",
    statusClass: "",
  });
  const [includeCleared, setIncludeCleared] = useState(false);
  const [selectedFinding, setSelectedFinding] =
    useState<KnowledgeGapFindingDto | null>(null);
  const [createModalState, setCreateModalState] = useState<{
    isOpen: boolean;
    mode: "GAP_RECORD" | "REMEDIATION_TASK";
    sourceFinding: KnowledgeGapFindingDto | null;
  }>({ isOpen: false, mode: "GAP_RECORD", sourceFinding: null });
  const [resolveTarget, setResolveTarget] =
    useState<Datn413GapRecordDto | null>(null);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const tabButtonRefs = useRef<Record<ActiveTab, HTMLButtonElement | null>>({
    findings: null,
    records: null,
    rules: null,
  });

  const availabilityQuery = useKnowledgeGapAvailabilityQuery(projectId);
  const isFeatureFlagOff =
    availabilityQuery.data !== undefined &&
    availabilityQuery.data.features.KNOWLEDGE_GAP === false;

  const effectiveFilters: KnowledgeGapFilters = useMemo(
    () => ({
      ...filters,
      lifecycleState: "ALL",
    }),
    [filters],
  );

  const findingsQuery = useKnowledgeGapFindingsQuery(
    projectId,
    effectiveFilters,
    !isFeatureFlagOff,
  );
  const recordsQuery = useKnowledgeGapRecordsQuery(
    projectId,
    undefined,
    !isFeatureFlagOff,
  );

  const detectMutation = useRunKnowledgeGapDetectionMutation(projectId);
  const remediateMutation = useRemediateKnowledgeGapFindingMutation(projectId);
  const createRecordMutation = useCreateKnowledgeGapRecordMutation(projectId);
  const updateRecordMutation = useUpdateKnowledgeGapRecordMutation(projectId);
  const resolveRecordMutation = useResolveKnowledgeGapRecordMutation(projectId);

  const apiError = findingsQuery.error ?? availabilityQuery.error;
  const isDisabledError =
    isFeatureFlagOff ||
    (apiError instanceof ApiError && apiError.code === "AI_FEATURE_DISABLED");
  const isUnauthorizedError =
    apiError instanceof ApiError &&
    !isDisabledError &&
    (apiError.status === 403 || apiError.status === 404);

  // Prioritize Critical -> High -> Medium -> Low (and Confirmed Violations first) so urgent risks appear at top.
  const visibleFindings = useMemo(() => {
    const raw = findingsQuery.data?.findings ?? [];
    const filtered = includeCleared
      ? raw
      : raw.filter((f) => f.lifecycleState !== "CLEARED");

    return filtered
      .map((finding, index) => ({ finding, index }))
      .sort((a, b) => {
        const sevDiff =
          SEVERITY_PRIORITY[a.finding.severity] -
          SEVERITY_PRIORITY[b.finding.severity];
        if (sevDiff !== 0) return sevDiff;
        const classDiff =
          STATUS_CLASS_PRIORITY[a.finding.statusClass] -
          STATUS_CLASS_PRIORITY[b.finding.statusClass];
        if (classDiff !== 0) return classDiff;
        return a.index - b.index;
      })
      .map((entry) => entry.finding);
  }, [findingsQuery.data?.findings, includeCleared]);

  const records = recordsQuery.data?.data ?? [];
  const rules = findingsQuery.data?.supportedRules ?? [];

  const hasAnyFilter = Boolean(
    filters.ruleId ||
      filters.severity ||
      filters.statusClass ||
      includeCleared,
  );

  const handleResetFilters = () => {
    setFilters({ ruleId: "", severity: "", statusClass: "" });
    setIncludeCleared(false);
    setActiveTab("findings");
  };

  const handleSelectSummaryStatusClass = (
    nextStatusClass: KnowledgeGapStatusClass | "",
  ) => {
    setFilters((prev) => ({
      ...prev,
      statusClass: nextStatusClass,
    }));
    setActiveTab("findings");
  };

  const handleTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    current: ActiveTab,
  ) => {
    const idx = TAB_ORDER.indexOf(current);
    const isRtl =
      typeof document !== "undefined" && document.documentElement.dir === "rtl";
    const nextKey = isRtl ? "ArrowLeft" : "ArrowRight";
    const prevKey = isRtl ? "ArrowRight" : "ArrowLeft";

    let nextIdx: number | null = null;
    if (e.key === nextKey) {
      nextIdx = (idx + 1) % TAB_ORDER.length;
    } else if (e.key === prevKey) {
      nextIdx = (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = TAB_ORDER.length - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = TAB_ORDER[nextIdx]!;
      setActiveTab(targetTab);
      tabButtonRefs.current[targetTab]?.focus();
    }
  };

  const handleRunDetection = async () => {
    setFeedbackBanner(null);
    try {
      await detectMutation.mutateAsync({});
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setFeedbackBanner({
          tone: "error",
          text: tShared("states.staleContext"),
        });
      } else if (err instanceof ApiError && err.status === 403) {
        setFeedbackBanner({
          tone: "error",
          text: tShared("states.unauthorized"),
        });
      } else {
        setFeedbackBanner({ tone: "error", text: tShared("states.error") });
      }
    }
  };

  const handleTriggerMutationAction = async (
    finding: KnowledgeGapFindingDto,
    action: KnowledgeGapAuthorizedAction,
  ) => {
    setFeedbackBanner(null);
    setModalError(null);
    if (action.kind === "CREATE_GAP_RECORD") {
      setCreateModalState({
        isOpen: true,
        mode: "GAP_RECORD",
        sourceFinding: finding,
      });
      return;
    }
    if (action.kind === "CREATE_REMEDIATION_TASK") {
      setCreateModalState({
        isOpen: true,
        mode: "REMEDIATION_TASK",
        sourceFinding: finding,
      });
      return;
    }
    if (action.kind === "RETRY_INDEXING") {
      try {
        await remediateMutation.mutateAsync({
          findingId: finding.id,
          action: "RETRY_INDEXING",
          expectedVersion: finding.version,
        });
        setFeedbackBanner({
          tone: "success",
          text: t("actions.retryTriggered"),
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          setFeedbackBanner({
            tone: "error",
            text: t("drawer.versionConflict"),
          });
        } else {
          setFeedbackBanner({ tone: "error", text: tShared("states.error") });
        }
      }
    }
  };

  const handleConfirmCreateModal = async (payload: {
    title: string;
    description: string;
    reason: Datn413GapReason;
    severity: KnowledgeGapSeverity;
  }) => {
    setModalError(null);
    setFeedbackBanner(null);
    const finding = createModalState.sourceFinding;
    try {
      if (finding) {
        const res = await remediateMutation.mutateAsync({
          findingId: finding.id,
          action:
            createModalState.mode === "REMEDIATION_TASK"
              ? "CREATE_REMEDIATION_TASK"
              : "CREATE_GAP_RECORD",
          expectedVersion: finding.version,
          title: payload.title,
          description: payload.description,
          reason: payload.reason,
        });
        setCreateModalState({
          isOpen: false,
          mode: "GAP_RECORD",
          sourceFinding: null,
        });
        setFeedbackBanner({
          tone: "success",
          text:
            res.createdTask?.key
              ? t("actions.taskCreated", { key: res.createdTask.key })
              : t("actions.gapRecordCreated"),
        });
      } else {
        await createRecordMutation.mutateAsync({
          title: payload.title,
          description: payload.description,
          reason: payload.reason,
          severity: payload.severity,
        });
        setCreateModalState({
          isOpen: false,
          mode: "GAP_RECORD",
          sourceFinding: null,
        });
        setFeedbackBanner({
          tone: "success",
          text: t("actions.gapRecordCreated"),
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setModalError(t("drawer.versionConflict"));
      } else if (err instanceof ApiError && err.status === 403) {
        setModalError(tShared("states.unauthorized"));
      } else {
        setModalError(tShared("states.error"));
      }
    }
  };

  const handleStartProgress = async (record: Datn413GapRecordDto) => {
    setBusyRecordId(record.id);
    setFeedbackBanner(null);
    try {
      await updateRecordMutation.mutateAsync({
        recordId: record.id,
        expectedVersion: record.version,
        status: "IN_PROGRESS",
      });
    } catch (err) {
      setFeedbackBanner({
        tone: "error",
        text:
          err instanceof ApiError && err.status === 409
            ? tShared("states.staleContext")
            : tShared("states.error"),
      });
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleConfirmResolve = async (payload: {
    recordId: string;
    expectedVersion: number;
    resolutionNote: string;
    references: readonly Datn413GapReferenceInput[];
  }) => {
    setModalError(null);
    try {
      await resolveRecordMutation.mutateAsync(payload);
      setResolveTarget(null);
      setFeedbackBanner({
        tone: "success",
        text: t("actions.remediationSuccess"),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setModalError(tShared("states.staleContext"));
      } else if (err instanceof ApiError && err.status === 403) {
        setModalError(tShared("states.unauthorized"));
      } else {
        setModalError(tShared("states.error"));
      }
    }
  };

  const isRefreshing = findingsQuery.isFetching && !findingsQuery.isLoading;

  return (
    <div className="space-y-3">
      {/* Minimal Single-Line Header (sidebar already indicates active Project & Section) */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-gray-900 sm:text-xl dark:text-white">
            {t("title")}
          </h1>
          {findingsQuery.data && (
            <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400">
              {findingsQuery.data.lastEvaluatedAt
                ? t("controls.lastEvaluated", {
                    time: formatShortTimestamp(
                      findingsQuery.data.lastEvaluatedAt,
                    ),
                  })
                : t("controls.neverRun")}
            </span>
          )}
        </div>

        {!isDisabledError && !isUnauthorizedError && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<PlusIcon aria-hidden="true" className="size-3.5" />}
              onClick={() => {
                setModalError(null);
                setCreateModalState({
                  isOpen: true,
                  mode: "GAP_RECORD",
                  sourceFinding: null,
                });
              }}
              className="h-8 px-3 py-0 text-xs font-medium"
            >
              {t("controls.createGapRecord")}
            </Button>

            <button
              type="button"
              aria-label={t("controls.refresh")}
              title={t("controls.refresh")}
              disabled={isRefreshing}
              onClick={() => void findingsQuery.refetch()}
              className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
            >
              <RefreshIcon
                aria-hidden="true"
                className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
            </button>

            {findingsQuery.data?.canRunDetection && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={detectMutation.isPending}
                onClick={handleRunDetection}
                className="h-8 px-3.5 py-0 text-xs font-semibold"
              >
                {detectMutation.isPending
                  ? t("controls.runningDetection")
                  : t("controls.runDetection")}
              </Button>
            )}
          </div>
        )}
      </header>

      {/* Feature Disabled State */}
      {isDisabledError && (
        <div
          role="status"
          className="rounded-xl border border-gray-200 bg-white px-6 py-12 text-center shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
        >
          <LockIcon
            aria-hidden="true"
            className="mx-auto size-8 text-gray-400 dark:text-gray-500"
          />
          <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-white">
            {t("states.disabledTitle")}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-600 dark:text-gray-400">
            {t("states.disabledDescription")}
          </p>
        </div>
      )}

      {/* Unauthorized State */}
      {!isDisabledError && isUnauthorizedError && (
        <div
          role="alert"
          className="rounded-xl border border-error-200 bg-error-50/60 px-6 py-12 text-center dark:border-error-500/30 dark:bg-error-500/10"
        >
          <LockIcon
            aria-hidden="true"
            className="mx-auto size-8 text-error-600 dark:text-error-400"
          />
          <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-white">
            {t("states.unauthorizedTitle")}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-700 dark:text-gray-300">
            {t("states.unauthorizedDescription")}
          </p>
        </div>
      )}

      {/* Loading State */}
      {!isDisabledError &&
        !isUnauthorizedError &&
        (findingsQuery.isLoading || availabilityQuery.isLoading) && (
          <div
            role="status"
            aria-live="polite"
            className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-14 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800/70"
                />
              ))}
            </div>
            <div className="space-y-2 pt-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-lg bg-gray-100/80 dark:bg-gray-800/50"
                />
              ))}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t("states.loading")}
            </p>
          </div>
        )}

      {/* Server Error State (including error-on-refetch!) */}
      {!isDisabledError &&
        !isUnauthorizedError &&
        findingsQuery.isError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm text-error-900 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-200"
          >
            <div className="flex items-start gap-2">
              <AlertIcon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-error-600 dark:text-error-400"
              />
              <span>{t("states.errorTitle")}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void findingsQuery.refetch()}
              className="h-7 px-3 py-0 text-xs"
            >
              {t("states.retry")}
            </Button>
          </div>
        )}

      {feedbackBanner && (
        <div
          role={feedbackBanner.tone === "error" ? "alert" : "status"}
          className={
            feedbackBanner.tone === "error"
              ? "rounded-xl border border-error-200 bg-error-50 px-4 py-2.5 text-xs font-medium text-error-800 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-200"
              : "rounded-xl border border-success-200 bg-success-50 px-4 py-2.5 text-xs font-medium text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-200"
          }
        >
          {feedbackBanner.text}
        </div>
      )}

      {/* Main Content */}
      {!isDisabledError &&
        !isUnauthorizedError &&
        findingsQuery.data && (
          <>
            <KnowledgeGapSummaryCards
              scopeLevel={findingsQuery.data.scopeLevel}
              projectSummary={findingsQuery.data.projectSummary}
              visibleSummary={findingsQuery.data.visibleSummary}
              evaluationStatus={findingsQuery.data.evaluationStatus}
              activeStatusClass={filters.statusClass ?? ""}
              hasAnyFilter={hasAnyFilter}
              onSelectStatusClass={handleSelectSummaryStatusClass}
              onResetAllFilters={handleResetFilters}
            />

            {/* Unified Workbench Surface (Tabs + Inline Filters on ONE row; overflow-visible so row menus never clip) */}
            <section
              aria-label={t("title")}
              className="rounded-xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="flex flex-col border-b border-gray-200/80 lg:flex-row lg:items-center lg:justify-between lg:gap-4 dark:border-gray-800">
                {/* Single-row accessible underline tabs (WCAG 1.4.1 non-color underline) */}
                <div
                  role="tablist"
                  aria-label={t("title")}
                  className="no-scrollbar flex overflow-x-auto px-4"
                >
                  <button
                    ref={(el) => {
                      tabButtonRefs.current.findings = el;
                    }}
                    id="kg-tab-findings"
                    type="button"
                    role="tab"
                    tabIndex={activeTab === "findings" ? 0 : -1}
                    aria-selected={activeTab === "findings"}
                    onClick={() => setActiveTab("findings")}
                    onKeyDown={(e) => handleTabKeyDown(e, "findings")}
                    className={`relative shrink-0 cursor-pointer border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-500 sm:text-[13px] ${
                      activeTab === "findings"
                        ? "border-brand-500 text-brand-700 dark:border-brand-400 dark:text-brand-300"
                        : "border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    {t("tabs.findings", { count: visibleFindings.length })}
                  </button>
                  <button
                    ref={(el) => {
                      tabButtonRefs.current.records = el;
                    }}
                    id="kg-tab-records"
                    type="button"
                    role="tab"
                    tabIndex={activeTab === "records" ? 0 : -1}
                    aria-selected={activeTab === "records"}
                    onClick={() => setActiveTab("records")}
                    onKeyDown={(e) => handleTabKeyDown(e, "records")}
                    className={`relative shrink-0 cursor-pointer border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-500 sm:text-[13px] ${
                      activeTab === "records"
                        ? "border-brand-500 text-brand-700 dark:border-brand-400 dark:text-brand-300"
                        : "border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    {t("tabs.records", { count: records.length })}
                  </button>
                  <button
                    ref={(el) => {
                      tabButtonRefs.current.rules = el;
                    }}
                    id="kg-tab-rules"
                    type="button"
                    role="tab"
                    tabIndex={activeTab === "rules" ? 0 : -1}
                    aria-selected={activeTab === "rules"}
                    onClick={() => setActiveTab("rules")}
                    onKeyDown={(e) => handleTabKeyDown(e, "rules")}
                    className={`relative shrink-0 cursor-pointer border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-500 sm:text-[13px] ${
                      activeTab === "rules"
                        ? "border-brand-500 text-brand-700 dark:border-brand-400 dark:text-brand-300"
                        : "border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    {t("tabs.rules", { count: rules.length })}
                  </button>
                </div>

                {/* Inline compact filters merged onto Tab row on desktop */}
                {activeTab === "findings" && (
                  <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-2 lg:border-t-0 lg:bg-transparent lg:py-1.5 dark:border-gray-800 dark:bg-gray-950/30 lg:dark:bg-transparent">
                    <KnowledgeGapFiltersBar
                      filters={filters}
                      includeCleared={includeCleared}
                      onChange={setFilters}
                      onToggleCleared={setIncludeCleared}
                      onReset={handleResetFilters}
                    />
                  </div>
                )}
              </div>

              {activeTab === "findings" && (
                <div role="tabpanel" aria-labelledby="kg-tab-findings">
                  {visibleFindings.length === 0 ? (
                    <div className="px-6 py-12 text-center">
                      <CheckCircleIcon
                        aria-hidden="true"
                        className="mx-auto size-7 text-success-500"
                      />
                      <h3 className="mt-2.5 text-sm font-semibold text-gray-900 dark:text-white">
                        {t("states.emptyTitle")}
                      </h3>
                      <p className="mx-auto mt-1 max-w-lg text-xs text-gray-600 dark:text-gray-400">
                        {findingsQuery.data.evaluationStatus === "NEVER_RUN"
                          ? t("states.emptyNeverRun")
                          : t("states.emptyDescription")}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                      {visibleFindings.map((finding) => (
                        <KnowledgeGapFindingCard
                          key={finding.id}
                          projectId={projectId}
                          finding={finding}
                          variant="row"
                          onInspect={setSelectedFinding}
                          onTriggerMutationAction={handleTriggerMutationAction}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "records" && (
                <div role="tabpanel" aria-labelledby="kg-tab-records">
                  <KnowledgeGapRecordsPanel
                    records={records}
                    busyRecordId={busyRecordId}
                    onStartProgress={handleStartProgress}
                    onOpenResolve={(rec) => {
                      setModalError(null);
                      setResolveTarget(rec);
                    }}
                  />
                </div>
              )}

              {activeTab === "rules" && (
                <div
                  role="tabpanel"
                  aria-labelledby="kg-tab-rules"
                  className="overflow-x-auto"
                >
                  <table className="w-full text-start text-sm">
                    <thead className="border-b border-gray-200/80 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-gray-950/40 dark:text-gray-400">
                      <tr>
                        <th className="px-4 py-2.5 text-start">
                          {t("filters.ruleLabel")}
                        </th>
                        <th className="px-4 py-2.5 text-start">
                          {t("filters.stateLabel")}
                        </th>
                        <th className="px-4 py-2.5 text-start">
                          {t("card.factsHeading")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {rules.map((rule) => (
                        <tr
                          key={rule.ruleId}
                          className="transition-colors hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
                        >
                          <td className="px-4 py-2.5 text-xs font-medium text-gray-900 dark:text-white">
                            {t(`rules.${rule.ruleId}`)}
                            {rule.ruleVersion && (
                              <span className="ms-2 font-mono text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                                v{rule.ruleVersion}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge
                              size="sm"
                              color={
                                rule.supportStatus === "SUPPORTED"
                                  ? "success"
                                  : "light"
                              }
                            >
                              {t(`ruleSupport.${rule.supportStatus}`)}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-gray-600 dark:text-gray-400">
                            {resolveLocalizedRuleRationale(rule, t as never)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

      <KnowledgeGapFindingDrawer
        key={selectedFinding?.id ?? "drawer-closed"}
        projectId={projectId}
        finding={selectedFinding}
        explanationFeatureEnabled={Boolean(
          findingsQuery.data?.explanationFeatureEnabled,
        )}
        onClose={() => setSelectedFinding(null)}
        onFindingUpdated={(updated) => setSelectedFinding(updated)}
        onTriggerMutationAction={handleTriggerMutationAction}
      />

      <CreateGapRecordModal
        key={`${createModalState.isOpen ? "open" : "closed"}:${createModalState.mode}:${createModalState.sourceFinding?.id ?? "standalone"}`}
        isOpen={createModalState.isOpen}
        mode={createModalState.mode}
        sourceFinding={createModalState.sourceFinding}
        isSubmitting={
          remediateMutation.isPending || createRecordMutation.isPending
        }
        errorMessage={modalError}
        onClose={() =>
          setCreateModalState({
            isOpen: false,
            mode: "GAP_RECORD",
            sourceFinding: null,
          })
        }
        onConfirm={handleConfirmCreateModal}
      />

      <ResolveGapRecordModal
        key={resolveTarget ? `${resolveTarget.id}:v${resolveTarget.version}` : "resolve-closed"}
        record={resolveTarget}
        isSubmitting={resolveRecordMutation.isPending}
        errorMessage={modalError}
        onClose={() => setResolveTarget(null)}
        onConfirm={handleConfirmResolve}
      />
    </div>
  );
}
