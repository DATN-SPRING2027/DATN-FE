import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { apiClient, ApiError } from "@/lib/api-client";
import { projectMemberKeys } from "@/lib/queries/projects/useProjectMembers";
import { authKeys } from "@/lib/queries/auth/auth.keys";
import ProjectMembers from "./ProjectMembers";

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiClient: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
const api = vi.mocked(apiClient);
const rawMockImplementation = api.mockImplementation.bind(api);
api.mockImplementation = ((
  impl: Parameters<typeof api.mockImplementation>[0],
) =>
  rawMockImplementation(async (endpoint, options) => {
    const result = await impl(endpoint, options);
    if (
      endpoint.endsWith("/leaders") &&
      (!options?.method || options.method === "GET") &&
      result &&
      typeof result === "object" &&
      "pagination" in (result as Record<string, unknown>)
    ) {
      return { data: [] };
    }
    return result;
  })) as typeof api.mockImplementation;
let queryClient: QueryClient;
const member = {
  id: "membership-1",
  organizationId: "org-1",
  projectId: "project-1",
  userId: "user-1",
  status: "ACTIVE",
  joinedAt: "2026-10-01T00:00:00Z",
};
const user = { id: "actor", organizationId: "org-1", roles: ["MEMBER"] };
const page = (data: unknown[] = [member], current = 1, total = 1) => ({
  data,
  pagination: {
    page: current,
    pageSize: 20,
    totalItems: data.length,
    totalPages: total,
  },
});
function mount(projectId = "project-1") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient = client;
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
  return {
    client,
    ...render(<ProjectMembers projectId={projectId} />, { wrapper: Wrapper }),
  };
}
function respond(listResponse: unknown = page()) {
  api.mockImplementation(async (endpoint) =>
    endpoint === "/auth/me" ? user : listResponse,
  );
}
async function findMember(id: string) {
  const table = await screen.findByRole("table");
  return (await within(table).findAllByText(id))[0];
}
function addFormSubmitButton() {
  const form = screen.getByRole("form", { name: "Add member" });
  return within(form)
    .getAllByRole("button")
    .find((button) => button.getAttribute("type") === "submit")!;
}
async function selectCandidate(id = "user-2") {
  if (!screen.queryByRole("form", { name: "Add member" })) {
    fireEvent.click(
      screen.getByRole("button", { name: "Open Add member form" }),
    );
  }
  const input = screen.getByLabelText(/Search by email/i);
  const email = id.trim() ? `${id}@example.test` : id;
  const selectedCandidate = {
    userId: id,
    email,
    fullName: id,
    avatarUrl: null,
    organizationMembershipStatus: "ACTIVE" as const,
    isProjectMember: false,
  };
  if (email.trim()) {
    queryClient.setQueryData(
      projectMemberKeys.candidates("org-1", "project-1", email),
      [selectedCandidate],
    );
  }
  fireEvent.change(input, { target: { value: email } });
  if (email.trim()) {
    fireEvent.click(await screen.findByText(email));
  }
}

