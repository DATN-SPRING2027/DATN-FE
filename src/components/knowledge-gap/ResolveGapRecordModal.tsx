"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import { Modal } from "@/components/ui/modal";
import type {
  Datn413GapRecordDto,
  Datn413GapReferenceInput,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";

const HEX_ID_RE = /^[a-f0-9]{24}$/i;

interface ResolveGapRecordModalProps {
  readonly record: Datn413GapRecordDto | null;
  readonly isSubmitting: boolean;
  readonly errorMessage: string | null;
  readonly onClose: () => void;
  readonly onConfirm: (payload: {
    recordId: string;
    expectedVersion: number;
    resolutionNote: string;
    references: readonly Datn413GapReferenceInput[];
  }) => void;
}

export default function ResolveGapRecordModal({
  record,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: ResolveGapRecordModalProps) {
  const t = useTranslations("knowledgeGap");
  const [note, setNote] = useState("");
  const [refKind, setRefKind] = useState<"" | Datn413GapReferenceInput["kind"]>(
    "",
  );
  const [refId, setRefId] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!record) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanNote = note.trim();
    const cleanRefId = refId.trim();

    const references: Datn413GapReferenceInput[] = [];
    if (refKind && cleanRefId) {
      if (!HEX_ID_RE.test(cleanRefId)) {
        setValidationError(t("resolveModal.validationError"));
        return;
      }
      references.push({ kind: refKind, id: cleanRefId.toLowerCase() });
    }

    if (
      cleanNote.length < 3 ||
      (references.length === 0 && cleanNote.length < 15)
    ) {
      setValidationError(t("resolveModal.validationError"));
      return;
    }

    setValidationError(null);
    onConfirm({
      recordId: record.id,
      expectedVersion: record.version,
      resolutionNote: cleanNote,
      references,
    });
  };

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-hidden dark:border-gray-700 dark:bg-gray-900 dark:text-white";

  return (
    <Modal
      isOpen={Boolean(record)}
      onClose={onClose}
      ariaLabel={t("resolveModal.title")}
      className="max-w-lg p-6"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="pe-8">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {t("resolveModal.title")}
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            {t("resolveModal.description")}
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
            {t("resolveModal.fieldNote")}
          </span>
          <textarea
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("resolveModal.fieldNotePlaceholder")}
            maxLength={2000}
            className={inputClass}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-theme-xs font-medium text-gray-700 dark:text-gray-300">
              {t("resolveModal.fieldRefKind")}
            </span>
            <select
              value={refKind}
              onChange={(e) =>
                setRefKind(
                  e.target.value as "" | Datn413GapReferenceInput["kind"],
                )
              }
              className={inputClass}
            >
              <option value="">{t("resolveModal.refNone")}</option>
              <option value="PROJECT_DOCUMENT">
                {t("entityTypes.PROJECT_DOCUMENT")}
              </option>
              <option value="WORK_REPORT">
                {t("entityTypes.WORK_REPORT")}
              </option>
              <option value="TASK">{t("entityTypes.TASK")}</option>
              <option value="HANDOVER">{t("entityTypes.HANDOVER")}</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-theme-xs font-medium text-gray-700 dark:text-gray-300">
              {t("resolveModal.fieldRefId")}
            </span>
            <input
              type="text"
              value={refId}
              disabled={!refKind}
              onChange={(e) => setRefId(e.target.value)}
              maxLength={24}
              className={inputClass}
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting}
          >
            {t("resolveModal.cancel")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
          >
            {isSubmitting
              ? t("resolveModal.resolving")
              : t("resolveModal.confirm")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
