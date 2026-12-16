"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import KnowledgeUniverseWorkspace from "@/components/knowledge-universe/KnowledgeUniverseWorkspace";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { BookOpenIcon, OrbitIcon, SearchIcon } from "@/icons";
import { isAccessOrResourceUnavailableError } from "@/lib/api-client";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import { useProjectAiFeaturesQuery } from "@/lib/queries/knowledge-search/useKnowledgeSearch";
import { useActiveOrganizationProjects } from "@/lib/queries/projects/useActiveOrganizationProjects";
import { useClientStateStore } from "@/stores/client-state";
import { cn } from "@/utils";
import KnowledgeSearchWorkspace from "./KnowledgeSearchWorkspace";

type KnowledgeWorkspaceTab = "search" | "universe";

function KnowledgeWorkspaceHubContent() {
  const t = useTranslations("knowledgeSearch");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlProjectId = searchParams.get("projectId")?.trim() ?? "";
  const urlTab = searchParams.get("tab")?.trim().toLowerCase() ?? "";
  const urlUnitId = searchParams.get("unitId")?.trim() ?? "";

  const currentUserQuery = useCurrentUserQuery();
  const userId = currentUserQuery.data?.id ?? "";
  const organizationId = currentUserQuery.data?.organizationId ?? "";

  const activeProjectsQuery = useActiveOrganizationProjects(
    organizationId,
    Boolean(organizationId),
  );
  const projects = activeProjectsQuery.projects;

  const selectedProjectByOrg = useClientStateStore(
    (state) => state.selectedProjectByOrg,
  );
  const setSelectedProjectForOrg = useClientStateStore(
    (state) => state.setSelectedProjectForOrg,
  );
  const rememberedProjectId = organizationId
    ? (selectedProjectByOrg[organizationId] ?? "")
    : "";

  const [manualProjectId, setManualProjectId] = useState<string | null>(null);
  const [manualTab, setManualTab] = useState<KnowledgeWorkspaceTab | null>(
    null,
  );

  const selectedProject = useMemo(() => {
    if (projects.length === 0) return null;
    if (manualProjectId) {
      const found = projects.find((project) => project.id === manualProjectId);
      if (found) return found;
    }
    if (urlProjectId) {
      const found = projects.find((project) => project.id === urlProjectId);
      if (found) return found;
    }
    if (rememberedProjectId) {
      const found = projects.find(
        (project) => project.id === rememberedProjectId,
      );
      if (found) return found;
    }
    return projects[0] ?? null;
  }, [projects, manualProjectId, urlProjectId, rememberedProjectId]);

  const activeProjectId = selectedProject?.id ?? urlProjectId;

  useEffect(() => {
    if (organizationId && selectedProject?.id) {
      setSelectedProjectForOrg(organizationId, selectedProject.id);
    }
  }, [organizationId, selectedProject?.id, setSelectedProjectForOrg]);

  const featuresQuery = useProjectAiFeaturesQuery(
    userId,
    organizationId,
    activeProjectId,
    Boolean(activeProjectId),
  );
  const featureUnauthorized = isAccessOrResourceUnavailableError(
    featuresQuery.error,
  );
  const knowledgeSearchEnabled = Boolean(
    featuresQuery.data?.features?.KNOWLEDGE_SEARCH,
  );

  const activeTab: KnowledgeWorkspaceTab = useMemo(() => {
    if (manualTab) return manualTab;
    if (urlTab === "search") return "search";
    if (urlTab === "universe" || urlUnitId) return "universe";
    if (featuresQuery.isLoading) return "search";
    return knowledgeSearchEnabled ? "search" : "universe";
  }, [
    manualTab,
    urlTab,
    urlUnitId,
    featuresQuery.isLoading,
    knowledgeSearchEnabled,
  ]);

  const updateUrlParams = useCallback(
    (nextProjectId: string, nextTab: KnowledgeWorkspaceTab) => {
      const params = new URLSearchParams(searchParams.toString());
      if (nextProjectId) {
        params.set("projectId", nextProjectId);
      }
      params.set("tab", nextTab);
      if (nextTab === "search") {
        params.delete("unitId");
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const handleSelectTab = (nextTab: KnowledgeWorkspaceTab) => {
    setManualTab(nextTab);
    updateUrlParams(activeProjectId, nextTab);
  };

  const handleSelectProject = (nextProjectId: string) => {
    setManualProjectId(nextProjectId);
    if (organizationId && nextProjectId) {
      setSelectedProjectForOrg(organizationId, nextProjectId);
    }
    updateUrlParams(nextProjectId, activeTab);
  };

  return (
    <div
      data-testid="knowledge-workspace-hub"
      className="flex min-h-[calc(100vh-4.5rem)] flex-col"
    >
      {/* Unified Knowledge Workspace Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-2.5 sm:px-6 dark:border-gray-800 dark:bg-gray-900">
        <div
          role="tablist"
          aria-label={t("tabs.workspaceAria")}
          className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-800 dark:bg-gray-950"
        >
          <button
            type="button"
            role="tab"
            id="knowledge-tab-search"
            data-testid="knowledge-tab-search"
            aria-selected={activeTab === "search"}
            onClick={() => handleSelectTab("search")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
              activeTab === "search"
                ? "bg-white text-gray-900 shadow-theme-xs dark:bg-gray-800 dark:text-white"
                : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100",
            )}
          >
            <SearchIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("tabs.search")}</span>
          </button>

          <button
            type="button"
            role="tab"
            id="knowledge-tab-universe"
            data-testid="knowledge-tab-universe"
            aria-selected={activeTab === "universe"}
            onClick={() => handleSelectTab("universe")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
              activeTab === "universe"
                ? "bg-white text-gray-900 shadow-theme-xs dark:bg-gray-800 dark:text-white"
                : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100",
            )}
          >
            <OrbitIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("tabs.universe")}</span>
          </button>
        </div>

        {projects.length > 0 && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="knowledge-workspace-project-select"
              className="text-xs font-medium text-gray-600 dark:text-gray-400"
            >
              {t("projectSelectorLabel")}
            </label>
            <select
              id="knowledge-workspace-project-select"
              data-testid="knowledge-workspace-project-select"
              aria-label={t("projectSelectorAria")}
              value={activeProjectId}
              onChange={(event) => handleSelectProject(event.target.value)}
              className="h-8 max-w-64 rounded-lg border border-gray-300 bg-white ps-2.5 pe-8 text-xs font-medium text-gray-800 shadow-theme-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.code ? `${project.code} — ${project.name}` : project.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Active Workspace Surface */}
      {activeTab === "universe" ? (
        <div className="min-h-0 flex-1">
          <KnowledgeUniverseWorkspace />
        </div>
      ) : !activeProjectsQuery.isLoading && !activeProjectId ? (
        <div className="mx-auto my-12 max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-900">
          <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
            <BookOpenIcon className="size-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            {t("noProjectsTitle")}
          </h2>
          <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">
            {t("noProjectsDescription")}
          </p>
          <div className="mt-5">
            <Link
              href="/projects"
              className="inline-flex items-center rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
            >
              {t("openProjects")}
            </Link>
          </div>
        </div>
      ) : featuresQuery.isLoading && !featuresQuery.data ? (
        <div className="mx-auto w-full max-w-5xl space-y-3 px-4 py-6 sm:px-6">
          <div className="h-11 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
          <div className="h-28 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
        </div>
      ) : (
        <div className="min-h-0 flex-1 bg-gray-50/50 dark:bg-gray-950/40">
          <KnowledgeSearchWorkspace
            userId={userId}
            organizationId={organizationId}
            projectId={activeProjectId}
            projectName={selectedProject?.name}
            featureEnabled={knowledgeSearchEnabled}
            featureUnauthorized={featureUnauthorized}
            onSwitchToUniverse={() => handleSelectTab("universe")}
          />
        </div>
      )}
    </div>
  );
}

export default function KnowledgeWorkspaceHub() {
  return (
    <Suspense fallback={null}>
      <KnowledgeWorkspaceHubContent />
    </Suspense>
  );
}