async function submitAdd(id = "user-2") {
  await selectCandidate(id);
  fireEvent.submit(screen.getByRole("form", { name: "Add member" }));
}
beforeEach(() => {
  api.mockReset();
});
it("lists the documented projection without role or appointment controls", async () => {
  respond();
  mount();
  expect(await findMember("user-1")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Open Add member form" }),
  ).toBeEnabled();
  expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled();
  expect(api).toHaveBeenCalledWith(
    "/iam/projects/project-1/memberships?page=1&pageSize=20&status=ACTIVE",
    expect.any(Object),
  );
  expect(
    screen.queryByRole("button", { name: /role|leader|appoint/i }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Project details" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Check access again" }),
  ).not.toBeInTheDocument();
});
it("adds an ordinary member with only userId and refreshes the list", async () => {
  let added = false;
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "POST") {
      added = true;
      return { ...member, id: "membership-2", userId: "user-2" };
    }
    return page(
      added
        ? [member, { ...member, id: "membership-2", userId: "user-2" }]
        : [member],
    );
  });
  mount();
  await findMember("user-1");
  await submitAdd();
  expect(await screen.findByText("Member added.")).toBeVisible();
  expect(await findMember("user-2")).toBeVisible();
  expect(api).toHaveBeenCalledWith(
    "/iam/projects/project-1/memberships",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ userId: "user-2" }),
    }),
  );
});
it("requires confirmation, removes by membership ID and handles 204", async () => {
  let removed = false;
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "DELETE") {
      removed = true;
      return undefined;
    }
    return page(removed ? [] : [member]);
  });
  mount();
  await findMember("user-1");
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(
    api.mock.calls.some(([, options]) => options?.method === "DELETE"),
  ).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByRole("button", { name: "Confirm removal" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm removal" }));
  expect(
    await screen.findByText("Member removed from active Project access."),
  ).toBeVisible();
  expect(
    await screen.findByText("No members match this filter."),
  ).toBeVisible();
  expect(api).toHaveBeenCalledWith(
    "/iam/projects/project-1/memberships/membership-1",
    expect.objectContaining({ method: "DELETE" }),
  );
});
it("denied listing is not empty and does not infer denial of add", async () => {
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return { ...user, roles: ["ADMIN"] };
    if (endpoint.endsWith("/member-candidates")) return { data: [] };
    throw new ApiError(403, "FORBIDDEN", "Denied");
  });
  mount();
  expect(
    await screen.findByText(
      "You do not have permission to view Project members.",
    ),
  ).toBeVisible();
  expect(
    screen.queryByText("No members match this filter."),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Open Add member form" }),
  ).toBeEnabled();
});
it("keeps a forced Add member modal closed when the member-add probe is denied", async () => {
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return user;
    if (endpoint.endsWith("/member-candidates")) throw new ApiError(403, "FORBIDDEN", "Denied");
    return page();
  });
  const view = mount();
  await findMember("user-1");
  view.rerender(<ProjectMembers projectId="project-1" addModalOpen />);
  await waitFor(() => expect(api).toHaveBeenCalledWith("/iam/projects/project-1/member-candidates", expect.any(Object)));
  expect(screen.queryByRole("button", { name: "Open Add member form" })).not.toBeInTheDocument();
  expect(screen.queryByRole("form", { name: "Add member" })).not.toBeInTheDocument();
});
it("denied add disables only add until access is checked again", async () => {
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "POST")
      throw new ApiError(403, "FORBIDDEN", "Denied");
    return page();
  });
  mount();
  await findMember("user-1");
  await submitAdd();
  expect(
    await screen.findByText(
      "You do not have permission to add Project members.",
    ),
  ).toBeVisible();
  expect(addFormSubmitButton()).toBeDisabled();
  expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Check access again" }));
  await waitFor(() => expect(addFormSubmitButton()).toBeEnabled());
});
it("denied remove disables remove and keeps the member visible", async () => {
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "DELETE")
      throw new ApiError(403, "FORBIDDEN", "Denied");
    return page();
  });
  mount();
  await findMember("user-1");
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm removal" }));
  expect(
    await screen.findByText(
      "You do not have permission to remove Project members.",
    ),
  ).toBeVisible();
  expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
  expect(screen.getAllByText("user-1")[0]).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Open Add member form" }),
  ).toBeEnabled();
});
it.each([
  [
    404,
    "NOT_FOUND",
    "The requested Project or membership is unavailable in this scope.",
  ],
  [422, "VALIDATION_FAILED", "Check the input and try again."],
  [
    409,
    "PROJECT_LEADER_MUST_BE_REVOKED_FIRST",
    "This member has a Leader appointment. An authorized Organization Manager must revoke it before removal.",
  ],
  [429, "RATE_LIMITED", "Too many requests. Wait before trying again."],
  [401, "UNAUTHORIZED", "Your session has expired. Sign in again."],
  [503, "UNAVAILABLE", "The server is unavailable. Try again later."],
  [
    0,
    "NETWORK",
    "The request could not be completed. Check your connection and refresh the list before repeating a change.",
  ],
])(
  "handles %s errors for list, add and remove without claiming success",
  async (status, code, text) => {
    const error = status
      ? new ApiError(status, code, "Untrusted message")
      : new TypeError("Failed to fetch");
    api.mockImplementation(async (endpoint) => {
      if (endpoint === "/auth/me") return user;
      throw error;
    });
    const view = mount();
    const listText =
      code === "PROJECT_LEADER_MUST_BE_REVOKED_FIRST"
        ? "The change conflicts with the current membership state. Refresh the list before trying again."
        : text;
    expect(await screen.findByText(listText)).toBeVisible();
    expect(screen.queryByText("Untrusted message")).not.toBeInTheDocument();
    view.unmount();
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (options?.method) throw error;
      return page();
    });
    mount();
    await findMember("user-1");
    await submitAdd();
    expect(await screen.findByText(listText)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm removal" }));
    expect(
      await within(
        screen.getByRole("region", { name: "Remove member" }),
      ).findByText(text),
    ).toBeVisible();
    expect(screen.queryByText("Member added.")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Member removed from active Project access."),
    ).not.toBeInTheDocument();
  },
);
it("rejects empty input locally and accepts opaque identifiers", async () => {
  respond();
  mount();
  await findMember("user-1");
  await submitAdd("   ");
  expect(await screen.findByText("Enter a valid email address.")).toBeVisible();
  expect(api.mock.calls.some(([, options]) => options?.method === "POST")).toBe(
    false,
  );
});
it("does not show membership records from a different scope", async () => {
  respond(page([{ ...member, projectId: "other-project" }]));
  mount();
  expect(
    await screen.findByText(
      "The server returned an unexpected response. Refresh and try again.",
    ),
  ).toBeVisible();
  expect(screen.queryByText("user-1")).not.toBeInTheDocument();
});
it("clears cached rows after a subsequent denied list", async () => {
  let denied = false;
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return user;
    if (denied) throw new ApiError(403, "FORBIDDEN", "Denied");
    return page();
  });
  const { client } = mount();
  await findMember("user-1");
  denied = true;
  await act(async () => {
    await client.invalidateQueries({ queryKey: ["project-members"] });
  });
  expect(
    await screen.findByText(
      "You do not have permission to view Project members.",
    ),
  ).toBeVisible();
  expect(screen.queryByText("user-1")).not.toBeInTheDocument();
});
it("keeps pagination and status filtering in the documented contract", async () => {
  api.mockImplementation(async (endpoint) =>
    endpoint === "/auth/me"
      ? user
      : page([member], endpoint.includes("page=2") ? 2 : 1, 2),
  );
  mount();
  await findMember("user-1");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.stringContaining("page=2&pageSize=20&status=ACTIVE"),
      expect.any(Object),
    ),
  );
  await findMember("user-1");
  fireEvent.change(
    screen.getByRole("combobox", { name: "Membership status" }),
    {
      target: { value: "INACTIVE" },
    },
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.stringContaining("page=1&pageSize=20&status=INACTIVE"),
      expect.any(Object),
    ),
  );
});
it("prevents duplicate add requests while the server is deciding", async () => {
  let finish: ((value: unknown) => void) | undefined;
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "POST")
      return new Promise((resolve) => {
        finish = resolve;
      });
    return page();
  });
  mount();
  await findMember("user-1");
  await submitAdd();
  await waitFor(() =>
    expect(addFormSubmitButton()).toHaveTextContent("Adding…"),
  );
  expect(addFormSubmitButton()).toBeDisabled();
  fireEvent.submit(screen.getByRole("form", { name: "Add member" }));
  expect(
    api.mock.calls.filter(([, options]) => options?.method === "POST"),
  ).toHaveLength(1);
  finish?.({ ...member, id: "membership-2", userId: "user-2" });
  expect(await screen.findByText("Member added.")).toBeVisible();
});
it("prevents duplicate remove requests while waiting for 204", async () => {
  let finish: (() => void) | undefined;
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "DELETE")
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    return page();
  });
  mount();
  await findMember("user-1");
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm removal" }));
  expect(
    await screen.findByRole("button", { name: "Removing…" }),
  ).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Removing…" }));
  expect(
    api.mock.calls.filter(([, options]) => options?.method === "DELETE"),
  ).toHaveLength(1);
  finish?.();
  expect(
    await screen.findByText("Member removed from active Project access."),
  ).toBeVisible();
});
it("resets form, confirmation and denied action when Project scope changes", async () => {
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "POST")
      throw new ApiError(403, "FORBIDDEN", "Denied");
    return endpoint.includes("project-2")
      ? page([
          {
            ...member,
            id: "membership-2",
            projectId: "project-2",
            userId: "user-2",
          },
        ])
      : page();
  });
  const view = mount();
  await findMember("user-1");
  await submitAdd();
  expect(
    await screen.findByText(
      "You do not have permission to add Project members.",
    ),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  view.rerender(<ProjectMembers projectId="project-2" />);
  expect(await findMember("user-2")).toBeVisible();
  expect(screen.queryByText("user-1")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("region", { name: "Remove member" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("form", { name: "Add member" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Open Add member form" }),
  ).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Open Add member form" }));
  expect(screen.getByLabelText(/Search by email/i)).toHaveValue("");
});
it("resets denied action when the trusted Organization changes", async () => {
  let organizationId = "org-1";
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return { ...user, organizationId };
    if (options?.method === "POST")
      throw new ApiError(403, "FORBIDDEN", "Denied");
    return page([
      {
        ...member,
        organizationId,
        userId: organizationId === "org-1" ? "user-1" : "user-2",
      },
    ]);
  });
  const view = mount();
  await findMember("user-1");
  await submitAdd();
  expect(
    await screen.findByText(
      "You do not have permission to add Project members.",
    ),
  ).toBeVisible();
  organizationId = "org-2";
  await act(async () => {
    view.client.setQueryData(authKeys.currentUser(), {
      ...user,
      organizationId,
    });
  });
  view.rerender(<ProjectMembers projectId="project-1" />);
  expect(await findMember("user-2")).toBeVisible();
  expect(screen.queryByText("user-1")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Open Add member form" }),
  ).toBeEnabled();
});
it("does not offer removal for inactive memberships", async () => {
  respond(page([{ ...member, status: "INACTIVE" }]));
  mount();
  expect(await findMember("user-1")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Remove" }),
  ).not.toBeInTheDocument();
});
it("does not send any unsupported operations", async () => {
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return user;
    if (endpoint === "/iam/projects/project-1/leaders")
      throw new ApiError(403, "FORBIDDEN", "Forbidden");
    return page();
  });
  mount();
  await findMember("user-1");
  const requests = api.mock.calls.filter(
    ([endpoint]) => endpoint !== "/auth/me",
  );
  expect(
    requests.every(
      ([endpoint, options]) =>
        (endpoint.startsWith("/iam/projects/project-1/memberships") ||
            endpoint === "/iam/projects/project-1/member-candidates" ||
          endpoint ===
            "/iam/projects/project-1/member-candidates?email=user-2%40example.test" ||
          endpoint === "/iam/projects/project-1/leaders") &&
        ["GET", "POST", "DELETE", "PUT"].includes(options?.method ?? "GET"),
    ),
  ).toBe(true);
  expect(
    requests.some(
      ([endpoint, options]) =>
        (endpoint.includes("leaders") &&
          (options?.method ?? "GET") !== "GET") ||
        options?.method === "PATCH" ||
        (options?.method === "PUT" && !endpoint.endsWith("/leaders")),
    ),
  ).toBe(false);
});
it("retains input after a failed add following a previous success", async () => {
  let attempt = 0;
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "POST") {
      if (++attempt === 1)
        return { ...member, id: "member-2", userId: "user-2" };
      throw new TypeError("Offline");
    }
    return page();
  });
  mount();
  await findMember("user-1");
  await submitAdd();
  expect(await screen.findByText("Member added.")).toBeVisible();
  await submitAdd("user-3");
  expect(
    await screen.findByText(
      "The request could not be completed. Check your connection and refresh the list before repeating a change.",
    ),
  ).toBeVisible();
  expect(screen.getByLabelText(/Search by email/i)).toHaveValue(
    "user-3@example.test",
  );
});
it("rejects invalid Project context without leaving a loading screen", async () => {
  respond();
  mount(" ");
  expect(
    await screen.findByText("Check the input and try again."),
  ).toBeVisible();
  expect(api.mock.calls.every(([endpoint]) => endpoint === "/auth/me")).toBe(
    true,
  );
});
it("checks server validation rather than assuming opaque user IDs are ObjectIds", async () => {
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "POST")
      throw new ApiError(422, "VALIDATION_FAILED", "Invalid storage ID");
    return page();
  });
  mount();
  await findMember("user-1");
  await submitAdd("opaque/id");
  expect(
    await screen.findByText("Check the input and try again."),
  ).toBeVisible();
  expect(api).toHaveBeenCalledWith(
    "/iam/projects/project-1/memberships",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ userId: "opaque/id" }),
    }),
  );
  expect(addFormSubmitButton()).toBeEnabled();
});
it("rejects malformed backend status without rendering a member row", async () => {
  respond(page([{ ...member, status: ["ACTIVE"] }]));
  mount();
  expect(
    await screen.findByText(
      "The server returned an unexpected response. Refresh and try again.",
    ),
  ).toBeVisible();
  expect(screen.queryByText("user-1")).not.toBeInTheDocument();
});
it("handles archived Project access denial without exposing a member list", async () => {
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return { ...user, roles: ["TEAM_LEADER"] };
    throw new ApiError(403, "FORBIDDEN", "Archived Project");
  });
  mount();
  await screen.findByText(
    "You do not have permission to view Project members.",
  );
  expect(screen.queryByRole("button", { name: "Open Add member form" })).not.toBeInTheDocument();
  expect(screen.queryByRole("form", { name: "Add member" })).not.toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
