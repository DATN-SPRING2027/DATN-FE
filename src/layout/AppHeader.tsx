"use client";

import NotificationDropdown from "@/components/header/NotificationDropdown";
import BrandLogo from "@/components/common/BrandLogo";
import { ThemeToggleButton } from "@/components/common/ThemeToggleButton";
import HeaderHelpDrawer from "@/components/header/HeaderHelpDrawer";
import HeaderSettingsDropdown from "@/components/header/HeaderSettingsDropdown";
import UserDropdown from "@/components/header/UserDropdown";
import { useSidebar } from "@/context/SidebarContext";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import {
  BellOutlineIcon,
  BookOpenIcon,
  BoxCubeIcon,
  CalenderIcon,
  ChatIcon,
  CloseIcon,
  DocsIcon,
  FileIcon,
  FolderIcon,
  GridIcon,
  GroupIcon,
  HandShakeIcon,
  HorizontaLDots,
  ListIcon,
  PlugInIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  ShootingStarIcon,
  SparkleIcon,
  TaskIcon,
  UserCircleIcon,
  VideoIcon,
} from "@/icons";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import { isAccessOrResourceUnavailableError } from "@/lib/api-client";
import { canReadOrganizationMemberships } from "@/lib/queries/organization-memberships/organization-membership-permissions";
import { useProjectsQuery } from "@/lib/queries/projects/useProjects";
import { useProjectManagementAccess } from "@/lib/queries/projects/useProjectSettings";
import { useClientStateStore } from "@/stores/client-state";
import { useFloatingChatStore } from "@/stores/floating-chat";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { tr } from "@/i18n/tr";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type SystemFeatureItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  href?: string;
  keywords: string;
  icon: React.ReactNode;
  onSelect?: () => void;
};

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function extractProjectIdFromPath(pathname: string): string {
  const rawSegment = /^\/projects\/([^/]+)/.exec(pathname)?.[1];
  if (!rawSegment || rawSegment === "new") return "";
  try {
    return decodeURIComponent(rawSegment);
  } catch {
    return rawSegment;
  }
}

