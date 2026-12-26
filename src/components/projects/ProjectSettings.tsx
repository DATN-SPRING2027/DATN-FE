"use client";

import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import Button from "@/components/ui/button/Button";
import { authKeys } from "@/lib/queries/auth/auth.keys";
import type { CurrentUserResponse } from "@/lib/queries/auth/useAuth";
import type { Project } from "@/lib/queries/projects/useProjects";
import { useProjectManagementAccess } from "@/lib/queries/projects/useProjectSettings";
import ProjectVisibility from "./ProjectVisibility";
import ProjectDeleteRow from "./settings/ProjectDeleteRow";
import ProjectDetailRow from "./settings/ProjectDetailRow";
import { SettingsPanel, SettingsRow } from "./settings/SettingsRow";

const headingClassName =
  "mb-2.5 text-base font-semibold tracking-tight text-gray-900 dark:text-white/90";

export default function ProjectSettings({
  project,
  canDeleteProject,
  onDeleted,
}: {
  project: Project;
  canDeleteProject?: boolean;
  onDeleted?: () => void;
}) {
  const t = useTranslations("projects.settingsPanel");
  const projectText = useTranslations("projects");
  const queryClient = useQueryClient();
  const cachedUser = queryClient.getQueryData<CurrentUserResponse>(
    authKeys.currentUser(),
  );
  const isManager =
    canDeleteProject ??
    Boolean(
      cachedUser &&
        "organizationId" in cachedUser &&
        cachedUser.organizationId === project.organizationId &&
        cachedUser.roles?.includes("ADMIN"),
    );
  const isActive = project.status === "ACTIVE";
  const access = useProjectManagementAccess(
    project.organizationId,
    project.id,
    isActive,
  );

  if (!access.canAccessSettings) {
    return (
      <div
        role={access.isPending ? "status" : "alert"}
        className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
      >
        <p>{!isActive ? t("archivedReadOnly") : access.isPending ? t("checkingAccess") : access.error ? t("accessUnavailable") : t("errorPermission")}</p>
        {!access.isPending && access.error && (
          <Button size="sm" variant="outline" onClick={() => void access.refetch()}>{t("refreshAccess")}</Button>
        )}
      </div>
    );
  }

  const { settings } = access;
  const canEdit =
    settings.data === true &&
    settings.isSuccess &&
    !settings.isFetching &&
    !settings.isError;
  const accessMessage = settings.isPending
    ? t("checkingAccess")
    : settings.data === false
      ? t("errorPermission")
      : settings.isError
        ? t("accessUnavailable")
        : null;
  const scope = `${project.organizationId}:${project.id}`;

  return (
    <div className="space-y-8">
      <section>
        <h2 className={headingClassName}>{t("generalTitle")}</h2>
        <SettingsPanel>
          <ProjectDetailRow
            key={`${scope}:name`}
            project={project}
            field="name"
            canEdit={canEdit}
          />
          <SettingsRow label={projectText("code")}>
            <p className="font-semibold text-gray-900 dark:text-white/90">
              {project.code}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {t("codeHint")}
            </p>
          </SettingsRow>
          <ProjectDetailRow
            key={`${scope}:description`}
            project={project}
            field="description"
            canEdit={canEdit}
          />
          {accessMessage && (
            <div
              role={settings.data === false ? "note" : "status"}
              className="flex flex-wrap items-center gap-3 px-4 py-3 text-xs font-medium text-gray-600 sm:px-6 dark:text-gray-300"
            >
              {accessMessage}
              {settings.isError && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="py-2"
                  onClick={() => void settings.refetch()}
                >
                  {t("refreshAccess")}
                </Button>
              )}
            </div>
          )}
        </SettingsPanel>
      </section>

      <section>
        <h2 className={headingClassName}>{t("visibilityTitle")}</h2>
        <SettingsPanel>
          <ProjectVisibility key={scope} project={project} />
        </SettingsPanel>
      </section>

      <section aria-label={t("dangerZoneTitle")} className="pt-2">
        <SettingsPanel danger>
          <ProjectDeleteRow
            key={scope}
            project={project}
            canDelete={isActive && isManager}
            onDeleted={onDeleted}
          />
        </SettingsPanel>
      </section>
    </div>
  );
}