it("selects a member from the table without requesting new backend operations", async () => {
  respond(
    page([
      member,
      { ...member, id: "membership-2", userId: "user-2", status: "INACTIVE" },
    ]),
  );
  mount();
  await screen.findByRole("button", { name: "View member user-2" });
  const requestCount = api.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "View member user-2" }));
  const details = screen.getByRole("region", { name: "Membership details" });
  expect(within(details).getAllByText("user-2")[0]).toBeVisible();
  expect(
    screen.getByRole("button", { name: "View member user-2" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    within(
      screen.getByRole("button", { name: "View member user-2" }).closest("tr")!,
    ).queryByRole("button", { name: "Remove" }),
  ).not.toBeInTheDocument();
  expect(api).toHaveBeenCalledTimes(requestCount);
});
it("searches only loaded User IDs without adding a backend search operation", async () => {
  respond(page([member, { ...member, id: "membership-2", userId: "user-2" }]));
  mount();
  await screen.findByRole("button", { name: "View member user-2" });
  const requests = api.mock.calls.length;
  fireEvent.change(screen.getByLabelText("Search current page"), {
    target: { value: "user-2" },
  });
  expect(
    screen.queryByRole("button", { name: "View member user-1" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "View member user-2" }),
  ).toBeVisible();
  expect(api).toHaveBeenCalledTimes(requests);
});
it("opens an accessible removal dialog and cancels with Escape without deleting", async () => {
  respond();
  mount();
  await findMember("user-1");
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(screen.getByRole("dialog", { name: "Remove member" })).toBeVisible();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    api.mock.calls.some(([, options]) => options?.method === "DELETE"),
  ).toBe(false);
});

