import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarProvider } from "@/context/SidebarContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { AppProviders } from "@/lib/providers/AppProviders";
import { useClientStateStore } from "@/stores/client-state";
import AppHeader from "./AppHeader";

const replace = vi.fn();
const routeState = vi.hoisted(() => ({ pathname: "/dashboard" }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => routeState.pathname,
  Link: ({
    children,
    href,
    onClick,
    className,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
    onClick?: () => void;
    className?: string;
  }) => (
    <a href={href} onClick={onClick} className={className} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values?.plan ? `${key}:${values.plan}` : key,
}));

vi.mock("@/i18n/languages", () => ({
  getLanguage: () => ({
    FlagIcon: () => null,
    name: "English",
    shortName: "English",
  }),
  languages: [
    {
      id: "en",
      name: "English",
      shortName: "English",
      FlagIcon: () => null,
    },
  ],
}));

vi.mock("@/components/common/BrandLogo", () => ({
  default: () => <span>ContinuumLogo</span>,
}));

vi.mock("@/components/chat/ChatNotifications", () => ({
  default: () => <button type="button">NotificationsMock</button>,
}));

function mockSessionFetch(
  roles: string[],
  projects: Array<Record<string, unknown>> = [],
) {
  vi.spyOn(global, "fetch").mockImplementation(async (url) => {
    const target = String(url);
    if (target.endsWith("/auth/me")) {
      return new Response(
        JSON.stringify({
          id: "user-1",
          name: "Phuc Nguyen",
          email: "phuc@continuum.ai",
          organizationId: "org-1",
          roles,
        }),
      );
    }
    if (target.endsWith("/iam/users/user-1")) {
      return new Response(
        JSON.stringify({
          id: "user-1",
          fullName: "Phuc Nguyen",
          avatarUrl: null,
        }),
      );
    }
    if (target.includes("/projects")) {
      return new Response(
        JSON.stringify({
          data: projects,
          pagination: {
            page: 1,
            pageSize: projects.length || 20,
            totalItems: projects.length,
            totalPages: projects.length ? 1 : 0,
          },
        }),
      );
    }
    return new Response("{}");
  });
}

function renderHeader() {
  return render(
    <AppProviders>
      <ThemeProvider>
        <SidebarProvider>
          <AppHeader />
        </SidebarProvider>
      </ThemeProvider>
    </AppProviders>,
  );
}