const DIALOG_FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const AppHeader = ({ compact = false }: { compact?: boolean }) => {
  const t = useTranslations("header");
  const router = useRouter();
  const pathname = usePathname();
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileDialogRef = useRef<HTMLDivElement>(null);
  const lastSearchTriggerRef = useRef<HTMLElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const [isApplicationMenuOpen, setApplicationMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedProjectSearch, setDebouncedProjectSearch] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedProjectSearch(searchQuery.trim()),
      250,
    );
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const {
    isMobileOpen,
    toggleSidebar,
    toggleMobileSidebar,
    setIsHelpOpen,
  } = useSidebar();

  const currentUser = useCurrentUserQuery();
  const currentUserAccessLost = isAccessOrResourceUnavailableError(currentUser.error);
  const visibleCurrentUser = currentUserAccessLost ? undefined : currentUser.data;
  const isPlatformContext = Boolean(
    visibleCurrentUser &&
      "context" in visibleCurrentUser &&
      (visibleCurrentUser as { context?: string }).context === "PLATFORM",
  );
  const organizationId =
    !isPlatformContext &&
    visibleCurrentUser &&
    "organizationId" in visibleCurrentUser
      ? (visibleCurrentUser.organizationId ?? "")
      : "";
  const hasOrganizationContext = Boolean(
    !isPlatformContext &&
      visibleCurrentUser &&
      visibleCurrentUser.context !== "ACCOUNT" &&
      organizationId,
  );
  const brandHref = isPlatformContext ? "/platform" : "/dashboard";
  const canViewMembers =
    !isPlatformContext && canReadOrganizationMemberships(visibleCurrentUser);
  const selectedProjectByOrg = useClientStateStore(
    (state) => state.selectedProjectByOrg,
  );
  const activeProjectIdFromPath = extractProjectIdFromPath(pathname);
  const rememberedProjectId = organizationId
    ? (selectedProjectByOrg[organizationId] ?? "")
    : "";
  const activeProjectId = hasOrganizationContext
    ? activeProjectIdFromPath || rememberedProjectId
    : "";
  const isAnySearchOpen = isSearchOpen || isMobileSearchOpen;

  const isChatLauncherOpen = useFloatingChatStore(
    (state) => Boolean(organizationId) && state.launcherOrgId === organizationId,
  );
  const toggleChatLauncher = useFloatingChatStore(
    (state) => state.toggleLauncher,
  );
  const isHumanChatRoute =
    pathname === "/chat" || pathname.startsWith("/chat/");
  const isAiChatRoute =
    pathname === "/ai-chat" || pathname.startsWith("/ai-chat/");
  const isKnowledgeRoute =
    pathname === "/knowledge" || pathname.startsWith("/knowledge/");
  const isMeetRoute = /^\/projects\/[^/]+\/meetings(\/|$)/.test(pathname);
  const showHeaderUtilityDockTriggers =
    hasOrganizationContext &&
    !isPlatformContext &&
    !isHumanChatRoute &&
    !isAiChatRoute &&
    !isMeetRoute &&
    !isKnowledgeRoute;

  const openAiCompanion = useCallback(() => {
    setApplicationMenuOpen(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("continuum:open-ai-companion"));
    }
  }, []);

  const handleToggleQuickChat = useCallback(() => {
    if (!organizationId) return;
    setApplicationMenuOpen(false);
    toggleChatLauncher(organizationId);
  }, [organizationId, toggleChatLauncher]);

  const activeProjectAccess = useProjectManagementAccess(
    organizationId,
    activeProjectId,
    isAnySearchOpen && Boolean(organizationId && activeProjectId),
  );
  const canAccessActiveProjectSettings =
    canViewMembers || activeProjectAccess.canAccessSettings;

  const projectsQuery = useProjectsQuery(
    organizationId,
    {
      page: 1,
      pageSize: 8,
      status: "ACTIVE",
      q: debouncedProjectSearch,
      includeTotal: false,
    },
    {
      enabled: isAnySearchOpen && debouncedProjectSearch.length >= 2,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  );
  const projectsAccessLost = currentUserAccessLost || isAccessOrResourceUnavailableError(projectsQuery.error);
  const visibleProjects = projectsAccessLost ? undefined : projectsQuery.data;

  const openMobileSearch = useCallback(
    (triggerElement?: HTMLElement | null) => {
      lastSearchTriggerRef.current =
        triggerElement ??
        (typeof document !== "undefined" &&
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : mobileSearchTriggerRef.current);
      setApplicationMenuOpen(false);
      setIsSearchOpen(false);
      setActiveIndex(0);
      setIsMobileSearchOpen(true);
    },
    [],
  );

  const closeMobileSearch = useCallback((restoreFocus = true) => {
    setIsMobileSearchOpen(false);
    setActiveIndex(0);
    if (restoreFocus) {
      const target =
        lastSearchTriggerRef.current ?? mobileSearchTriggerRef.current;
      if (target && target.isConnected) {
        target.focus();
      }
    }
  }, []);

  const openGlobalSearch = useCallback(
    (triggerElement?: HTMLElement | null) => {
      if (isMobileSearchOpen && mobileInputRef.current) {
        mobileInputRef.current.focus();
        return;
      }
      const desktopInput = inputRef.current;
      if (desktopInput && desktopInput.getClientRects().length > 0) {
        setIsMobileSearchOpen(false);
        desktopInput.focus();
        setIsSearchOpen(true);
        return;
      }
      openMobileSearch(triggerElement);
    },
    [isMobileSearchOpen, openMobileSearch],
  );

  useEffect(() => {
    if (!isMobileSearchOpen) return;
    mobileInputRef.current?.focus();
  }, [isMobileSearchOpen]);

  const systemFeatures = useMemo<SystemFeatureItem[]>(() => {
    const translateOrFallback = (key: string, fallback: string) => {
      const value = t(key);
      if (!value || value === key || value === `header.${key}`) {
        return fallback;
      }
      return value;
    };
    const items: SystemFeatureItem[] = [];
    const seenHrefs = new Set<string>();
    const pushFeature = (item: SystemFeatureItem) => {
      if (item.href) {
        if (seenHrefs.has(item.href)) return;
        seenHrefs.add(item.href);
      }
      items.push(item);
    };

    if (isPlatformContext) {
      pushFeature({
        id: "feature-platform-console",
        title: tr(t, "searchItems.platformConsoleTitle", "Platform console"),
        description: tr(
          t,
          "searchItems.platformConsoleDesc",
          "Platform dashboard and operations console",
        ),
        category: tr(t, "searchItems.categoryWorkspace", "Workspace"),
        href: "/platform",
        keywords: "platform console dashboard admin he thong bang dieu khien",
        icon: (
          <GridIcon
            viewBox="1.5 1.5 21 21"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
      pushFeature({
        id: "feature-platform-account",
        title: translateOrFallback(
          "settingsMenu.generalTitle",
          "General settings",
        ),
        description: translateOrFallback(
          "settingsMenu.generalDesc",
          "Personal profile, security & preferences",
        ),
        category: tr(t, "searchItems.categoryAccount", "Account"),
        href: "/platform/account",
        keywords: "platform account profile security tai khoan ho so",
        icon: (
          <UserCircleIcon
            viewBox="0 0 24 24"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
      pushFeature({
        id: "feature-developer-docs",
        title: tr(
          t,
          "searchItems.developerDocsTitle",
          "Developer & MCP Docs",
        ),
        description: tr(
          t,
          "searchItems.developerDocsDesc",
          "Streamable HTTP CodeMode MCP gateway, 36 capabilities, and IDE setup",
        ),
        category: tr(t, "searchItems.categorySupport", "Support"),
        href: "/docs",
        keywords:
          "docs documentation developer mcp reference tools schema sdk ide tai lieu nha phat trien",
        icon: (
          <DocsIcon
            viewBox="0.5 0.5 23 23"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
      return items;
    }

    if (canViewMembers) {
      pushFeature({
        id: "feature-overview",
        title: tr(t, "searchItems.overviewTitle", "Overview"),
        description: tr(
          t,
          "searchItems.overviewDesc",
          "Organization dashboard, summary, and recent activity",
        ),
        category: tr(t, "searchItems.categoryWorkspace", "Workspace"),
        href: "/dashboard",
        keywords:
          "overview dashboard home summary organization workspace tong quan trang chu",
        icon: (
          <GridIcon
            viewBox="1.5 1.5 21 21"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
    }

    const encodedActiveProjectId = activeProjectId
      ? encodeURIComponent(activeProjectId)
      : "";

    pushFeature({
      id: "feature-projects",
      title: translateOrFallback("helpDrawer.projects", "Projects"),
      description: tr(
        t,
        "searchItems.projectsDesc",
        "Browse and manage organization project workspaces",
      ),
      category: tr(t, "searchItems.categoryWorkspace", "Workspace"),
      href: "/projects",
      keywords:
        "projects spaces directory workspace du an danh sach du an",
      icon: (
        <FolderIcon
          viewBox="-2 -3 24 24"
          className="size-4 shrink-0"
          aria-hidden="true"
        />
      ),
    });

    pushFeature({
      id: "feature-create-project",
      title: tr(t, "searchItems.createProjectTitle", "Create project"),
      description: tr(
        t,
        "searchItems.createProjectDesc",
        "Start a new project workspace in this organization",
      ),
      category: tr(t, "searchItems.categoryProjects", "Projects"),
      href: "/projects/new",
      keywords:
        "create project new project add project tao du an moi them du an",
      icon: (
        <PlusIcon
          viewBox="0 0 12 12"
          className="size-3.5 shrink-0"
          aria-hidden="true"
        />
      ),
    });

    if (hasOrganizationContext) {
      pushFeature({
        id: "feature-my-workspace",
        title: tr(t, "searchItems.myWorkspaceTitle", "My Workspace"),
        description: tr(
          t,
          "searchItems.myWorkspaceDesc",
          "Focus on your assigned tasks and personal execution queue",
        ),
        category: tr(t, "searchItems.categoryWorkspace", "Workspace"),
        href: encodedActiveProjectId
          ? `/workspace?projectId=${encodedActiveProjectId}`
          : "/workspace",
        keywords:
          "my workspace member workspace assigned tasks personal queue khong gian cua toi cong viec cua toi",
        icon: (
          <TaskIcon
            viewBox="0.5 0.5 23 23"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
    }

    pushFeature({
      id: "feature-chat",
      title: translateOrFallback("helpDrawer.chat", "Chat"),
      description: tr(
        t,
        "searchItems.chatDesc",
        "Real-time direct messages and team rooms",
      ),
      category: tr(t, "searchItems.categoryWorkspace", "Workspace"),
      href: "/chat",
      keywords:
        "chat messages direct rooms channels conversation tin nhan tro chuyen phong chat",
      icon: (
        <ChatIcon
          viewBox="1 1.1 22 22"
          className="size-4 shrink-0"
          aria-hidden="true"
        />
      ),
    });

    if (hasOrganizationContext) {
      pushFeature({
        id: "feature-ai-chat",
        title: tr(t, "searchItems.aiChatTitle", "AI Chat"),
        description: tr(
          t,
          "searchItems.aiChatDesc",
          "Ask grounded questions across authorized project knowledge",
        ),
        category: tr(t, "searchItems.categoryWorkspace", "Workspace"),
        href: "/ai-chat",
        keywords:
          "ai chat assistant ask rag search tro ly ai hoi dap tro chuyen ai",
        icon: (
          <ShootingStarIcon
            viewBox="0.5 -0.8 23 23"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });

      pushFeature({
        id: "feature-knowledge",
        title: tr(t, "searchItems.knowledgeTitle", "Knowledge Universe"),
        description: tr(
          t,
          "searchItems.knowledgeDesc",
          "Explore indexed project documents, entities, and knowledge maps",
        ),
        category: tr(t, "searchItems.categoryWorkspace", "Workspace"),
        href: encodedActiveProjectId
          ? `/knowledge?projectId=${encodedActiveProjectId}`
          : "/knowledge",
        keywords:
          "knowledge universe atlas graph entities indexed tri thuc vu tru tri thuc",
        icon: (
          <BookOpenIcon
            viewBox="0.5 1.5 23 23"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
    }

    pushFeature({
      id: "feature-notifications",
      title: tr(t, "searchItems.notificationsTitle", "Notifications"),
      description: tr(
        t,
        "searchItems.notificationsDesc",
        "Review mentions, approvals, and workspace alerts",
      ),
      category: tr(t, "searchItems.categoryWorkspace", "Workspace"),
      href: "/notifications",
      keywords:
        "notifications alerts inbox mentions approvals thong bao canh bao hop thu",
      icon: (
        <BellOutlineIcon
          viewBox="0 0 24 24"
          className="size-4 shrink-0"
          aria-hidden="true"
        />
      ),
    });

    if (canViewMembers) {
      pushFeature({
        id: "feature-members",
        title: translateOrFallback(
          "settingsMenu.userManagementTitle",
          "User management",
        ),
        description: translateOrFallback(
          "settingsMenu.userManagementDesc",
          "Manage members, roles & invitations",
        ),
        category: tr(t, "searchItems.categoryAdministration", "Administration"),
        href: "/organization/members",
        keywords:
          "members users team roles permissions user management thanh vien phan quyen nhan su",
        icon: (
          <GroupIcon
            viewBox="0.5 0.5 23 23"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
      pushFeature({
        id: "feature-invitations",
        title: tr(t, "searchItems.invitationsTitle", "Pending invitations"),
        description: tr(
          t,
          "searchItems.invitationsDesc",
          "Invite new members or manage pending invitations",
        ),
        category: tr(t, "searchItems.categoryAdministration", "Administration"),
        href: "/organization/members?tab=invitations",
        keywords:
          "invitations invite member pending loi moi them thanh vien",
        icon: (
          <GroupIcon
            viewBox="0.5 0.5 23 23"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
      pushFeature({
        id: "feature-org-settings",
        title: translateOrFallback(
          "settingsMenu.systemTitle",
          "Organization settings",
        ),
        description: translateOrFallback(
          "settingsMenu.systemDesc",
          "Profile, security & governance policies",
        ),
        category: tr(t, "searchItems.categoryAdministration", "Administration"),
        href: "/organization/settings",
        keywords:
          "organization settings system governance policies cai dat to chuc cau hinh",
        icon: (
          <SettingsIcon
            viewBox="0 0 24 24"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
    }

    if (organizationId) {
      pushFeature({
        id: "feature-integrations",
        title: tr(
          t,
          "searchItems.integrationsTitle",
          "MCP Integrations & API Keys",
        ),
        description: tr(
          t,
          "searchItems.integrationsDesc",
          "Generate personal ctm_mcp keys for Cursor, Claude Code, Antigravity & VS Code",
        ),
        category: tr(t, "searchItems.categoryAdministration", "Administration"),
        href: "/organization/integrations",
        keywords:
          "integrations mcp api keys token cursor claude code antigravity vscode windsurf tich hop khoa api",
        icon: (
          <PlugInIcon
            viewBox="0.5 0.5 23 23"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
    }

    pushFeature({
      id: "feature-developer-docs",
      title: tr(t, "searchItems.developerDocsTitle", "Developer & MCP Docs"),
      description: tr(
        t,
        "searchItems.developerDocsDesc",
        "Streamable HTTP CodeMode MCP gateway, 36 capabilities, and IDE setup",
      ),
      category: tr(t, "searchItems.categorySupport", "Support"),
      href: "/docs",
      keywords:
        "docs documentation developer mcp reference tools schema sdk ide tai lieu nha phat trien",
      icon: (
        <DocsIcon
          viewBox="0.5 0.5 23 23"
          className="size-4 shrink-0"
          aria-hidden="true"
        />
      ),
    });

    pushFeature({
      id: "feature-profile",
      title: translateOrFallback(
        "settingsMenu.generalTitle",
        "General settings",
      ),
      description: translateOrFallback(
        "settingsMenu.generalDesc",
        "Personal profile, security & preferences",
      ),
      category: tr(t, "searchItems.categoryAccount", "Account"),
      href: "/profile",
      keywords:
        "profile account general settings password security ho so ca nhan tai khoan mat khau",
      icon: (
        <UserCircleIcon
          viewBox="0 0 24 24"
          className="size-4 shrink-0"
          aria-hidden="true"
        />
      ),
    });

    pushFeature({
      id: "feature-switch-org",
      title: tr(t, "searchItems.switchOrgTitle", "Switch organization"),
      description: tr(
        t,
        "searchItems.switchOrgDesc",
        "Choose or switch your active organization workspace",
      ),
      category: tr(t, "searchItems.categoryAccount", "Account"),
      href: "/select-organization",
      keywords:
        "switch organization workspace change organization chuyen to chuc doi to chuc",
      icon: (
        <GridIcon
          viewBox="1.5 1.5 21 21"
          className="size-4 shrink-0"
          aria-hidden="true"
        />
      ),
    });

    pushFeature({
      id: "feature-help",
      title: translateOrFallback(
        "helpDrawer.keyboardShortcuts",
        "Help & Keyboard shortcuts",
      ),
      description: tr(
        t,
        "searchItems.helpDesc",
        "Open help guide and workspace keyboard shortcuts",
      ),
      category: tr(t, "searchItems.categorySupport", "Support"),
      keywords:
        "help support keyboard shortcuts guide tro giup huong dan phim tat",
      icon: (
        <SearchIcon
          viewBox="0 0 24 24"
          className="size-4 shrink-0"
          aria-hidden="true"
        />
      ),
      onSelect: () => {
        setIsHelpOpen?.(true);
      },
    });

    const activeProjects = visibleProjects?.data ?? [];
    const matchedActiveProject = activeProjectId
      ? activeProjects.find((project) => project.id === activeProjectId)
      : undefined;
    const projectCategory = tr(t, "searchItems.categoryProjects", "Projects");

    const appendProjectRoutes = (options: {
      idPrefix: string;
      projectId: string;
      name?: string;
      code?: string;
      overviewHref: string;
      includeSettings: boolean;
      overviewIcon: React.ReactNode;
    }) => {
      const encodedId = encodeURIComponent(options.projectId);
      const { name, code, idPrefix } = options;
      const kwPrefix = [name, code, "project du an"].filter(Boolean).join(" ");

      pushFeature({
        id: `${idPrefix}-overview-${options.projectId}`,
        title:
          name && code
            ? `${name} (${code})`
            : tr(
                t,
                "searchItems.activeProjectOverviewTitle",
                "Current Project — Overview",
              ),
        description: tr(
          t,
          "searchItems.projectOverviewDesc",
          "Project overview & workspace details",
        ),
        category: projectCategory,
        href: options.overviewHref,
        keywords: `${kwPrefix} overview summary tong quan`,
        icon: options.overviewIcon,
      });

      const subRoutes: ReadonlyArray<{
        id: string;
        path: string;
        namedTitleKey: string;
        namedTitleFallback: string;
        activeTitleKey: string;
        activeTitleFallback: string;
        namedDescKey: string;
        namedDescFallback: string;
        activeDescKey: string;
        activeDescFallback: string;
        keywords: string;
        icon: React.ReactNode;
        visible?: boolean;
      }> = [
        {
          id: "work",
          path: "work",
          namedTitleKey: "searchItems.projectWorkTitle",
          namedTitleFallback: `${name ?? ""} — Work`,
          activeTitleKey: "searchItems.activeProjectWorkTitle",
          activeTitleFallback: "Current Project — Work",
          namedDescKey: "searchItems.projectWorkDesc",
          namedDescFallback: `Tasks and work items for ${code ?? ""}`,
          activeDescKey: "searchItems.activeProjectWorkDesc",
          activeDescFallback: "Open tasks, board, and delivery views",
          keywords: "work tasks board kanban cong viec",
          icon: <TaskIcon viewBox="0.5 0.5 23 23" className="size-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: "work-notes",
          path: "work-notes",
          namedTitleKey: "searchItems.projectWorkNotesTitle",
          namedTitleFallback: `${name ?? ""} — Work Notes`,
          activeTitleKey: "searchItems.activeProjectWorkNotesTitle",
          activeTitleFallback: "Current Project — Work Notes",
          namedDescKey: "searchItems.projectWorkNotesDesc",
          namedDescFallback: `Operational work notes for ${code ?? ""}`,
          activeDescKey: "searchItems.activeProjectWorkNotesDesc",
          activeDescFallback: "Record and review task-linked operational notes",
          keywords: "work notes ghi chu cong viec",
          icon: <FileIcon viewBox="1 0.5 23 23" className="size-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: "documents",
          path: "documents",
          namedTitleKey: "searchItems.projectDocumentsTitle",
          namedTitleFallback: `${name ?? ""} — Documents`,
          activeTitleKey: "searchItems.activeProjectDocumentsTitle",
          activeTitleFallback: "Current Project — Documents",
          namedDescKey: "searchItems.projectDocumentsDesc",
          namedDescFallback: `Project documents and specifications for ${code ?? ""}`,
          activeDescKey: "searchItems.activeProjectDocumentsDesc",
          activeDescFallback: "Browse versioned project specifications and review status",
          keywords: "documents specs files tai lieu du an",
          icon: <DocsIcon viewBox="0.5 0.5 23 23" className="size-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: "work-reports",
          path: "work-reports",
          namedTitleKey: "searchItems.projectWorkReportsTitle",
          namedTitleFallback: `${name ?? ""} — Work Reports`,
          activeTitleKey: "searchItems.activeProjectWorkReportsTitle",
          activeTitleFallback: "Current Project — Work Reports",
          namedDescKey: "searchItems.projectWorkReportsDesc",
          namedDescFallback: `Periodic work reports for ${code ?? ""}`,
          activeDescKey: "searchItems.activeProjectWorkReportsDesc",
          activeDescFallback: "Submit and review periodic project progress reports",
          keywords: "work reports periodic progress bao cao dinh ky bao cao cong viec",
          icon: <CalenderIcon viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: "handover",
          path: "handover",
          namedTitleKey: "searchItems.projectHandoverTitle",
          namedTitleFallback: `${name ?? ""} — Handover`,
          activeTitleKey: "searchItems.activeProjectHandoverTitle",
          activeTitleFallback: "Current Project — Handover",
          namedDescKey: "searchItems.projectHandoverDesc",
          namedDescFallback: `Knowledge handover packages for ${code ?? ""}`,
          activeDescKey: "searchItems.activeProjectHandoverDesc",
          activeDescFallback: "Coordinate member transitions and cited handover packages",
          keywords: "handover transition ban giao tri thuc",
          icon: <HandShakeIcon viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: "meetings",
          path: "meetings",
          namedTitleKey: "searchItems.projectMeetingsTitle",
          namedTitleFallback: `${name ?? ""} — Meetings`,
          activeTitleKey: "searchItems.activeProjectMeetingsTitle",
          activeTitleFallback: "Current Project — Meetings",
          namedDescKey: "searchItems.projectMeetingsDesc",
          namedDescFallback: `Project meetings and notes for ${code ?? ""}`,
          activeDescKey: "searchItems.activeProjectMeetingsDesc",
          activeDescFallback: "Schedule, join, and review live project meetings",
          keywords: "meetings meet call video cuoc hop",
          icon: <VideoIcon viewBox="0.75 0 25 24" className="size-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: "members",
          path: "members",
          namedTitleKey: "searchItems.projectMembersTitle",
          namedTitleFallback: `${name ?? ""} — Members`,
          activeTitleKey: "searchItems.activeProjectMembersTitle",
          activeTitleFallback: "Current Project — Members",
          namedDescKey: "searchItems.projectMembersDesc",
          namedDescFallback: `Members and leaders in ${code ?? ""}`,
          activeDescKey: "searchItems.activeProjectMembersDesc",
          activeDescFallback: "View project roster, roles, and access",
          keywords: "members roster team thanh vien du an",
          icon: <GroupIcon viewBox="0.5 0.5 23 23" className="size-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: "settings",
          path: "settings",
          namedTitleKey: "searchItems.projectSettingsTitle",
          namedTitleFallback: `${name ?? ""} — Settings`,
          activeTitleKey: "searchItems.activeProjectSettingsTitle",
          activeTitleFallback: "Current Project — Settings",
          namedDescKey: "searchItems.projectSettingsDesc",
          namedDescFallback: `Project configuration and governance for ${code ?? ""}`,
          activeDescKey: "searchItems.activeProjectSettingsDesc",
          activeDescFallback: "Configure project metadata, visibility, and governance",
          keywords: "settings governance cai dat du an",
          icon: <SettingsIcon viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true" />,
          visible: options.includeSettings,
        },
      ];

      for (const route of subRoutes) {
        if (route.visible === false) continue;
        pushFeature({
          id: `${idPrefix}-${route.id}-${options.projectId}`,
          title: name
            ? tr(t, route.namedTitleKey, route.namedTitleFallback, { name })
            : tr(t, route.activeTitleKey, route.activeTitleFallback),
          description: code
            ? tr(t, route.namedDescKey, route.namedDescFallback, { code })
            : tr(t, route.activeDescKey, route.activeDescFallback),
          category: projectCategory,
          href: `/projects/${encodedId}/${route.path}`,
          keywords: `${kwPrefix} ${route.keywords}`,
          icon: route.icon,
        });
      }
    };

    if (activeProjectId) {
      const encodedId = encodeURIComponent(activeProjectId);
      appendProjectRoutes({
        idPrefix: "active-project",
        projectId: activeProjectId,
        name: matchedActiveProject?.name,
        code: matchedActiveProject?.code,
        overviewHref: `/projects/${encodedId}/overview`,
        includeSettings: canAccessActiveProjectSettings,
        overviewIcon: (
          <BoxCubeIcon
            viewBox="1.5 1.5 21 21"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
    }

    for (const project of activeProjects.slice(0, 8)) {
      if (project.id === activeProjectId) continue;
      const encodedId = encodeURIComponent(project.id);
      appendProjectRoutes({
        idPrefix: "project",
        projectId: project.id,
        name: project.name,
        code: project.code,
        overviewHref: `/projects/${encodedId}`,
        includeSettings: canViewMembers,
        overviewIcon: (
          <FolderIcon
            viewBox="-2 -3 24 24"
            className="size-4 shrink-0"
            aria-hidden="true"
          />
        ),
      });
    }

    return items;
  }, [
    activeProjectId,
    canAccessActiveProjectSettings,
    canViewMembers,
    hasOrganizationContext,
    isPlatformContext,
    organizationId,
    setIsHelpOpen,
    t,
    visibleProjects?.data,
  ]);

  const filteredFeatures = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchQuery);
    if (!normalizedQuery) {
      return systemFeatures.slice(0, 8);
    }
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    return systemFeatures
      .filter((item) => {
        const haystack = normalizeSearchText(
          `${item.title} ${item.description} ${item.category} ${item.keywords}`,
        );
        return tokens.every((token) => haystack.includes(token));
      })
      .slice(0, 10);
  }, [searchQuery, systemFeatures]);

  const navigateToFeature = (item: SystemFeatureItem) => {
    setIsSearchOpen(false);
    setIsMobileSearchOpen(false);
    setSearchQuery("");
    setActiveIndex(0);
    if (item.onSelect) {
      item.onSelect();
      return;
    }
    if (item.href) {
      const nav = router as {
        push?: (href: string) => void;
        replace: (href: string) => void;
      };
      if (typeof nav.push === "function") {
        nav.push(item.href);
      } else {
        nav.replace(item.href);
      }
    }
  };

  const handleToggle = () => {
    if (window.innerWidth >= 1280) {
      toggleSidebar();
    } else {
      toggleMobileSidebar();
    }
  };

  const toggleApplicationMenu = () => {
    setApplicationMenuOpen(!isApplicationMenuOpen);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        !event.repeat &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        openGlobalSearch();
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [openGlobalSearch]);

  const handleSearchInputKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    mode: "desktop" | "mobile",
  ) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (mode === "mobile") {
        closeMobileSearch(true);
      } else {
        setIsSearchOpen(false);
        inputRef.current?.blur();
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (mode === "desktop") setIsSearchOpen(true);
      setActiveIndex((prev) =>
        filteredFeatures.length > 0 ? (prev + 1) % filteredFeatures.length : 0,
      );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (mode === "desktop") setIsSearchOpen(true);
      setActiveIndex((prev) =>
        filteredFeatures.length > 0
          ? (prev - 1 + filteredFeatures.length) % filteredFeatures.length
          : 0,
      );
    }
  };

  const renderSearchResults = (className: string, resultsId: string) => (
    <div
      id={resultsId}
      role="region"
      aria-label={tr(t, "systemFeatures", "System features")}
      className={className}
    >
      {filteredFeatures.length === 0 ? (
        <p className="px-3 py-3 text-center text-xs text-gray-500 dark:text-gray-400">
          {tr(t, "noMatchingFeatures", "No matching system features found.")}
        </p>
      ) : (
        <ul className="space-y-0.5">
          {filteredFeatures.map((item, index) => {
            const isActive = index === activeIndex;
            const rowClassName = cn(
              "group flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-start transition-colors",
              isActive
                ? "bg-brand-50/90 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                : "text-gray-700 hover:bg-gray-100/80 dark:text-gray-200 dark:hover:bg-white/[0.06]",
            );

            const content = (
              <>
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-md border",
                      isActive
                        ? "border-brand-200 bg-white text-brand-600 dark:border-brand-500/30 dark:bg-gray-900 dark:text-brand-300"
                        : "border-gray-200/80 bg-gray-50 text-gray-500 group-hover:text-gray-800 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-400 dark:group-hover:text-white",
                    )}
                  >
                    {item.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] leading-4 font-medium text-gray-900 dark:text-white">
                      {item.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] leading-3.5 text-gray-500 dark:text-gray-400">
                      {item.description}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                  {item.category}
                </span>
              </>
            );

            return (
              <li key={item.id}>
                {item.href ? (
                  <Link
                    href={item.href}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => {
                      setIsSearchOpen(false);
                      setIsMobileSearchOpen(false);
                      setSearchQuery("");
                      setActiveIndex(0);
                    }}
                    className={rowClassName}
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => navigateToFeature(item)}
                    className={rowClassName}
                  >
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <header className="sticky top-0 z-50 flex min-h-14 w-full shrink-0 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex grow flex-col items-center justify-between xl:flex-row xl:px-4">
        <div
          className={`flex w-full items-center justify-between gap-2 border-b border-gray-200 px-3 ${compact ? "py-1.5 xl:py-1.5" : "py-2 xl:py-2"} sm:gap-3 xl:w-auto xl:flex-1 xl:justify-normal xl:border-b-0 xl:px-0 dark:border-gray-800`}
        >
          <button
            className={`z-50 flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100 ${
              isMobileOpen ? "bg-gray-100 dark:bg-white/5" : ""
            }`}
            onClick={handleToggle}
            aria-label={t("toggleSidebar")}
          >
            {isMobileOpen ? (
              <CloseIcon aria-hidden="true" className="h-5 w-5" />
            ) : (
              <ListIcon
                aria-hidden="true"
                className="h-4 w-4 rtl:-scale-x-100"
              />
            )}
          </button>

          <Link
            href={brandHref}
            aria-label={
              isPlatformContext
                ? tr(t, "brandPlatformLabel", "Go to platform console")
                : tr(t, "brandHomeLabel", "Go to dashboard")
            }
            className="inline-flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            <BrandLogo className="h-7" priority />
          </Link>

          <div className="flex items-center gap-1 xl:hidden">
            <button
              ref={mobileSearchTriggerRef}
              type="button"
              onClick={() => openMobileSearch(mobileSearchTriggerRef.current)}
              aria-label={tr(t, "openSearch", "Open search")}
              aria-haspopup="dialog"
              aria-expanded={isMobileSearchOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
            >
              <SearchIcon aria-hidden="true" className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={toggleApplicationMenu}
              aria-label={tr(t, "toggleMenu", "Toggle header menu")}
              aria-expanded={isApplicationMenuOpen}
              className="z-99999 flex h-10 w-10 items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-400 dark:hover:bg-gray-800"
            >
              <HorizontaLDots aria-hidden="true" className="h-6 w-6" />
            </button>
          </div>
        </div>

        <div
          ref={searchContainerRef}
          onBlur={(event) => {
            if (
              event.relatedTarget instanceof Node &&
              !event.currentTarget.contains(event.relatedTarget)
            ) {
              setIsSearchOpen(false);
            }
          }}
          className="hidden xl:flex xl:justify-center"
        >
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              const selected =
                filteredFeatures[activeIndex] ?? filteredFeatures[0];
              if (selected) {
                navigateToFeature(selected);
              }
            }}
          >
            <div className="relative">
              <span className="pointer-events-none absolute inset-s-3.5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400">
                <SearchIcon aria-hidden="true" className="h-[18px] w-[18px]" />
              </span>
              <input
                ref={inputRef}
                type="text"
                aria-label={t("searchPlaceholder")}
                value={searchQuery}
                onFocus={() => setIsSearchOpen(true)}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setActiveIndex(0);
                  setIsSearchOpen(true);
                }}
                onKeyDown={(event) =>
                  handleSearchInputKeyDown(event, "desktop")
                }
                placeholder={t("searchPlaceholder")}
                className="dark:bg-dark-900 h-9 w-full rounded-lg border border-gray-200/90 bg-gray-50/70 py-1.5 ps-10 pe-16 text-sm text-gray-800 transition-colors placeholder:text-gray-500 hover:border-gray-300 focus:border-brand-300 focus:bg-white focus:ring-3 focus:ring-brand-500/10 focus:outline-hidden xl:w-96 dark:border-gray-800 dark:bg-white/[0.03] dark:text-white/90 dark:placeholder:text-gray-400 dark:hover:border-gray-700 dark:focus:border-brand-700 dark:focus:bg-gray-900"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label={tr(t, "clearSearch", "Clear search")}
                  onClick={() => {
                    setSearchQuery("");
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  className="inset-e-2.5 absolute top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  ×
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none inset-e-2.5 absolute top-1/2 hidden -translate-y-1/2 items-center rounded-md border border-gray-200 bg-white px-1.5 py-0.5 font-sans text-[11px] font-medium text-gray-500 sm:inline-flex dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                >
                  Ctrl K
                </kbd>
              )}

              {isSearchOpen &&
                renderSearchResults(
                  "absolute inset-s-0 top-[calc(100%+0.375rem)] z-50 max-h-80 w-full min-w-80 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-theme-lg dark:border-gray-800 dark:bg-gray-900",
                  "header-feature-search-results",
                )}
            </div>
          </form>
        </div>

        <div
          className={cn(
            "flex w-full items-center justify-between gap-2 px-5 shadow-theme-md xl:flex xl:w-auto xl:flex-1 xl:justify-end xl:px-0 xl:shadow-none",
            compact ? "py-1.5" : "py-2",
            isApplicationMenuOpen ? "flex" : "hidden",
          )}
        >
          <div className="flex items-center gap-1">
            {showHeaderUtilityDockTriggers && (
              <>
                <button
                  type="button"
                  onClick={openAiCompanion}
                  aria-label={tr(t, "aiCompanion", "Open Continuum AI Companion")}
                  title={tr(t, "aiCompanion", "AI Companion")}
                  data-testid="header-ai-companion-trigger"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-brand-50/85 text-brand-600 transition-colors hover:bg-brand-100/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25"
                >
                  <SparkleIcon aria-hidden="true" className="h-[18px] w-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleQuickChat}
                  aria-label={tr(t, "quickChat", "Quick chat")}
                  aria-pressed={isChatLauncherOpen}
                  title={tr(t, "quickChat", "Quick chat")}
                  data-testid="header-quick-chat-trigger"
                  className={cn(
                    "flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
                    isChatLauncherOpen
                      ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                      : "text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white",
                  )}
                >
                  <ChatIcon aria-hidden="true" className="h-[18px] w-[18px]" />
                </button>
              </>
            )}

            {/* 1. Notifications */}
            <NotificationDropdown />

            {/* 3. Theme Toggle (1-click Light/Dark mode) */}
            <ThemeToggleButton
              ariaLabel={tr(t, "toggleTheme", "Toggle color theme")}
              className="h-9 w-9 rounded-lg border-0 bg-transparent text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:bg-transparent dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
            />

            {/* 4. Help (Question mark -> opens right Help sidebar) */}
            <HeaderHelpDrawer />

            {/* 4. Settings (Gear icon dropdown with role-based sections) */}
            <HeaderSettingsDropdown
              onFocusSearch={() => openGlobalSearch()}
            />
          </div>

          <span
            aria-hidden="true"
            className="mx-1 hidden h-5 w-px bg-gray-200 xl:block dark:bg-gray-800"
          />

          {/* 5. User Avatar Dropdown */}
          <UserDropdown />
        </div>
      </div>

      {isMobileSearchOpen && (
        <div
          className="fixed inset-0 z-99999 flex items-start justify-center bg-gray-950/50 px-3 pt-16 backdrop-blur-[2px] sm:px-6 sm:pt-20"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeMobileSearch(true);
            }
          }}
        >
          <div
            ref={mobileDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={tr(t, "searchDialogLabel", "Global search")}
            data-testid="mobile-search-dialog"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeMobileSearch(true);
                return;
              }
              if (event.key === "Tab" && mobileDialogRef.current) {
                const focusable = Array.from(
                  mobileDialogRef.current.querySelectorAll<HTMLElement>(
                    DIALOG_FOCUSABLE_SELECTOR,
                  ),
                );
                if (focusable.length === 0) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first.focus();
                }
              }
            }}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xl dark:border-gray-800 dark:bg-gray-900"
          >
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                const selected =
                  filteredFeatures[activeIndex] ?? filteredFeatures[0];
                if (selected) {
                  navigateToFeature(selected);
                }
              }}
            >
              <div className="flex items-center gap-2 border-b border-gray-200 px-3 py-2.5 dark:border-gray-800">
                <SearchIcon
                  aria-hidden="true"
                  className="h-[18px] w-[18px] shrink-0 text-gray-500 dark:text-gray-400"
                />
                <input
                  ref={mobileInputRef}
                  type="text"
                  aria-label={t("searchPlaceholder")}
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={(event) =>
                    handleSearchInputKeyDown(event, "mobile")
                  }
                  placeholder={t("searchPlaceholder")}
                  className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-hidden dark:text-white dark:placeholder:text-gray-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label={tr(t, "clearSearch", "Clear search")}
                    onClick={() => {
                      setSearchQuery("");
                      setActiveIndex(0);
                      mobileInputRef.current?.focus();
                    }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-2 focus-visible:outline-brand-500 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                  >
                    ×
                  </button>
                )}
                <button
                  type="button"
                  aria-label={tr(t, "closeSearch", "Close search")}
                  onClick={() => closeMobileSearch(true)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
                >
                  <CloseIcon aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
              {renderSearchResults(
                "max-h-[min(24rem,65dvh)] overflow-y-auto p-1.5",
                "mobile-header-feature-search-results",
              )}
            </form>
          </div>
        </div>
      )}
    </header>
  );
};

export default AppHeader;