it.each(["add", "remove"] as const)(
  "shows a corner notification outside the member panel for four seconds after %s",
  async (action) => {
    api.mockImplementation(async (endpoint, options) => {
      if (endpoint === "/auth/me") return user;
      if (options?.method === "POST")
        return { ...member, id: "membership-2", userId: "user-2" };
      if (options?.method === "DELETE") return undefined;
      return page();
    });
    const view = mount();
    await findMember("user-1");
    if (action === "add") {
      await selectCandidate();
    } else {
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    }
    vi.useFakeTimers();
    try {
      await act(async () => {
        if (action === "add")
          fireEvent.submit(screen.getByRole("form", { name: "Add member" }));
        else
          fireEvent.click(
            screen.getByRole("button", { name: "Confirm removal" }),
          );
        await vi.advanceTimersByTimeAsync(0);
      });
      const text =
        action === "add"
          ? "Member added."
          : "Member removed from active Project access.";
      const notification = screen.getByText(text).closest('[role="status"]');
      expect(notification).toBeVisible();
      expect(notification?.parentElement).toBe(document.body);
      expect(view.container).not.toContainElement(notification as HTMLElement);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(screen.getByText(text)).toBeVisible();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  },
);

it("removes the intended table row by membership ID and offers only supported status filters", async () => {
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (options?.method === "DELETE") return undefined;
    return page([
      member,
      {
        ...member,
        id: "membership-2",
        userId: "user-2",
        user: {
          id: "user-2",
          email: "user-2@example.test",
          fullName: "User Two",
        },
      },
    ]);
  });
  mount();
  const row = (
    await screen.findByRole("button", { name: "View member User Two" })
  ).closest("tr")!;
  const status = screen.getByRole("combobox", { name: "Membership status" });
  expect(
    within(status)
      .getAllByRole("option")
      .map((option) => option.getAttribute("value")),
  ).toEqual(["ACTIVE", "INACTIVE"]);
  fireEvent.click(within(row).getByRole("button", { name: "Remove" }));
  const removeDialog = screen.getByRole("dialog", { name: "Remove member" });
  expect(removeDialog).toHaveTextContent("User Two (user-2@example.test)");
  expect(removeDialog).not.toHaveTextContent("membership-2");
  expect(
    within(removeDialog).getByRole("button", { name: "Cancel" }),
  ).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Confirm removal" }));
  await screen.findByText("Member removed from active Project access.");
  expect(api).toHaveBeenCalledWith(
    "/iam/projects/project-1/memberships/membership-2",
    expect.objectContaining({ method: "DELETE" }),
  );
});

it("searches candidates by email within the Organization and adds selected candidate", async () => {
  const candidate = {
    userId: "candidate-user-1",
    email: "colleague@datn-dev.example.test",
    fullName: "Colleague Name",
    avatarUrl: null,
    organizationMembershipStatus: "ACTIVE",
    isProjectMember: false,
  };
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (endpoint.includes("/member-candidates")) {
      return { data: [candidate] };
    }
    if (options?.method === "POST") {
      return {
        ...member,
        id: "membership-new",
        userId: "candidate-user-1",
        user: {
          id: "candidate-user-1",
          email: "colleague@datn-dev.example.test",
          fullName: "Colleague Name",
        },
      };
    }
    return page([member]);
  });

  mount();
  await findMember("user-1");

  fireEvent.click(screen.getByRole("button", { name: "Open Add member form" }));
  const searchInput = screen.getByLabelText(/Search by email/i);
  fireEvent.change(searchInput, {
    target: { value: "colleague@datn-dev.example.test" },
  });

  expect(await screen.findByText("Colleague Name")).toBeVisible();
  expect(screen.getByText("colleague@datn-dev.example.test")).toBeVisible();
  expect(screen.getAllByText("Active").length).toBeGreaterThan(0);

  const addCandidateButtons = screen.getAllByRole("button", {
    name: "Add member",
  });
  const addCandidateButton =
    addCandidateButtons[addCandidateButtons.length - 1];
  expect(addCandidateButton).toBeEnabled();

  fireEvent.click(addCandidateButton);

  await waitFor(() => {
    expect(api).toHaveBeenCalledWith(
      "/iam/projects/project-1/memberships",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ userId: "candidate-user-1" }),
      }),
    );
  });
  expect(await screen.findByText("Member added.")).toBeVisible();
});

