"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import { Modal } from "@/components/ui/modal";
import type {
  Datn413GapReason,
  KnowledgeGapFindingDto,
  KnowledgeGapSeverity,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";

const REASON_OPTIONS: readonly Datn413GapReason[] = [
  "REQUIRED_KNOWLEDGE_MISSING",
  "INSUFFICIENT_EVIDENCE",
  "REQUIRED_KNOWLEDGE_OVERDUE",
];

const SEVERITY_OPTIONS: readonly KnowledgeGapSeverity[] = [
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
];

function initialReasonFor(
  sourceFinding: KnowledgeGapFindingDto | null,
): Datn413GapReason {
  if (!sourceFinding) return "REQUIRED_KNOWLEDGE_MISSING";
  if (sourceFinding.ruleId === "GAP-09" || sourceFinding.ruleId === "GAP-04") {
    return "REQUIRED_KNOWLEDGE_OVERDUE";
  }
  if (sourceFinding.ruleId === "GAP-07" || sourceFinding.ruleId === "GAP-05") {
    return "INSUFFICIENT_EVIDENCE";
  }
  return "REQUIRED_KNOWLEDGE_MISSING";
}

interface CreateGapRecordModalProps {
  readonly isOpen: boolean;
  readonly mode: "GAP_RECORD" | "REMEDIATION_TASK";
  readonly sourceFinding: KnowledgeGapFindingDto | null;
  readonly isSubmitting: boolean;
  readonly errorMessage: string | null;
  readonly onClose: () => void;
  readonly onConfirm: (payload: {
    title: string;
    description: string;
    reason: Datn413GapReason;
    severity: KnowledgeGapSeverity;
  }) => void;
}

export default function CreateGapRecordModal({
  isOpen,
  mode,
  sourceFinding,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: CreateGapRecordModalProps) {
  const t = useTranslations("knowledgeGap");
  const [title, setTitle] = useState(() =>
    sourceFinding
      ? `[${sourceFinding.ruleId}] ${sourceFinding.entityDisplayLabel}`.slice(
          0,
          180,
        )
      : "",
  );
  const [description, setDescription] = useState(() =>
    sourceFinding
      ? `${sourceFinding.explanation}\n${sourceFinding.recommendedRemediation}`.slice(
          0,
          1800,
        )
      : "",
  );
  const [reason, setReason] = useState<Datn413GapReason>(() =>
    initialReasonFor(sourceFinding),
  );
  const [severity, setSeverity] = useState<KnowledgeGapSeverity>(
    () => sourceFinding?.severity ?? "MEDIUM",
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    if (cleanTitle.length < 3 || cleanDescription.length < 3) {
      setValidationError(t("createModal.validationError"));
      return;
    }
    setValidationError(null);
    onConfirm({
      title: cleanTitle,
      description: cleanDescription,
      reason,
      severity,
    });
  };

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-hidden dark:border-gray-700 dark:bg-gray-900 dark:text-white";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={
        mode === "REMEDIATION_TASK"
          ? t("createModal.taskTitle")
          : t("createModal.title")
      }
      className="max-w-lg p-6"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="pe-8">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {mode === "REMEDIATION_TASK"
              ? t("createModal.taskTitle")
              : t("createModal.title")}
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            {t("createModal.description")}
          </p>
        </div>

        {(validationError || errorMessage) && (
          <div
            role="alert"
            className="rounded-lg border border-error-200 bg-error-50 p-3 text-sm text-error-800 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-200"
          >
            {validationError ?? errorMessage}
          </div>
        )}

        <label className="block space-y-1">
          <span className="text-theme-xs font-medium text-gray-700 dark:text-gray-300">
            {t("createModal.fieldTitle")}
          </span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("createModal.fieldTitlePlaceholder")}
            maxLength={200}
            className={inputClass}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-theme-xs font-medium text-gray-700 dark:text-gray-300">
            {t("createModal.fieldDescription")}
          </span>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("createModal.fieldDescriptionPlaceholder")}
            maxLength={2000}
            className={inputClass}
          />
        </label>

        {mode === "GAP_RECORD" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-theme-xs font-medium text-gray-700 dark:text-gray-300">
                {t("createModal.fieldReason")}
              </span>
              <select
                value={reason}
                onChange={(e) =>
                  setReason(e.target.value as Datn413GapReason)
                }
                className={inputClass}
              >
                {REASON_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {t(`records.reasons.${opt}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-theme-xs font-medium text-gray-700 dark:text-gray-300">
                {t("createModal.fieldSeverity")}
              </span>
              <select
                value={severity}
                onChange={(e) =>
                  setSeverity(e.target.value as KnowledgeGapSeverity)
                }
                className={inputClass}
              >
                {SEVERITY_OPTIONS.map((sev) => (
                  <option key={sev} value={sev}>
                    {t(`severity.${sev}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting}
          >
            {t("createModal.cancel")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
          >
            {isSubmitting
              ? t("createModal.submitting")
              : t("createModal.confirmSubmit")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
