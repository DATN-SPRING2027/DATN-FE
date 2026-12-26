"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import Button from "@/components/ui/button/Button";
import { ApiError } from "@/lib/api-client";
import { projectKeys, type Project } from "@/lib/queries/projects/useProjects";
import {
  useChangeProjectVisibility,
  useProjectVisibilityAccess,
} from "@/lib/queries/projects/useProjectVisibility";
import { cn } from "@/utils";
import {
  InlineEditorForm,
  SettingsAction,
  SettingsRow,
  useInlineEditor,
} from "./settings/SettingsRow";

const OPTIONS = [
  { value: "PRIVATE", label: "privateLabel", hint: "privateHint" },
  { value: "PUBLIC", label: "publicLabel", hint: "publicHint" },
] as const;

export default function ProjectVisibility({ project }: { project: Project }) {
  const t = useTranslations("projectVisibility");
  const id = useId();
  const access = useProjectVisibilityAccess(
    project.organizationId,
    project.id,
    project.status === "ACTIVE",
  );
  const mutation = useChangeProjectVisibility(
    project.organizationId,
    project.id,
  );
  const client = useQueryClient();
  const editor = useInlineEditor();
  const submitted = useRef(false);
  const [target, setTarget] = useState<Project["visibility"]>(
    project.visibility,
  );
  const error = mutation.error ?? access.error;
  const denied =
    access.data === false ||
    (error instanceof ApiError && error.status === 403);
  const errorKey = denied
    ? "denied"
    : error instanceof ApiError
      ? ((
          {
            401: "session",
            404: "unavailable",
            409: "conflict",
            422: "invalid",
            429: "rateLimit",
          } as Record<number, string>
        )[error.status] ?? "unknown")
      : "unknown";
  if (project.status !== "ACTIVE") return null;

  const blocked =
    access.data !== true ||
    access.isFetching ||
    access.isError ||
    mutation.isError;
  const current = OPTIONS.find(({ value }) => value === project.visibility)!;

  function save() {
    if (submitted.current || blocked) return;
    if (target === project.visibility) {
      editor.close();
      return;
    }
    submitted.current = true;
    void mutation
      .mutateAsync(target)
      .catch(() => undefined)
      .finally(() => {
        submitted.current = false;
        editor.close();
      });
  }

  return (
    <SettingsRow
      label={t("title")}
      action={
        !editor.isOpen && (
          <SettingsAction
            triggerRef={editor.triggerRef}
            label={t("change")}
            ariaLabel={t("changeVisibility")}
            disabled={blocked || mutation.isPending}
            onClick={() => {
              setTarget(project.visibility);
              editor.open();
            }}
          />
        )
      }
      editor={
        editor.isOpen && (
          <InlineEditorForm
            submitLabel={t(mutation.isPending ? "pending" : "save")}
            cancelLabel={t("cancel")}
            pending={mutation.isPending}
            submitDisabled={blocked}
            onSubmit={save}
            onCancel={editor.close}
          >
            <fieldset disabled={mutation.isPending}>
              <legend className="mb-2.5 text-sm text-gray-700 dark:text-gray-300">
                {t("contentUnchanged")}
              </legend>
              {OPTIONS.map(({ value, label, hint }) => (
                <label
                  key={value}
                  className={cn(
                    "relative flex cursor-pointer gap-3 border border-gray-200 p-3.5 text-sm text-gray-700 first-of-type:rounded-t-xl last-of-type:-mt-px last-of-type:rounded-b-xl dark:border-gray-700 dark:text-gray-300",
                    target === value &&
                      "z-1 border-brand-500 bg-brand-50 dark:border-brand-400 dark:bg-brand-500/15",
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-visibility`}
                    value={value}
                    checked={target === value}
                    autoFocus={project.visibility === value}
                    aria-labelledby={`${id}-${value}-label`}
                    aria-describedby={`${id}-${value}-hint`}
                    onChange={() => setTarget(value)}
                    className="mt-0.5 size-4.5 shrink-0 accent-brand-500"
                  />
                  <span>
                    <span
                      id={`${id}-${value}-label`}
                      className="block font-semibold text-gray-900 dark:text-white/90"
                    >
                      {t(label)}
                    </span>
                    <span id={`${id}-${value}-hint`}>{t(hint)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <p
              role="status"
              className="text-xs leading-5 text-gray-600 not-empty:mt-2.5 dark:text-gray-300"
            >
              {project.visibility === "PUBLIC" && target === "PRIVATE"
                ? t("makePrivateWarning")
                : ""}
            </p>
          </InlineEditorForm>
        )
      }
    >
      {(!editor.isOpen || error != null || denied) && (
        <>
          {!editor.isOpen && (
            <>
              <p className="font-semibold text-gray-900 dark:text-white/90">
                {t(current.label)}
              </p>
              <p className="mt-0.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
                {t(current.hint)}
              </p>
            </>
          )}
          {access.isFetching && (
            <p
              role="status"
              className="mt-1 text-xs text-gray-500 dark:text-gray-400"
            >
              {t("checkingAccess")}
            </p>
          )}
          {(denied || error != null) && (
            <div
              role="alert"
              className="mt-2 space-y-2 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs text-error-700 dark:border-error-500/25 dark:bg-error-500/10 dark:text-error-300"
            >
              <p>{t(errorKey)}</p>
              {!denied && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="py-2"
                  onClick={() => {
                    void client.invalidateQueries({
                      queryKey: projectKeys.scope(project.organizationId),
                    });
                    void access.refetch();
                  }}
                >
                  {t("refresh")}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </SettingsRow>
  );
}