it("shows already in project and disables addition when candidate is already a member", async () => {
  const existingCandidate = {
    userId: "user-1",
    email: "user1@datn-dev.example.test",
    fullName: "User One",
    avatarUrl: null,
    organizationMembershipStatus: "ACTIVE",
    isProjectMember: true,
  };
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return user;
    if (endpoint.includes("/member-candidates")) {
      return { data: [existingCandidate] };
    }
    return page([member]);
  });

  mount();
  await findMember("user-1");

  fireEvent.click(screen.getByRole("button", { name: "Open Add member form" }));
  const searchInput = screen.getByLabelText(/Search by email/i);
  fireEvent.change(searchInput, {
    target: { value: "user1@datn-dev.example.test" },
  });

  expect(await screen.findByText("Already in project")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Add" })).not.toBeInTheDocument();
});

it("shows empty state when no organization member candidate matches the search", async () => {
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return user;
    if (endpoint.includes("/member-candidates")) {
      return { data: [] };
    }
    return page([member]);
  });

  mount();
  await findMember("user-1");

  fireEvent.click(screen.getByRole("button", { name: "Open Add member form" }));
  const searchInput = screen.getByLabelText(/Search by email/i);
  fireEvent.change(searchInput, {
    target: { value: "nonexistent@datn-dev.example.test" },
  });

  expect(
    await screen.findByText("No active organization member found."),
  ).toBeVisible();
});


it("prevents revoking or removing the sole Project Leader until a second Leader is appointed", async () => {
  let activeLeaders = [
    {
      userId: "user-1",
      fullName: "Leader One",
      email: "user1@datn-dev.example.test",
      avatarUrl: null,
      role: "TEAM_LEADER" as const,
      status: "ACTIVE" as const,
    },
  ];
  const secondMember = {
    ...member,
    id: "membership-2",
    userId: "user-2",
    user: {
      id: "user-2",
      email: "user2@datn-dev.example.test",
      fullName: "Member Two",
    },
  };

  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return { ...user, roles: ["ADMIN"] };
    if (endpoint === "/iam/projects/project-1/leaders") {
      if (options?.method === "POST") {
        activeLeaders = [
          ...activeLeaders,
          {
            userId: "user-2",
            fullName: "Member Two",
            email: "user2@datn-dev.example.test",
            avatarUrl: null,
            role: "TEAM_LEADER",
            status: "ACTIVE",
          },
        ];
        return undefined;
      }
      return { data: activeLeaders };
    }
    if (
      endpoint === "/iam/projects/project-1/leaders/user-1" &&
      options?.method === "DELETE"
    ) {
      activeLeaders = activeLeaders.filter((item) => item.userId !== "user-1");
      return undefined;
    }
    return page([member, secondMember]);
  });

  mount();
  const row1 = (
    await screen.findByRole("button", { name: "View member user-1" })
  ).closest("tr")!;
  const row2 = (
    await screen.findByRole("button", { name: "View member Member Two" })
  ).closest("tr")!;

  const revokeBtn1 = await within(row1).findByRole("button", {
    name: "Revoke Leader",
  });
  const removeBtn1 = within(row1).getByRole("button", { name: "Remove" });
  const appointBtn2 = within(row2).getByRole("button", {
    name: "Set as Leader",
  });

  expect(revokeBtn1).toBeDisabled();
  expect(revokeBtn1).toHaveAttribute(
    "title",
    "Cannot revoke the only Project Leader. Appoint another member as Leader first.",
  );
  expect(removeBtn1).toBeDisabled();
  expect(appointBtn2).toBeEnabled();

  fireEvent.click(appointBtn2);
  expect(
    api.mock.calls.some(
      ([endpoint, options]) =>
        endpoint === "/iam/projects/project-1/leaders" &&
        options?.method === "POST",
    ),
  ).toBe(false);

  const appointDialog = screen.getByTestId("leader-role-confirm-modal");
  expect(appointDialog).toHaveTextContent(
    "Member Two (user2@datn-dev.example.test)",
  );
  fireEvent.click(
    within(appointDialog).getByRole("button", { name: "Confirm appointment" }),
  );

  await waitFor(() => {
    expect(api).toHaveBeenCalledWith(
      "/iam/projects/project-1/leaders",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ userId: "user-2" }),
      }),
    );
  });

  await waitFor(() => {
    expect(
      within(row1).getByRole("button", { name: "Revoke Leader" }),
    ).toBeEnabled();
  });

  fireEvent.click(within(row1).getByRole("button", { name: "Revoke Leader" }));
  expect(
    api.mock.calls.some(
      ([endpoint, options]) =>
        endpoint === "/iam/projects/project-1/leaders/user-1" &&
        options?.method === "DELETE",
    ),
  ).toBe(false);

  const revokeDialog = screen.getByTestId("leader-role-confirm-modal");
  expect(revokeDialog).toHaveTextContent(
    "Leader One (user1@datn-dev.example.test)",
  );
  fireEvent.click(
    within(revokeDialog).getByRole("button", { name: "Confirm revocation" }),
  );

  await waitFor(() => {
    expect(api).toHaveBeenCalledWith(
      "/iam/projects/project-1/leaders/user-1",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});


it("shows unverified role state and locks Remove when the Leader list returns 403 or fails", async () => {
  api.mockImplementation(async (endpoint) => {
    if (endpoint === "/auth/me") return { ...user, roles: ["TEAM_LEADER"] };
    if (endpoint === "/iam/projects/project-1/leaders") {
      throw new ApiError(403, "FORBIDDEN", "Forbidden");
    }
    return page([member]);
  });

  mount();
  await findMember("user-1");

  expect(
    await screen.findByText(
      "Leader roles could not be verified for this view. Member removal is locked until Leader status is confirmed.",
    ),
  ).toBeVisible();
  expect(screen.getByText("Role unverified")).toBeVisible();

  const removeButton = screen.getByRole("button", { name: "Remove" });
  expect(removeButton).toBeDisabled();
  expect(removeButton).toHaveAttribute(
    "title",
    "Member removal is locked until Leader roles can be verified.",
  );

  fireEvent.click(screen.getByRole("button", { name: "View member user-1" }));
  const details = screen.getByRole("region", { name: "Membership details" });
  expect(within(details).getByText("Role unverified · Project scope")).toBeVisible();
});

it("opens the Add & Appoint Leader modal even when addModalOpen={false} is controlled by ProjectOverview, and recovers after a failed add attempt", async () => {
  let addAttempts = 0;
  let leaders: unknown[] = [];
  const onOpenAdd = vi.fn();

  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return { ...user, roles: ["ADMIN"] };
    if (endpoint === "/iam/projects/project-1/leaders") {
      if (options?.method === "POST") {
        leaders = [
          {
            userId: "user-2",
            fullName: "user-2",
            email: "user-2@example.test",
            avatarUrl: null,
            role: "TEAM_LEADER",
            status: "ACTIVE",
          },
        ];
        return undefined;
      }
      return { data: leaders };
    }
    if (
      endpoint === "/iam/projects/project-1/memberships" &&
      options?.method === "POST"
    ) {
      addAttempts += 1;
      if (addAttempts === 1) {
        throw new ApiError(503, "UNAVAILABLE", "Temporary error");
      }
      return { ...member, id: "membership-2", userId: "user-2" };
    }
    return page([member]);
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient = client;
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <ProjectMembers
          projectId="project-1"
          showAddButton={false}
          addModalOpen={false}
          onOpenAdd={onOpenAdd}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  await findMember("user-1");
  const recoveryButton = await screen.findByRole("button", {
    name: /Add & Appoint Leader/i,
  });
  fireEvent.click(recoveryButton);

  expect(onOpenAdd).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("form", { name: "Add member" })).toBeVisible();

  await selectCandidate("user-2");
  fireEvent.submit(screen.getByRole("form", { name: "Add member" }));

  expect(
    await screen.findByText("The server is unavailable. Try again later."),
  ).toBeVisible();
  expect(addAttempts).toBe(1);

  fireEvent.submit(screen.getByRole("form", { name: "Add member" }));

  expect(
    await screen.findByText("Member appointed as Project Leader."),
  ).toBeVisible();
  expect(addAttempts).toBe(2);

});

