import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import HeaderSettingsDropdown from "./HeaderSettingsDropdown";

const state = vi.hoisted(() => ({
  pathname: "/projects/project-a/overview",
  roles: ["MEMBER"],
  canUpdateProject: false,
  canAccessSettings: false,
  accessCalls: [] as Array<[string, string, boolean]>,
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => state.pathname,
  Link: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/icons", async (importOriginal) => {
  const icons = await importOriginal<Record<string, unknown>>();
  return Object.fromEntries(
    Object.keys(icons).map((name) => [
      name,
      () => <span data-testid={`icon-${name}`} />,
    ]),
  );
});
vi.mock("@/lib/queries/auth/useAuth", () => ({
  useCurrentUserQuery: () => ({
    data: { id: "user-a", organizationId: "org-a", roles: state.roles },
    error: null,
  }),
}));
vi.mock("@/lib/queries/projects/useProjects", () => ({
  useProjectsQuery: () => ({ data: { data: [] } }),
}));
vi.mock("@/lib/queries/projects/useProjectSettings", () => ({
  useProjectManagementAccess: (
    organizationId: string,
    projectId: string,
    enabled: boolean,
  ) => {
    state.accessCalls.push([organizationId, projectId, enabled]);
    return state;
  },
}));

function open(onFocusSearch?: () => void) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <HeaderSettingsDropdown onFocusSearch={onFocusSearch} />
    </NextIntlClientProvider>,
  );
  fireEvent.click(
    screen.getByRole("button", { name: messages.header.settings }),
  );
}

beforeEach(() => {
  state.pathname = "/projects/project-a/overview";
  state.roles = ["MEMBER"];
  state.canUpdateProject = false;
  state.canAccessSettings = false;
  state.accessCalls = [];
});

it("does not infer Leader tools from an unscoped role string", () => {
  state.roles = ["MEMBER", "TEAM_LEADER"];
  open();
  expect(
    screen.queryByText(messages.header.settingsMenu.leaderHeading),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", {
      name: new RegExp(messages.header.settingsMenu.teamManagementTitle),
    }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", {
      name: new RegExp(messages.header.settingsMenu.systemTitle),
    }),
  ).not.toBeInTheDocument();
});

it("links authorized Leader tools to the current Project", () => {
  state.canUpdateProject = true;
  state.canAccessSettings = true;
  open();
  expect(
    screen.getByRole("link", {
      name: new RegExp(messages.header.settingsMenu.spacesTitle),
    }),
  ).toHaveAttribute("href", "/projects/project-a/settings");
  expect(
    screen.getByRole("link", {
      name: new RegExp(messages.header.settingsMenu.teamManagementTitle),
    }),
  ).toHaveAttribute("href", "/projects/project-a/members");
});

it("keeps Manager organization tools separate from Project leadership", () => {
  state.roles = ["ADMIN"];
  open();
  expect(
    screen.getByRole("link", {
      name: new RegExp(messages.header.settingsMenu.systemTitle),
    }),
  ).toHaveAttribute("href", "/organization/settings");
  expect(
    screen.queryByText(messages.header.settingsMenu.leaderHeading),
  ).not.toBeInTheDocument();

  // Internal route /organization/members must NOT show an external link icon
  const membersLink = screen.getByRole("link", {
    name: new RegExp(messages.header.settingsMenu.userManagementTitle),
  });
  expect(membersLink).toHaveAttribute("href", "/organization/members");
  expect(
    membersLink.querySelector('[data-testid="icon-UsersOutlineIcon"]'),
  ).not.toBeNull();
  expect(
    membersLink.querySelector('[data-testid="icon-ExternalLinkIcon"]'),
  ).toBeNull();
});

it("does not treat /projects/new as projectId='new' and never queries management access for 'new'", () => {
  state.pathname = "/projects/new";
  state.canUpdateProject = false;
  open();

  expect(state.accessCalls.length).toBeGreaterThan(0);
  for (const [, projectId, enabled] of state.accessCalls) {
    expect(projectId).toBe("");
    expect(enabled).toBe(false);
  }
  expect(
    screen.queryByRole("link", {
      name: new RegExp(messages.header.settingsMenu.teamManagementTitle),
    }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", {
      name: new RegExp(messages.header.settingsMenu.spacesTitle),
    }),
  ).toHaveAttribute("href", "/projects");
});

it("keeps the search shortcut button accessible across viewports and invokes onFocusSearch", () => {
  const onFocusSearch = vi.fn();
  open(onFocusSearch);

  const searchBtn = screen.getByRole("button", {
    name: new RegExp(messages.header.settingsMenu.searchLabel),
  });
  expect(searchBtn.className).not.toContain("hidden");
  fireEvent.click(searchBtn);
  expect(onFocusSearch).toHaveBeenCalledTimes(1);
});
