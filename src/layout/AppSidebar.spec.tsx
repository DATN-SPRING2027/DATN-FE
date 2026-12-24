import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AppSidebar, { SIDEBAR_NAV_WATCHDOG_MS } from "./AppSidebar";
import { resolveSwitchDestination } from "./SidebarOrganizationSwitcher";
import enMessages from "@/messages/en.json";
import viMessages from "@/messages/vi.json";
import {
  HANDOVER_SECTION_CHANGE_EVENT,
  dispatchHandoverNavSync,
  type HandoverSectionChangeDetail,
} from "@/components/handover/handover-section-nav";
import { isPointInSafeTriangle } from "./SidebarFlyoutMenu";
import { ApiError } from "@/lib/api-client";
import { useClientStateStore } from "@/stores/client-state";

const managementAccess = vi.hoisted(() => ({
  allowed: {} as Record<string, boolean>,
}));
const knowledgeGapAccess = vi.hoisted(() => ({
  enabledByProject: {} as Record<string, boolean>,
}));
vi.mock("@/lib/queries/projects/useProjectSettings", () => ({
  useProjectManagementAccess: (_organizationId: string, projectId: string) => ({
    canAccessSettings: managementAccess.allowed[projectId] ?? true,
  }),
}));
vi.mock("@/lib/queries/knowledge-gap/useKnowledgeGaps", () => ({
  useKnowledgeGapAvailabilityQuery: (projectId: string, enabled = true) => ({
    data: enabled
      ? {
          features: {
            KNOWLEDGE_GAP:
              knowledgeGapAccess.enabledByProject[projectId] ?? false,
          },
        }
      : undefined,
  }),
}));

const {
  replace,
  logoutAsync,
  selectAsync,
  currentUser,
  organizations,
  projectsData,
  routeState,
} = vi.hoisted(() => ({
  replace: vi.fn(),
  logoutAsync: vi.fn(),
  selectAsync: vi.fn(),
  currentUser: {
    error: undefined as Error | undefined,
    data: {
      id: "user-1",
      name: "Minh Anh",
      email: "minh@example.test",
      organizationId: "org-1",
      roles: ["ADMIN"],
    },
  },
  organizations: { data: [{ id: "org-1", name: "North Star Company" }] },
  projectsData: {
    data: {
      data: [
        {
          id: "69e923c77859fd1c702d4c21",
          organizationId: "org-1",
          name: "Continuum Workspace Core",
          code: "CNTM",
          visibility: "PRIVATE",
          status: "ACTIVE",
        },
        {
          id: "69e923c77859fd1c702d4c99",
          organizationId: "org-1",
          name: "AI Knowledge Engine",
          code: "AIKE",
          visibility: "PUBLIC",
          status: "ACTIVE",
        },
      ],
      pagination: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  },
  routeState: { pathname: "/projects" },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    prefetch: _prefetch,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void _prefetch;
    return (
      <a
        href={href}
        {...props}
        onClick={(event) => {
          props.onClick?.(event);
          if (!event.defaultPrevented) {
            event.preventDefault();
          }
        }}
      >
        {children}
      </a>
    );
  },
  usePathname: () => routeState.pathname,
  useRouter: () => ({ replace, prefetch: vi.fn() }),
}));
vi.mock("@/context/SidebarContext", () => ({
  useSidebar: () => ({
    isExpanded: true,
    isMobileOpen: false,
    isHovered: false,
    setIsHovered: vi.fn(),
  }),
}));
vi.mock("@/components/common/BrandLogo", () => ({
  default: () => <span>Continuum AI</span>,
}));
vi.mock("@/lib/queries/auth/useAuth", () => ({
  useCurrentUserQuery: () => currentUser,
  useLogoutMutation: () => ({
    mutateAsync: logoutAsync,
    isPending: false,
    isError: false,
  }),
}));
vi.mock("@/lib/queries/auth/useAccountOnboarding", () => ({
  useOrganizationOptionsQuery: () => organizations,
  useSelectOrganizationMutation: () => ({
    mutateAsync: selectAsync,
    reset: vi.fn(),
    isPending: false,
    isError: false,
  }),
}));
vi.mock("@/lib/queries/projects/useProjects", () => ({
  useProjectQuery: () => ({
    data: undefined,
    isPending: false,
    isError: false,
  }),
  useProjectsQuery: () => projectsData,
  useInfiniteProjectsQuery: () => ({
    data: { pages: [projectsData.data] },
    isSuccess: true,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: vi.fn(),
  }),
}));
vi.mock("@/icons/index", () => {
  const Icon = () => null;
  return {
    AlertIcon: Icon,
    ArrowRightIcon: Icon,
    BookOpenIcon: Icon,
    ChatIcon: Icon,
    CalenderIcon: Icon,
    CheckCircleIcon: Icon,
    ChevronDownIcon: Icon,
    FolderIcon: Icon,
    GridIcon: Icon,
    GroupIcon: Icon,
    HandShakeIcon: Icon,
    LogOutIcon: Icon,
    PlugInIcon: Icon,
    PlusIcon: Icon,
    SearchIcon: Icon,
    SettingsIcon: Icon,
    ShootingStarIcon: Icon,
    BoxCubeIcon: Icon,
    DocsIcon: Icon,
    FileIcon: Icon,
    TaskIcon: Icon,
    VideoIcon: Icon,
  };
});
vi.mock("next-intl", () => ({
  useTranslations:
    (namespace: string) => (key: string, values?: Record<string, string>) => {
      const translations: Record<string, string> = {
        "sidebar.navigation": "Main navigation",
        "sidebar.projectNavigation": "Project navigation",
        "sidebar.brandLabel": "Continuum AI home",
        "sidebar.groups.project": "Project",
        "sidebar.groups.organization": "Organization",
        "sidebar.groups.workspace": "Workspace",
        "sidebar.items.dashboard": "Dashboard",
        "sidebar.groups.administration": "Administration",
        "sidebar.items.overview": "Overview",
        "sidebar.items.projects": "Projects",
        "sidebar.items.projectOverview": "Overview",
        "sidebar.items.projectMembers": "Members",
        "sidebar.items.workspace": "Workspace",
        "sidebar.items.projectWorkNotes": "Work Notes",
        "sidebar.items.projectDocuments": "Documents",
        "sidebar.items.projectWorkReports": "Work Reports",
        "sidebar.items.knowledgeGap": "Knowledge Gap",
        "sidebar.items.projectHandover": "Handover",
        "sidebar.handoverSections.toggleAria": "Toggle handover section menu",
        "sidebar.handoverSections.groupAria": "Handover package sections",
        "sidebar.handoverSections.overview": "Overview",
        "sidebar.handoverSections.copilot": "Handover Copilot",
        "sidebar.handoverSections.tasksSuccessor": "Tasks",
        "sidebar.handoverSections.tasksDeparting": "Tasks to document",
        "sidebar.handoverSections.notes": "Notes & Knowledge",
        "sidebar.handoverSections.sourcesSuccessor": "Documents & Sources",
        "sidebar.handoverSections.sourcesDeparting": "Sources & Snapshot",
        "sidebar.handoverSections.qaSuccessor": "AI & Clarifications",
        "sidebar.handoverSections.qaDeparting": "Questions",
        "sidebar.items.projectMeetings": "Meet",
        "sidebar.items.projectSettings": "Settings",
        "sidebar.items.chat": "Chat",
        "sidebar.items.workNotes": "Work Notes",
        "sidebar.items.knowledge": "Knowledge",
        "sidebar.items.aiSearch": "AI Chat",
        "sidebar.items.handover": "Handover",
        "sidebar.items.calendar": "Calendar",
        "sidebar.items.members": "Members",
        "sidebar.items.integrations": "Integrations",
        "sidebar.items.settings": "Settings",
        "sidebar.projectLabel": "Project",
        "sidebar.projectSwitcherLabel": "Choose project",
        "sidebar.projectListLabel": "Projects",
        "sidebar.projectUnavailable": "No active projects",
        "sidebar.projectSelectPlaceholder": "Select a project",
        "sidebar.projectsDropdownToggle": "Toggle projects list",
        "sidebar.projectsSubmenuLabel": "Organization projects",
        "sidebar.projectDropdownToggle": `Toggle ${values?.name ?? ""} options`,
        "sidebar.projectActionsLabel": `${values?.name ?? ""} actions`,
        "sidebar.projectsLoading": "Loading projects…",
        "sidebar.projectsLoadError": "Could not load projects.",
        "sidebar.projectsRetry": "Try again",
        "sidebar.projectsEmpty": "No active projects",
        "sidebar.searchProjectsPlaceholder": "Search projects...",
        "sidebar.recentProjectsHeading": "Recent",
        "sidebar.activeProjectStatus": "Active",
        "sidebar.currentProject": "Current project",
        "sidebar.noProjectsMatchSearch": "No matching projects",
        "sidebar.createProject": "Create project",
        "sidebar.viewAllProjects": "View all projects",
        "sidebar.organizationLabel": "Organization",
        "sidebar.organizationUnavailable": "Organization unavailable",
        "sidebar.organizationSwitcherLabel": "Choose organization",
        "sidebar.organizationListLabel": "Organizations",
        "sidebar.organizationLoading": "Loading organizations…",
        "sidebar.organizationLoadError": "Could not load organizations.",
        "sidebar.organizationRetry": "Try again",
        "sidebar.organizationSelectError": "Could not switch organizations.",
        "sidebar.organizationSwitching": "Switching…",
        "sidebar.manageOrganizations": "Manage organizations",
        "sidebar.createOrganization": "Create organization",
        "sidebar.account.signOut": "Sign out",
        "sidebar.account.signingOut": "Signing out…",
        "sidebar.account.signOutError": "Could not sign out. Try again.",
        "sidebar.account.defaultRole": "Member",
      };
      return translations[`${namespace}.${key}`] ?? key;
    },
}));

