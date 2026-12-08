import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { apiClient, ApiError } from "@/lib/api-client";
import OrganizationMembershipManager from "./OrganizationMembershipManager";

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiClient: vi.fn(),
}));
const readinessState = vi.hoisted(() => ({ invitationCommands: "BLOCKED" as "READY" | "BLOCKED" }));
const invitationReadiness = {
  get status() {
    return readinessState.invitationCommands;
  },
  set status(value: "READY" | "BLOCKED") {
    readinessState.invitationCommands = value;
  },
  gates: [] as string[],
};
vi.mock("@/lib/queries/organization-memberships/organization-membership-readiness", () => ({
  organizationMembershipReadiness: {
    get invitationCommands() {
      return invitationReadiness;
    },
    recipientAcceptance: { status: "BLOCKED", gates: [] },
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

const api = vi.mocked(apiClient);
const organizationId = "0123456789abcdef01234567";
const memberId = "1123456789abcdef01234567";
const userId = "2123456789abcdef01234567";
const invitationId = "3123456789abcdef01234567";
const projectId = "4123456789abcdef01234567";
const user = { id: "9123456789abcdef01234567", email: "admin@example.com", name: "Viewer", organizationId, roles: ["ADMIN"] };

function membership(status: "PENDING_INVITE" | "ACTIVE" | "SUSPENDED" | "REMOVED", id = memberId) {
  return {
    id,
    organizationId,
    userId,
    status,
    version: 3,
    roleCode: "MEMBER",
    roleVersion: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    user: { id: userId, fullName: "Alex Member", email: "alex@example.com", accountStatus: "ACTIVE" },
  };
}

function membershipPage(data = [membership("ACTIVE")]) {
  return { data, pagination: { page: 1, pageSize: 20, totalItems: data.length, totalPages: data.length ? 1 : 0 } };
}

function invitationPage(data: unknown[] = []) {
  return { data, pagination: { page: 1, pageSize: 20, totalItems: data.length, totalPages: data.length ? 1 : 0 } };
}

function mutationAck(status: "PENDING_INVITE" | "ACTIVE" | "SUSPENDED" | "REMOVED" = "PENDING_INVITE") {
  return {
    operationId: "7123456789abcdef01234567",
    membership: { id: memberId, organizationId, userId, status, version: 4 },
  };
}

const invitation = {
  id: invitationId,
  organizationId,
  status: "PENDING",
  version: 2,
  expiresAt: "2026-02-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  invitedEmail: "alex@example.com",
};

function mount() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">{children}</NextIntlClientProvider>
    </QueryClientProvider>
  );
  return { queryClient, ...render(<OrganizationMembershipManager />, { wrapper: Wrapper }) };
}

function respond(options: {
  memberships?: unknown;
  invitations?: unknown;
  currentUser?: unknown;
  projects?: unknown;
} = {}) {
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return options.currentUser ?? user;
    if (endpoint.includes("/memberships?")) return options.memberships ?? membershipPage();
    if (endpoint.includes("/invitations?")) return options.invitations ?? invitationPage();
    if (endpoint.startsWith("/iam/projects?")) return options.projects ?? {
      data: [],
      pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 },
    };
    throw new Error(`Unexpected request ${endpoint}`);
  });
}

function openMemberMenu(action = "Suspend") {
  const memberMenuBtn = screen.queryByRole("button", { name: "Member actions for Alex Member" });
  if (memberMenuBtn) {
    fireEvent.click(memberMenuBtn);
    fireEvent.click(screen.getByRole("menuitem", { name: action }));
  } else {
    fireEvent.click(screen.getByRole("button", { name: action }));
  }
}

beforeEach(() => {
  api.mockReset();
  readinessState.invitationCommands = "BLOCKED";
});
afterEach(() => {
  vi.restoreAllMocks();
  readinessState.invitationCommands = "BLOCKED";
});