it("surfaces a non-blocking open handover advisory with Project Handover link when confirming removal", async () => {
  let removed = false;
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (endpoint.startsWith("/handover/projects/project-1/handovers")) {
      return {
        data: [
          {
            id: "ho-1",
            projectId: "project-1",
            teamId: null,
            departingUserId: "user-1",
            assignedLeaderId: "leader-1",
            successorUserId: null,
            assignmentVersion: 1,
            title: "Core service handover",
            version: 1,
            status: "OPEN",
            publishedRevisionId: null,
            draftVersion: 1,
            targetCompletionDate: "2026-12-01T00:00:00.000Z",
            overdue: false,
            createdAt: "2026-11-01T00:00:00.000Z",
            updatedAt: "2026-11-01T00:00:00.000Z",
          },
        ],
        nextCursor: null,
      };
    }
    if (options?.method === "DELETE") {
      removed = true;
      return undefined;
    }
    return page(removed ? [] : [member]);
  });

  mount();
  await findMember("user-1");
  expect(
    api.mock.calls.some(([ep]) => ep.startsWith("/handover/")),
  ).toBe(false);

  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  const dialog = screen.getByRole("dialog", { name: "Remove member" });
  expect(
    within(dialog).getByText(
      "Removing a member from this Project does not revoke their Organization membership.",
    ),
  ).toBeVisible();
  expect(
    await within(dialog).findByText(
      "1 open knowledge handover involves this member",
    ),
  ).toBeVisible();
  expect(
    within(dialog).getByRole("link", { name: "Open Project Handover" }),
  ).toHaveAttribute("href", "/projects/project-1/handover");

  const confirmButton = within(dialog).getByRole("button", {
    name: "Confirm removal",
  });
  expect(confirmButton).toBeEnabled();
  fireEvent.click(confirmButton);

  expect(
    await screen.findByText("Member removed from active Project access."),
  ).toBeVisible();
});

it("fails open when the Project handover check returns 503 and still permits removal", async () => {
  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return user;
    if (endpoint.startsWith("/handover/projects/project-1/handovers")) {
      throw new ApiError(503, "HANDOVER_UNAVAILABLE", "Unavailable");
    }
    if (options?.method === "DELETE") return undefined;
    return page([member]);
  });

  mount();
  await findMember("user-1");
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));

  const dialog = screen.getByRole("dialog", { name: "Remove member" });
  expect(
    await within(dialog).findByText(
      /Unable to verify open knowledge handovers right now/,
    ),
  ).toBeVisible();

  const confirmButton = within(dialog).getByRole("button", {
    name: "Confirm removal",
  });
  expect(confirmButton).toBeEnabled();
  fireEvent.click(confirmButton);
  expect(
    await screen.findByText("Member removed from active Project access."),
  ).toBeVisible();
});

