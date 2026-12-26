"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import type { Project } from "@/lib/queries/projects/useProjects";
import {
  useProjectMemberAddAccess,
  useProjectMembersQuery,
} from "@/lib/queries/projects/useProjectMembers";
import { useProjectManagementAccess } from "@/lib/queries/projects/useProjectSettings";
import ProjectMembers from "./members/ProjectMembers";
import ProjectSettings from "./ProjectSettings";
import ProjectOverviewDashboard from "./overview/ProjectOverviewDashboard";
import ProjectOverviewHeader from "./overview/ProjectOverviewHeader";
import { buildMemberDirectoryMap } from "./overview/project-overview.utils";

export type ProjectTab = "overview" | "members" | "settings" | "teams";

const VALID_TABS: readonly ProjectTab[] = [
  "overview",
  "members",
  "settings",
  "teams",
];

export function resolveTabFromPathname(
  pathname: string,
  projectId: string,
): ProjectTab | null {
  const clean = pathname.replace(/\/+$/, "");
  for (const prefix of [
    `/projects/${encodeURIComponent(projectId)}/`,
    `/projects/${projectId}/`,
  ]) {
    const idx = clean.indexOf(prefix);
    if (idx !== -1) {
      const rest = clean.slice(idx + prefix.length);
      if ((VALID_TABS as readonly string[]).includes(rest)) {
        return rest as ProjectTab;
      }
    }
  }
  return null;
}

export function syncProjectTabUrl(projectId: string, nextTab: ProjectTab) {
  if (typeof window === "undefined") return;
  const pathname = window.location.pathname;
  const encodedMarker = `/projects/${encodeURIComponent(projectId)}`;
  const rawMarker = `/projects/${projectId}`;
  const marker = pathname.includes(encodedMarker)
    ? encodedMarker
    : pathname.includes(rawMarker)
      ? rawMarker
      : null;
  if (!marker) return;
  const idx = pathname.indexOf(marker);
  const basePath = pathname.slice(0, idx + marker.length);
  const targetPath = `${basePath}/${nextTab}${window.location.search}${window.location.hash}`;
  const currentFull = `${pathname}${window.location.search}${window.location.hash}`;
  if (currentFull !== targetPath) {
    // Preserve Next.js history.state during in-page tab switches so AdminLayout
    // (which keys page content by usePathname()) does not remount ProjectOverview or close modals.
    window.history.replaceState(window.history.state, "", targetPath);
  }
  window.dispatchEvent(
    new CustomEvent("continuum:project-tab-sync", {
      detail: { projectId, tab: nextTab },
    }),
  );
}