describe("AppHeader", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    replace.mockReset();
    routeState.pathname = "/dashboard";
    useClientStateStore.setState({
      activeProjectId: null,
      selectedProjectByOrg: {},
    });
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it("renders centered search input without Ctrl/Cmd+K badge, searches system features, hides fake Update modal, and toggles Help drawer", async () => {
    mockSessionFetch(["ADMIN"]);
    renderHeader();

    const searchInput = screen.getByPlaceholderText("searchPlaceholder");
    expect(searchInput).toBeInTheDocument();
    expect(screen.queryByText("⌘")).not.toBeInTheDocument();

    // Search for Chat feature and press Enter to navigate
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "tin nhan" } });
    const resultsRegion = screen.getByRole("region", { name: "System features" });
    expect(within(resultsRegion).getByRole("link", { name: /Chat/i })).toHaveAttribute(
      "href",
      "/chat",
    );
    fireEvent.submit(searchInput.closest("form")!);
    expect(replace).toHaveBeenCalledWith("/chat");

    // Fake demo Update button is removed from production header
    expect(screen.queryByRole("button", { name: "update" })).not.toBeInTheDocument();

    // Toggle Help right sidebar
    fireEvent.click(screen.getByRole("button", { name: "help" }));
    expect(
      screen.getByRole("complementary", { name: "helpDrawer.title" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /helpDrawer\.developerDocs/i }),
    ).toHaveAttribute("href", "/docs");
    expect(
      screen.getByRole("link", { name: /helpDrawer\.mcpIntegrations/i }),
    ).toHaveAttribute("href", "/organization/integrations");
    fireEvent.click(
      screen.getByRole("button", { name: "helpDrawer.keyboardShortcuts" }),
    );
    expect(screen.getByText("helpDrawer.shortcutSearch")).toBeInTheDocument();
  });

  it("exposes /docs and /organization/integrations in Cmd/Ctrl+K quick search", async () => {
    mockSessionFetch(["MEMBER"]);
    renderHeader();

    const searchInput = screen.getByPlaceholderText("searchPlaceholder");
    await waitFor(() =>
      expect(screen.getByText("Phuc Nguyen")).toBeInTheDocument(),
    );

    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "cursor" } });
    const resultsRegion = screen.getByRole("region", { name: "System features" });
    expect(
      within(resultsRegion).getByRole("link", {
        name: /MCP Integrations & API Keys/i,
      }),
    ).toHaveAttribute("href", "/organization/integrations");

    fireEvent.change(searchInput, { target: { value: "developer mcp" } });
    expect(
      within(resultsRegion).getByRole("link", {
        name: /Developer & MCP Docs/i,
      }),
    ).toHaveAttribute("href", "/docs");
  });

  it("debounces project search and requests suggestions with the search query", async () => {
    mockSessionFetch(["ADMIN"], [
      {
        id: "project-1",
        organizationId: "org-1",
        name: "Apollo",
        code: "APOLLO",
        visibility: "PRIVATE",
        status: "ACTIVE",
        createdBy: "user-1",
        createdAt: "2026-10-01T00:00:00.000Z",
        updatedAt: "2026-10-20T00:00:00.000Z",
      },
    ]);
    renderHeader();

    const searchInput = screen.getByPlaceholderText("searchPlaceholder");
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Ap" } });

    await waitFor(() => {
      const projectRequests = vi
        .mocked(global.fetch)
        .mock.calls.map(([url]) => String(url))
        .filter((url) => url.includes("/projects?"));
      expect(projectRequests).toHaveLength(1);
      expect(projectRequests[0]).toContain(
        "/projects?page=1&pageSize=8&status=ACTIVE&q=Ap&includeTotal=false",
      );
    });

    fireEvent.change(searchInput, { target: { value: "Apollo" } });
    await waitFor(() => {
      const projectRequests = vi
        .mocked(global.fetch)
        .mock.calls.map(([url]) => String(url))
        .filter((url) => url.includes("/projects?"));
      expect(projectRequests).toHaveLength(2);
      expect(projectRequests[1]).toContain("q=Apollo");
    });
  });

  it("shows role-adapted Settings items and closes Settings when opening UserDropdown", async () => {
    mockSessionFetch(["ADMIN"]);
    renderHeader();

    await waitFor(() =>
      expect(screen.getByText("Phuc Nguyen")).toBeInTheDocument(),
    );
    expect(
      vi.mocked(global.fetch).mock.calls.some(([url]) =>
        String(url).includes("/projects?"),
      ),
    ).toBe(false);

    // Open Settings dropdown as Manager (ADMIN)
    fireEvent.click(screen.getByRole("button", { name: "settings" }));
    expect(vi.mocked(global.fetch).mock.calls.some(([url]) => String(url).includes("/projects?page=1&pageSize=20"))).toBe(false);
    expect(
      screen.getByText("settingsMenu.systemTitle"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("settingsMenu.userManagementTitle"),
    ).toBeInTheDocument();

    // Clicking UserDropdown avatar button closes Settings dropdown (mutual exclusion)
    const avatarBtn = screen.getByRole("button", { name: /Phuc Nguyen/ });
    fireEvent.mouseDown(avatarBtn);
    fireEvent.click(avatarBtn);

    expect(
      screen.queryByText("settingsMenu.systemTitle"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("profile")).toBeInTheDocument();
    expect(screen.getByText("theme")).toBeInTheDocument();
    expect(screen.getByText("language")).toBeInTheDocument();
    expect(screen.getByText("switchAccount")).toBeInTheDocument();

    // Open Theme submenu inside UserDropdown
    fireEvent.click(screen.getByRole("button", { name: "theme" }));
    expect(screen.getByText("themeLight")).toBeInTheDocument();
    expect(screen.getByText("themeDark")).toBeInTheDocument();
    expect(screen.getByText("themeSystem")).toBeInTheDocument();
  });

  it("hides admin settings items for Member role", async () => {
    mockSessionFetch(["MEMBER"]);
    renderHeader();

    await waitFor(() =>
      expect(screen.getByText("Phuc Nguyen")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "settings" }));
    expect(
      screen.getByText("settingsMenu.generalTitle"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("settingsMenu.spacesTitle"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("settingsMenu.systemTitle"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("settingsMenu.userManagementTitle"),
    ).not.toBeInTheDocument();
  });

  it("exposes accessible search input, mobile menu button, and 1-click color theme toggle", async () => {
    mockSessionFetch(["ADMIN"]);
    renderHeader();

    expect(
      screen.getByRole("textbox", { name: "searchPlaceholder" }),
    ).toBeInTheDocument();

    const themeButton = screen.getByRole("button", {
      name: "Toggle color theme",
    });
    expect(themeButton).toBeInTheDocument();
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    fireEvent.click(themeButton);
    await waitFor(() =>
      expect(document.documentElement.classList.contains("dark")).toBe(true),
    );

    fireEvent.click(themeButton);
    await waitFor(() =>
      expect(document.documentElement.classList.contains("dark")).toBe(false),
    );
  });

  it("links BrandLogo to /dashboard for workspace users and /platform for platform operators", async () => {
    mockSessionFetch(["MEMBER"]);
    const view = renderHeader();

    const brandLink = screen.getByRole("link", { name: "Go to dashboard" });
    expect(brandLink).toHaveAttribute("href", "/dashboard");

    view.unmount();

    vi.spyOn(global, "fetch").mockImplementation(async (url) => {
      if (String(url).endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "op-1",
            name: "Platform Admin",
            email: "admin@continuum.ai",
            context: "PLATFORM",
          }),
        );
      }
      return new Response("{}");
    });

    renderHeader();
    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: "Go to platform console" }),
      ).toHaveAttribute("href", "/platform");
    });
  });

  it("indexes AI Chat, Knowledge, Notifications, My Workspace, active project routes (with settings permission), and preserves PR #184 36 capabilities copy", async () => {
    routeState.pathname = "/projects/proj-alpha/overview";
    mockSessionFetch(["ADMIN"]);
    renderHeader();

    await waitFor(() =>
      expect(screen.getByText("Phuc Nguyen")).toBeInTheDocument(),
    );

    const searchInput = screen.getByPlaceholderText("searchPlaceholder");
    fireEvent.focus(searchInput);

    // AI Chat
    fireEvent.change(searchInput, { target: { value: "ai chat" } });
    expect(
      within(
        screen.getByRole("region", { name: "System features" }),
      ).getByRole("link", { name: /AI Chat/i }),
    ).toHaveAttribute("href", "/ai-chat");

    // Knowledge Universe (retains active project context)
    fireEvent.change(searchInput, { target: { value: "knowledge universe" } });
    expect(
      within(
        screen.getByRole("region", { name: "System features" }),
      ).getByRole("link", { name: /Knowledge Universe/i }),
    ).toHaveAttribute("href", "/knowledge?projectId=proj-alpha");

    // Notifications
    fireEvent.change(searchInput, { target: { value: "notifications" } });
    expect(
      within(
        screen.getByRole("region", { name: "System features" }),
      ).getByRole("link", { name: /Notifications/i }),
    ).toHaveAttribute("href", "/notifications");

    // My Workspace (G29-11)
    fireEvent.change(searchInput, { target: { value: "my workspace" } });
    expect(
      within(
        screen.getByRole("region", { name: "System features" }),
      ).getByRole("link", { name: /My Workspace/i }),
    ).toHaveAttribute("href", "/workspace?projectId=proj-alpha");

    // PR #184 copy preserved (36 capabilities)
    fireEvent.change(searchInput, { target: { value: "36 capabilities" } });
    expect(
      within(
        screen.getByRole("region", { name: "System features" }),
      ).getByRole("link", { name: /Developer & MCP Docs/i }),
    ).toHaveAttribute("href", "/docs");

    // Active project subroutes
    const projectQueries: Array<[string, string]> = [
      ["documents", "/projects/proj-alpha/documents"],
      ["work reports", "/projects/proj-alpha/work-reports"],
      ["meetings", "/projects/proj-alpha/meetings"],
      ["handover", "/projects/proj-alpha/handover"],
      ["work notes", "/projects/proj-alpha/work-notes"],
      ["current project settings", "/projects/proj-alpha/settings"],
    ];
    for (const [query, expectedHref] of projectQueries) {
      fireEvent.change(searchInput, { target: { value: query } });
      const resultsRegion = screen.getByRole("region", {
        name: "System features",
      });
      const links = within(resultsRegion).getAllByRole("link");
      expect(
        links.some((link) => link.getAttribute("href") === expectedHref),
      ).toBe(true);
    }
  });

  it("opens an accessible mobile search dialog with keyboard navigation, Escape close, and focus restoration, and responds to Ctrl+K with clean unmount cleanup", async () => {
    mockSessionFetch(["MEMBER"]);
    const view = renderHeader();

    const openSearchBtn = screen.getByRole("button", { name: "Open search" });
    openSearchBtn.focus();
    fireEvent.click(openSearchBtn);

    const dialog = screen.getByRole("dialog", { name: "Global search" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const mobileInput = within(dialog).getByRole("textbox", {
      name: "searchPlaceholder",
    });
    expect(mobileInput).toHaveFocus();

    // Filter inside dialog and submit with Enter
    fireEvent.change(mobileInput, { target: { value: "notifications" } });
    fireEvent.keyDown(mobileInput, { key: "ArrowDown" });
    fireEvent.keyDown(mobileInput, { key: "ArrowUp" });
    fireEvent.submit(mobileInput.closest("form")!);
    expect(replace).toHaveBeenCalledWith("/notifications");
    expect(screen.queryByRole("dialog", { name: "Global search" })).not.toBeInTheDocument();

    // Reopen via trigger and close via Escape — focus returns to trigger button
    openSearchBtn.focus();
    fireEvent.click(openSearchBtn);
    const reopenedDialog = screen.getByRole("dialog", { name: "Global search" });
    fireEvent.keyDown(within(reopenedDialog).getByRole("textbox"), {
      key: "Escape",
    });
    expect(screen.queryByRole("dialog", { name: "Global search" })).not.toBeInTheDocument();
    expect(openSearchBtn).toHaveFocus();

    // Ctrl+Shift+K must NOT open search
    fireEvent.keyDown(document, { key: "k", ctrlKey: true, shiftKey: true });
    expect(screen.queryByRole("dialog", { name: "Global search" })).not.toBeInTheDocument();

    // Ctrl+K opens search dialog when desktop input has 0 client rects (<1280px)
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog", { name: "Global search" })).toBeInTheDocument();

    // Unmount cleans up document listener cleanly (no errors when firing Ctrl+K after unmount)
    view.unmount();
    expect(() =>
      fireEvent.keyDown(document, { key: "k", ctrlKey: true }),
    ).not.toThrow();
  });

  it("hides active project Settings from global search for a Member without settings permission", async () => {
    routeState.pathname = "/projects/proj-alpha/overview";
    vi.spyOn(global, "fetch").mockImplementation(async (url) => {
      const target = String(url);
      if (target.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "user-2",
            name: "Regular Member",
            email: "member@continuum.ai",
            organizationId: "org-1",
            roles: ["MEMBER"],
          }),
        );
      }
      if (target.includes("/projects/proj-alpha")) {
        return new Response(JSON.stringify({ message: "Forbidden" }), {
          status: 403,
        });
      }
      return new Response("{}");
    });

    renderHeader();
    await waitFor(() =>
      expect(screen.getByText("Regular Member")).toBeInTheDocument(),
    );

    const searchInput = screen.getByPlaceholderText("searchPlaceholder");
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, {
      target: { value: "current project settings" },
    });

    const resultsRegion = screen.getByRole("region", {
      name: "System features",
    });
    expect(
      within(resultsRegion)
        .queryAllByRole("link")
        .some((link) => link.getAttribute("href") === "/projects/proj-alpha/settings"),
    ).toBe(false);
  });

  it("keeps Ctrl/Cmd+K focus inside an open mobile search modal even if desktop search becomes visible", () => {
    mockSessionFetch(["MEMBER"]);
    renderHeader();

    const openSearchBtn = screen.getByRole("button", { name: "Open search" });
    fireEvent.click(openSearchBtn);

    const dialog = screen.getByRole("dialog", { name: "Global search" });
    const mobileInput = within(dialog).getByRole("textbox", {
      name: "searchPlaceholder",
    });
    const desktopInput = screen
      .getAllByPlaceholderText("searchPlaceholder")
      .find((el) => !dialog.contains(el)) as HTMLInputElement;
    expect(desktopInput).toBeTruthy();

    // Simulate viewport resizing to desktop while the mobile search modal is still open
    vi.spyOn(desktopInput, "getClientRects").mockReturnValue([
      { width: 384, height: 36 } as DOMRect,
    ] as unknown as DOMRectList);

    const closeBtn = within(dialog).getByRole("button", { name: "Close search" });
    closeBtn.focus();
    expect(closeBtn).toHaveFocus();

    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    expect(mobileInput).toHaveFocus();
    expect(desktopInput).not.toHaveFocus();
  });

  it("uses dedicated platform console description instead of organization overview description in platform search", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (url) => {
      if (String(url).endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "op-1",
            name: "Platform Admin",
            email: "admin@continuum.ai",
            context: "PLATFORM",
          }),
        );
      }
      return new Response("{}");
    });

    renderHeader();
    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: "Go to platform console" }),
      ).toHaveAttribute("href", "/platform");
    });

    const searchInput = screen.getByPlaceholderText("searchPlaceholder");
    fireEvent.focus(searchInput);

    const resultsRegion = screen.getByRole("region", {
      name: "System features",
    });
    expect(
      within(resultsRegion).getByText("Platform dashboard and operations console"),
    ).toBeVisible();
    expect(
      within(resultsRegion).queryByText(
        "Organization dashboard, summary, and recent activity",
      ),
    ).not.toBeInTheDocument();
  });
});
