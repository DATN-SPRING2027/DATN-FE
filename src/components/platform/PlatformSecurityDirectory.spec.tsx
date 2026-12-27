import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { ApiError, apiClient } from "@/lib/api-client";
import messages from "@/messages/en.json";
import { usePlatformOperationsViewModel } from "./usePlatformOperationsViewModel";
import PlatformSecurityDirectory from "./PlatformSecurityDirectory";
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiClient: vi.fn(),
}));
const mockApi = vi.mocked(apiClient);
const session = {
  id: "81397abd-3cc9-4ee7-bc36-45c603436562",
  userId: "651a2b3c4d5e6f7a8b9c0d1e",
  context: "PLATFORM",
  organizationId: null,
  status: "ACTIVE",
  createdAt: "2026-10-28T00:00:00.000Z",
  updatedAt: "2026-10-28T00:00:00.000Z",
  expiresAt: "2026-11-04T00:00:00.000Z",
};
let originalModal: PropertyDescriptor | undefined;
beforeEach(() => {
  originalModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "showModal",
  );
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  mockApi.mockReset().mockImplementation(async (path) =>
    path.endsWith(session.id)
      ? session
      : {
          data: [session],
          pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
        },
  );
});
afterEach(() => {
  if (originalModal)
    Object.defineProperty(
      HTMLDialogElement.prototype,
      "showModal",
      originalModal,
    );
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
});
function Content({
  allowed,
  manage = false,
  operatorId = session.userId,
}: {
  allowed: boolean;
  manage?: boolean;
  operatorId?: string;
}) {
  const permissions: (
    | "platform.sessions.session.read"
    | "platform.sessions.session.manage"
  )[] = [];
  if (allowed) permissions.push("platform.sessions.session.read");
  if (manage) permissions.push("platform.sessions.session.manage");
  const model = usePlatformOperationsViewModel({
    section: "security",
    operatorId,
    permissions,
  });
  return <PlatformSecurityDirectory model={model} />;
}
function setup(options?: { manage?: boolean; operatorId?: string }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function View({ allowed = true }: { allowed?: boolean }) {
    return (
      <QueryClientProvider client={client}>
        <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
          <Content
            allowed={allowed}
            manage={options?.manage ?? false}
            operatorId={options?.operatorId ?? session.userId}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
  }
  return { ...render(<View />), client, View };
}
it("opens session details in the shared modal and restores focus after Escape", async () => {
  setup();
  const trigger = await screen.findByRole("button", { name: "Details" });
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Session" });
  expect(dialog).toHaveAttribute("open");
  await waitFor(() =>
    expect(within(dialog).getByText(session.id)).toBeInTheDocument(),
  );
  expect(
    within(dialog).getByRole("button", { name: "Close session details" }),
  ).toHaveFocus();
  fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());
});
it("keeps a failed detail request inside the modal with retry", async () => {
  mockApi.mockImplementation(async (path) => {
    if (path.endsWith(session.id))
      throw new ApiError(403, "FORBIDDEN", "Denied");
    return {
      data: [session],
      pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
    };
  });
  setup();
  fireEvent.click(await screen.findByRole("button", { name: "Details" }));
  const dialog = screen.getByRole("dialog", { name: "Session" });
  await waitFor(() =>
    expect(
      within(dialog).getByRole("button", { name: "Retry" }),
    ).toBeInTheDocument(),
  );
  expect(within(dialog).queryByText(session.id)).not.toBeInTheDocument();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Close session details" }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("removes an open detail modal when read permission is revoked", async () => {
  const { rerender, View } = setup();
  fireEvent.click(await screen.findByRole("button", { name: "Details" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  rerender(<View allowed={false} />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("confirms session revocation through ConfirmActionModal with cancel, pending lock, and exact mutation payload", async () => {
  const otherOperatorId = "651a2b3c4d5e6f7a8b9c0d99";
  let settleRevoke: ((value: typeof session) => void) | undefined;
  vi.spyOn(document, "cookie", "get").mockReturnValue(
    "__Host-csrf=csrf-test-token",
  );
  mockApi.mockImplementation(async (path, options) => {
    if (
      path ===
        `/iam/platform/users/${session.userId}/sessions/${session.id}/revoke` &&
      options?.method === "POST"
    ) {
      return await new Promise<typeof session>((resolve) => {
        settleRevoke = resolve;
      });
    }
    return {
      data: [session],
      pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
    };
  });

  setup({ manage: true, operatorId: otherOperatorId });

  const revokeTrigger = await screen.findByRole("button", { name: "Revoke" });
  fireEvent.click(revokeTrigger);

  const dialog = screen.getByRole("dialog", { name: "Revoke this session?" });
  expect(
    within(dialog).getByText(`${session.context} · ${session.id}`),
  ).toBeVisible();
  expect(mockApi.mock.calls.some(([path]) => path.endsWith("/revoke"))).toBe(
    false,
  );

  // Cancel closes modal without revoking
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByRole("dialog", { name: "Revoke this session?" }),
  ).not.toBeInTheDocument();
  expect(mockApi.mock.calls.some(([path]) => path.endsWith("/revoke"))).toBe(
    false,
  );

  // Reopen and confirm revocation
  fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
  const reopened = screen.getByRole("dialog", { name: "Revoke this session?" });
  fireEvent.click(
    within(reopened).getByRole("button", { name: "Revoke session" }),
  );

  await waitFor(() =>
    expect(mockApi).toHaveBeenCalledWith(
      `/iam/platform/users/${session.userId}/sessions/${session.id}/revoke`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          expectedUpdatedAt: session.updatedAt,
          reasonCode: "ACCESS_REVIEW",
        }),
      }),
    ),
  );

  await waitFor(() =>
    expect(
      within(reopened).getByRole("button", { name: "Revoking…" }),
    ).toBeDisabled(),
  );
  expect(
    within(reopened).getByRole("button", { name: "Cancel" }),
  ).toBeDisabled();

  settleRevoke?.({ ...session, status: "REVOKED" });
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Revoke this session?" }),
    ).not.toBeInTheDocument(),
  );
  vi.restoreAllMocks();
});

it("keeps ConfirmActionModal open with a safe localized error when session revocation fails", async () => {
  const otherOperatorId = "651a2b3c4d5e6f7a8b9c0d99";
  vi.spyOn(document, "cookie", "get").mockReturnValue(
    "__Host-csrf=csrf-test-token",
  );
  mockApi.mockImplementation(async (path, options) => {
    if (
      path ===
        `/iam/platform/users/${session.userId}/sessions/${session.id}/revoke` &&
      options?.method === "POST"
    ) {
      throw new ApiError(409, "CONFLICT", "internal session store detail");
    }
    return {
      data: [session],
      pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
    };
  });

  setup({ manage: true, operatorId: otherOperatorId });

  fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
  const dialog = screen.getByRole("dialog", { name: "Revoke this session?" });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Revoke session" }),
  );

  await waitFor(() =>
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Session state changed or the operation was blocked. Refresh the list.",
    ),
  );
  expect(
    within(dialog).queryByText("internal session store detail"),
  ).not.toBeInTheDocument();
  expect(dialog).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByRole("dialog", { name: "Revoke this session?" }),
  ).not.toBeInTheDocument();
  vi.restoreAllMocks();
});
