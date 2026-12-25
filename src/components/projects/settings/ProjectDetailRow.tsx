"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import { ApiError } from "@/lib/api-client";
import {
  type Project,
  useUpdateProjectMutation,
} from "@/lib/queries/projects/useProjects";
import {
  InlineEditorForm,
  SettingsAction,
  SettingsRow,
  settingsErrorClassName,
  settingsFieldClassName,
  useInlineEditor,
} from "./SettingsRow";

const MAX_LENGTH = { name: 200, description: 2000 } as const;

function updateErrorKey(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return "errorPermission";
    if (error.status === 404) return "errorNotFound";
    if (error.status === 409) return "errorConflict";
    if (error.status === 422) return "errorValidation";
  }
  return "errorGeneric";
}

export default function ProjectDetailRow({
  project,
  field,
  canEdit,
}: {
  project: Project;
  field: "name" | "description";
  canEdit: boolean;
}) {
  const t = useTranslations("projects.settingsPanel");
  const projectText = useTranslations("projects");
  const id = useId();
  const editor = useInlineEditor();
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const mutation = useUpdateProjectMutation(project.organizationId, project.id);
  const current = project[field] ?? "";
  const [baseline, setBaseline] = useState(current);
  const [draft, setDraft] = useState(current);
  const [submitted, setSubmitted] = useState(false);
  const [saved, setSaved] = useState(false);

  const isName = field === "name";
  const label = isName ? t("nameLabel") : projectText("description");
  const maxLength = MAX_LENGTH[field];
  const next = isName ? draft.trim() : draft;
  // Our own save also moves the live value, so only compare while idle or failed.
  const remoteChanged =
    current !== baseline && (mutation.isIdle || mutation.isError);
  const fieldError =
    isName && submitted && !next
      ? t("nameRequired")
      : next.length > maxLength
        ? t(isName ? "nameTooLong" : "descriptionTooLong")
        : undefined;

  function loadCurrent() {
    mutation.reset();
    setBaseline(current);
    setDraft(current);
    setSubmitted(false);
    setSaved(false);
  }

  function change(value: string) {
    setDraft(value);
    setSubmitted(false);
    mutation.reset();
  }

  async function save() {
    if (!canEdit || remoteChanged || mutation.isPending) return;
    setSubmitted(true);
    if ((isName && !next) || next.length > maxLength) {
      inputRef.current?.focus();
      return;
    }
    if (next === baseline) {
      editor.close();
      return;
    }
    try {
      await mutation.mutateAsync(
        isName ? { name: next } : { description: next.trim() ? next : null },
      );
      setSaved(true);
      editor.close();
    } catch {
      // The mutation error is mapped below and remains available for retry.
    }
  }

  const fieldProps = {
    ref: inputRef,
    id: `${id}-field`,
    "aria-label": label,
    "aria-invalid": Boolean(fieldError),
    "aria-describedby": fieldError ? `${id}-error` : undefined,
    autoFocus: true,
    maxLength,
    value: draft,
    disabled: !canEdit || mutation.isPending,
    onChange: (event: { target: { value: string } }) =>
      change(event.target.value),
  };

  return (
    <SettingsRow
      label={label}
      action={
        !editor.isOpen && (
          <SettingsAction
            triggerRef={editor.triggerRef}
            label={t("edit")}
            ariaLabel={t(isName ? "editName" : "editDescription")}
            disabled={!canEdit}
            onClick={() => {
              loadCurrent();
              editor.open();
            }}
          />
        )
      }
      editor={
        editor.isOpen && (
          <InlineEditorForm
            submitLabel={mutation.isPending ? t("savingChanges") : t("save")}
            cancelLabel={t("cancel")}
            pending={mutation.isPending}
            submitDisabled={!canEdit || remoteChanged}
            onSubmit={() => void save()}
            onCancel={editor.close}
          >
            {isName ? (
              <input {...fieldProps} className={settingsFieldClassName} />
            ) : (
              <textarea
                {...fieldProps}
                rows={5}
                className={`${settingsFieldClassName} min-h-30 resize-y leading-relaxed`}
              />
            )}
            <div className="mt-1.5 flex items-start justify-between gap-4 text-xs text-gray-500 dark:text-gray-400">
              {fieldError && (
                <p
                  id={`${id}-error`}
                  role="alert"
                  className={settingsErrorClassName}
                >
                  {fieldError}
                </p>
              )}
              <span className="ms-auto whitespace-nowrap tabular-nums">
                {draft.length} / {maxLength}
              </span>
            </div>
            {remoteChanged && (
              <div
                role="status"
                className="mt-2 flex flex-wrap items-center gap-3 text-xs font-medium text-gray-600 dark:text-gray-300"
              >
                {t("remoteChanged")}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="py-2"
                  onClick={() => {
                    loadCurrent();
                    inputRef.current?.focus();
                  }}
                >
                  {t("loadLatest")}
                </Button>
              </div>
            )}
            {mutation.error && !remoteChanged && (
              <p role="alert" className={`mt-2 ${settingsErrorClassName}`}>
                {t(updateErrorKey(mutation.error))}
              </p>
            )}
          </InlineEditorForm>
        )
      }
    >
      {!editor.isOpen && (
        <>
          <p
            className={
              isName
                ? "font-semibold text-gray-900 dark:text-white/90"
                : "whitespace-pre-line"
            }
          >
            {current || projectText("noDescription")}
          </p>
          <p
            role="status"
            className="text-xs font-medium text-success-700 not-empty:mt-1 dark:text-success-400"
          >
            {saved ? t("saveSuccess") : ""}
          </p>
        </>
      )}
    </SettingsRow>
  );
}