it("displays member name and email (falling back to email, never raw Mongo ID) with Cancel focused in MemberRemoveConfirmation", async () => {
  const rawMongoId = "6ad88b6fed7cd148fcd0e616";
  const namedMember = {
    ...member,
    id: "membership-named",
    userId: rawMongoId,
    user: {
      id: rawMongoId,
      fullName: "Pham Anh Member 1",
      email: "member1@continuum.ai",
    },
  };
  const emailOnlyMember = {
    ...member,
    id: "membership-email-only",
    userId: "6ad88b6fed7cd148fcd0e617",
    user: {
      id: "6ad88b6fed7cd148fcd0e617",
      fullName: "   ",
      email: "nameless@continuum.ai",
    },
  };
  const noProfileMember = {
    ...member,
    id: "membership-no-profile",
    userId: "6ad88b6fed7cd148fcd0e618",
  };

  respond(page([namedMember, emailOnlyMember, noProfileMember]));
  mount();

  const namedRow = (
    await screen.findByRole("button", {
      name: "View member Pham Anh Member 1",
    })
  ).closest("tr")!;
  fireEvent.click(within(namedRow).getByRole("button", { name: "Remove" }));

  const dialog = screen.getByRole("dialog", { name: "Remove member" });
  expect(dialog).toHaveTextContent(
    "Remove Pham Anh Member 1 (member1@continuum.ai) from active Project access?",
  );
  expect(dialog).not.toHaveTextContent(rawMongoId);
  expect(dialog.querySelector(".break-all")).toBeNull();
  expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

  const emailOnlyRow = screen
    .getByRole("button", { name: "View member nameless@continuum.ai" })
    .closest("tr")!;
  fireEvent.click(within(emailOnlyRow).getByRole("button", { name: "Remove" }));
  const dialog2 = screen.getByRole("dialog", { name: "Remove member" });
  expect(dialog2).toHaveTextContent(
    "Remove nameless@continuum.ai from active Project access?",
  );
  expect(dialog2).not.toHaveTextContent("6ad88b6fed7cd148fcd0e617");
  fireEvent.keyDown(document, { key: "Escape" });

  const noProfileRow = screen
    .getByRole("button", { name: "View member 6ad88b6fed7cd148fcd0e618" })
    .closest("tr")!;
  fireEvent.click(within(noProfileRow).getByRole("button", { name: "Remove" }));
  const dialog3 = screen.getByRole("dialog", { name: "Remove member" });
  expect(dialog3).toHaveTextContent(
    "Remove this member from active Project access?",
  );
  expect(dialog3).not.toHaveTextContent("6ad88b6fed7cd148fcd0e618");
});

