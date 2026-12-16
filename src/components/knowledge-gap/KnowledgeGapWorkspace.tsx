"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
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

  const visibleFindings = useMemo(() => {
    const raw = findingsQuery.data?.findings ?? [];
    if (includeCleared) return raw;
    return raw.filter((f) => f.lifecycleState !== "CLEARED");
  }, [findingsQuery.data?.findings, includeCleared]);

  const records = recordsQuery.data?.data ?? [];
  const rules = findingsQuery.data?.supportedRules ?? [];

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

  return (
    <div className="space-y-6">
      <PageBreadcrumb
        pageTitle={t("title")}
        showTitle={false}
        items={[
          { label: t("entityTypes.PROJECT"), href: `/projects/${encodeURIComponent(projectId)}/overview` },
        ]}
      />

      {/* Header bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
            {t("title")}
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {t("subtitle")}
          </p>
          {findingsQuery.data && (
            <p className="text-theme-xs tabular-nums text-gray-500 dark:text-gray-400">
              {findingsQuery.data.lastEvaluatedAt
                ? t("controls.lastEvaluated", {
                    time: formatShortTimestamp(
                      findingsQuery.data.lastEvaluatedAt,
                    ),
                  })
                : t("controls.neverRun")}
            </p>
          )}
        </div>

        {!isDisabledError && !isUnauthorizedError && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<PlusIcon aria-hidden="true" className="size-4" />}
              onClick={() => {
                setModalError(null);
                setCreateModalState({
                  isOpen: true,
                  mode: "GAP_RECORD",
                  sourceFinding: null,
                });
              }}
              className="py-2"
            >
              {t("controls.createGapRecord")}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<RefreshIcon aria-hidden="true" className="size-4" />}
              isLoading={findingsQuery.isFetching && !findingsQuery.isLoading}
              onClick={() => void findingsQuery.refetch()}
              className="py-2"
            >
              {t("controls.refresh")}
            </Button>

            {findingsQuery.data?.canRunDetection && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={detectMutation.isPending}
                onClick={handleRunDetection}
                className="py-2"
              >
                {detectMutation.isPending
                  ? t("controls.runningDetection")
                  : t("controls.runDetection")}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Feature Disabled State */}
      {isDisabledError && (
        <div
          role="status"
          className="rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center dark:border-gray-800 dark:bg-white/[0.03]"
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
          className="rounded-2xl border border-error-200 bg-error-50/60 px-6 py-12 text-center dark:border-error-500/30 dark:bg-error-500/10"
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
            className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]"
          >
            <div className="h-5 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800/70"
                />
              ))}
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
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
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error-200 bg-error-50 p-4 text-sm text-error-900 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-200"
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
              className="py-1.5"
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
              ? "rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm text-error-800 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-200"
              : "rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-200"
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
            />

            {/* Tabs */}
            <div
              role="tablist"
              className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-2 dark:border-gray-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "findings"}
                onClick={() => setActiveTab("findings")}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium tabular-nums transition ${
                  activeTab === "findings"
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5"
                }`}
              >
                {t("tabs.findings", { count: visibleFindings.length })}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "records"}
                onClick={() => setActiveTab("records")}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium tabular-nums transition ${
                  activeTab === "records"
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5"
                }`}
              >
                {t("tabs.records", { count: records.length })}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "rules"}
                onClick={() => setActiveTab("rules")}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium tabular-nums transition ${
                  activeTab === "rules"
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5"
                }`}
              >
                {t("tabs.rules", { count: rules.length })}
              </button>
            </div>

            {activeTab === "findings" && (
              <div className="space-y-4">
                <KnowledgeGapFiltersBar
                  filters={filters}
                  includeCleared={includeCleared}
                  onChange={setFilters}
                  onToggleCleared={setIncludeCleared}
                  onReset={() => {
                    setFilters({ ruleId: "", severity: "", statusClass: "" });
                    setIncludeCleared(false);
                  }}
                />

                {visibleFindings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center dark:border-gray-700 dark:bg-white/[0.02]">
                    <CheckCircleIcon
                      aria-hidden="true"
                      className="mx-auto size-8 text-success-500"
                    />
                    <h3 className="mt-3 text-sm font-semibold text-gray-900 dark:text-white">
                      {t("states.emptyTitle")}
                    </h3>
                    <p className="mx-auto mt-1 max-w-lg text-sm text-gray-600 dark:text-gray-400">
                      {findingsQuery.data.evaluationStatus === "NEVER_RUN"
                        ? t("states.emptyNeverRun")
                        : t("states.emptyDescription")}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleFindings.map((finding) => (
                      <KnowledgeGapFindingCard
                        key={finding.id}
                        projectId={projectId}
                        finding={finding}
                        onInspect={setSelectedFinding}
                        onTriggerMutationAction={handleTriggerMutationAction}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "records" && (
              <KnowledgeGapRecordsPanel
                records={records}
                busyRecordId={busyRecordId}
                onStartProgress={handleStartProgress}
                onOpenResolve={(rec) => {
                  setModalError(null);
                  setResolveTarget(rec);
                }}
              />
            )}

            {activeTab === "rules" && (
              <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
                <table className="w-full text-start text-sm">
                  <thead className="border-b border-gray-200 bg-gray-50 text-theme-xs font-semibold uppercase text-gray-500 dark:border-gray-800 dark:bg-gray-900/50 dark:text-gray-400">
                    <tr>
                      <th className="px-4 py-3 text-start">
                        {t("filters.ruleLabel")}
                      </th>
                      <th className="px-4 py-3 text-start">
                        {t("filters.stateLabel")}
                      </th>
                      <th className="px-4 py-3 text-start">
                        {t("card.factsHeading")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                    {rules.map((rule) => (
                      <tr key={rule.ruleId}>
                        <td className="px-4 py-3 font-medium text-gray-900 dark:text-white">
                          {t(`rules.${rule.ruleId}`)}
                          {rule.ruleVersion && (
                            <span className="ms-2 text-theme-xs tabular-nums text-gray-500">
                              v{rule.ruleVersion}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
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
                        <td className="px-4 py-3 text-theme-xs text-gray-600 dark:text-gray-400">
                          {resolveLocalizedRuleRationale(rule, t as never)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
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
