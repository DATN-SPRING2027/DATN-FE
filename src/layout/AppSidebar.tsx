"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { LayoutGroup, motion } from "motion/react";
import { useHydratedReducedMotion } from "@/components/ui/button/buttonMotion";
import { useOrganizationOptionsQuery } from "@/lib/queries/auth/useAccountOnboarding";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import {
  useProjectQuery,
  useProjectsQuery,
  type Project,
} from "@/lib/queries/projects/useProjects";
import { useProjectManagementAccess } from "@/lib/queries/projects/useProjectSettings";
import { useKnowledgeGapAvailabilityQuery } from "@/lib/queries/knowledge-gap/useKnowledgeGaps";
import { isAccessOrResourceUnavailableError } from "@/lib/api-client";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useSidebar } from "@/context/SidebarContext";
import {
  AlertIcon,
  BookOpenIcon,
  BoxCubeIcon,
  CalenderIcon,
  ChatIcon,
  ChevronDownIcon,
  DocsIcon,
  FileIcon,
  FolderIcon,
  GridIcon,
  GroupIcon,
  HandShakeIcon,
  PlugInIcon,
  SettingsIcon,
  ShootingStarIcon,
  TaskIcon,
  VideoIcon,
} from "@/icons/index";
import {
  HANDOVER_NAV_SYNC_EVENT,
  dispatchHandoverSectionChange,
  getAllowedHandoverSections,
  type HandoverParticipantSection,
  type HandoverSidebarSyncPayload,
} from "@/components/handover/handover-section-nav";
import { useTranslations } from "next-intl";
import { tr } from "@/i18n/tr";
import { cn } from "@/utils";
import { isSidebarPathActive } from "@/utils/sidebar-active";
import { canReadOrganizationMemberships } from "@/lib/queries/organization-memberships/organization-membership-permissions";
import { useClientStateStore } from "@/stores/client-state";
import SidebarAccountFooter from "./SidebarAccountFooter";
import SidebarOrganizationSwitcher from "./SidebarOrganizationSwitcher";
import SidebarProjectSwitcher from "./SidebarProjectSwitcher";

type SidebarNavItemKey =
  | "overview"
  | "projects"
  | "chat"
  | "knowledge"
  | "aiSearch"
  | "members"
  | "integrations"
  | "settings";

type SidebarNavItem = {
  readonly key: SidebarNavItemKey;
  readonly path?: string;
  readonly icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  readonly viewBox: string;
};

const primaryItems: readonly SidebarNavItem[] = [
  { key: "overview", path: "/dashboard", icon: GridIcon, viewBox: "1.5 1.5 21 21" },
  { key: "projects", path: "/projects", icon: FolderIcon, viewBox: "-2 -3 24 24" },
  { key: "chat", path: "/chat", icon: ChatIcon, viewBox: "1 1.1 22 22" },
  { key: "knowledge", path: "/knowledge", icon: BookOpenIcon, viewBox: "0.5 1.5 23 23" },
  { key: "aiSearch", path: "/ai-chat", icon: ShootingStarIcon, viewBox: "0.5 -0.8 23 23" },
];

const administrationItems: readonly SidebarNavItem[] = [
  { key: "members", path: "/organization/members", icon: GroupIcon, viewBox: "0.5 0.5 23 23" },
  { key: "integrations", path: "/organization/integrations", icon: PlugInIcon, viewBox: "0.5 0.5 23 23" },
  { key: "settings", path: "/organization/settings", icon: SettingsIcon, viewBox: "0 0 24 24" },
];

const DEFAULT_WIDTH = 256;
const MIN_WIDTH = 180;
const MAX_WIDTH = 420;
const COLLAPSED_WIDTH = 64;
const COLLAPSE_SNAP_WIDTH = 140;
// Last-resort full reload for a router transition that never settles. It must stay
// well above a slow but healthy navigation: reloading drops the query cache and
// makes the wait longer.
export const SIDEBAR_NAV_WATCHDOG_MS = 12_000;

function isSafeInternalHref(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

function defaultHardNavigate(href: string): void {
  if (typeof window !== "undefined" && isSafeInternalHref(href)) {
    window.location.assign(href);
  }
}

function isPlainLeftClick(
  event: React.MouseEvent<HTMLAnchorElement | HTMLElement>,
): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

function stripQueryAndHash(href: string): string {
  const queryIdx = href.indexOf("?");
  const hashIdx = href.indexOf("#");
  const endIdx =
    queryIdx === -1
      ? hashIdx
      : hashIdx === -1
        ? queryIdx
        : Math.min(queryIdx, hashIdx);
  return endIdx === -1 ? href : href.slice(0, endIdx);
}

function safeClampWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_WIDTH;
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));
}

function isKnowledgeRoute(pathname: string): boolean {
  return pathname === "/knowledge" || pathname.startsWith("/knowledge/");
}

function isInPlaceProjectSwitchRoute(pathname: string): boolean {
  return (
    pathname === "/workspace" ||
    pathname.startsWith("/workspace/") ||
    isKnowledgeRoute(pathname)
  );
}

function hasReachedPendingTarget(
  targetHref: string,
  livePathname: string,
  liveSearch: string,
): boolean {
  const expectedPathname = stripQueryAndHash(targetHref);
  if (livePathname !== expectedPathname) return false;
  const queryIdx = targetHref.indexOf("?");
  if (queryIdx === -1) return true;
  const hashIdx = targetHref.indexOf("#", queryIdx);
  const rawTargetQuery =
    hashIdx === -1
      ? targetHref.slice(queryIdx + 1)
      : targetHref.slice(queryIdx + 1, hashIdx);
  const expectedParams = new URLSearchParams(rawTargetQuery);
  const liveParams = new URLSearchParams(liveSearch);
  for (const [key, value] of expectedParams.entries()) {
    if (liveParams.get(key) !== value) return false;
  }
  return true;
}

