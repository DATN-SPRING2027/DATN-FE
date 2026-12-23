"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { AlertIcon, ArrowRightIcon, CheckCircleIcon, RefreshIcon } from "@/icons";
import { ApiError } from "@/lib/api-client";
import type {
  KnowledgeGapAuthorizedAction,
  KnowledgeGapFindingDto,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";
import {
  useHandoverKnowledgeGapsQuery,
  useKnowledgeGapAvailabilityQuery,
  useRemediateKnowledgeGapFindingMutation,
  useRunKnowledgeGapDetectionMutation,
} from "@/lib/queries/knowledge-gap/useKnowledgeGaps";
import CreateGapRecordModal from "./CreateGapRecordModal";
import KnowledgeGapFindingCard from "./KnowledgeGapFindingCard";
import KnowledgeGapFindingDrawer from "./KnowledgeGapFindingDrawer";

export interface HandoverKnowledgeGapsPanelProps {
  readonly projectId: string;
  readonly handoverId: string;
  readonly compact?: boolean;
}

/**
 * Reusable Handover-context G09 Knowledge Gap panel (single source of truth for G10 Copilot, §19.7).
 * Never duplicates rule logic; reads live re-authorized findings from `/projects/:projectId/knowledge-gaps/findings?handoverId=...`.
 */
export default function HandoverKnowledgeGapsPanel({
  projectId,
  handoverId,
  compact = true,
}: HandoverKnowledgeGapsPanelProps) {
  const t = useTranslations("knowledgeGap");
  const tShared = useTranslations("aiShared");

  const [selectedFinding, setSelectedFinding] =
    useState<KnowledgeGapFindingDto | null>(null);
  const [modalFinding, setModalFinding] = useState<{
    finding: KnowledgeGapFindingDto;
    mode: "GAP_RECORD" | "REMEDIATION_TASK";
  } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const availabilityQuery = useKnowledgeGapAvailabilityQuery(projectId);
  const featureDisabled =
    availabilityQuery.data !== undefined &&
    availabilityQuery.data.features.KNOWLEDGE_GAP === false;

  const query = useHandoverKnowledgeGapsQuery(
    projectId,
    handoverId,
    !featureDisabled,
  );
  const detectMutation = useRunKnowledgeGapDetectionMutation(projectId);
  const remediateMutation = useRemediateKnowledgeGapFindingMutation(projectId);

  if (
    featureDisabled ||
    (query.error instanceof ApiError &&
      (query.error.code === "AI_FEATURE_DISABLED" ||
        query.error.status === 404 ||
        query.error.status === 403))
  ) {
    return null;
  }

  const activeFindings = (query.data?.findings ?? []).filter(
    (f) => f.lifecycleState !== "CLEARED",
  );
  const isUnavailable =
    query.data?.evaluationStatus === "UNAVAILABLE" ||
    query.data?.evaluationStatus === "PARTIAL_UNAVAILABLE";

  const handleAction = async (
    finding: KnowledgeGapFindingDto,
    action: KnowledgeGapAuthorizedAction,
  ) => {
    setModalError(null);
    if (action.kind === "CREATE_GAP_RECORD") {
      setModalFinding({ finding, mode: "GAP_RECORD" });
      return;
    }
    if (action.kind === "CREATE_REMEDIATION_TASK") {
      setModalFinding({ finding, mode: "REMEDIATION_TASK" });
      return;
    }
    if (action.kind === "RETRY_INDEXING") {
      await remediateMutation.mutateAsync({
        findingId: finding.id,
        action: "RETRY_INDEXING",
        expectedVersion: finding.version,
      });
    }
  };

  return (
    <section
      aria-label={t("handoverPanel.title")}
      className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              {t("handoverPanel.title")}
            </h3>
            <Badge
              size="sm"
              color={activeFindings.length > 0 ? "warning" : "success"}
            >
              <span className="tabular-nums">{activeFindings.length}</span>
            </Badge>
          </div>
          <p className="mt-0.5 text-theme-xs text-gray-600 dark:text-gray-400">
            {t("handoverPanel.subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {query.data?.canRunDetection && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<RefreshIcon aria-hidden="true" className="size-3.5" />}
              isLoading={detectMutation.isPending}
              onClick={() => void detectMutation.mutateAsync({ handoverId })}
              className="py-1.5 text-theme-xs"
            >
              {t("controls.runDetection")}
            </Button>
          )}
          <Link
            href={`/projects/${encodeURIComponent(projectId)}/knowledge-gaps`}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-theme-xs font-medium text-brand-700 hover:bg-brand-50 dark:border-gray-700 dark:text-brand-300 dark:hover:bg-brand-500/10"
          >
            <span>{t("handoverPanel.openFullWorkspace")}</span>
            <ArrowRightIcon
              aria-hidden="true"
              className="size-3 shrink-0 rtl:rotate-180"
            />
          </Link>
        </div>
      </div>

      {query.isLoading && (
        <p className="text-theme-xs text-gray-500 dark:text-gray-400">
          {t("states.loading")}
        </p>
      )}

      {query.isError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-theme-xs text-error-800 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-200"
        >
          <AlertIcon aria-hidden="true" className="size-4 shrink-0" />
          <span>{t("states.errorTitle")}</span>
        </div>
      )}

      {isUnavailable && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-warning-300 bg-warning-50 px-3 py-2 text-theme-xs text-warning-900 dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-200"
        >
          <AlertIcon aria-hidden="true" className="size-4 shrink-0" />
          <span>{t("handoverPanel.unavailable")}</span>
        </div>
      )}

      {!query.isLoading && !query.isError && activeFindings.length === 0 && !isUnavailable && (
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-theme-xs text-gray-700 dark:border-gray-800 dark:bg-gray-900/50 dark:text-gray-300">
          <CheckCircleIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-success-600 dark:text-success-400"
          />
          <span>{t("handoverPanel.empty")}</span>
        </div>
      )}

      {activeFindings.length > 0 && (
        <div className="space-y-2.5">
          {activeFindings.map((finding) => (
            <KnowledgeGapFindingCard
              key={finding.id}
              projectId={projectId}
              finding={finding}
              compact={compact}
              onInspect={setSelectedFinding}
              onTriggerMutationAction={handleAction}
            />
          ))}
        </div>
      )}

      <KnowledgeGapFindingDrawer
        key={selectedFinding?.id ?? "handover-drawer-closed"}
        projectId={projectId}
        finding={selectedFinding}
        explanationFeatureEnabled={Boolean(query.data?.explanationFeatureEnabled)}
        onClose={() => setSelectedFinding(null)}
        onFindingUpdated={setSelectedFinding}
        onTriggerMutationAction={handleAction}
      />

      <CreateGapRecordModal
        key={modalFinding ? `${modalFinding.mode}:${modalFinding.finding.id}` : "handover-modal-closed"}
        isOpen={Boolean(modalFinding)}
        mode={modalFinding?.mode ?? "GAP_RECORD"}
        sourceFinding={modalFinding?.finding ?? null}
        isSubmitting={remediateMutation.isPending}
        errorMessage={modalError}
        onClose={() => setModalFinding(null)}
        onConfirm={async (payload) => {
          if (!modalFinding) return;
          try {
            await remediateMutation.mutateAsync({
              findingId: modalFinding.finding.id,
              action:
                modalFinding.mode === "REMEDIATION_TASK"
                  ? "CREATE_REMEDIATION_TASK"
                  : "CREATE_GAP_RECORD",
              expectedVersion: modalFinding.finding.version,
              title: payload.title,
              description: payload.description,
              reason: payload.reason,
            });
            setModalFinding(null);
          } catch (err) {
            setModalError(
              err instanceof ApiError && err.status === 409
                ? t("drawer.versionConflict")
                : tShared("states.error"),
            );
          }
        }}
      />
    </section>
  );
}