describe("AppSidebar navigation", () => {
  beforeEach(() => {
    useClientStateStore.setState({
      activeProjectId: null,
      selectedProjectByOrg: {},
    });
    managementAccess.allowed = {};
    currentUser.error = undefined;
    replace.mockReset();
    logoutAsync.mockReset().mockResolvedValue(undefined);
    selectAsync.mockReset().mockResolvedValue(undefined);
    routeState.pathname = "/projects";
    currentUser.data = {
      id: "user-1",
      name: "Minh Anh",
      email: "minh@example.test",
      organizationId: "org-1",
      roles: ["ADMIN"],
    };
    organizations.data = [{ id: "org-1", name: "North Star Company" }];
  });

  it("does not expose cached Manager navigation after identity access is rejected", () => {
    currentUser.error = new ApiError(403, "FORBIDDEN", "Membership revoked");
    render(<AppSidebar />);
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(
      within(nav).queryByRole("link", { name: "Settings" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Members" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Integrations" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Project navigation" }),
    ).not.toBeInTheDocument();
  });

  it("hides Project Settings from a Member and limits a Leader to the authorized Project", () => {
    currentUser.data.roles = ["MEMBER"];
    managementAccess.allowed = {
      "69e923c77859fd1c702d4c21": true,
      "69e923c77859fd1c702d4c99": false,
    };
    render(<AppSidebar />);

    const projectNav = screen.getByRole("navigation", {
      name: "Project navigation",
    });
    expect(
      within(projectNav).getByRole("group", {
        name: "Continuum Workspace Core actions",
      }),
    ).toBeInTheDocument();
    expect(
      within(projectNav).getByRole("link", { name: "Settings" }),
    ).toBeInTheDocument();

    // Switch to AI Knowledge Engine via the Project Selector
    fireEvent.click(screen.getByRole("button", { name: "Choose project" }));
    const projectOptions = screen.getByRole("region", { name: "Projects" });
    fireEvent.click(
      within(projectOptions).getByRole("button", {
        name: /AI Knowledge Engine/,
      }),
    );

    expect(
      within(projectNav).getByRole("group", {
        name: "AI Knowledge Engine actions",
      }),
    ).toBeInTheDocument();
    expect(
      within(projectNav).queryByRole("link", { name: "Settings" }),
    ).not.toBeInTheDocument();
  });

  it("opens a dropdown containing exactly the organizations available to the account", () => {
    render(<AppSidebar />);

    expect(screen.getByText("North Star Company")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Choose organization" }),
    );
    expect(
      screen.getByRole("region", { name: "Organizations" }),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("region", { name: "Organizations" }),
      ).getAllByRole("button"),
    ).toHaveLength(1);
    expect(
      within(screen.getByRole("region", { name: "Organizations" })).getByText(
        "North Star Company",
      ),
    ).toBeInTheDocument();
  });

  it("enforces mutual exclusion so Organization selector and Project selector are never open simultaneously", () => {
    render(<AppSidebar />);

    const orgTrigger = screen.getByRole("button", {
      name: "Choose organization",
    });
    const projectTrigger = screen.getByRole("button", {
      name: "Choose project",
    });

    fireEvent.click(orgTrigger);
    expect(
      screen.getByRole("region", { name: "Organizations" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Projects" }),
    ).not.toBeInTheDocument();

    // Opening Project selector must automatically close Organization selector
    fireEvent.click(projectTrigger);
    expect(
      screen.queryByRole("region", { name: "Organizations" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Projects" }),
    ).toBeInTheDocument();

    // Opening Organization selector again must automatically close Project selector
    fireEvent.click(orgTrigger);
    expect(
      screen.getByRole("region", { name: "Organizations" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Projects" }),
    ).not.toBeInTheDocument();
  });

  it("shows both organization choices and switches workspace when one is selected", async () => {
    organizations.data = [
      { id: "org-1", name: "North Star Company" },
      { id: "org-2", name: "Sunrise Institute" },
    ];
    render(<AppSidebar />);
    fireEvent.click(
      screen.getByRole("button", { name: "Choose organization" }),
    );
    const list = screen.getByRole("region", { name: "Organizations" });

    expect(within(list).getAllByRole("button")).toHaveLength(2);
    await act(async () => {
      fireEvent.click(
        within(list).getByRole("button", { name: /Sunrise Institute/ }),
      );
    });

    expect(selectAsync).toHaveBeenCalledWith("org-2");
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/projects"));
  });

  it("renders the Neural Signature transition overlay while switching organizations and cleans it up if the switch fails", async () => {
    let rejectSwitch!: (reason?: unknown) => void;
    selectAsync.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectSwitch = reject;
        }),
    );
    organizations.data = [
      { id: "org-1", name: "North Star Company" },
      { id: "org-2", name: "Sunrise Institute" },
    ];
    render(<AppSidebar />);
    fireEvent.click(
      screen.getByRole("button", { name: "Choose organization" }),
    );
    const list = screen.getByRole("region", { name: "Organizations" });
    const targetBtn = within(list).getByRole("button", {
      name: /Sunrise Institute/,
    });

    fireEvent.click(targetBtn);
    fireEvent.click(targetBtn);

    expect(selectAsync).toHaveBeenCalledTimes(1);
    expect(
      screen.getByTestId("organization-neural-transition"),
    ).toBeInTheDocument();

    await act(async () => {
      rejectSwitch(new ApiError(500, "INTERNAL_ERROR", "Switch failed"));
    });

    expect(
      screen.queryByTestId("organization-neural-transition"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Organizations" }),
    ).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("routes to /dashboard when switching from /organization/members to an organization without ADMIN access", async () => {
    routeState.pathname = "/organization/members";
    organizations.data = [
      { id: "org-1", name: "North Star Company" },
      { id: "org-2", name: "Sunrise Institute" },
    ];
    selectAsync.mockResolvedValueOnce({
      user: {
        id: "user-1",
        name: "Minh Anh",
        email: "minh@example.test",
        organizationId: "org-2",
        roles: [],
      },
    });
    render(<AppSidebar />);
    fireEvent.click(
      screen.getByRole("button", { name: "Choose organization" }),
    );
    const list = screen.getByRole("region", { name: "Organizations" });

    await act(async () => {
      fireEvent.click(
        within(list).getByRole("button", { name: /Sunrise Institute/ }),
      );
    });

    expect(selectAsync).toHaveBeenCalledWith("org-2");
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  });

  it("closes the organization dropdown with Escape and restores trigger focus", () => {
    render(<AppSidebar />);
    const trigger = screen.getByRole("button", { name: "Choose organization" });
    fireEvent.click(trigger);
    expect(
      screen.getByRole("region", { name: "Organizations" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(
      screen.queryByRole("region", { name: "Organizations" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("keeps available destinations in the requested order and marks the active route", () => {
    render(<AppSidebar />);
    const nav = screen.getByRole("navigation", { name: "Main navigation" });

    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent?.trim()),
    ).toEqual([
      "Dashboard",
      "Projects",
      "Chat",
      "Knowledge",
      "AI Chat",
      "Members",
      "Integrations",
      "Settings",
    ]);
    expect(
      within(nav).getByRole("region", { name: "Organization" }),
    ).toBeInTheDocument();
    expect(
      within(nav).queryByRole("button", { name: "Work Notes" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Work" }),
    ).not.toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Projects" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("renders only the active project's navigation (Overview, Members, Workspace, Work Notes, Settings) and switches project context via the Project Selector", () => {
    routeState.pathname = "/projects/69e923c77859fd1c702d4c21/work-notes";
    render(<AppSidebar />);

    const projectNav = screen.getByRole("navigation", {
      name: "Project navigation",
    });
    const projectActions = within(projectNav).getByRole("group", {
      name: "Continuum Workspace Core actions",
    });

    expect(
      within(projectActions)
        .getAllByRole("link")
        .map((link) => link.textContent?.trim()),
    ).toEqual([
      "Overview",
      "Members",
      "Workspace",
      "Work Notes",
      "Documents",
      "Work Reports",
      "Handover",
      "Meet",
      "Settings",
    ]);
    expect(
      within(projectActions).getByRole("link", { name: "Documents" }),
    ).toHaveAttribute("href", "/projects/69e923c77859fd1c702d4c21/documents");
    expect(
      within(projectActions).getByRole("link", { name: "Work Reports" }),
    ).toHaveAttribute(
      "href",
      "/projects/69e923c77859fd1c702d4c21/work-reports",
    );
    expect(
      within(projectActions).getByRole("link", { name: "Meet" }),
    ).toHaveAttribute("href", "/projects/69e923c77859fd1c702d4c21/meetings");

    expect(
      within(projectActions).getByRole("link", { name: "Overview" }),
    ).toHaveAttribute("href", "/projects/69e923c77859fd1c702d4c21/overview");
    expect(
      within(projectActions).getByRole("link", { name: "Members" }),
    ).toHaveAttribute("href", "/projects/69e923c77859fd1c702d4c21/members");
    expect(
      within(projectActions).getByRole("link", { name: "Workspace" }),
    ).toHaveAttribute("href", "/projects/69e923c77859fd1c702d4c21/work");
    expect(
      within(projectActions).getByRole("link", { name: "Work Notes" }),
    ).toHaveAttribute("href", "/projects/69e923c77859fd1c702d4c21/work-notes");
    expect(
      within(projectActions).getByRole("link", { name: "Work Notes" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(projectActions).getByRole("link", { name: "Handover" }),
    ).toHaveAttribute("href", "/projects/69e923c77859fd1c702d4c21/handover");
    expect(
      within(projectActions).getByRole("link", { name: "Settings" }),
    ).toHaveAttribute("href", "/projects/69e923c77859fd1c702d4c21/settings");

    // Ensure non-selected projects do NOT duplicate navigation groups in the sidebar
    expect(
      within(projectNav).queryByRole("group", {
        name: "AI Knowledge Engine actions",
      }),
    ).not.toBeInTheDocument();

    // Open Project Selector, filter projects by search, and switch to AI Knowledge Engine
    fireEvent.click(screen.getByRole("button", { name: "Choose project" }));
    const projectDropdown = screen.getByRole("region", { name: "Projects" });
    const searchInput = within(projectDropdown).getByRole("searchbox", {
      name: "Search projects...",
    });

    fireEvent.change(searchInput, { target: { value: "AIKE" } });
    expect(
      within(projectDropdown).queryByRole("button", {
        name: /Continuum Workspace Core/,
      }),
    ).not.toBeInTheDocument();
    const targetProjectBtn = within(projectDropdown).getByRole("button", {
      name: /AI Knowledge Engine/,
    });
    expect(targetProjectBtn).toBeInTheDocument();

    expect(
      within(projectDropdown).getByRole("link", { name: "Create project" }),
    ).toHaveAttribute("href", "/projects/new");
    expect(
      within(projectDropdown).getByRole("link", { name: "View all projects" }),
    ).toHaveAttribute("href", "/projects");

    fireEvent.click(targetProjectBtn);
    expect(replace).toHaveBeenCalledWith(
      "/projects/69e923c77859fd1c702d4c99/work-notes",
    );
  });

  it("keeps the user on /workspace?projectId=<id> when switching project from /workspace", () => {
    routeState.pathname = "/workspace";
    render(<AppSidebar />);

    fireEvent.click(screen.getByRole("button", { name: "Choose project" }));
    const projectDropdown = screen.getByRole("region", { name: "Projects" });
    fireEvent.click(
      within(projectDropdown).getByRole("button", {
        name: /AI Knowledge Engine/,
      }),
    );

    expect(replace).toHaveBeenCalledWith(
      "/workspace?projectId=69e923c77859fd1c702d4c99",
    );
  });

  it("keeps the user on /knowledge?projectId=<id> and dispatches workspace-project-switch when switching project from /knowledge", () => {
    routeState.pathname = "/knowledge";
    const switchListener = vi.fn();
    window.addEventListener(
      "continuum:workspace-project-switch",
      switchListener,
    );
    try {
      render(<AppSidebar />);

      fireEvent.click(screen.getByRole("button", { name: "Choose project" }));
      const projectDropdown = screen.getByRole("region", { name: "Projects" });
      fireEvent.click(
        within(projectDropdown).getByRole("button", {
          name: /AI Knowledge Engine/,
        }),
      );

      expect(replace).toHaveBeenCalledWith(
        "/knowledge?projectId=69e923c77859fd1c702d4c99",
      );
      expect(switchListener).toHaveBeenCalledTimes(1);
      expect(
        (switchListener.mock.calls[0][0] as CustomEvent<{ projectId: string }>)
          .detail,
      ).toEqual({ projectId: "69e923c77859fd1c702d4c99" });
    } finally {
      window.removeEventListener(
        "continuum:workspace-project-switch",
        switchListener,
      );
    }
  });

  it("remembers a project opened via /projects/<id>/* when navigating to organization-level routes like /knowledge or /chat", () => {
    routeState.pathname = "/projects/69e923c77859fd1c702d4c99/overview";
    const view = render(<AppSidebar />);

    expect(
      screen.getByRole("group", { name: "AI Knowledge Engine actions" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Knowledge" })).toHaveAttribute(
      "href",
      "/knowledge?projectId=69e923c77859fd1c702d4c99",
    );

    // Move to /chat (no projectId in pathname): sidebar must retain AI Knowledge Engine
    routeState.pathname = "/chat";
    view.rerender(<AppSidebar />);

    expect(
      screen.getByRole("group", { name: "AI Knowledge Engine actions" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Knowledge" })).toHaveAttribute(
      "href",
      "/knowledge?projectId=69e923c77859fd1c702d4c99",
    );
  });

  it("hides Organization Members and Settings from navigation when the user lacks organization.memberships.read", () => {
    currentUser.data = {
      ...currentUser.data,
      roles: ["MEMBER"],
    };
    render(<AppSidebar />);
    const nav = screen.getByRole("navigation", { name: "Main navigation" });

    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent?.trim()),
    ).toEqual(["Projects", "Chat", "Knowledge", "AI Chat", "Integrations"]);
    expect(
      within(nav).queryByRole("link", { name: "Members" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("link", { name: "Settings" }),
    ).not.toBeInTheDocument();
  });

  it("keeps Organization Members hidden for non-admin roles even with an unsupported read permission claim", () => {
    currentUser.data = {
      ...currentUser.data,
      roles: ["MEMBER"],
      permissions: ["organization.memberships.read"],
    } as typeof currentUser.data;
    render(<AppSidebar />);
    const nav = screen.getByRole("navigation", { name: "Main navigation" });

    expect(
      within(nav).queryByRole("link", { name: "Members" }),
    ).not.toBeInTheDocument();
  });

  it("does not expose deferred Platform operations to a Platform Operator", () => {
    currentUser.data = {
      ...currentUser.data,
      roles: ["PLATFORM_OPERATOR"],
    };
    render(<AppSidebar />);

    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    const controls = [
      ...within(nav).queryAllByRole("link"),
      ...within(nav).queryAllByRole("button"),
    ];

    expect(
      controls.filter((control) =>
        /platform|operations|configuration/i.test(
          control.getAttribute("aria-label") ?? control.textContent ?? "",
        ),
      ),
    ).toHaveLength(0);
    expect(
      within(nav)
        .getAllByRole("link")
        .some((link) => link.getAttribute("href")?.includes("/platform")),
    ).toBe(false);
  });

  it("renders Knowledge and Integrations as accessible routed links with dark-mode legible text", () => {
    render(<AppSidebar />);

    expect(screen.getByRole("complementary")).toHaveClass("dark:text-gray-100");
    expect(screen.getByRole("link", { name: "Knowledge" })).toHaveAttribute(
      "href",
      "/knowledge?projectId=69e923c77859fd1c702d4c21",
    );
    expect(screen.getByRole("link", { name: "Integrations" })).toHaveAttribute(
      "href",
      "/organization/integrations",
    );
  });

  it("shows the signed-in account and redirects only after a successful sign-out", async () => {
    render(<AppSidebar />);

    expect(screen.getByText("Minh Anh")).toBeInTheDocument();
    expect(screen.getByText("organizationAdmin")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(logoutAsync).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/signin"));
  });

  it("does not open hover flyout popovers when hovering over Dashboard, Projects, Chat, Members, or Settings", () => {
    vi.useFakeTimers();
    try {
      render(<AppSidebar />);
      const nav = screen.getByRole("navigation", { name: "Main navigation" });
      for (const name of [
        "Dashboard",
        "Projects",
        "Chat",
        "Members",
        "Settings",
      ]) {
        const item = within(nav).getByRole("link", { name }).closest("li")!;
        fireEvent.mouseEnter(item);
        act(() => {
          vi.advanceTimersByTime(300);
        });
      }
      expect(screen.queryByTestId(/sidebar-flyout-/)).not.toBeInTheDocument();
      expect(
        isPointInSafeTriangle(
          { x: 240, y: 180 },
          { x: 200, y: 160 },
          { x: 290, y: 120 },
          { x: 290, y: 320 },
        ),
      ).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("allows dragging the sidebar edge resizer between 180px and 420px and resets to 256px on double-click", () => {
    render(<AppSidebar />);
    const aside = screen.getByRole("complementary");
    const resizer = screen.getByTestId("sidebar-resizer");

    expect(aside).toHaveStyle({ width: "256px" });

    fireEvent.mouseDown(resizer, { button: 0, clientX: 256 });
    fireEvent.mouseMove(window, { clientX: 320 });
    fireEvent.mouseUp(window);
    expect(aside).toHaveStyle({ width: "320px" });

    fireEvent.mouseDown(resizer, { button: 0, clientX: 320 });
    fireEvent.mouseMove(window, { clientX: 520 });
    fireEvent.mouseUp(window);
    expect(aside).toHaveStyle({ width: "420px" });

    fireEvent.mouseDown(resizer, { button: 0, clientX: 420 });
    fireEvent.mouseMove(window, { clientX: 90 });
    fireEvent.mouseUp(window);
    expect(aside).toHaveStyle({ width: "64px" });
    expect(screen.queryByText("Projects")).not.toBeInTheDocument();

    fireEvent.mouseEnter(aside);
    expect(aside).toHaveStyle({ width: "64px" });
    expect(screen.queryByText("Projects")).not.toBeInTheDocument();

    fireEvent.doubleClick(resizer);
    expect(aside).toHaveStyle({ width: "256px" });
    expect(screen.getByText("Projects")).toBeInTheDocument();
  });

  it("glides the floating hover pill across items and optimistically moves the active indicator on click", () => {
    routeState.pathname = "/dashboard";
    render(<AppSidebar />);

    const mainNav = screen.getByRole("navigation", { name: "Main navigation" });
    const projectNav = screen.getByRole("navigation", {
      name: "Project navigation",
    });
    const dashboardLink = within(mainNav).getByRole("link", {
      name: "Dashboard",
    });
    const handoverLink = within(projectNav).getByRole("link", {
      name: "Handover",
    });

    expect(dashboardLink).toHaveAttribute("data-active", "true");
    expect(
      within(dashboardLink).getByTestId("sidebar-active-pill"),
    ).toBeInTheDocument();
    expect(
      within(dashboardLink).getByTestId("sidebar-active-bar"),
    ).toBeInTheDocument();

    fireEvent.mouseEnter(handoverLink);
    expect(
      within(handoverLink).getByTestId("sidebar-hover-pill-project:handover"),
    ).toBeInTheDocument();

    fireEvent.click(handoverLink);
    expect(handoverLink).toHaveAttribute("data-active", "true");
    expect(handoverLink).toHaveAttribute("data-pending", "true");
    expect(dashboardLink).not.toHaveAttribute("data-active");
    expect(within(handoverLink).getByTestId("sidebar-active-pill")).toHaveClass(
      "sidebar-item-pending-shimmer",
    );
    expect(
      within(handoverLink).getByTestId("sidebar-active-bar"),
    ).toBeInTheDocument();
  });

  it("recovers from a hung router transition via the watchdog without requiring a manual F5 reload", () => {
    vi.useFakeTimers();
    const hardNavigate = vi.fn();
    const tabChangeListener = vi.fn();
    window.addEventListener("continuum:project-tab-change", tabChangeListener);
    try {
      routeState.pathname = "/chat";
      render(<AppSidebar onHardNavigate={hardNavigate} />);

      const projectNav = screen.getByRole("navigation", {
        name: "Project navigation",
      });
      const membersLink = within(projectNav).getByRole("link", {
        name: "Members",
      });
      const workNotesLink = within(projectNav).getByRole("link", {
        name: "Work Notes",
      });

      fireEvent.click(membersLink);
      // Outside /projects/[id]/*, clicking Members must not dispatch a spurious project-tab-change
      expect(tabChangeListener).not.toHaveBeenCalled();
      // Only the clicked item carries aria-busy="true", never idle siblings
      expect(membersLink).toHaveAttribute("aria-busy", "true");
      expect(workNotesLink).not.toHaveAttribute("aria-busy");
      expect(hardNavigate).not.toHaveBeenCalled();

      // Clicking another item while still stuck on /chat preserves stuckSince instead of resetting the full timer
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      fireEvent.click(workNotesLink);
      expect(workNotesLink).toHaveAttribute("aria-busy", "true");
      expect(membersLink).not.toHaveAttribute("aria-busy");

      act(() => {
        vi.advanceTimersByTime(SIDEBAR_NAV_WATCHDOG_MS - 2000);
      });
      expect(hardNavigate).toHaveBeenCalledTimes(1);
      expect(hardNavigate).toHaveBeenCalledWith(
        "/projects/69e923c77859fd1c702d4c21/work-notes",
      );
    } finally {
      window.removeEventListener(
        "continuum:project-tab-change",
        tabChangeListener,
      );
      vi.useRealTimers();
    }
  });

  it("keeps the in-flight transition when the user clicks the pending item again instead of reloading the page", () => {
    const hardNavigate = vi.fn();
    routeState.pathname = "/chat";
    render(<AppSidebar onHardNavigate={hardNavigate} />);

    const projectNav = screen.getByRole("navigation", {
      name: "Project navigation",
    });
    const membersLink = within(projectNav).getByRole("link", {
      name: "Members",
    });

    fireEvent.click(membersLink);
    expect(membersLink).toHaveAttribute("data-pending", "true");
    expect(hardNavigate).not.toHaveBeenCalled();

    // The repeated click is swallowed (fireEvent returns false when prevented).
    expect(fireEvent.click(membersLink)).toBe(false);
    expect(hardNavigate).not.toHaveBeenCalled();
    expect(membersLink).toHaveAttribute("data-pending", "true");
  });

  it("cancels the fallback watchdog cleanly when SPA navigation completes normally", () => {
    vi.useFakeTimers();
    const hardNavigate = vi.fn();
    try {
      routeState.pathname = "/chat";
      const view = render(<AppSidebar onHardNavigate={hardNavigate} />);

      const projectNav = screen.getByRole("navigation", {
        name: "Project navigation",
      });
      fireEvent.click(
        within(projectNav).getByRole("link", { name: "Members" }),
      );

      routeState.pathname = "/projects/69e923c77859fd1c702d4c21/members";
      view.rerender(<AppSidebar onHardNavigate={hardNavigate} />);

      act(() => {
        vi.advanceTimersByTime(SIDEBAR_NAV_WATCHDOG_MS + 500);
      });
      expect(hardNavigate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("recovers cleanly when returning to Overview after an in-page Members sync without getting pending state stuck, and ignores Ctrl+Click", () => {
    const hardNavigate = vi.fn();
    routeState.pathname = "/projects/69e923c77859fd1c702d4c21/overview";
    const handleInPlaceTabChange = (event: Event) => {
      event.preventDefault();
    };
    window.addEventListener(
      "continuum:project-tab-change",
      handleInPlaceTabChange,
    );
    try {
      render(<AppSidebar onHardNavigate={hardNavigate} />);
      const projectNav = screen.getByRole("navigation", {
        name: "Project navigation",
      });
      const overviewLink = within(projectNav).getByRole("link", {
        name: "Overview",
      });
      const membersLink = within(projectNav).getByRole("link", {
        name: "Members",
      });

      // Ctrl+Click opens in new tab and must not alter active/pending state
      fireEvent.click(membersLink, { ctrlKey: true });
      expect(overviewLink).toHaveAttribute("aria-current", "page");
      expect(membersLink).not.toHaveAttribute("data-pending");

      // Simulate user clicking the in-page Members card while Next.js pathname is still /overview
      act(() => {
        window.dispatchEvent(
          new CustomEvent("continuum:project-tab-sync", {
            detail: {
              projectId: "69e923c77859fd1c702d4c21",
              tab: "members",
            },
          }),
        );
      });
      expect(membersLink).toHaveAttribute("aria-current", "page");
      expect(overviewLink).not.toHaveAttribute("aria-current");

      // Clicking Overview back (where targetHref === pathname === /overview) switches in-place
      // without leaving Overview stuck in data-pending="true"
      const probeEvent = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        button: 0,
      });
      let preventCount = 0;
      const origPrevent = probeEvent.preventDefault.bind(probeEvent);
      probeEvent.preventDefault = () => {
        preventCount += 1;
        origPrevent();
      };
      act(() => {
        overviewLink.dispatchEvent(probeEvent);
      });
      expect(preventCount).toBe(1);
      expect(overviewLink).toHaveAttribute("aria-current", "page");
      expect(overviewLink).not.toHaveAttribute("data-pending");
      expect(hardNavigate).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(
        "continuum:project-tab-change",
        handleInPlaceTabChange,
      );
    }
  });

  it("reserves sidebar project navigation height with a non-landmark skeleton while projects are loading", () => {
    const prevData = projectsData.data;
    const prevLoading = projectsData.isLoading;
    projectsData.data = {
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    };
    projectsData.isLoading = true;
    try {
      render(<AppSidebar />);
      expect(
        screen.getByTestId("sidebar-project-nav-skeleton"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("navigation", { name: "Project navigation" }),
      ).not.toBeInTheDocument();
    } finally {
      projectsData.data = prevData;
      projectsData.isLoading = prevLoading;
    }
  });

  it("expands the Handover dropdown with role-tailored sub-sections when viewing a participant handover detail and dispatches section changes", () => {
    const projectId = "69e923c77859fd1c702d4c21";
    const handoverId = "69e923c77859fd1c702d4d01";
    routeState.pathname = `/projects/${projectId}/handover/${handoverId}`;

    const received: HandoverSectionChangeDetail[] = [];
    const onSectionChange = (event: Event) => {
      received.push(
        (event as CustomEvent<HandoverSectionChangeDetail>).detail,
      );
    };
    window.addEventListener(HANDOVER_SECTION_CHANGE_EVENT, onSectionChange);

    try {
      render(<AppSidebar />);
      act(() => {
        dispatchHandoverNavSync({
          projectId,
          handoverId,
          role: "SUCCESSOR",
          activeSection: "overview",
          published: true,
          showQa: true,
          counts: {
            tasks: 3,
            notes: 2,
            pendingChecklist: 1,
            missingNotes: 0,
            sources: 13,
            openQuestions: 0,
          },
        });
      });

      const submenu = screen.getByRole("group", {
        name: "Handover package sections",
      });
      expect(
        within(submenu).getByRole("button", { name: "Overview" }),
      ).toHaveAttribute("aria-current", "page");
      expect(
        within(submenu).getByRole("button", { name: /Tasks\s*3/ }),
      ).toBeInTheDocument();
      expect(
        within(submenu).getByRole("button", { name: /Notes & Knowledge\s*1/ }),
      ).toBeInTheDocument();
      expect(
        within(submenu).getByRole("button", {
          name: /Documents & Sources\s*13/,
        }),
      ).toBeInTheDocument();
      expect(
        within(submenu).getByRole("button", { name: "AI & Clarifications" }),
      ).toBeInTheDocument();

      fireEvent.click(
        within(submenu).getByRole("button", { name: /Notes & Knowledge/ }),
      );
      expect(received).toEqual([
        { projectId, handoverId, section: "notes" },
      ]);

      // Toggle dropdown closed and open cleanly
      const toggleBtn = screen.getByRole("button", {
        name: "Toggle handover section menu",
      });
      fireEvent.click(toggleBtn);
      expect(
        screen.queryByRole("group", { name: "Handover package sections" }),
      ).not.toBeInTheDocument();
      fireEvent.click(toggleBtn);
      expect(
        screen.getByRole("group", { name: "Handover package sections" }),
      ).toBeInTheDocument();
    } finally {
      act(() => {
        dispatchHandoverNavSync(null);
      });
      window.removeEventListener(
        HANDOVER_SECTION_CHANGE_EVENT,
        onSectionChange,
      );
    }
  });

  it("highlights Documents and Work Reports with exact active route matching and preserves them on project switch", () => {
    const projectId = "69e923c77859fd1c702d4c21";
    routeState.pathname = `/projects/${projectId}/documents`;
    const view = render(<AppSidebar />);

    const projectNav = screen.getByRole("navigation", {
      name: "Project navigation",
    });
    const docsLink = within(projectNav).getByRole("link", {
      name: "Documents",
    });
    const reportsLink = within(projectNav).getByRole("link", {
      name: "Work Reports",
    });
    const overviewLink = within(projectNav).getByRole("link", {
      name: "Overview",
    });

    expect(docsLink).toHaveAttribute("aria-current", "page");
    expect(reportsLink).not.toHaveAttribute("aria-current");
    expect(overviewLink).not.toHaveAttribute("aria-current");

    // Nested documents route also keeps Documents active
    routeState.pathname = `/projects/${projectId}/documents/doc-42`;
    view.rerender(<AppSidebar />);
    expect(
      within(projectNav).getByRole("link", { name: "Documents" }),
    ).toHaveAttribute("aria-current", "page");

    // Work Reports route and nested report route highlight Work Reports
    routeState.pathname = `/projects/${projectId}/work-reports/report-7`;
    view.rerender(<AppSidebar />);
    expect(
      within(projectNav).getByRole("link", { name: "Work Reports" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(projectNav).getByRole("link", { name: "Documents" }),
    ).not.toHaveAttribute("aria-current");

    // Switching projects from /work-reports keeps the user on /work-reports
    fireEvent.click(screen.getByRole("button", { name: "Choose project" }));
    const projectDropdown = screen.getByRole("region", { name: "Projects" });
    fireEvent.click(
      within(projectDropdown).getByRole("button", {
        name: /AI Knowledge Engine/,
      }),
    );
    expect(replace).toHaveBeenCalledWith(
      "/projects/69e923c77859fd1c702d4c99/work-reports",
    );
  });

  it("gates the Knowledge Gap project navigation item by BE feature availability and preserves /knowledge-gaps on project switch", () => {
    routeState.pathname = "/projects/69e923c77859fd1c702d4c21/knowledge-gaps";
    knowledgeGapAccess.enabledByProject = {
      "69e923c77859fd1c702d4c21": false,
    };

    const { rerender } = render(<AppSidebar />);
    expect(
      screen.queryByRole("link", { name: "Knowledge Gap" }),
    ).not.toBeInTheDocument();

    knowledgeGapAccess.enabledByProject = {
      "69e923c77859fd1c702d4c21": true,
    };
    rerender(<AppSidebar />);

    const gapLink = screen.getByRole("link", { name: "Knowledge Gap" });
    expect(gapLink).toHaveAttribute(
      "href",
      "/projects/69e923c77859fd1c702d4c21/knowledge-gaps",
    );
    expect(gapLink).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: "Choose project" }));
    const projectDropdown = screen.getByRole("region", { name: "Projects" });
    fireEvent.click(
      within(projectDropdown).getByRole("button", {
        name: /AI Knowledge Engine/,
      }),
    );
    expect(replace).toHaveBeenCalledWith(
      "/projects/69e923c77859fd1c702d4c99/knowledge-gaps",
    );
    knowledgeGapAccess.enabledByProject = {};
  });

  it("shows Handover Copilot section in the handover sidebar dropdown only when showCopilot is true and dispatches copilot section change", () => {
    routeState.pathname =
      "/projects/69e923c77859fd1c702d4c21/handover/handover-1";
    const received: HandoverSectionChangeDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<HandoverSectionChangeDetail>).detail);
    };
    window.addEventListener(HANDOVER_SECTION_CHANGE_EVENT, listener);

    try {
      render(<AppSidebar />);
      act(() => {
        dispatchHandoverNavSync({
          projectId: "69e923c77859fd1c702d4c21",
          handoverId: "handover-1",
          role: "SUCCESSOR",
          activeSection: "overview",
          published: true,
          showQa: true,
          showCopilot: false,
          counts: {
            tasks: 2,
            notes: 1,
            pendingChecklist: 0,
            missingNotes: 0,
            sources: 3,
            openQuestions: 0,
          },
        });
      });

      expect(
        screen.queryByRole("button", { name: "Handover Copilot" }),
      ).not.toBeInTheDocument();

      act(() => {
        dispatchHandoverNavSync({
          projectId: "69e923c77859fd1c702d4c21",
          handoverId: "handover-1",
          role: "SUCCESSOR",
          activeSection: "overview",
          published: true,
          showQa: true,
          showCopilot: true,
          counts: {
            tasks: 2,
            notes: 1,
            pendingChecklist: 0,
            missingNotes: 0,
            sources: 3,
            openQuestions: 0,
          },
        });
      });

      const copilotBtn = screen.getByRole("button", {
        name: "Handover Copilot",
      });
      fireEvent.click(copilotBtn);
      expect(received).toContainEqual({
        projectId: "69e923c77859fd1c702d4c21",
        handoverId: "handover-1",
        section: "copilot",
      });
    } finally {
      window.removeEventListener(HANDOVER_SECTION_CHANGE_EVENT, listener);
    }
  });

  it("localizes projectMeetings, projectDocuments, and projectWorkReports cleanly in vi.json with EN/VI parity", () => {
    expect(viMessages.sidebar.items.projectMeetings).toBe("Cuộc họp");
    expect(viMessages.sidebar.items.projectMeetings).not.toBe("Meet");
    expect(enMessages.sidebar.items.projectDocuments).toBeTruthy();
    expect(viMessages.sidebar.items.projectDocuments).toBeTruthy();
    expect(enMessages.sidebar.items.projectWorkReports).toBeTruthy();
    expect(viMessages.sidebar.items.projectWorkReports).toBeTruthy();
  });

  it("drops dead /calendar and legacy /users routes on org switch while preserving valid org-level destinations", () => {
    const adminUser = {
      id: "user-1",
      name: "Minh Anh",
      email: "minh@example.test",
      organizationId: "org-2",
      roles: ["ADMIN"],
    };
    const memberUser = { ...adminUser, roles: ["MEMBER"] };

    expect(resolveSwitchDestination("/calendar", adminUser)).toBe("/dashboard");
    expect(resolveSwitchDestination("/users", adminUser)).toBe("/dashboard");
    expect(resolveSwitchDestination("/users", memberUser)).toBe("/dashboard");
    expect(resolveSwitchDestination("/notifications", memberUser)).toBe(
      "/notifications",
    );
    expect(resolveSwitchDestination("/chat", memberUser)).toBe("/chat");
    expect(resolveSwitchDestination("/chat/room-99", memberUser)).toBe(
      "/dashboard",
    );
    expect(resolveSwitchDestination("/ai-chat", memberUser)).toBe("/ai-chat");
    expect(resolveSwitchDestination("/knowledge", memberUser)).toBe(
      "/knowledge",
    );
    expect(resolveSwitchDestination("/workspace", memberUser)).toBe(
      "/workspace",
    );
    expect(resolveSwitchDestination("/organization/members", adminUser)).toBe(
      "/organization/members",
    );
    expect(resolveSwitchDestination("/organization/members", memberUser)).toBe(
      "/dashboard",
    );
  });

  it("allows collapsing and re-expanding Project and Organization sidebar groups", () => {
    routeState.pathname = "/dashboard";
    render(<AppSidebar />);

    const projectToggle = screen.getByRole("button", { name: "Project" });
    const orgToggle = screen.getByRole("button", { name: "Organization" });

    expect(projectToggle).toHaveAttribute("aria-expanded", "true");
    expect(orgToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Projects" })).toBeInTheDocument();

    fireEvent.click(projectToggle);
    expect(projectToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Overview" })).not.toBeInTheDocument();

    fireEvent.click(orgToggle);
    expect(orgToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Projects" })).not.toBeInTheDocument();

    fireEvent.click(projectToggle);
    expect(projectToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Overview" })).toBeInTheDocument();
  });
});