export default function ProjectOverview({
  project,
  showTeams = false,
  teamPanel,
  initialTab = "overview",
  activeTab,
  onTabChange,
  canDeleteProject,
  onProjectDeleted,
}: {
  project: Project;
  showTeams?: boolean;
  teamPanel?: ReactNode;
  initialTab?: ProjectTab;
  activeTab?: ProjectTab;
  onTabChange?: (tab: ProjectTab) => void;
  canDeleteProject?: boolean;
  onProjectDeleted?: () => void;
}) {
  const t = useTranslations("projects");
  const memberLabels = useTranslations("projectMembers");
  const management = useProjectManagementAccess(
    project.organizationId,
    project.id,
    project.status === "ACTIVE",
  );
  // This existing endpoint uses the same project.members.add guard as the command.
  const memberAddAccess = useProjectMemberAddAccess(
    project.organizationId,
    project.id,
    project.status === "ACTIVE",
  );
  const canAddMembers =
    project.status === "ACTIVE" && memberAddAccess.isSuccess;

  const hasProjectMemberCount =
    typeof project.activeMemberCount === "number";

  const [internalTab, setInternalTab] = useState<ProjectTab>(
    initialTab === "teams" && !showTeams ? "overview" : initialTab,
  );
  const normalizedInitialTab: ProjectTab =
    initialTab === "teams" && !showTeams ? "overview" : initialTab;
  const [prevInitialTab, setPrevInitialTab] =
    useState<ProjectTab>(normalizedInitialTab);
  if (prevInitialTab !== normalizedInitialTab) {
    setPrevInitialTab(normalizedInitialTab);
    setInternalTab(normalizedInitialTab);
  }
  const currentTab = activeTab ?? internalTab;
  const tab: ProjectTab =
    currentTab === "teams" && !showTeams ? "overview" : currentTab;

  const memberSummary = useProjectMembersQuery(
    project.organizationId,
    project.id,
    { page: 1, pageSize: 1, status: "ACTIVE" },
    { enabled: !hasProjectMemberCount, staleTime: 15_000 },
  );

  const memberPreview = useProjectMembersQuery(
    project.organizationId,
    project.id,
    { page: 1, pageSize: 6, status: "ACTIVE" },
    {
      enabled:
        tab === "overview" && (canAddMembers || management.canAccessSettings),
      staleTime: 15_000,
    },
  );

  const activeMemberTotal =
    project.activeMemberCount ??
    (memberSummary.isPending || memberSummary.isError
      ? undefined
      : memberSummary.data?.pagination.totalItems);

  const memberMap = useMemo(
    () =>
      buildMemberDirectoryMap(
        memberPreview.data?.data ?? memberSummary.data?.data,
      ),
    [memberPreview.data?.data, memberSummary.data?.data],
  );
  const memberList = useMemo(() => Array.from(memberMap.values()), [memberMap]);

  const setTab = (next: ProjectTab) => {
    setInternalTab(next);
    onTabChange?.(next);
    syncProjectTabUrl(project.id, next);
  };

  useEffect(() => {
    syncProjectTabUrl(project.id, tab);
  }, [project.id, tab]);

  useEffect(() => {
    const handlePopState = () => {
      const fromUrl = resolveTabFromPathname(
        window.location.pathname,
        project.id,
      );
      if (fromUrl) {
        setInternalTab(fromUrl);
        onTabChange?.(fromUrl);
      }
    };
    const handleCustomTabChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{ projectId?: string; tab?: ProjectTab }>
      ).detail;
      if (
        detail?.projectId === project.id &&
        detail.tab &&
        (VALID_TABS as readonly string[]).includes(detail.tab)
      ) {
        event.preventDefault();
        setInternalTab(detail.tab);
        onTabChange?.(detail.tab);
        syncProjectTabUrl(project.id, detail.tab);
      }
    };
    window.addEventListener("popstate", handlePopState);
    window.addEventListener(
      "continuum:project-tab-change",
      handleCustomTabChange,
    );
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener(
        "continuum:project-tab-change",
        handleCustomTabChange,
      );
    };
  }, [project.id, onTabChange]);

  const [showAddModal, setShowAddModal] = useState(false);

  if (tab === "settings" && !management.canAccessSettings) {
    return (
      <ProjectSettings
        project={project}
        canDeleteProject={canDeleteProject}
        onDeleted={onProjectDeleted}
      />
    );
  }

  const isSettings = tab === "settings";

  return (
    <div
      className={`@container min-w-0 ${isSettings ? "mx-auto max-w-200" : "space-y-5"}`}
    >
      <nav
        aria-label={t("breadcrumb")}
        className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400"
      >
        <ol className="flex min-w-0 items-center gap-1.5">
          <li>
            <Link
              href="/projects"
              className="font-medium text-gray-500 transition-colors hover:text-brand-600 dark:text-gray-400 dark:hover:text-brand-400"
            >
              {t("title")}
            </Link>
          </li>
          <li aria-hidden="true" className="text-gray-300 dark:text-gray-600">
            /
          </li>
          {isSettings ? (
            <>
              <li className="min-w-0 truncate">
                <Link
                  href={`/projects/${encodeURIComponent(project.id)}/overview`}
                  className="font-medium text-gray-500 transition-colors hover:text-brand-600 dark:text-gray-400 dark:hover:text-brand-400"
                >
                  {project.name}
                </Link>
              </li>
              <li aria-hidden="true" className="text-gray-300 dark:text-gray-600">
                /
              </li>
              <li
                aria-current="page"
                className="shrink-0 font-semibold text-gray-800 dark:text-white/90"
              >
                {t("settings")}
              </li>
            </>
          ) : (
            <li className="truncate font-semibold text-gray-800 dark:text-white/90">
              {project.name}
            </li>
          )}
        </ol>
      </nav>

      {isSettings ? (
        <h1 className="mt-3 mb-8 text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl dark:text-white/95">
          {t("settingsPanel.title")}
        </h1>
      ) : (
        <ProjectOverviewHeader
          project={project}
          showOverviewMeta={tab === "overview"}
          canAddMembers={canAddMembers}
          activeMemberTotal={activeMemberTotal}
          membersLoading={!hasProjectMemberCount && memberSummary.isPending}
          members={memberList}
          onOpenMembers={() => setTab("members")}
          onAddMember={() => {
            setTab("members");
            setShowAddModal(true);
          }}
        />
      )}

      {tab === "overview" && (
        <section aria-label={t("overview")} className="min-w-0">
          <ProjectOverviewDashboard
            projectId={project.id}
            memberMap={memberMap}
          />
        </section>
      )}

      {tab === "members" && (
        <section aria-label={memberLabels("title")}>
          <ProjectMembers
            projectId={project.id}
            showAddButton={false}
            addModalOpen={showAddModal}
            onOpenAdd={() => setShowAddModal(true)}
            onCloseAdd={() => setShowAddModal(false)}
          />
        </section>
      )}

      {isSettings && (
        <section aria-label={t("settings")}>
          <ProjectSettings
            project={project}
            canDeleteProject={canDeleteProject}
            onDeleted={onProjectDeleted}
          />
        </section>
      )}

      {showTeams && tab === "teams" && (
        <section aria-label={t("teams")} tabIndex={0} className="min-w-0">
          {teamPanel}
        </section>
      )}
    </div>
  );
}
