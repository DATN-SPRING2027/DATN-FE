"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ApiError } from "@/lib/api-client";
import {
  type Project,
  useDeleteProjectMutation,
} from "@/lib/queries/projects/useProjects";
import {
  InlineEditorForm,
  SettingsAction,
  SettingsRow,
  settingsErrorClassName,
  settingsFieldClassName,
  useInlineEditor,
} from "./SettingsRow";

export default function ProjectDeleteRow({
  project,
  canDelete,
  onDeleted,
}: {
  project: Project;
  canDelete: boolean;
  onDeleted?: () => void;
}) {
  const t = useTranslations("projects.settingsPanel");
  const id = useId();
  const editor = useInlineEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const mutation = useDeleteProjectMutation(project.organizationId, project.id);
  const [code, setCode] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const confirming = canDelete && editor.isOpen;

  const errorMessage = mismatch
    ? t("deleteCodeMismatch", { code: project.code })
    : mutation.error instanceof ApiError && mutation.error.status === 403
      ? t("deleteErrorPermission")
      : mutation.error instanceof ApiError && mutation.error.status === 404
        ? t("errorNotFound")
        : mutation.error
          ? t("deleteErrorGeneric")
          : undefined;

  function confirmDelete() {
    if (!canDelete) return;
    if (code.trim() !== project.code) {
      setMismatch(true);
      inputRef.current?.focus();
      return;
    }
    mutation.mutate(undefined, { onSuccess: () => onDeleted?.() });
  }

  return (
    <SettingsRow
      label={t("dangerZoneTitle")}
      action={
        !confirming && (
          <SettingsAction
            danger
            triggerRef={editor.triggerRef}
            label={t("deleteProject")}
            disabled={!canDelete}
            onClick={() => {
              mutation.reset();
              setCode("");
              setMismatch(false);
              editor.open();
            }}
          />
        )
      }
      editor={
        confirming && (
          <InlineEditorForm
            danger
            submitLabel={
              mutation.isPending ? t("deletingProject") : t("deleteConfirmButton")
            }
            cancelLabel={t("cancel")}
            pending={mutation.isPending}
            onSubmit={confirmDelete}
            onCancel={editor.close}
          >
            <label
              htmlFor={`${id}-code`}
              className="mt-2 mb-2 block text-sm text-gray-700 dark:text-gray-300"
            >
              {t.rich("deleteCodeLabel", {
                code: project.code,
                strong: (chunks) => (
                  <strong className="font-semibold wrap-anywhere text-gray-900 dark:text-white/90">
                    {chunks}
                  </strong>
                ),
              })}
            </label>
            <input
              ref={inputRef}
              id={`${id}-code`}
              className={settingsFieldClassName}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={code}
              disabled={mutation.isPending}
              aria-invalid={mismatch}
              aria-describedby={errorMessage ? `${id}-error` : undefined}
              onChange={(event) => {
                setCode(event.target.value);
                setMismatch(false);
                mutation.reset();
              }}
            />
            {errorMessage && (
              <p
                id={`${id}-error`}
                role="alert"
                className={`mt-1.5 ${settingsErrorClassName}`}
              >
                {errorMessage}
              </p>
            )}
          </InlineEditorForm>
        )
      }
    >
      {canDelete ? t("deleteDescription") : t("deleteRestrictedLeader")}
    </SettingsRow>
  );
}