function resolveProjectSwitchDestination(
  pathname: string,
  nextProjectId: string,
): string {
  const encodedId = encodeURIComponent(nextProjectId);
  if (pathname === "/workspace" || pathname.startsWith("/workspace/")) {
    return `/workspace?projectId=${encodedId}`;
  }
  if (isKnowledgeRoute(pathname)) {
    return `/knowledge?projectId=${encodedId}`;
  }
  const match = /^\/projects\/([^/]+)(?:\/([^/?#]+))?/.exec(pathname);
  const currentProjectId = match?.[1];
  const subSection = match?.[2];

  if (
    currentProjectId &&
    currentProjectId !== "new" &&
    (subSection === "overview" ||
      subSection === "members" ||
      subSection === "work" ||
      subSection === "work-notes" ||
      subSection === "documents" ||
      subSection === "meetings" ||
      subSection === "work-reports" ||
      subSection === "knowledge-gaps" ||
      subSection === "teams" ||
      subSection === "handover" ||
      subSection === "settings")
  ) {
    return `/projects/${encodedId}/${subSection}`;
  }

  return `/projects/${encodedId}/overview`;
}

function ProjectSettingsNavigation({
  organizationId,
  projectId,
  active,
  children,
}: {
  organizationId: string;
  projectId: string;
  active: boolean;
  children: ReactNode;
}) {
  const access = useProjectManagementAccess(organizationId, projectId, active);
  return access.canAccessSettings ? children : null;
}

function ProjectKnowledgeGapNavigation({
  projectId,
  active,
  children,
}: {
  projectId: string;
  active: boolean;
  children: ReactNode;
}) {
  const availability = useKnowledgeGapAvailabilityQuery(projectId, active);
  return availability.data?.features?.KNOWLEDGE_GAP === true ? children : null;
}

type AppSidebarProps = {
  onHardNavigate?: (href: string) => void;
};

const AppSidebar: React.FC<AppSidebarProps> = ({
  onHardNavigate = defaultHardNavigate,
}) => {
  const {
    isExpanded,
    isMobileOpen,
    sidebarWidth,
    isResizing,
    setIsExpanded,
    setSidebarWidth,
    setIsResizing,
    resetSidebarWidth,
    toggleMobileSidebar,
  } = useSidebar();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("sidebar");
  const prefersReducedMotion = useHydratedReducedMotion();
  const currentUser = useCurrentUserQuery();
  const visibleUser = isAccessOrResourceUnavailableError(currentUser.error)
    ? undefined
    : currentUser.data;
  const organizationId = visibleUser?.organizationId;
  const organizations = useOrganizationOptionsQuery(Boolean(currentUser.data));
  const organizationName = organizations.data?.find(
    (organization) => organization.id === organizationId,
  )?.name;

  // Mutual exclusion between Organization selector and Project selector (Rule 11)
  const [openSelector, setOpenSelector] = useState<
    "organization" | "project" | null
  >(null);
  const [collapsedGroups, setCollapsedGroups] = useState<{
    project: boolean;
    organization: boolean;
    administration: boolean;
  }>({
    project: false,
    organization: false,
    administration: false,
  });
  const toggleGroup = (group: "project" | "organization" | "administration") => {
    setCollapsedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  // Smooth hover pill + optimistic active indicator state
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [pendingNav, setPendingNav] = useState<{
    fromPathname: string;
    targetHref: string;
    itemId: string;
    stuckSince: number;
  } | null>(null);
  const pendingTargetPathname = pendingNav
    ? stripQueryAndHash(pendingNav.targetHref)
    : null;
  const isPendingOnCurrentRoute = Boolean(
    pendingNav &&
      pendingNav.fromPathname === pathname &&
      (pendingNav.targetHref.includes("?") ||
        pendingTargetPathname !== pathname),
  );
  const activePendingItemId =
    isPendingOnCurrentRoute && !pendingNav?.itemId.startsWith("aux:")
      ? pendingNav!.itemId
      : null;

  useEffect(() => {
    if (!pendingNav) return;
    const expectedPathname = stripQueryAndHash(pendingNav.targetHref);
    const targetHasQuery = pendingNav.targetHref.includes("?");
    if (
      pathname !== pendingNav.fromPathname ||
      (!targetHasQuery && pathname === expectedPathname)
    ) {
      return;
    }
    const elapsedMs = Math.max(0, Date.now() - pendingNav.stuckSince);
    const remainingMs = Math.max(450, SIDEBAR_NAV_WATCHDOG_MS - elapsedMs);
    const timerId = window.setTimeout(() => {
      const livePathname =
        typeof window !== "undefined" ? window.location.pathname : pathname;
      const liveSearch =
        typeof window !== "undefined" ? window.location.search : "";
      const alreadyReachedTarget = hasReachedPendingTarget(
        pendingNav.targetHref,
        livePathname,
        liveSearch,
      );
      if (!alreadyReachedTarget && isSafeInternalHref(pendingNav.targetHref)) {
        onHardNavigate(pendingNav.targetHref);
      } else {
        setPendingNav(null);
      }
    }, remainingMs);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [onHardNavigate, pathname, pendingNav]);

  const projectRouteMatch = /^\/projects\/([^/]+)/.exec(pathname);
  const rawProjectSegment = projectRouteMatch?.[1]
    ? decodeURIComponent(projectRouteMatch[1])
    : null;
  const activeProjectIdFromPath =
    rawProjectSegment && rawProjectSegment !== "new"
      ? rawProjectSegment
      : null;

  const projectsQuery = useProjectsQuery(
    organizationId ?? "",
    {
      page: 1,
      pageSize: 20,
      status: "ACTIVE",
    },
    {
      enabled: Boolean(organizationId),
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  );

  const sidebarProjects = useMemo(() => {
    if (!organizationId) return [];
    const list = projectsQuery.data?.data ?? [];
    return list.filter(
      (project) =>
        !project.organizationId || project.organizationId === organizationId,
    );
  }, [organizationId, projectsQuery.data?.data]);

  const selectedProjectByOrg = useClientStateStore(
    (state) => state.selectedProjectByOrg,
  );
  const setSelectedProjectForOrg = useClientStateStore(
    (state) => state.setSelectedProjectForOrg,
  );

  const activeProjectFromPage = useMemo(
    () =>
      activeProjectIdFromPath
        ? (sidebarProjects.find(
            (project) => project.id === activeProjectIdFromPath,
          ) ?? null)
        : null,
    [activeProjectIdFromPath, sidebarProjects],
  );
  const needsDirectActiveProject = Boolean(
    organizationId &&
      activeProjectIdFromPath &&
      projectsQuery.isSuccess &&
      !activeProjectFromPage,
  );
  const directActiveProjectQuery = useProjectQuery(
    organizationId ?? "",
    needsDirectActiveProject ? (activeProjectIdFromPath ?? "") : "",
  );
  const directActiveProject = isAccessOrResourceUnavailableError(
    directActiveProjectQuery.error,
  )
    ? null
    : (directActiveProjectQuery.data ?? null);
  const activeProjectFromPath = activeProjectFromPage ?? directActiveProject;
  const switcherProjects = useMemo(() => {
    if (
      !directActiveProject ||
      sidebarProjects.some((project) => project.id === directActiveProject.id)
    ) {
      return sidebarProjects;
    }
    return [directActiveProject, ...sidebarProjects];
  }, [directActiveProject, sidebarProjects]);

  useEffect(() => {
    if (organizationId && activeProjectFromPath) {
      setSelectedProjectForOrg(organizationId, activeProjectFromPath.id);
    }
  }, [activeProjectFromPath, organizationId, setSelectedProjectForOrg]);

  const activeProject = useMemo<Project | null>(() => {
    if (!organizationId || switcherProjects.length === 0) return null;
    if (activeProjectFromPath) return activeProjectFromPath;
    const rememberedId = selectedProjectByOrg[organizationId];
    if (rememberedId) {
      const remembered = switcherProjects.find(
        (project) => project.id === rememberedId,
      );
      if (remembered) return remembered;
    }
    return switcherProjects[0] ?? null;
  }, [
    activeProjectFromPath,
    organizationId,
    selectedProjectByOrg,
    switcherProjects,
  ]);

  const [syncedProjectTab, setSyncedProjectTab] = useState<{
    pathnameAtSync: string;
    projectId: string;
    tab: "overview" | "members" | "settings";
  } | null>(null);
  const [handoverNav, setHandoverNav] =
    useState<HandoverSidebarSyncPayload | null>(null);
  const [isHandoverDropdownOpen, setIsHandoverDropdownOpen] = useState(true);

  useEffect(() => {
    const handleHandoverNavSync = (event: Event) => {
      const detail = (
        event as CustomEvent<HandoverSidebarSyncPayload | null>
      ).detail;
      setHandoverNav(detail ?? null);
      if (detail) {
        setIsHandoverDropdownOpen(true);
      }
    };
    window.addEventListener(HANDOVER_NAV_SYNC_EVENT, handleHandoverNavSync);
    return () => {
      window.removeEventListener(
        HANDOVER_NAV_SYNC_EVENT,
        handleHandoverNavSync,
      );
    };
  }, []);

  useEffect(() => {
    const handleProjectTabSync = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          projectId?: string;
          tab?: string;
        }>
      ).detail;
      if (
        detail?.projectId &&
        (detail.tab === "overview" ||
          detail.tab === "members" ||
          detail.tab === "settings")
      ) {
        setSyncedProjectTab({
          pathnameAtSync: pathname,
          projectId: detail.projectId,
          tab: detail.tab,
        });
      }
    };
    window.addEventListener("continuum:project-tab-sync", handleProjectTabSync);
    return () => {
      window.removeEventListener(
        "continuum:project-tab-sync",
        handleProjectTabSync,
      );
    };
  }, [pathname]);

  const [fallbackWidth, setFallbackWidth] = useState(DEFAULT_WIDTH);
  const [fallbackExpanded, setFallbackExpanded] = useState<boolean | null>(null);
  const [fallbackIsResizing, setFallbackIsResizing] = useState(false);
  const cleanupResizeRef = useRef<(() => void) | null>(null);

  const resolvedExpandedWidth = safeClampWidth(
    sidebarWidth ?? fallbackWidth,
  );
  const resolvedIsExpanded =
    typeof setIsExpanded === "function"
      ? isExpanded
      : (fallbackExpanded ?? isExpanded);
  const activeIsResizing = isResizing ?? fallbackIsResizing;

  const updateExpanded = useCallback(
    (nextExpanded: boolean) => {
      if (typeof setIsExpanded === "function") {
        setIsExpanded(nextExpanded);
      } else {
        setFallbackExpanded(nextExpanded);
      }
    },
    [setIsExpanded],
  );

  const updateWidth = useCallback(
    (nextWidth: number) => {
      const clamped = safeClampWidth(nextWidth);
      if (typeof setSidebarWidth === "function") {
        setSidebarWidth(clamped);
      } else {
        setFallbackWidth(clamped);
      }
    },
    [setSidebarWidth],
  );

  const updateResizing = useCallback(
    (nextResizing: boolean) => {
      if (typeof setIsResizing === "function") {
        setIsResizing(nextResizing);
      } else {
        setFallbackIsResizing(nextResizing);
      }
    },
    [setIsResizing],
  );

  // Do NOT expand on mouse hover; only show text labels when expanded (dragged >= 140px) or on mobile drawer
  const isExpandedView = resolvedIsExpanded || isMobileOpen;
  const currentWidthPx = isExpandedView
    ? resolvedExpandedWidth
    : COLLAPSED_WIDTH;

  useEffect(() => {
    const handleWorkspaceProjectSync = (event: Event) => {
      const nextId = (
        event as CustomEvent<{ projectId?: string }>
      ).detail?.projectId;
      if (nextId && organizationId) {
        setSelectedProjectForOrg(organizationId, nextId);
      }
    };
    window.addEventListener(
      "continuum:workspace-project-sync",
      handleWorkspaceProjectSync,
    );
    return () => {
      window.removeEventListener(
        "continuum:workspace-project-sync",
        handleWorkspaceProjectSync,
      );
    };
  }, [organizationId, setSelectedProjectForOrg]);

  const handleSelectProject = useCallback(
    (project: Project) => {
      if (organizationId) {
        setSelectedProjectForOrg(organizationId, project.id);
      }
      if (
        typeof window !== "undefined" &&
        isInPlaceProjectSwitchRoute(pathname)
      ) {
        window.dispatchEvent(
          new CustomEvent("continuum:workspace-project-switch", {
            detail: { projectId: project.id },
          }),
        );
      }
      const destination = resolveProjectSwitchDestination(pathname, project.id);
      if (
        stripQueryAndHash(destination) !== pathname ||
        destination.includes("?")
      ) {
        const now = Date.now();
        setPendingNav((prev) => ({
          fromPathname: pathname,
          targetHref: destination,
          itemId: `aux:${destination}`,
          stuckSince:
            prev && prev.fromPathname === pathname ? prev.stuckSince : now,
        }));
      }
      if (typeof router.push === "function") {
        router.push(destination);
      } else {
        router.replace(destination);
      }
    },
    [organizationId, pathname, router, setSelectedProjectForOrg],
  );

  const handleResizeMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      setOpenSelector(null);

      cleanupResizeRef.current?.();
      updateResizing(true);

      const previousCursor = document.body.style.cursor;
      const previousUserSelect = document.body.style.userSelect;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      let expandedState = resolvedIsExpanded;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const isRtl = document.documentElement.dir === "rtl";
        const rawWidth = isRtl
          ? window.innerWidth - moveEvent.clientX
          : moveEvent.clientX;

        if (rawWidth < COLLAPSE_SNAP_WIDTH) {
          if (expandedState) {
            expandedState = false;
            updateExpanded(false);
          }
          return;
        }

        if (!expandedState) {
          expandedState = true;
          updateExpanded(true);
        }
        updateWidth(rawWidth);
      };

      const cleanup = () => {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = previousCursor;
        document.body.style.userSelect = previousUserSelect;
        updateResizing(false);
        cleanupResizeRef.current = null;
      };

      const handleMouseUp = () => {
        cleanup();
      };

      cleanupResizeRef.current = cleanup;
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    },
    [
      resolvedIsExpanded,
      updateExpanded,
      updateResizing,
      updateWidth,
    ],
  );

  const handleResizeDoubleClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof resetSidebarWidth === "function") {
        resetSidebarWidth();
      } else {
        updateExpanded(true);
        updateWidth(DEFAULT_WIDTH);
      }
    },
    [resetSidebarWidth, updateExpanded, updateWidth],
  );

  const handleResizeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const step = 16;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (resolvedIsExpanded && resolvedExpandedWidth - step < MIN_WIDTH) {
          updateExpanded(false);
        } else if (resolvedIsExpanded) {
          updateWidth(resolvedExpandedWidth - step);
        }
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (!resolvedIsExpanded) {
          updateExpanded(true);
          updateWidth(MIN_WIDTH);
        } else {
          updateWidth(resolvedExpandedWidth + step);
        }
      } else if (event.key === "Home") {
        event.preventDefault();
        updateExpanded(false);
      } else if (event.key === "End") {
        event.preventDefault();
        updateExpanded(true);
        updateWidth(MAX_WIDTH);
      }
    },
    [resolvedExpandedWidth, resolvedIsExpanded, updateExpanded, updateWidth],
  );

  useEffect(() => {
    return () => {
      cleanupResizeRef.current?.();
    };
  }, []);

  const isInActiveProjectSectionView = useMemo(() => {
    if (!activeProject || activeProjectIdFromPath !== activeProject.id) {
      return false;
    }
    const projectBasePath = `/projects/${activeProject.id}`;
    const encodedBasePath = `/projects/${encodeURIComponent(activeProject.id)}`;
    return [projectBasePath, encodedBasePath].some(
      (base) =>
        pathname === base ||
        pathname === `${base}/overview` ||
        pathname.startsWith(`${base}/overview/`) ||
        pathname === `${base}/members` ||
        pathname.startsWith(`${base}/members/`) ||
        pathname === `${base}/settings` ||
        pathname.startsWith(`${base}/settings/`) ||
        pathname === `${base}/teams` ||
        pathname.startsWith(`${base}/teams/`),
    );
  }, [activeProject, activeProjectIdFromPath, pathname]);

  const handleNavLinkClick = useCallback(
    (
      event: React.MouseEvent<HTMLAnchorElement>,
      options: {
        itemId: string;
        targetHref: string;
        isCurrentlyActive: boolean;
        projectTab?: "overview" | "members" | "settings";
      },
    ) => {
      setOpenSelector(null);
      if (!isPlainLeftClick(event)) {
        return;
      }

      // Switch in-place via CustomEvent only when Next.js pathname already equals targetHref
      // (e.g. user loaded /overview, switched in-page to Members via syncProjectTabUrl, and
      // now clicks Overview back where canonicalUrl is still /overview). For all distinct
      // routes, let <Link> run a real Next.js navigation so FlightRouterState stays synced.
      if (
        options.projectTab &&
        activeProject &&
        isInActiveProjectSectionView &&
        stripQueryAndHash(options.targetHref) === pathname &&
        !options.isCurrentlyActive
      ) {
        const tabEvent = new CustomEvent("continuum:project-tab-change", {
          detail: {
            projectId: activeProject.id,
            tab: options.projectTab,
          },
          cancelable: true,
        });
        const handledInPlace = !window.dispatchEvent(tabEvent);
        if (handledInPlace) {
          event.preventDefault();
          setPendingNav(null);
          setSyncedProjectTab({
            pathnameAtSync: pathname,
            projectId: activeProject.id,
            tab: options.projectTab,
          });
          if (isMobileOpen && typeof toggleMobileSidebar === "function") {
            toggleMobileSidebar();
          }
          return;
        }
      }

      if (options.isCurrentlyActive) {
        setPendingNav(null);
        return;
      }

      if (
        activePendingItemId === options.itemId &&
        isSafeInternalHref(options.targetHref)
      ) {
        // Already on its way: a repeated click must not restart or reload it.
        event.preventDefault();
        return;
      }

      const now = Date.now();
      setPendingNav((prev) => ({
        fromPathname: pathname,
        targetHref: options.targetHref,
        itemId: options.itemId,
        stuckSince:
          prev && prev.fromPathname === pathname ? prev.stuckSince : now,
      }));
    },
    [
      activePendingItemId,
      activeProject,
      isInActiveProjectSectionView,
      isMobileOpen,
      pathname,
      toggleMobileSidebar,
    ],
  );

  const handleAsideAuxLinkClick = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      if (event.defaultPrevented || !isPlainLeftClick(event)) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!anchor || anchor.hasAttribute("data-motion-indicator")) return;
      if (anchor.target && anchor.target !== "_self") return;
      const rawHref = anchor.getAttribute("href");
      if (!rawHref || !isSafeInternalHref(rawHref)) return;
      const destPathname = stripQueryAndHash(rawHref);
      if (destPathname === pathname && !rawHref.includes("?")) return;

      const auxItemId = `aux:${rawHref}`;
      if (isPendingOnCurrentRoute && pendingNav?.itemId === auxItemId) {
        event.preventDefault();
        return;
      }
      const now = Date.now();
      setPendingNav((prev) => ({
        fromPathname: pathname,
        targetHref: rawHref,
        itemId: auxItemId,
        stuckSince:
          prev && prev.fromPathname === pathname ? prev.stuckSince : now,
      }));
    },
    [isPendingOnCurrentRoute, pathname, pendingNav?.itemId],
  );

  const canViewMembers = canReadOrganizationMemberships(visibleUser);
  const hasActiveOrganizationContext = Boolean(
    visibleUser &&
      visibleUser.context !== "ACCOUNT" &&
      visibleUser.organizationId,
  );
  const visiblePrimaryItems = primaryItems.filter(
    (item) => item.key !== "overview" || canViewMembers,
  );
  const visibleAdministrationItems = administrationItems.filter((item) => {
    if (!hasActiveOrganizationContext) return false;
    if (item.key === "members" || item.key === "settings") {
      return canViewMembers;
    }
    return true;
  });

  const projectSubItems = useMemo(() => {
    if (!activeProject) return [];
    const projectBasePath = `/projects/${activeProject.id}`;
    const projectOverviewPath = `${projectBasePath}/overview`;
    const projectMembersPath = `${projectBasePath}/members`;
    const projectWorkPath = `${projectBasePath}/work`;
    const projectWorkNotesPath = `${projectBasePath}/work-notes`;
    const projectDocumentsPath = `${projectBasePath}/documents`;
    const projectWorkReportsPath = `${projectBasePath}/work-reports`;
    const projectKnowledgeGapsPath = `${projectBasePath}/knowledge-gaps`;
    const projectHandoverPath = `${projectBasePath}/handover`;
    const projectMeetingsPath = `${projectBasePath}/meetings`;
    const projectSettingsPath = `${projectBasePath}/settings`;

    const isThisProjectInPath = activeProjectIdFromPath === activeProject.id;
    const isProjectWorkActive =
      isThisProjectInPath &&
      (pathname === projectWorkPath ||
        pathname.startsWith(`${projectWorkPath}/`));
    const isProjectWorkNotesActive =
      isThisProjectInPath &&
      (pathname === projectWorkNotesPath ||
        pathname.startsWith(`${projectWorkNotesPath}/`));
    const isProjectDocumentsActive =
      isThisProjectInPath &&
      (pathname === projectDocumentsPath ||
        pathname.startsWith(`${projectDocumentsPath}/`));
    const isProjectWorkReportsActive =
      isThisProjectInPath &&
      (pathname === projectWorkReportsPath ||
        pathname.startsWith(`${projectWorkReportsPath}/`));
    const isProjectKnowledgeGapsActive =
      isThisProjectInPath &&
      (pathname === projectKnowledgeGapsPath ||
        pathname.startsWith(`${projectKnowledgeGapsPath}/`));
    const isProjectHandoverActive =
      isThisProjectInPath &&
      (pathname === projectHandoverPath ||
        pathname.startsWith(`${projectHandoverPath}/`));
    const isProjectMeetingsActive =
      isThisProjectInPath &&
      (pathname === projectMeetingsPath ||
        pathname.startsWith(`${projectMeetingsPath}/`));
    const activeSyncedTab =
      isThisProjectInPath &&
      syncedProjectTab?.pathnameAtSync === pathname &&
      syncedProjectTab.projectId === activeProject.id &&
      !isProjectWorkActive &&
      !isProjectWorkNotesActive &&
      !isProjectDocumentsActive &&
      !isProjectWorkReportsActive &&
      !isProjectKnowledgeGapsActive &&
      !isProjectHandoverActive &&
      !isProjectMeetingsActive
        ? syncedProjectTab.tab
        : null;
    const isProjectMembersActive = isThisProjectInPath
      ? activeSyncedTab
        ? activeSyncedTab === "members"
        : pathname === projectMembersPath ||
          pathname.startsWith(`${projectMembersPath}/`)
      : false;
    const isProjectSettingsActive = isThisProjectInPath
      ? activeSyncedTab
        ? activeSyncedTab === "settings"
        : pathname === projectSettingsPath ||
          pathname.startsWith(`${projectSettingsPath}/`)
      : false;
    const isProjectOverviewActive = isThisProjectInPath
      ? activeSyncedTab
        ? activeSyncedTab === "overview"
        : pathname === projectBasePath ||
          pathname === projectOverviewPath ||
          pathname.startsWith(`${projectOverviewPath}/`)
      : false;

    return [
      {
        key: "overview",
        label: t("items.projectOverview"),
        href: projectOverviewPath,
        isActive: isProjectOverviewActive,
        icon: BoxCubeIcon,
        viewBox: "1.5 1.5 21 21",
        tab: "overview" as const,
      },
      {
        key: "members",
        label: t("items.projectMembers"),
        href: projectMembersPath,
        isActive: isProjectMembersActive,
        icon: GroupIcon,
        viewBox: "0.5 0.5 23 23",
        tab: "members" as const,
      },
      {
        key: "workspace",
        label: t("items.workspace"),
        href: projectWorkPath,
        isActive: isProjectWorkActive,
        icon: TaskIcon,
        viewBox: "0.5 0.5 23 23",
      },
      {
        key: "workNotes",
        label: t("items.projectWorkNotes"),
        href: projectWorkNotesPath,
        isActive: isProjectWorkNotesActive,
        icon: FileIcon,
        viewBox: "1 0.5 23 23",
      },
      {
        key: "documents",
        label: t("items.projectDocuments"),
        href: projectDocumentsPath,
        isActive: isProjectDocumentsActive,
        icon: DocsIcon,
        viewBox: "0.5 0.5 23 23",
      },
      {
        key: "workReports",
        label: t("items.projectWorkReports"),
        href: projectWorkReportsPath,
        isActive: isProjectWorkReportsActive,
        icon: CalenderIcon,
        viewBox: "0 0 24 24",
      },
      {
        key: "knowledgeGaps",
        label: t("items.knowledgeGap"),
        href: projectKnowledgeGapsPath,
        isActive: isProjectKnowledgeGapsActive,
        icon: AlertIcon,
        viewBox: "0 0 24 24",
      },
      {
        key: "handover",
        label: t("items.projectHandover"),
        href: projectHandoverPath,
        isActive: isProjectHandoverActive,
        icon: HandShakeIcon,
        viewBox: "0 0 24 24",
      },
      {
        key: "meetings",
        label: t("items.projectMeetings"),
        href: projectMeetingsPath,
        isActive: isProjectMeetingsActive,
        icon: VideoIcon,
        viewBox: "0.75 0 25 24",
      },
      {
        key: "settings",
        label: t("items.projectSettings"),
        href: projectSettingsPath,
        isActive: isProjectSettingsActive,
        icon: SettingsIcon,
        viewBox: "0 0 24 24",
        tab: "settings" as const,
      },
    ];
  }, [activeProject, activeProjectIdFromPath, pathname, syncedProjectTab, t]);

  const renderMotionIndicators = (
    itemId: string,
    isVisualActive: boolean,
    isPendingActive: boolean,
    isHovered: boolean,
  ) => (
    <>
      {isHovered && (
        <motion.span
          layoutId="sidebar-hover-pill"
          data-testid={`sidebar-hover-pill-${itemId}`}
          aria-hidden="true"
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 520, damping: 36, mass: 0.45 }
          }
          className="pointer-events-none absolute inset-0 z-0 rounded-lg bg-gray-100/90 dark:bg-white/[0.06]"
        />
      )}
      {isVisualActive && (
        <>
          <motion.span
            layoutId="sidebar-active-pill"
            data-testid="sidebar-active-pill"
            aria-hidden="true"
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 420, damping: 32, mass: 0.6 }
            }
            className={cn(
              "pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-lg bg-brand-50/95 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.65)] dark:bg-brand-500/[0.15] dark:shadow-[inset_0_1px_0_0_rgba(117,217,255,0.14)]",
              isPendingActive && "sidebar-item-pending-shimmer",
            )}
          />
          <motion.span
            layoutId="sidebar-active-bar"
            data-testid="sidebar-active-bar"
            aria-hidden="true"
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 420, damping: 32, mass: 0.6 }
            }
            className="pointer-events-none absolute inset-y-1.5 start-0 z-10 w-[3px] rounded-e-full bg-brand-600 shadow-[0_0_8px_rgba(70,95,255,0.55)] dark:bg-brand-400 dark:shadow-[0_0_10px_rgba(117,217,255,0.5)]"
          />
        </>
      )}
    </>
  );

  const renderItem = (item: SidebarNavItem) => {
    const label =
      item.key === "overview" ? t("items.dashboard") : t(`items.${item.key}`);
    const Icon = item.icon;
    const iconViewBox = item.viewBox;
    const itemId = `org:${item.key}`;
    const targetPath = item.path;
    const isItemActive = targetPath
      ? item.key === "projects"
        ? pathname === "/projects" || pathname === "/projects/new"
        : isSidebarPathActive(targetPath, pathname)
      : false;
    const isVisualActive = activePendingItemId
      ? activePendingItemId === itemId
      : isItemActive;
    const isPendingActive = activePendingItemId === itemId && !isItemActive;
    const isHovered = hoveredItemId === itemId && !isVisualActive;

    const resolvedHref =
      "path" in item
        ? item.key === "knowledge" && activeProject
          ? `${item.path}?projectId=${encodeURIComponent(activeProject.id)}`
          : item.path
        : undefined;

    return (
      <li key={item.key}>
        {resolvedHref ? (
          <Link
            href={resolvedHref}
            prefetch={false}
            aria-label={label}
            aria-current={isItemActive ? "page" : undefined}
            aria-busy={isPendingActive ? "true" : undefined}
            data-motion-indicator="true"
            data-active={isVisualActive ? "true" : undefined}
            data-pending={isPendingActive ? "true" : undefined}
            title={!isExpandedView ? label : undefined}
            onMouseEnter={() => {
              setHoveredItemId(itemId);
              router.prefetch?.(resolvedHref);
            }}
            onFocus={() => {
              setHoveredItemId(itemId);
              router.prefetch?.(resolvedHref);
            }}
            onClick={(event) => {
              handleNavLinkClick(event, {
                itemId,
                targetHref: resolvedHref,
                isCurrentlyActive: isItemActive,
              });
            }}
            className={cn(
              "group menu-item h-9 min-h-9 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 focus-visible:outline-none dark:focus-visible:ring-offset-gray-900",
              isVisualActive ? "menu-item-active" : "menu-item-inactive",
              !isExpandedView && "justify-center px-1.5",
            )}
          >
            {renderMotionIndicators(
              itemId,
              isVisualActive,
              isPendingActive,
              isHovered,
            )}
            <span
              aria-hidden="true"
              className={cn(
                "relative z-10 menu-item-icon",
                isVisualActive
                  ? "menu-item-icon-active"
                  : "menu-item-icon-inactive",
              )}
            >
              <Icon
                viewBox={iconViewBox}
                preserveAspectRatio="xMidYMid meet"
                className={cn(
                  "size-[18px] shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  item.key === "settings" && "group-hover:rotate-12",
                  item.key === "aiSearch" &&
                    "group-hover:-rotate-6 group-hover:scale-110",
                )}
              />
            </span>
            {isExpandedView && (
              <span className="relative z-10 menu-item-text flex-1 truncate">
                {label}
              </span>
            )}
          </Link>
        ) : (
          <button
            type="button"
            aria-label={label}
            aria-disabled="true"
            title={
              isExpandedView ? t("comingSoon") : `${label} — ${t("comingSoon")}`
            }
            disabled
            className={cn(
              "group menu-item h-9 min-h-9 cursor-not-allowed text-start text-gray-500 opacity-65 dark:text-gray-400",
              !isExpandedView && "justify-center px-1.5",
            )}
          >
            <span
              aria-hidden="true"
              className="menu-item-icon-inactive menu-item-icon"
            >
              <Icon
                viewBox={iconViewBox}
                preserveAspectRatio="xMidYMid meet"
                className="size-[18px] shrink-0"
              />
            </span>
            {isExpandedView && (
              <span className="menu-item-text truncate">{label}</span>
            )}
          </button>
        )}
      </li>
    );
  };

  return (
    <aside
      onClick={handleAsideAuxLinkClick}
      style={{ width: `${currentWidthPx}px` }}
      className={cn(
        "fixed top-14 bottom-0 start-0 z-40 flex h-[calc(100dvh-3.5rem)] flex-col border-e border-gray-200/90 bg-white px-3 pt-3 text-gray-900 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-100",
        isExpandedView ? "w-64" : "w-16",
        activeIsResizing
          ? "transition-none select-none"
          : "transition-all duration-200 ease-in-out",
        isMobileOpen
          ? "translate-x-0"
          : "-translate-x-full rtl:translate-x-full max-xl:pointer-events-none max-xl:invisible",
        "xl:translate-x-0 xl:rtl:translate-x-0",
      )}
    >
      {/* Context Selectors: Organization Selector -> Project Selector */}
      <div className="shrink-0 space-y-2 pb-3">
        <SidebarOrganizationSwitcher
          isExpandedView={isExpandedView}
          organizationId={organizationId}
          organizationName={organizationName}
          organizations={organizations.data ?? []}
          isLoading={organizations.isLoading}
          isError={organizations.isError}
          onRetry={() => void organizations.refetch()}
          isOpen={openSelector === "organization"}
          onOpenChange={(nextOpen) => {
            setOpenSelector((prev) =>
              nextOpen ? "organization" : prev === "organization" ? null : prev,
            );
          }}
        />
        <SidebarProjectSwitcher
          isExpandedView={isExpandedView}
          organizationName={organizationName}
          projects={switcherProjects}
          activeProject={activeProject}
          isLoading={projectsQuery.isLoading}
          isError={projectsQuery.isError}
          onRetry={() => void projectsQuery.refetch()}
          onSelectProject={handleSelectProject}
          isOpen={openSelector === "project"}
          onOpenChange={(nextOpen) => {
            setOpenSelector((prev) =>
              nextOpen ? "project" : prev === "project" ? null : prev,
            );
          }}
        />
      </div>

      <LayoutGroup id="app-sidebar-nav">
        <div
          onMouseLeave={() => setHoveredItemId(null)}
          className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          {/* Reserve geometry for Project Navigation while active projects load to avoid sidebar CLS */}
          {!activeProject &&
            Boolean(organizationId) &&
            projectsQuery.isLoading && (
              <div
                aria-hidden="true"
                data-testid="sidebar-project-nav-skeleton"
                className="mb-2.5 border-b border-gray-200/80 pb-2.5 dark:border-gray-800/80"
              >
                {isExpandedView && (
                  <div className="mb-1 flex h-4 items-center px-2.5">
                    <span className="continuum-shimmer h-2.5 w-14 rounded-sm" />
                  </div>
                )}
                <div className="flex flex-col gap-0.5">
                  {Array.from(
                    {
                      length:
                        visibleUser &&
                        "roles" in visibleUser &&
                        Array.isArray(visibleUser.roles) &&
                        visibleUser.roles.includes("ADMIN")
                          ? 9
                          : 8,
                    },
                    (_, index) => (
                      <div
                        key={index}
                        className={cn(
                          "flex h-8 min-h-8 items-center gap-2.5 rounded-[6px] px-2.5",
                          !isExpandedView && "justify-center px-1.5",
                        )}
                      >
                        <span className="continuum-shimmer size-[18px] shrink-0 rounded-sm" />
                        {isExpandedView && (
                          <span className="continuum-shimmer h-3 w-24 rounded-sm" />
                        )}
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}

          {/* Current Project Navigation (Only renders for the currently selected project) */}
          {activeProject && (
            <nav
              aria-label={t("projectNavigation")}
              className="mb-2.5 border-b border-gray-200/80 pb-2.5 dark:border-gray-800/80"
            >
              <h2
                id="sidebar-project-group"
                className={cn("mb-1", !isExpandedView && "sr-only")}
              >
                {isExpandedView ? (
                  <button
                    type="button"
                    aria-expanded={!collapsedGroups.project}
                    onClick={() => toggleGroup("project")}
                    className="flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wider text-gray-500 uppercase transition-colors hover:text-gray-800 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none dark:text-gray-400 dark:hover:text-gray-200"
                  >
                    <span>{t("groups.project")}</span>
                    <ChevronDownIcon
                      aria-hidden="true"
                      className={cn(
                        "size-3.5 text-gray-400 transition-transform duration-150",
                        collapsedGroups.project && "-rotate-90 rtl:rotate-90",
                      )}
                    />
                  </button>
                ) : (
                  t("groups.project")
                )}
              </h2>
              {(!isExpandedView || !collapsedGroups.project) && (
              <motion.ul
                key={activeProject.id}
                role="group"
                aria-label={t("projectActionsLabel", {
                  name: activeProject.name,
                })}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
                }
                className="flex flex-col gap-0.5"
              >
                {projectSubItems.map((subItem) => {
                  const SubIcon = subItem.icon;
                  const itemId = `project:${subItem.key}`;
                  const isVisualActive = activePendingItemId
                    ? activePendingItemId === itemId
                    : subItem.isActive;
                  const isPendingActive =
                    activePendingItemId === itemId && !subItem.isActive;
                  const isHovered =
                    hoveredItemId === itemId && !isVisualActive;

                  const activeHandoverNav =
                    subItem.key === "handover" &&
                    handoverNav &&
                    activeProject &&
                    handoverNav.projectId === activeProject.id &&
                    pathname.startsWith(
                      `${subItem.href}/${handoverNav.handoverId}`,
                    )
                      ? handoverNav
                      : null;

                  const handoverSectionLinks = activeHandoverNav
                    ? getAllowedHandoverSections(
                        activeHandoverNav.role,
                        activeHandoverNav.published,
                        Boolean(activeHandoverNav.showCopilot),
                      ).map((section) => {
                        const isSuccessorRole =
                          activeHandoverNav.role === "SUCCESSOR";
                        const labelKey =
                          section === "overview"
                            ? "handoverSections.overview"
                            : section === "copilot"
                              ? "handoverSections.copilot"
                              : section === "tasks"
                                ? isSuccessorRole
                                  ? "handoverSections.tasksSuccessor"
                                  : "handoverSections.tasksDeparting"
                                : section === "notes"
                                  ? "handoverSections.notes"
                                  : section === "sources"
                                    ? isSuccessorRole
                                      ? "handoverSections.sourcesSuccessor"
                                      : "handoverSections.sourcesDeparting"
                                    : isSuccessorRole
                                      ? "handoverSections.qaSuccessor"
                                      : "handoverSections.qaDeparting";

                        const SectionIcon =
                          section === "overview"
                            ? BoxCubeIcon
                            : section === "copilot"
                              ? ShootingStarIcon
                              : section === "tasks"
                                ? TaskIcon
                                : section === "notes"
                                  ? BookOpenIcon
                                  : section === "sources"
                                    ? DocsIcon
                                    : ChatIcon;

                        let badgeText: string | null = null;
                        let badgeTone: "neutral" | "warning" = "neutral";

                        if (section === "tasks") {
                          if (
                            !isSuccessorRole &&
                            activeHandoverNav.counts.missingNotes > 0
                          ) {
                            badgeText = String(
                              activeHandoverNav.counts.missingNotes,
                            );
                            badgeTone = "warning";
                          } else if (activeHandoverNav.counts.tasks > 0) {
                            badgeText = String(activeHandoverNav.counts.tasks);
                          }
                        } else if (section === "notes") {
                          if (activeHandoverNav.counts.pendingChecklist > 0) {
                            badgeText = String(
                              activeHandoverNav.counts.pendingChecklist,
                            );
                            badgeTone = "warning";
                          } else if (activeHandoverNav.counts.notes > 0) {
                            badgeText = String(activeHandoverNav.counts.notes);
                          }
                        } else if (section === "sources") {
                          if (activeHandoverNav.counts.sources > 0) {
                            badgeText = String(
                              activeHandoverNav.counts.sources,
                            );
                          }
                        } else if (
                          section === "qa" &&
                          activeHandoverNav.counts.openQuestions > 0
                        ) {
                          badgeText = String(
                            activeHandoverNav.counts.openQuestions,
                          );
                          badgeTone = "warning";
                        }

                        return {
                          section: section as HandoverParticipantSection,
                          label: t(labelKey),
                          Icon: SectionIcon,
                          badgeText,
                          badgeTone,
                          isActive:
                            activeHandoverNav.activeSection === section,
                        };
                      })
                    : [];

                  const navigationItem = (
                    <li key={subItem.key}>
                      <div className="relative flex items-center gap-0.5">
                        <Link
                          href={subItem.href}
                          prefetch={false}
                          aria-label={subItem.label}
                          aria-current={subItem.isActive ? "page" : undefined}
                          aria-busy={isPendingActive ? "true" : undefined}
                          data-motion-indicator="true"
                          data-active={isVisualActive ? "true" : undefined}
                          data-pending={isPendingActive ? "true" : undefined}
                          title={!isExpandedView ? subItem.label : undefined}
                          onMouseEnter={() => {
                            setHoveredItemId(itemId);
                            router.prefetch?.(subItem.href);
                          }}
                          onFocus={() => {
                            setHoveredItemId(itemId);
                            router.prefetch?.(subItem.href);
                          }}
                          onClick={(event) => {
                            handleNavLinkClick(event, {
                              itemId,
                              targetHref: subItem.href,
                              isCurrentlyActive: subItem.isActive,
                              projectTab: subItem.tab,
                            });
                          }}
                          className={cn(
                            "group menu-item h-9 min-h-9 flex-1 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 focus-visible:outline-none dark:focus-visible:ring-offset-gray-900",
                            isVisualActive
                              ? "menu-item-active"
                              : "menu-item-inactive",
                            !isExpandedView && "justify-center px-1.5",
                          )}
                        >
                          {renderMotionIndicators(
                            itemId,
                            isVisualActive,
                            isPendingActive,
                            isHovered,
                          )}
                          <span
                            aria-hidden="true"
                            className={cn(
                              "relative z-10 menu-item-icon",
                              isVisualActive
                                ? "menu-item-icon-active"
                                : "menu-item-icon-inactive",
                            )}
                          >
                            <SubIcon
                              viewBox={subItem.viewBox}
                              preserveAspectRatio="xMidYMid meet"
                              className={cn(
                                "size-[18px] shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                                subItem.key === "settings" &&
                                  "group-hover:rotate-12",
                                subItem.key === "handover" &&
                                  "group-hover:-translate-y-[0.5px] group-hover:scale-105",
                              )}
                            />
                          </span>
                          {isExpandedView && (
                            <span className="relative z-10 menu-item-text flex-1 truncate">
                              {subItem.label}
                            </span>
                          )}
                        </Link>

                        {isExpandedView && activeHandoverNav && (
                          <button
                            type="button"
                            aria-label={t("handoverSections.toggleAria")}
                            aria-expanded={isHandoverDropdownOpen}
                            onClick={() =>
                              setIsHandoverDropdownOpen((prev) => !prev)
                            }
                            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-gray-200"
                          >
                            <ChevronDownIcon
                              className={cn(
                                "size-3.5 transition-transform duration-200",
                                isHandoverDropdownOpen && "rotate-180",
                              )}
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </div>

                      {isExpandedView &&
                        activeHandoverNav &&
                        isHandoverDropdownOpen &&
                        handoverSectionLinks.length > 0 && (
                          <ul
                            role="group"
                            aria-label={t("handoverSections.groupAria")}
                            className="ms-3.5 mt-1 space-y-0.5 border-s border-gray-200/90 ps-2 dark:border-gray-800"
                          >
                            {handoverSectionLinks.map((entry) => {
                              const EntryIcon = entry.Icon;
                              return (
                                <li key={entry.section}>
                                  <button
                                    type="button"
                                    aria-current={
                                      entry.isActive ? "page" : undefined
                                    }
                                    onClick={() => {
                                      dispatchHandoverSectionChange({
                                        projectId: activeHandoverNav.projectId,
                                        handoverId:
                                          activeHandoverNav.handoverId,
                                        section: entry.section,
                                      });
                                      if (isMobileOpen) {
                                        toggleMobileSidebar();
                                      }
                                    }}
                                    className={cn(
                                      "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-start text-xs transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none",
                                      entry.isActive
                                        ? "bg-brand-50 font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                                        : "font-medium text-gray-600 hover:bg-gray-100/80 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-200",
                                    )}
                                  >
                                    <EntryIcon
                                      className={cn(
                                        "size-3.5 shrink-0",
                                        entry.isActive
                                          ? "text-brand-600 dark:text-brand-300"
                                          : "text-gray-400 dark:text-gray-500",
                                      )}
                                      aria-hidden="true"
                                    />
                                    <span className="min-w-0 flex-1 truncate">
                                      {entry.label}
                                    </span>
                                    {entry.badgeText && (
                                      <span
                                        className={cn(
                                          "inline-flex min-w-[1.25rem] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                                          entry.badgeTone === "warning"
                                            ? "bg-warning-100 text-warning-800 dark:bg-warning-500/20 dark:text-warning-300"
                                            : entry.isActive
                                              ? "bg-brand-100 text-brand-800 dark:bg-brand-500/25 dark:text-brand-200"
                                              : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
                                        )}
                                      >
                                        {entry.badgeText}
                                      </span>
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                    </li>
                  );

                  const canPotentiallyManageProject = (() => {
                    if (!visibleUser || activeProject.status !== "ACTIVE") {
                      return false;
                    }
                    const roles =
                      "roles" in visibleUser && Array.isArray(visibleUser.roles)
                        ? visibleUser.roles
                        : [];
                    if (roles.includes("ADMIN")) return true;
                    if (Array.isArray(activeProject.leaders)) {
                      return activeProject.leaders.some(
                        (leader) => leader.userId === visibleUser.id,
                      );
                    }
                    return true;
                  })();

                  return subItem.key === "settings" ? (
                    <ProjectSettingsNavigation
                      key={subItem.key}
                      organizationId={organizationId ?? ""}
                      projectId={activeProject.id}
                      active={canPotentiallyManageProject}
                    >
                      {navigationItem}
                    </ProjectSettingsNavigation>
                  ) : subItem.key === "knowledgeGaps" ? (
                    <ProjectKnowledgeGapNavigation
                      key={subItem.key}
                      projectId={activeProject.id}
                      active={
                        Boolean(visibleUser) &&
                        activeProject.status === "ACTIVE"
                      }
                    >
                      {navigationItem}
                    </ProjectKnowledgeGapNavigation>
                  ) : (
                    navigationItem
                  );
                })}
              </motion.ul>
              )}
            </nav>
          )}

          <nav
            aria-label={t("navigation")}
            className="flex flex-col gap-3 pb-3"
          >
            <section aria-labelledby="sidebar-organization">
              <h2
                id="sidebar-organization"
                className={cn("mb-1", !isExpandedView && "sr-only")}
              >
                {isExpandedView ? (
                  <button
                    type="button"
                    aria-expanded={!collapsedGroups.organization}
                    onClick={() => toggleGroup("organization")}
                    className="flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wider text-gray-500 uppercase transition-colors hover:text-gray-800 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none dark:text-gray-400 dark:hover:text-gray-200"
                  >
                    <span>{t("groups.organization")}</span>
                    <ChevronDownIcon
                      aria-hidden="true"
                      className={cn(
                        "size-3.5 text-gray-400 transition-transform duration-150",
                        collapsedGroups.organization && "-rotate-90 rtl:rotate-90",
                      )}
                    />
                  </button>
                ) : (
                  t("groups.organization")
                )}
              </h2>
              {(!isExpandedView || !collapsedGroups.organization) && (
                <ul className="flex flex-col gap-0.5">
                  {visiblePrimaryItems.map(renderItem)}
                </ul>
              )}
            </section>
            {visibleAdministrationItems.length > 0 && (
              <section
                aria-labelledby="sidebar-administration"
                className="border-t border-gray-200/80 pt-2.5 dark:border-gray-800/80"
              >
                <h2
                  id="sidebar-administration"
                  className={cn("mb-1", !isExpandedView && "sr-only")}
                >
                  {isExpandedView ? (
                    <button
                      type="button"
                      aria-expanded={!collapsedGroups.administration}
                      onClick={() => toggleGroup("administration")}
                      className="flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wider text-gray-500 uppercase transition-colors hover:text-gray-800 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none dark:text-gray-400 dark:hover:text-gray-200"
                    >
                      <span>{t("groups.administration")}</span>
                      <ChevronDownIcon
                        aria-hidden="true"
                        className={cn(
                          "size-3.5 text-gray-400 transition-transform duration-150",
                          collapsedGroups.administration &&
                            "-rotate-90 rtl:rotate-90",
                        )}
                      />
                    </button>
                  ) : (
                    t("groups.administration")
                  )}
                </h2>
                {(!isExpandedView || !collapsedGroups.administration) && (
                  <ul className="flex flex-col gap-0.5">
                    {visibleAdministrationItems.map(renderItem)}
                  </ul>
                )}
              </section>
            )}
          </nav>
        </div>
      </LayoutGroup>

      <SidebarAccountFooter isExpandedView={isExpandedView} />

      {/* Notion / Jira-style Interactive Edge Resizer */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={tr(t, "resizeSidebar", "Resize sidebar")}
        aria-valuemin={COLLAPSED_WIDTH}
        aria-valuemax={MAX_WIDTH}
        aria-valuenow={currentWidthPx}
        tabIndex={0}
        data-testid="sidebar-resizer"
        title={tr(
          t,
          "resizeSidebarHint",
          "Drag to resize sidebar (double-click to reset)",
        )}
        onMouseDown={handleResizeMouseDown}
        onDoubleClick={handleResizeDoubleClick}
        onKeyDown={handleResizeKeyDown}
        className="group/resizer absolute inset-y-0 -end-1 z-60 hidden w-2.5 cursor-col-resize items-center justify-center focus-visible:outline-none xl:flex"
      >
        <span
          aria-hidden="true"
          className={cn(
            "h-full w-[2px] rounded-full transition-colors duration-150",
            activeIsResizing
              ? "bg-brand-600 dark:bg-brand-400"
              : "bg-transparent group-hover/resizer:bg-brand-500/70 group-focus-visible/resizer:bg-brand-500 dark:group-hover/resizer:bg-brand-400/70",
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-1/2 h-7 w-1 -translate-y-1/2 rounded-full transition-opacity duration-150",
            activeIsResizing
              ? "bg-brand-600 opacity-100 dark:bg-brand-400"
              : "bg-brand-500 opacity-0 group-hover/resizer:opacity-100 group-focus-visible/resizer:opacity-100 dark:bg-brand-400",
          )}
        />
      </div>
    </aside>
  );
};

export default AppSidebar;