describe("Organization membership management page", () => {
  it("requires a replacement Leader for each project before suspending a Leader", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    const replacementUserId = "5123456789abcdef01234567";
    const secondProjectId = "7123456789abcdef01234567";
    const replacement = { ...membership("ACTIVE", "6123456789abcdef01234567"), userId: replacementUserId, user: { id: replacementUserId, fullName: "Robin Replacement", email: "robin@example.com", accountStatus: "ACTIVE" } };
    const projects = { data: [
      { id: projectId, name: "Project Alpha", code: "ALPHA", leaders: [{ userId, fullName: "Alex Member", email: "alex@example.com" }] },
      { id: secondProjectId, name: "Project Beta", code: "BETA", leaders: [{ userId, fullName: "Alex Member", email: "alex@example.com" }] },
    ], pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 } };
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([membership("ACTIVE"), replacement]);
      if (endpoint.includes("/invitations?")) return invitationPage();
      if (endpoint.startsWith("/iam/projects?")) return projects;
      if (endpoint.endsWith("/suspend") && options?.method === "POST") return mutationAck("SUSPENDED");
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findByText("Leader");
    fireEvent.click(screen.getAllByRole("button", { name: "Suspend" })[0]);
    const dialog = await screen.findByRole("dialog", { name: "Suspend Organization membership?" });
    expect(within(dialog).getByText("Hand over Project leadership")).toBeVisible();
    const submit = within(dialog).getByRole("button", { name: "Suspend member" });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "ACCESS_REVIEW" } });
    fireEvent.change(await within(dialog).findByLabelText("Project Alpha (ALPHA)"), { target: { value: replacementUserId } });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Project Beta (BETA)"), { target: { value: replacementUserId } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(api.mock.calls.some(([endpoint]) => endpoint.endsWith("/suspend"))).toBe(true));
    const call = api.mock.calls.find(([endpoint]) => endpoint.endsWith("/suspend"));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ expectedMembershipVersion: 3, reasonCode: "ACCESS_REVIEW", handovers: [{ projectId, replacementUserId }, { projectId: secondProjectId, replacementUserId }] });
  });

  it("shows an active project leader as Leader in the organization directory", async () => {
    respond({
      projects: {
        data: [{ id: projectId, name: "Project Alpha", leaders: [{ userId, fullName: "Alex Member", email: "alex@example.com" }] }],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      },
    });
    mount();
    expect(await screen.findByText("Leader")).toBeVisible();
  });
  it("separates membership and invitation records into accessible tabs", async () => {
    respond({
      memberships: membershipPage(),
      invitations: invitationPage([{ ...invitation, invitedEmail: "pending@example.com" }]),
    });
    mount();

    const membersTab = await screen.findByRole("tab", { name: /Members/ });
    expect(membersTab).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("pending@example.com")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    expect(await screen.findByText("pending@example.com")).toBeVisible();
    expect(screen.getByRole("tab", { name: /Invitations/ })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps one page title and uses the server-paginated count in a responsive membership table", async () => {
    const page = membershipPage();
    respond({ memberships: { ...page, pagination: { ...page.pagination, totalItems: 42, totalPages: 3 } } });
    mount();

    expect(await screen.findByText("Showing 1 to 1 of 42 members")).toBeVisible();
    expect(screen.getByText("42 results")).toBeVisible();
    expect(screen.getAllByRole("heading", { name: "Members" })).toHaveLength(1);
    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(breadcrumb).toBeVisible();
    expect(within(breadcrumb).getByText("Organization")).toBeVisible();
    expect(within(breadcrumb).getByText("Members")).toBeVisible();
    expect(screen.getByText("AM")).toBeVisible();
    const table = screen.getByRole("table");
    expect(table).toHaveClass("table-fixed");
    expect(within(table).getAllByRole("row").at(-1)).toHaveClass("border-b");
  });

  it("keeps pagination available when a search has no matches on the loaded page", async () => {
    const page = membershipPage();
    respond({ memberships: { ...page, pagination: { ...page.pagination, totalItems: 42, totalPages: 3 } } });
    mount();

    await screen.findByText("Alex Member");
    fireEvent.change(screen.getByLabelText("Search members…"), { target: { value: "no matching member" } });

    expect(await screen.findByText("No members on this page match your search.")).toBeVisible();
    const pagination = screen.getByRole("navigation", { name: "Membership pages" });
    const nextButton = within(pagination).getByRole("button", { name: "Next" });
    expect(nextButton).toBeEnabled();

    fireEvent.click(nextButton);
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      `/iam/organizations/${organizationId}/memberships?page=2&pageSize=20`,
      expect.objectContaining({ cache: "no-store" }),
    ));
  });

  it("shows all four approved states and leaves authority to the server", async () => {
    respond({ memberships: membershipPage([
      membership("PENDING_INVITE"),
      membership("ACTIVE", "4123456789abcdef01234567"),
      membership("SUSPENDED", "5123456789abcdef01234567"),
      membership("REMOVED", "6123456789abcdef01234567"),
    ]) });
    mount();
    expect((await screen.findAllByText("Alex Member")).length).toBe(4);
    for (const status of ["Pending invite", "Active", "Suspended", "Removed"]) {
      expect(screen.getAllByText(status).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("button", { name: "Suspend" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reactivate" })).toBeEnabled();
    expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /reinvite/i })).not.toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      `/iam/organizations/${organizationId}/memberships?page=1&pageSize=20`,
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("reactivates a suspended membership and handles remove active-project-leader blockers", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    let currentStatus: "SUSPENDED" | "ACTIVE" = "SUSPENDED";
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([membership(currentStatus)]);
      if (endpoint.includes("/invitations?")) return invitationPage();
      if (endpoint.endsWith("/resume") && options?.method === "POST") {
        currentStatus = "ACTIVE";
        return mutationAck("ACTIVE");
      }
      if (endpoint.endsWith("/remove") && options?.method === "POST") {
        throw new ApiError(
          409,
          "MEMBER_HAS_ACTIVE_PROJECT_LEADERSHIP",
          "Active leader",
          undefined,
          false,
          {
            projectIds: ["6123456789abcdef01234567"],
            blockingProjects: [
              { id: "6123456789abcdef01234567", code: "CORE-AI", name: "Continuum Core Engine" },
            ],
          },
        );
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findAllByText("Alex Member");
    fireEvent.click(screen.getByRole("button", { name: "Reactivate" }));
    const resumeDialog = await screen.findByRole("dialog", { name: "Reactivate member" });
    fireEvent.change(within(resumeDialog).getByLabelText("Reason"), { target: { value: "ACCESS_REQUEST" } });
    fireEvent.click(within(resumeDialog).getByRole("button", { name: "Confirm reactivation" }));

    expect(await screen.findByText("The server accepted the request.")).toBeVisible();
    const resumeCall = api.mock.calls.find(([endpoint, options]) => endpoint.endsWith("/resume") && options?.method === "POST");
    expect(JSON.parse(String(resumeCall?.[1]?.body))).toEqual({ expectedMembershipVersion: 3, reasonCode: "ACCESS_REQUEST" });

    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    const removeDialog = await screen.findByRole("dialog", { name: "Remove member from Organization" });
    expect(within(removeDialog).getByText(/Removing a member revokes their Organization and Project access/)).toBeVisible();
    fireEvent.click(within(removeDialog).getByRole("button", { name: "Confirm removal" }));
    expect(await within(removeDialog).findByText(/This member is currently an active Project Leader/)).toBeVisible();
    expect(within(removeDialog).getByRole("link", { name: /Continuum Core Engine \(CORE-AI\)/ })).toHaveAttribute(
      "href",
      "/projects/6123456789abcdef01234567/members",
    );
  });

  it("renders a permission denial as an error rather than an empty directory", async () => {
    api.mockImplementation(async (endpoint) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) throw new ApiError(403, "ORGANIZATION_MEMBERSHIP_FORBIDDEN", "Denied");
      return invitationPage();
    });
    mount();
    expect(await screen.findByText("You do not have permission to view or manage these Organization memberships.")).toBeVisible();
    expect(screen.queryByText("No memberships match this status.")).not.toBeInTheDocument();
  });

  it("hides cached membership rows when a later refresh is denied", async () => {
    let denied = false;
    api.mockImplementation(async (endpoint) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) {
        if (denied) throw new ApiError(403, "ORGANIZATION_MEMBERSHIP_FORBIDDEN", "Denied");
        return membershipPage();
      }
      return invitationPage();
    });
    const { queryClient } = mount();
    expect((await screen.findAllByText("Alex Member")).length).toBeGreaterThan(0);
    denied = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["organization-memberships", user.id, organizationId] });
    });
    expect(await screen.findByText("You do not have permission to view or manage these Organization memberships.")).toBeVisible();
    expect(screen.queryByText("Alex Member")).not.toBeInTheDocument();
  });

  it("opens the invitation dialog but keeps submission blocked until readiness gates clear", async () => {
    respond({
      memberships: membershipPage([membership("PENDING_INVITE")]),
      invitations: invitationPage([invitation]),
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    expect((await screen.findAllByText("alex@example.com")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Invite an existing user")).not.toBeInTheDocument();
    expect(screen.queryByText(/Invitation creation is currently paused/)).not.toBeInTheDocument();
    expect(screen.queryByText(/This list is read-only/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("dialog", { name: "Invite member to Organization" });
    expect(within(dialog).getByLabelText(/Email address/)).toBeVisible();
    expect(within(dialog).getByLabelText(/Reason/)).toBeVisible();
    expect(within(dialog).getByText(/Sending invitations is unavailable until/)).toHaveAttribute("role", "status");
    fireEvent.change(within(dialog).getByLabelText(/Email address/), { target: { value: "new-member@example.com" } });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "ACCESS_REQUEST" } });
    expect(within(dialog).getByRole("button", { name: "Send invitation" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Resend invitation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel invitation" })).not.toBeInTheDocument();
    expect(api.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: "Invite member to Organization" })).not.toBeInTheDocument();
  });

  it("submits the existing email and reason payload when invitation readiness is approved", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    invitationReadiness.status = "READY";
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?") && options?.method !== "POST") return invitationPage();
      if (endpoint === `/iam/organizations/${organizationId}/invitations` && options?.method === "POST") return mutationAck();
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("dialog", { name: "Invite member to Organization" });
    fireEvent.change(within(dialog).getByLabelText(/Email address/), { target: { value: "  new-member@example.com  " } });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "ACCESS_REQUEST" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

    expect(await screen.findByText("Invitation created. Email delivery is queued.")).toBeVisible();
    const call = api.mock.calls.find(([endpoint, options]) => endpoint === `/iam/organizations/${organizationId}/invitations` && options?.method === "POST");
    expect(await within(dialog).findByText("Invitation sent")).toBeVisible();
    expect(within(dialog).getByText("An invitation has been sent to new-member@example.com.")).toBeVisible();
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      email: "new-member@example.com",
      reasonCode: "ACCESS_REQUEST",
      roleCode: "MEMBER",
      accessScope: "ORGANIZATION",
      expiresInDays: 7,
    });
    expect(new Headers(call?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf-value");
    expect(new Headers(call?.[1]?.headers).get("Idempotency-Key")).toMatch(/^[A-Za-z0-9._:-]{16,128}$/);
  });

  it("cancels a pending invitation through its existing versioned API after confirmation", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    invitationReadiness.status = "READY";
    let invitationStatus: "PENDING" | "CANCELLED" = "PENDING";
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?") && options?.method !== "POST") {
        return invitationPage([{ ...invitation, invitedEmail: "pending@example.com", status: invitationStatus }]);
      }
      if (endpoint.endsWith(`/invitations/${invitationId}/cancel`) && options?.method === "POST") {
        invitationStatus = "CANCELLED";
        return mutationAck();
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    await screen.findByText("pending@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Invitation actions for pending@example.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Cancel invitation" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel invitation?" });
    expect(within(dialog).getByText("pending@example.com")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep invitation" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.mock.calls.some(([endpoint, options]) => endpoint.endsWith(`/invitations/${invitationId}/cancel`) && options?.method === "POST")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Invitation actions for pending@example.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Cancel invitation" }));
    const reopenedDialog = screen.getByRole("dialog", { name: "Cancel invitation?" });
    fireEvent.click(within(reopenedDialog).getByRole("button", { name: "Cancel invitation" }));

    expect(await screen.findByText("The server accepted the request.")).toBeVisible();
    expect(await screen.findByText("Cancelled")).toBeVisible();
    const call = api.mock.calls.find(([endpoint, options]) => endpoint.endsWith(`/invitations/${invitationId}/cancel`) && options?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ expectedMembershipVersion: 0, expectedInvitationVersion: 2, reasonCode: "INVITATION_CANCELLED" });
    expect(new Headers(call?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf-value");
  });

  it("resends a pending invitation with the selected documented reason", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    invitationReadiness.status = "READY";
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?") && options?.method !== "POST") return invitationPage([{ ...invitation, invitedEmail: "pending@example.com" }]);
      if (endpoint.endsWith(`/invitations/${invitationId}/resend`) && options?.method === "POST") return mutationAck();
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    await screen.findByText("pending@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Invitation actions for pending@example.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invitation" }));
    const dialog = screen.getByRole("dialog", { name: "Resend invitation" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "ACCESS_REVIEW" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Resend invitation" }));

    expect(await screen.findByText("The server accepted the request.")).toBeVisible();
    const call = api.mock.calls.find(([endpoint, options]) => endpoint.endsWith(`/invitations/${invitationId}/resend`) && options?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ expectedMembershipVersion: 0, expectedInvitationVersion: 2, reasonCode: "ACCESS_REVIEW" });
    expect(new Headers(call?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf-value");
  });

  it.each([
    { action: "resend", button: "Resend invitation", title: "Resend invitation", reason: "ACCESS_REQUEST", endpoint: "/resend", invitationStatus: "PENDING" },
    { action: "cancel", button: "Cancel invitation", title: "Cancel invitation?", reason: undefined, endpoint: "/cancel", invitationStatus: "CANCELLED" },
  ] as const)("runs the ready $action invitation command and refreshes both lists", async ({ button, title, reason, endpoint, invitationStatus }) => {
    readinessState.invitationCommands = "READY";
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    let invitationReads = 0;
    api.mockImplementation(async (url, options) => {
      if (url === "/auth/me") return user;
      if (url.includes("/memberships?")) return membershipPage([membership("PENDING_INVITE")]);
      if (url.includes("/invitations?") && options?.method !== "POST") {
        invitationReads += 1;
        return invitationPage([invitation]);
      }
      if (url.endsWith(endpoint) && options?.method === "POST") {
        return {
          operationId: "7123456789abcdef01234567",
          membership: { id: memberId, organizationId, userId, status: "PENDING_INVITE", version: 4 },
          invitation: { id: invitationId, status: invitationStatus, version: 3, expiresAt: "2026-02-08T00:00:00.000Z" },
        };
      }
      throw new Error(`Unexpected request ${url}`);
    });

    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    await screen.findAllByText("alex@example.com");
    const directBtn = screen.queryByRole("button", { name: button });
    if (directBtn) {
      fireEvent.click(directBtn);
    } else {
      fireEvent.click(screen.getByRole("button", { name: "Invitation actions for alex@example.com" }));
      fireEvent.click(screen.getByRole("menuitem", { name: button }));
    }
    const dialog = await screen.findByRole("dialog", { name: title });
    if (reason) fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: reason } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Confirm|Resend invitation|Cancel invitation/ }));

    expect(await screen.findByText("The server accepted the request.")).toBeVisible();
    await waitFor(() => expect(invitationReads).toBeGreaterThanOrEqual(2));
    const call = api.mock.calls.find(([url, options]) => url.endsWith(endpoint) && options?.method === "POST");
    expect(call?.[0]).toContain(`/iam/organizations/${organizationId}/invitations/${invitationId}`);
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      expectedMembershipVersion: 0,
      expectedInvitationVersion: 2,
      reasonCode: reason ?? "INVITATION_CANCELLED",
    });
    expect(new Headers(call?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf-value");
    expect(new Headers(call?.[1]?.headers).get("Idempotency-Key")).toMatch(/^[A-Za-z0-9._:-]{16,128}$/);
  });

  it("does not expose invitation commands to a non-Admin when readiness is READY", async () => {
    readinessState.invitationCommands = "READY";
    respond({ currentUser: { ...user, roles: ["MEMBER"] }, invitations: invitationPage([invitation]) });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    await screen.findAllByText("alex@example.com");
    expect(screen.queryByRole("button", { name: "Resend invitation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel invitation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Invitation actions for alex@example.com" })).not.toBeInTheDocument();
  });

  it("shows empty member and invitation states", async () => {
    respond({ memberships: membershipPage([]), invitations: invitationPage() });
    mount();
    expect(await screen.findByText("No members yet")).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    expect(await screen.findByText("No pending invitations")).toBeVisible();
    expect(screen.getByText("Invitations awaiting a response appear here.")).toBeVisible();
  });

  it("shows the initial loading state while the authenticated context is unresolved", () => {
    api.mockImplementation(() => new Promise(() => undefined));
    mount();
    expect(screen.getByRole("status")).toHaveTextContent("Loading your Organization context…");
  });

  it("shows separate loading states while the member and invitation reads are pending", async () => {
    api.mockImplementation(async (endpoint) => {
      if (endpoint === "/auth/me") return user;
      return new Promise(() => undefined);
    });
    mount();
    expect(await screen.findByRole("status", { name: "Loading memberships…" })).toHaveAttribute("aria-busy", "true");
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    expect(screen.getByRole("status", { name: "Loading pending invitations…" })).toHaveAttribute("aria-busy", "true");
  });

  it("suspends an active membership only after the server acknowledges the contract request", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    let state: "ACTIVE" | "SUSPENDED" = "ACTIVE";
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([membership(state)]);
      if (endpoint.includes("/invitations?")) return invitationPage();
      if (endpoint.endsWith("/suspend") && options?.method === "POST") {
        state = "SUSPENDED";
        return {
          operationId: "7123456789abcdef01234567",
          membership: { id: memberId, organizationId, userId, status: state, version: 4 },
        };
      }
      throw new Error("Unexpected request");
    });
    mount();
    await screen.findAllByText("Alex Member");
    openMemberMenu();
    const dialog = await screen.findByRole("dialog", { name: "Suspend Organization membership?" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "ACCESS_REVIEW" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend member" }));

    expect(await screen.findByText("The server accepted the request.")).toBeVisible();
    const suspendedLabels = await screen.findAllByText("Suspended");
    expect(suspendedLabels.some((label) => label.tagName === "SPAN")).toBe(true);
    const call = api.mock.calls.find(([endpoint, options]) => endpoint.endsWith("/suspend") && options?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ expectedMembershipVersion: 3, reasonCode: "ACCESS_REVIEW" });
    expect(new Headers(call?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf-value");
    expect(new Headers(call?.[1]?.headers).get("Idempotency-Key")).toMatch(/^[A-Za-z0-9._:-]{16,128}$/);
  });

  it("assigns an Organization role with read versions, audit reason, CSRF, and idempotency", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    let roleCode: "ADMIN" | "MEMBER" = "MEMBER";
    let roleVersion = 0;
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?") && options?.method !== "POST") {
        return membershipPage([{ ...membership("ACTIVE"), roleCode, roleVersion }]);
      }
      if (endpoint.includes("/invitations?") && options?.method !== "POST") return invitationPage();
      if (endpoint.endsWith("/role") && options?.method === "POST") {
        roleCode = "ADMIN";
        roleVersion = 1;
        return {
          operationId: "7123456789abcdef01234567",
          membership: { id: memberId, organizationId, userId, status: "ACTIVE", version: 3 },
          role: { roleCode, version: roleVersion },
        };
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findAllByText("Alex Member");
    fireEvent.click(screen.getByRole("button", { name: "Change role" }));
    const dialog = await screen.findByRole("dialog", { name: "Change Organization role" });
    fireEvent.change(within(dialog).getByLabelText("Organization role"), { target: { value: "ADMIN" } });
    fireEvent.change(within(dialog).getByLabelText("Reason for this role change"), { target: { value: "Approved access review" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Change role" }));

    expect(await screen.findByText("The server accepted the request.")).toBeVisible();
    const call = api.mock.calls.find(([endpoint, options]) => endpoint.endsWith("/role") && options?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      expectedMembershipVersion: 3,
      expectedRoleVersion: 0,
      roleCode: "ADMIN",
      reason: "Approved access review",
    });
    expect(new Headers(call?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf-value");
    expect(new Headers(call?.[1]?.headers).get("Idempotency-Key")).toMatch(/^[A-Za-z0-9._:-]{16,128}$/);
    expect(screen.getByText("Manager")).toBeVisible();
  });

  it("does not render Organization role actions for the acting member", async () => {
    const self = { ...membership("ACTIVE"), userId: user.id, user: { ...membership("ACTIVE").user!, id: user.id } };
    respond({ memberships: membershipPage([self]) });
    mount();
    await screen.findAllByText("Alex Member");
    expect(screen.queryByRole("button", { name: "Change role" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suspend" })).not.toBeInTheDocument();
  });

  it.each([
    [403, "ORGANIZATION_MEMBERSHIP_FORBIDDEN", "You do not have permission to view or manage these Organization memberships."],
    [409, "ROLE_VERSION_CONFLICT", "The membership, role, or invitation changed. Refresh the list before trying a new action."],
    [422, "VALIDATION_FAILED", "The request did not match the accepted Organization membership contract."],
  ])("shows the server's role-change error for HTTP %i without claiming success", async (status, code, message) => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage();
      if (endpoint.includes("/invitations?")) return invitationPage();
      if (endpoint.endsWith("/role") && options?.method === "POST") {
        throw new ApiError(status, code, "Server rejected role change");
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findAllByText("Alex Member");
    fireEvent.click(screen.getByRole("button", { name: "Change role" }));
    const dialog = await screen.findByRole("dialog", { name: "Change Organization role" });
    fireEvent.change(within(dialog).getByLabelText("Organization role"), { target: { value: "ADMIN" } });
    fireEvent.change(within(dialog).getByLabelText("Reason for this role change"), { target: { value: "Approved access review" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Change role" }));

    expect(await within(dialog).findByText(message)).toBeVisible();
    expect(screen.queryByText("The server accepted the request.")).not.toBeInTheDocument();
  });

  it("retries an uncertain role mutation with the same request body and idempotency key", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    let failedOnce = false;
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage();
      if (endpoint.includes("/invitations?")) return invitationPage();
      if (endpoint.endsWith("/role") && options?.method === "POST") {
        if (!failedOnce) {
          failedOnce = true;
          throw new ApiError(503, "IAM_MEMBERSHIP_DEPENDENCY_UNAVAILABLE", "Unavailable");
        }
        return {
          operationId: "7123456789abcdef01234567",
          membership: { id: memberId, organizationId, userId, status: "ACTIVE", version: 3 },
          role: { roleCode: "ADMIN", version: 1 },
        };
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findAllByText("Alex Member");
    fireEvent.click(screen.getByRole("button", { name: "Change role" }));
    const dialog = await screen.findByRole("dialog", { name: "Change Organization role" });
    fireEvent.change(within(dialog).getByLabelText("Organization role"), { target: { value: "ADMIN" } });
    fireEvent.change(within(dialog).getByLabelText("Reason for this role change"), { target: { value: "Approved access review" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Change role" }));
    expect(await within(dialog).findByText("A required Organization membership service is unavailable. No change was confirmed.")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Retry the same request" }));

    expect(await screen.findByText("The server accepted the request.")).toBeVisible();
    const calls = api.mock.calls.filter(([endpoint, options]) => endpoint.endsWith("/role") && options?.method === "POST");
    expect(calls).toHaveLength(2);
    expect(calls.map(([, options]) => new Headers(options?.headers).get("Idempotency-Key"))).toEqual([
      expect.stringMatching(/^[A-Za-z0-9._:-]{16,128}$/),
      expect.any(String),
    ]);
    expect(new Headers(calls[0]?.[1]?.headers).get("Idempotency-Key")).toBe(new Headers(calls[1]?.[1]?.headers).get("Idempotency-Key"));
    expect(calls.map(([, options]) => JSON.parse(String(options?.body)))).toEqual([
      {
        expectedMembershipVersion: 3,
        expectedRoleVersion: 0,
        roleCode: "ADMIN",
        reason: "Approved access review",
      },
      {
        expectedMembershipVersion: 3,
        expectedRoleVersion: 0,
        roleCode: "ADMIN",
        reason: "Approved access review",
      },
    ]);
  });

  it("safely handles the last eligible ADMIN conflict without showing success", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage();
      if (endpoint.includes("/invitations?") && options?.method !== "POST") return invitationPage();
      if (endpoint.endsWith("/suspend") && options?.method === "POST") {
        throw new ApiError(409, "LAST_ELIGIBLE_ADMIN", "Not permitted");
      }
      return invitationPage();
    });
    mount();
    await screen.findAllByText("Alex Member");
    openMemberMenu();
    const dialog = await screen.findByRole("dialog", { name: "Suspend Organization membership?" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "ACCESS_REVIEW" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend member" }));
    expect(await within(dialog).findByText("The server did not allow this change because it would remove the last eligible Manager.")).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Suspend member" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Create invitation" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Account email")).not.toBeInTheDocument();
    expect(screen.getAllByText("Alex Member").length).toBeGreaterThan(0);
    expect(screen.queryByText("The server accepted the request.")).not.toBeInTheDocument();
    const call = api.mock.calls.find(([endpoint, options]) => endpoint.endsWith("/suspend") && options?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ expectedMembershipVersion: 3, reasonCode: "ACCESS_REVIEW" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Refresh lists before a new action" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Suspend" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Create invitation" })).not.toBeInTheDocument();
  });

  it("does not offer self-suspend in the membership row", async () => {
    respond({ currentUser: { ...user, id: userId } });
    mount();
    await screen.findAllByText("Alex Member");
    expect(screen.queryByRole("button", { name: "Suspend" })).not.toBeInTheDocument();
    expect(screen.getByText("Protected")).toBeVisible();
    expect(screen.getByText("You cannot change your own membership.")).toBeVisible();
  });

  it("shows an invitation read error and recovers on retry", async () => {
    let invitationReads = 0;
    api.mockImplementation(async (endpoint) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?")) {
        invitationReads += 1;
        if (invitationReads === 1) throw new ApiError(500, "UNKNOWN_ERROR", "Could not load invitations");
        return invitationPage();
      }
      throw new Error("Unexpected request");
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    expect(await screen.findByText("Could not load pending invitations.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No pending invitations")).toBeVisible();
    expect(invitationReads).toBe(2);
  });

  it("renders a permission-aware error for invitation 403 rather than generic load error", async () => {
    api.mockImplementation(async (endpoint) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?")) {
        throw new ApiError(403, "ORGANIZATION_MEMBERSHIP_FORBIDDEN", "Forbidden");
      }
      throw new Error("Unexpected request");
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    expect(
      await screen.findByText(
        "You do not have permission to view or manage these Organization memberships.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByText("Could not load pending invitations."),
    ).not.toBeInTheDocument();
  });

  it("does not render invite member action when user lacks manage permission", async () => {
    const memberUser = { ...user, roles: ["MEMBER"] };
    respond({ currentUser: memberUser, memberships: membershipPage([]) });
    mount();
    await screen.findByText("No members yet");
    expect(
      screen.queryByRole("button", { name: "Invite member" }),
    ).not.toBeInTheDocument();
  });

  it("does not expose member actions when the current user lacks manage permission", async () => {
    respond({ currentUser: { ...user, roles: ["MEMBER"] } });
    mount();
    await screen.findByText("Alex Member");

    expect(screen.queryByRole("button", { name: "Suspend" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change role" })).not.toBeInTheDocument();
    expect(screen.getByText("You do not have permission to manage this member.")).toBeVisible();
  });

  it("sends supported status filters to the existing paginated query and can clear them", async () => {
    respond();
    mount();
    await screen.findByText("Alex Member");

    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "SUSPENDED" } });
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      `/iam/organizations/${organizationId}/memberships?page=1&pageSize=20&status=SUSPENDED`,
      expect.objectContaining({ cache: "no-store" }),
    ));
    fireEvent.click(await screen.findByRole("button", { name: "Clear filters" }));
    expect(screen.getByLabelText("Status")).toHaveValue("ALL");
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      `/iam/organizations/${organizationId}/memberships?page=1&pageSize=20`,
      expect.objectContaining({ cache: "no-store" }),
    ));
  });

  it("does not query member data when the authenticated context has no Organization", async () => {
    respond({ currentUser: { id: user.id, email: user.email, name: user.name, context: "ACCOUNT" } });
    mount();
    expect(await screen.findByText("An active Organization membership is required to view this page.")).toBeVisible();
    await waitFor(() => expect(api).toHaveBeenCalledWith("/auth/me"));
    expect(api.mock.calls.some(([endpoint]) => endpoint.includes("/memberships?"))).toBe(false);
  });

  it("shows inline validation errors, supports Invite another reset, and renders ineligible account state", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    invitationReadiness.status = "READY";
    let shouldFailIneligible = false;
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?") && options?.method !== "POST") return invitationPage();
      if (endpoint === `/iam/organizations/${organizationId}/invitations` && options?.method === "POST") {
        if (shouldFailIneligible) {
          throw new ApiError(422, "INVITATION_TARGET_NOT_ELIGIBLE", "Account not eligible");
        }
        return mutationAck();
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("dialog", { name: "Invite member to Organization" });

    const emailInput = within(dialog).getByLabelText(/Email address/);
    fireEvent.change(emailInput, { target: { value: "invalid-email" } });
    fireEvent.blur(emailInput);
    expect(within(dialog).getByText("Please enter a valid email address.")).toBeVisible();

    const roleSelect = within(dialog).getByLabelText(/^Role/);
    fireEvent.change(roleSelect, { target: { value: "" } });
    expect(within(dialog).getByText("Please select a role.")).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Send invitation" })).toBeDisabled();

    fireEvent.change(emailInput, { target: { value: "eligible@example.com" } });
    fireEvent.change(roleSelect, { target: { value: "ADMIN" } });
    fireEvent.change(within(dialog).getByLabelText(/Message to recipient/), { target: { value: "Welcome aboard!" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

    expect(await within(dialog).findByText("Invitation sent")).toBeVisible();
    expect(within(dialog).getByText("An invitation has been sent to eligible@example.com.")).toBeVisible();

    fireEvent.click(within(dialog).getByRole("button", { name: "Invite another member" }));
    expect(within(dialog).getByLabelText(/Email address/)).toHaveValue("");

    shouldFailIneligible = true;
    fireEvent.change(within(dialog).getByLabelText(/Email address/), { target: { value: "ineligible@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

    expect(await within(dialog).findByText("This account is not eligible to join this Organization.")).toBeVisible();
    expect(within(dialog).getByText("Please check the account status or contact an administrator.")).toBeVisible();
  });

  it("supports redesigned resend modal reason modes, success state, Resend again, and error state", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    invitationReadiness.status = "READY";
    let failResend = false;
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?") && options?.method !== "POST") {
        return invitationPage([{ ...invitation, invitedEmail: "trankimthang0207@gmail.com" }]);
      }
      if (endpoint.endsWith(`/invitations/${invitationId}/resend`) && options?.method === "POST") {
        if (failResend) throw new ApiError(422, "INVITATION_TARGET_NOT_ELIGIBLE", "Not eligible");
        return {
          operationId: "7123456789abcdef01234567",
          invitation: { id: invitationId, status: "PENDING", version: 3, expiresAt: "2026-02-08T00:00:00.000Z" },
        };
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    await screen.findByText("trankimthang0207@gmail.com");
    fireEvent.click(screen.getByRole("button", { name: "Invitation actions for trankimthang0207@gmail.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invitation" }));

    const dialog = screen.getByRole("dialog", { name: "Resend invitation" });
    expect(within(dialog).getByText("No reason (resend only)")).toBeVisible();
    expect(within(dialog).getByText("The current invitation will remain valid until the new one is generated successfully.")).toBeVisible();

    const customTextarea = within(dialog).getByPlaceholderText("Add a note (optional, up to 500 characters)");
    fireEvent.change(customTextarea, { target: { value: "Người dùng phản hồi chưa nhận được email." } });
    expect(within(dialog).getByText("41/500")).toBeVisible();

    fireEvent.click(within(dialog).getByRole("button", { name: "Resend invitation" }));
    expect(await within(dialog).findByText("Invitation resent successfully!")).toBeVisible();
    expect(within(dialog).getByText("A new invitation link has been sent to trankimthang0207@gmail.com.")).toBeVisible();

    fireEvent.click(within(dialog).getByRole("button", { name: "Resend again" }));
    failResend = true;
    fireEvent.click(within(dialog).getByRole("button", { name: "Resend invitation" }));
    expect(await within(dialog).findByText("Cannot resend invitation")).toBeVisible();
    expect(within(dialog).getByText("This account is not eligible to join this Organization.")).toBeVisible();
  });

  it("shows a cancel confirmation dialog when clicking outside the invite modal instead of closing immediately", async () => {
    invitationReadiness.status = "READY";
    api.mockImplementation(async (endpoint) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?")) return invitationPage();
      throw new Error(`Unexpected request ${endpoint}`);
    });
    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("dialog", { name: "Invite member to Organization" });
    const emailInput = within(dialog).getByLabelText(/Email address/) as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: "keep-draft@example.com" } });

    fireEvent.click(screen.getByTestId("modal-backdrop"));
    expect(screen.getByRole("dialog", { name: "Invite member to Organization" })).toBeInTheDocument();
    const confirmAlert = within(dialog).getByRole("alertdialog", { name: "Cancel this invitation?" });
    expect(confirmAlert).toBeVisible();

    fireEvent.click(within(confirmAlert).getByRole("button", { name: "Continue editing" }));
    expect(within(dialog).queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(emailInput.value).toBe("keep-draft@example.com");

    fireEvent.click(screen.getByTestId("modal-backdrop"));
    const confirmAlertAgain = within(dialog).getByRole("alertdialog", { name: "Cancel this invitation?" });
    fireEvent.click(within(confirmAlertAgain).getByRole("button", { name: "Yes, cancel" }));
    expect(screen.queryByRole("dialog", { name: "Invite member to Organization" })).not.toBeInTheDocument();
  });

  it("renders special conflict states for Account already invited and Account already a member", async () => {
    invitationReadiness.status = "READY";
    respond({
      memberships: membershipPage([membership("ACTIVE")]),
      invitations: invitationPage([{ ...invitation, invitedEmail: "pending@example.com", status: "PENDING" }]),
    });
    mount();
    await screen.findByText("Alex Member");

    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("dialog", { name: "Invite member to Organization" });
    fireEvent.change(within(dialog).getByLabelText(/Email address/), { target: { value: "pending@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

    expect(await within(dialog).findByText("Account already invited")).toBeVisible();
    expect(within(dialog).getByText("This account already has a pending invitation.")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "View invitation" }));
    expect(screen.queryByRole("dialog", { name: "Invite member to Organization" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialogMember = screen.getByRole("dialog", { name: "Invite member to Organization" });
    fireEvent.change(within(dialogMember).getByLabelText(/Email address/), { target: { value: "alex@example.com" } });
    fireEvent.click(within(dialogMember).getByRole("button", { name: "Send invitation" }));

    expect(await within(dialogMember).findByText("Account already a member")).toBeVisible();
    expect(within(dialogMember).getByText("This account is already a member of this Organization.")).toBeVisible();
    fireEvent.click(within(dialogMember).getByRole("button", { name: "View member" }));
    expect(screen.queryByRole("dialog", { name: "Invite member to Organization" })).not.toBeInTheDocument();
  });

  it("sends invitations for all email chips, passes projectRoleCode TEAM_LEADER when Leader is chosen, and targets the new invitation ID on Resend again", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    invitationReadiness.status = "READY";
    const invitedBodies: Array<Record<string, unknown>> = [];
    const resendEndpoints: string[] = [];
    const newInvitationId = "9123456789abcdef01234567";

    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.startsWith("/iam/projects?")) return {
        data: [{ id: projectId, name: "Project Alpha", leaders: [] }],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      };
      if (endpoint.includes("/memberships?")) return membershipPage([]);
      if (endpoint.includes("/invitations?") && options?.method !== "POST") {
        return invitationPage([{ ...invitation, invitedEmail: "first@example.com" }]);
      }
      if (endpoint === `/iam/organizations/${organizationId}/invitations` && options?.method === "POST") {
        const body = JSON.parse(String(options.body)) as Record<string, unknown>;
        invitedBodies.push(body);
        return {
          operationId: "7123456789abcdef01234567",
          invitation: {
            id: invitationId,
            status: "PENDING",
            version: 1,
            expiresAt: "2026-02-08T00:00:00.000Z",
          },
        };
      }
      if (endpoint.endsWith("/resend") && options?.method === "POST") {
        resendEndpoints.push(endpoint);
        return {
          operationId: "8123456789abcdef01234567",
          invitation: {
            id: newInvitationId,
            status: "PENDING",
            version: 1,
            expiresAt: "2026-02-09T00:00:00.000Z",
          },
        };
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });

    mount();
    await screen.findByRole("tab", { name: /Members/ });
    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("dialog", { name: "Invite member to Organization" });
    const emailInput = within(dialog).getByLabelText(/Email address/);
    fireEvent.change(emailInput, { target: { value: "chip1@example.com" } });
    fireEvent.keyDown(emailInput, { key: "," });
    fireEvent.change(emailInput, { target: { value: "chip2@example.com" } });
    fireEvent.change(within(dialog).getByLabelText(/Role/), { target: { value: "LEADER" } });
    expect(within(dialog).getByRole("button", { name: /Send invitations?/i })).toBeDisabled();
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: "Project Alpha" }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Send invitations?/i }));

    expect(await within(dialog).findByText("Invitation sent")).toBeVisible();
    expect(invitedBodies).toHaveLength(2);
    expect(invitedBodies[0]).toMatchObject({
      email: "chip1@example.com",
      roleCode: "MEMBER",
      projectRoleCode: "TEAM_LEADER",
      accessScope: "SPECIFIC_PROJECTS",
      projectIds: [projectId],
    });
    expect(invitedBodies[1]).toMatchObject({
      email: "chip2@example.com",
      roleCode: "MEMBER",
      projectRoleCode: "TEAM_LEADER",
      accessScope: "SPECIFIC_PROJECTS",
      projectIds: [projectId],
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));

    fireEvent.click(screen.getByRole("tab", { name: /Invitations/ }));
    await screen.findByText("first@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Invitation actions for first@example.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invitation" }));

    const resendDialog = screen.getByRole("dialog", { name: "Resend invitation" });
    fireEvent.click(within(resendDialog).getByRole("button", { name: "Resend invitation" }));
    expect(await within(resendDialog).findByText("Invitation resent successfully!")).toBeVisible();
    fireEvent.click(within(resendDialog).getByRole("button", { name: "Resend again" }));
    fireEvent.click(within(resendDialog).getByRole("button", { name: "Resend invitation" }));
    expect(await within(resendDialog).findByText("Invitation resent successfully!")).toBeVisible();
    expect(resendEndpoints).toEqual([
      `/iam/organizations/${organizationId}/invitations/${invitationId}/resend`,
      `/iam/organizations/${organizationId}/invitations/${newInvitationId}/resend`,
    ]);
  });

  it("closes the Invite member dialog immediately on Escape when open", async () => {
    invitationReadiness.status = "READY";
    respond({ memberships: membershipPage([]), invitations: invitationPage() });
    mount();
    await screen.findByRole("tab", { name: /Members/ });

    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("dialog", { name: "Invite member to Organization" });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Invite member to Organization" })).not.toBeInTheDocument();
  });

  it("loads offboarding Knowledge Handover readiness summary on Suspend/Remove and surfaces visible & restricted recovery links", async () => {
    const restrictedProjectId = "8123456789abcdef01234567";
    api.mockImplementation(async (endpoint) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([membership("ACTIVE")]);
      if (endpoint.includes("/invitations?")) return invitationPage();
      if (endpoint.startsWith("/iam/projects?")) {
        return { data: [], pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 } };
      }
      if (endpoint === `/handover/organizations/${organizationId}/members/${userId}/offboarding-summary`) {
        return {
          organizationId,
          targetUserId: userId,
          checkedAt: "2026-10-10T10:00:00.000Z",
          counts: {
            openAsDepartingCount: 1,
            pendingSuccessorCount: 1,
            openAsCoordinatorCount: 1,
            openAsSuccessorCount: 0,
            activeProjectCount: 2,
            activeProjectsWithoutOpenHandoverCount: 0,
            hiddenPrivateProjectCount: 1,
          },
          visibleProjects: [
            {
              projectId,
              key: "CORE",
              name: "Continuum Core",
              openAsDepartingCount: 1,
              pendingSuccessorCount: 1,
              openAsCoordinatorCount: 0,
              openAsSuccessorCount: 0,
              openHandoverIds: ["ho-core-1"],
              canInitiateHandover: true,
              canOpenHandoverWorkspace: true,
            },
          ],
          coordinatorRecoveryRefs: [
            {
              projectId: restrictedProjectId,
              handoverId: "ho-priv-1",
              isRestrictedProject: true,
            },
          ],
        };
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });

    mount();
    await screen.findByText("Alex Member");
    openMemberMenu("Suspend");

    const dialog = await screen.findByRole("dialog", { name: "Suspend Organization membership?" });
    const readiness = await within(dialog).findByRole("region", { name: "Knowledge Handover Readiness" });
    expect(await within(readiness).findByText("Continuum Core")).toBeVisible();
    expect(within(readiness).getByRole("link", { name: "Open handover" })).toHaveAttribute(
      "href",
      `/projects/${projectId}/handover/ho-core-1`,
    );
    expect(
      within(readiness).getByRole("link", { name: "Restricted handover #1 — Reassign coordinator" }),
    ).toHaveAttribute("href", `/projects/${restrictedProjectId}/handover/ho-priv-1`);
    expect(
      within(readiness).getByText("1 private Project is hidden because you are not a member."),
    ).toBeVisible();
  });

  it("fails open on 503 Handover service outage and still allows immediate SECURITY_INCIDENT suspension", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("__Host-csrf=csrf-value");
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (endpoint.includes("/memberships?")) return membershipPage([membership("ACTIVE")]);
      if (endpoint.includes("/invitations?")) return invitationPage();
      if (endpoint.startsWith("/iam/projects?")) {
        return { data: [], pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 } };
      }
      if (endpoint.endsWith("/offboarding-summary")) {
        throw new ApiError(503, "HANDOVER_UNAVAILABLE", "Handover service down");
      }
      if (endpoint.endsWith("/suspend") && options?.method === "POST") {
        return mutationAck("SUSPENDED");
      }
      throw new Error(`Unexpected request ${endpoint}`);
    });

    mount();
    await screen.findByText("Alex Member");
    openMemberMenu("Suspend");

    const dialog = await screen.findByRole("dialog", { name: "Suspend Organization membership?" });
    const readiness = await within(dialog).findByRole("region", { name: "Knowledge Handover Readiness" });
    expect(await within(readiness).findByText(/Unable to verify handover status right now/)).toBeVisible();
    expect(within(readiness).queryByText(/No open knowledge handovers/)).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "SECURITY_INCIDENT" } });
    const confirmBtn = within(dialog).getByRole("button", { name: "Suspend member" });
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);

    expect(await screen.findByText("The server accepted the request.")).toBeVisible();
    const suspendCall = api.mock.calls.find(([ep, opts]) => ep.endsWith("/suspend") && opts?.method === "POST");
    expect(JSON.parse(String(suspendCall?.[1]?.body))).toEqual({
      expectedMembershipVersion: 3,
      reasonCode: "SECURITY_INCIDENT",
    });
  });

  it("noop view member cleanup", () => {
    expect(screen.queryByRole("dialog", { name: "Invite member to Organization" })).not.toBeInTheDocument();
  });
});