it("requires confirmation with Cancel focus, Esc/Cancel safety, error retention, and single API call for Appoint, Revoke, and Revoke Inactive Leader", async () => {
  let failAppoint = true;
  let failRevokeActive = true;
  let failRevokeInactive = true;

  const leaderOne = {
    userId: "6ad88b6fed7cd148fcd0e701",
    fullName: "Leader One",
    email: "leader1@continuum.ai",
    avatarUrl: null,
    role: "TEAM_LEADER" as const,
    status: "ACTIVE" as const,
  };
  const leaderTwo = {
    userId: "6ad88b6fed7cd148fcd0e702",
    fullName: "Leader Two",
    email: "leader2@continuum.ai",
    avatarUrl: null,
    role: "TEAM_LEADER" as const,
    status: "ACTIVE" as const,
  };
  const inactiveLeader = {
    userId: "6ad88b6fed7cd148fcd0e703",
    fullName: "Stale Leader",
    email: "stale@continuum.ai",
    avatarUrl: null,
    role: "TEAM_LEADER" as const,
    status: "INACTIVE" as const,
  };
  const ordinaryMember = {
    ...member,
    id: "membership-ordinary",
    userId: "6ad88b6fed7cd148fcd0e704",
    user: {
      id: "6ad88b6fed7cd148fcd0e704",
      fullName: "Linh Member",
      email: "linh@continuum.ai",
    },
  };
  const activeLeaderMember1 = {
    ...member,
    id: "membership-leader-1",
    userId: leaderOne.userId,
    user: {
      id: leaderOne.userId,
      fullName: leaderOne.fullName,
      email: leaderOne.email,
    },
  };
  const activeLeaderMember2 = {
    ...member,
    id: "membership-leader-2",
    userId: leaderTwo.userId,
    user: {
      id: leaderTwo.userId,
      fullName: leaderTwo.fullName,
      email: leaderTwo.email,
    },
  };

  let leadersState = [leaderOne, leaderTwo, inactiveLeader];

  api.mockImplementation(async (endpoint, options) => {
    if (endpoint === "/auth/me") return { ...user, roles: ["ADMIN"] };
    if (endpoint === "/iam/projects/project-1/leaders") {
      if (options?.method === "POST") {
        if (failAppoint) {
          throw new ApiError(503, "UNAVAILABLE", "Temporary appoint error");
        }
        leadersState = [
          ...leadersState,
          {
            userId: ordinaryMember.userId,
            fullName: ordinaryMember.user.fullName,
            email: ordinaryMember.user.email,
            avatarUrl: null,
            role: "TEAM_LEADER",
            status: "ACTIVE",
          },
        ];
        return undefined;
      }
      return { data: leadersState };
    }
    if (
      endpoint === `/iam/projects/project-1/leaders/${leaderTwo.userId}` &&
      options?.method === "DELETE"
    ) {
      if (failRevokeActive) {
        throw new ApiError(503, "UNAVAILABLE", "Temporary revoke error");
      }
      leadersState = leadersState.filter((l) => l.userId !== leaderTwo.userId);
      return undefined;
    }
    if (
      endpoint === `/iam/projects/project-1/leaders/${inactiveLeader.userId}` &&
      options?.method === "DELETE"
    ) {
      if (failRevokeInactive) {
        throw new ApiError(503, "UNAVAILABLE", "Temporary stale revoke error");
      }
      leadersState = leadersState.filter(
        (l) => l.userId !== inactiveLeader.userId,
      );
      return undefined;
    }
    return page([activeLeaderMember1, activeLeaderMember2, ordinaryMember]);
  });

  mount();

  // --- 1. Appoint Leader ---
  const ordinaryRow = (
    await screen.findByRole("button", { name: "View member Linh Member" })
  ).closest("tr")!;
  fireEvent.click(
    within(ordinaryRow).getByRole("button", { name: "Set as Leader" }),
  );
  expect(
    api.mock.calls.filter(
      ([ep, opts]) =>
        ep === "/iam/projects/project-1/leaders" && opts?.method === "POST",
    ),
  ).toHaveLength(0);

  let modal = screen.getByTestId("leader-role-confirm-modal");
  expect(modal).toHaveTextContent("Linh Member (linh@continuum.ai)");
  expect(modal).not.toHaveTextContent(ordinaryMember.userId);
  expect(within(modal).getByRole("button", { name: "Cancel" })).toHaveFocus();

  // Cancel closes with no API call
  fireEvent.click(within(modal).getByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByTestId("leader-role-confirm-modal"),
  ).not.toBeInTheDocument();

  // Esc closes with no API call
  fireEvent.click(
    within(ordinaryRow).getByRole("button", { name: "Set as Leader" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(
    screen.queryByTestId("leader-role-confirm-modal"),
  ).not.toBeInTheDocument();
  expect(
    api.mock.calls.filter(
      ([ep, opts]) =>
        ep === "/iam/projects/project-1/leaders" && opts?.method === "POST",
    ),
  ).toHaveLength(0);

  // Error keeps modal open and shows error inline
  fireEvent.click(
    within(ordinaryRow).getByRole("button", { name: "Set as Leader" }),
  );
  modal = screen.getByTestId("leader-role-confirm-modal");
  fireEvent.click(
    within(modal).getByRole("button", { name: "Confirm appointment" }),
  );
  expect(await within(modal).findByRole("alert")).toHaveTextContent(
    "The Leader change could not be completed. Refresh and try again.",
  );
  expect(screen.getByTestId("leader-role-confirm-modal")).toBeVisible();

  // Retry succeeds and closes modal
  failAppoint = false;
  fireEvent.click(
    within(modal).getByRole("button", { name: "Confirm appointment" }),
  );
  await waitFor(() => {
    expect(
      screen.queryByTestId("leader-role-confirm-modal"),
    ).not.toBeInTheDocument();
  });
  expect(
    api.mock.calls.filter(
      ([ep, opts]) =>
        ep === "/iam/projects/project-1/leaders" && opts?.method === "POST",
    ),
  ).toHaveLength(2);

  // --- 2. Revoke Active Leader ---
  const leader2Row = screen
    .getByRole("button", { name: "View member Leader Two" })
    .closest("tr")!;
  fireEvent.click(
    within(leader2Row).getByRole("button", { name: "Revoke Leader" }),
  );
  expect(
    api.mock.calls.filter(
      ([ep, opts]) =>
        ep === `/iam/projects/project-1/leaders/${leaderTwo.userId}` &&
        opts?.method === "DELETE",
    ),
  ).toHaveLength(0);

  modal = screen.getByTestId("leader-role-confirm-modal");
  expect(modal).toHaveTextContent("Leader Two (leader2@continuum.ai)");
  expect(within(modal).getByRole("button", { name: "Cancel" })).toHaveFocus();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(
    screen.queryByTestId("leader-role-confirm-modal"),
  ).not.toBeInTheDocument();

  fireEvent.click(
    within(leader2Row).getByRole("button", { name: "Revoke Leader" }),
  );
  modal = screen.getByTestId("leader-role-confirm-modal");
  fireEvent.click(
    within(modal).getByRole("button", { name: "Confirm revocation" }),
  );
  expect(await within(modal).findByRole("alert")).toBeVisible();

  failRevokeActive = false;
  fireEvent.click(
    within(modal).getByRole("button", { name: "Confirm revocation" }),
  );
  await waitFor(() => {
    expect(
      screen.queryByTestId("leader-role-confirm-modal"),
    ).not.toBeInTheDocument();
  });
  expect(
    api.mock.calls.filter(
      ([ep, opts]) =>
        ep === `/iam/projects/project-1/leaders/${leaderTwo.userId}` &&
        opts?.method === "DELETE",
    ),
  ).toHaveLength(2);

  // --- 3. Revoke Inactive Leader (from Inactive Leaders Governance Callout) ---
  const inactiveSection = screen.getByRole("region", {
    name: "Inactive Project Leaders Detected",
  });
  fireEvent.click(
    within(inactiveSection).getByRole("button", { name: "Revoke Leader" }),
  );
  expect(
    api.mock.calls.filter(
      ([ep, opts]) =>
        ep === `/iam/projects/project-1/leaders/${inactiveLeader.userId}` &&
        opts?.method === "DELETE",
    ),
  ).toHaveLength(0);

  modal = screen.getByTestId("leader-role-confirm-modal");
  expect(modal).toHaveTextContent("Stale Leader (stale@continuum.ai)");
  expect(modal).toHaveTextContent(/inactive Project Leader assignment/i);
  expect(within(modal).getByRole("button", { name: "Cancel" })).toHaveFocus();

  fireEvent.click(
    within(modal).getByRole("button", { name: "Confirm revocation" }),
  );
  expect(await within(modal).findByRole("alert")).toBeVisible();

  failRevokeInactive = false;
  fireEvent.click(
    within(modal).getByRole("button", { name: "Confirm revocation" }),
  );
  await waitFor(() => {
    expect(
      screen.queryByTestId("leader-role-confirm-modal"),
    ).not.toBeInTheDocument();
  });
  expect(
    api.mock.calls.filter(
      ([ep, opts]) =>
        ep === `/iam/projects/project-1/leaders/${inactiveLeader.userId}` &&
        opts?.method === "DELETE",
    ),
  ).toHaveLength(2);
});
