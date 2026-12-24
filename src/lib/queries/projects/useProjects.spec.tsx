import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api-client";
import { projectKeys, useProjectQuery } from "./useProjects";

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiClient: vi.fn(),
}));

const api = vi.mocked(apiClient);
const projectId = "123456789012345678901234";

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  api.mockReset();
});
afterEach(() => cleanup());

it("reuses fresh project detail data after navigating away and back", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const sharedWrapper = wrapper(client);
  api.mockResolvedValue({
    id: projectId,
    organizationId: "org-1",
    name: "Apollo",
    code: "APOLLO",
    visibility: "PRIVATE",
    status: "ACTIVE",
    createdBy: "user-1",
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-20T00:00:00.000Z",
  });

  const first = renderHook(() => useProjectQuery("org-1", projectId), {
    wrapper: sharedWrapper,
  });
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
  first.unmount();

  const second = renderHook(() => useProjectQuery("org-1", projectId), {
    wrapper: sharedWrapper,
  });
  expect(second.result.current.data?.name).toBe("Apollo");
  expect(api).toHaveBeenCalledTimes(1);

  second.unmount();
  client.clear();
});

const listed = {
  id: projectId,
  organizationId: "org-1",
  name: "Apollo from list",
  code: "APOLLO",
  visibility: "PRIVATE",
  status: "ACTIVE",
  createdBy: "user-1",
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-20T00:00:00.000Z",
};
const listInput = { page: 1, pageSize: 20, status: "ACTIVE" } as const;

function clientWithList(project: Record<string, unknown> = listed) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(projectKeys.list("org-1", listInput), {
    data: [project],
    pagination: { page: 1, pageSize: 20 },
  });
  return client;
}

it("opens with the listed project while the detail request is in flight, then replaces it", async () => {
  const client = clientWithList();
  let respond!: (value: unknown) => void;
  api.mockReturnValue(new Promise((resolve) => (respond = resolve)));

  const { result, unmount } = renderHook(
    () => useProjectQuery("org-1", projectId),
    { wrapper: wrapper(client) },
  );
  expect(result.current.data?.name).toBe("Apollo from list");
  expect(result.current.isPlaceholderData).toBe(true);
  expect(api).toHaveBeenCalledTimes(1);
  expect(
    client.getQueryData(projectKeys.detail("org-1", projectId)),
  ).toBeUndefined();

  respond({ ...listed, name: "Apollo" });
  await waitFor(() => expect(result.current.data?.name).toBe("Apollo"));
  expect(result.current.isPlaceholderData).toBe(false);

  unmount();
  client.clear();
});

it("drops the listed project when the detail request is refused", async () => {
  const client = clientWithList();
  api.mockRejectedValue(new Error("refused"));

  const { result, unmount } = renderHook(
    () => useProjectQuery("org-1", projectId),
    { wrapper: wrapper(client) },
  );
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data).toBeUndefined();

  unmount();
  client.clear();
});

it("never borrows a project that belongs to another organization", () => {
  const client = clientWithList({ ...listed, organizationId: "org-2" });
  api.mockReturnValue(new Promise(() => undefined));

  const { result, unmount } = renderHook(
    () => useProjectQuery("org-1", projectId),
    { wrapper: wrapper(client) },
  );
  expect(result.current.data).toBeUndefined();

  unmount();
  client.clear();
});
