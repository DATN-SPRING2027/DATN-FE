import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";
import { apiClient, ApiError } from "@/lib/api-client";
import { projectKeys, type Project } from "@/lib/queries/projects/useProjects";
import messages from "@/messages/en.json";
import ProjectSettings from "./ProjectSettings";

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiClient: vi.fn(),
}));

const api = vi.mocked(apiClient);
const project: Project = {
  id: "project-1",
  organizationId: "org-1",
  name: "Continuum Core",
  code: "CONTINUUM_CORE",
  description: "Core project",
  visibility: "PRIVATE",
  status: "ACTIVE",
  createdBy: "user-1",
  createdAt: "2026-10-01T00:00:00Z",
  updatedAt: "2026-10-01T00:00:00Z",
};

const editName = () => screen.getByRole("button", { name: "Edit project name" });
const editDescription = () =>
  screen.getByRole("button", { name: "Edit description" });
const save = () => screen.getByRole("button", { name: "Save" });
const patches = () =>
  api.mock.calls.filter(([, options]) => options?.method === "PATCH");
async function openName() {
  await waitFor(() => expect(editName()).toBeEnabled());
  fireEvent.click(editName());
  return screen.getByRole("textbox", { name: "Project name" });
}

function mount(
  value = project,
  options: { canDeleteProject?: boolean; onDeleted?: () => void } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(
    projectKeys.detail(value.organizationId, value.id),
    value,
  );
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectSettings
          project={value}
          canDeleteProject={options.canDeleteProject}
          onDeleted={options.onDeleted}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  api.mockReset();
  api.mockImplementation(async (path, options) => {
    if (options?.method === "PATCH")
      return { ...project, updatedAt: "2026-10-20T10:00:00Z" };
    if (path.endsWith("/settings-access")) return { canUpdateProject: true };
    if (path.endsWith("/visibility")) return { canManageVisibility: true };
    throw new Error(`Unexpected API request: ${path}`);
  });
});

it("does not render administrative forms for a Member opening the Settings route directly", async () => {
  api.mockRejectedValue(new ApiError(403, "FORBIDDEN", "Not permitted"));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(/do not have permission/i);
  expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete project" })).not.toBeInTheDocument();
});

it("hides administrative forms until the backend confirms settings access", async () => {
  let finish!: (value: unknown) => void;
  api.mockImplementation((path) =>
    path.endsWith("/settings-access")
      ? new Promise((resolve) => {
          finish = resolve;
        })
      : Promise.resolve({ canManageVisibility: true }),
  );
  mount();
  expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
  finish({ canUpdateProject: true });
  await waitFor(() => expect(editName()).toBeEnabled());
});

it("fails closed when the user is denied project.update", async () => {
  api.mockImplementation(async (path) => {
    if (path.endsWith("/settings-access"))
      throw new ApiError(403, "FORBIDDEN", "Forbidden");
    return { canManageVisibility: true };
  });
  mount();
  expect(
    await screen.findByText(/do not have permission to update/i),
  ).toBeVisible();
  expect(editName()).toBeDisabled();
  expect(editDescription()).toBeDisabled();
  expect(
    api.mock.calls.some(([, options]) => options?.method === "PATCH"),
  ).toBe(false);
});

it("disables editing when a settings access refetch fails after an earlier allow", async () => {
  let accessCalls = 0;
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/settings-access")) {
      accessCalls += 1;
      if (accessCalls > 1) throw new Error("Network failure");
      return { canUpdateProject: true };
    }
    if (options?.method === "PATCH")
      return { ...project, updatedAt: "2026-10-20T10:00:00Z" };
    if (path.endsWith("/visibility")) return { canManageVisibility: true };
    throw new Error(`Unexpected API request: ${path}`);
  });

  const client = mount();
  const name = await openName();
  fireEvent.change(name, { target: { value: "Unsaved update" } });
  const saveButton = save();
  expect(saveButton).toBeEnabled();

  await client.refetchQueries({
    queryKey: ["project-settings-access", "org-1", "project-1"],
    type: "active",
  });

  await waitFor(() => expect(name).toBeDisabled());
  expect(saveButton).toBeDisabled();
  expect(await screen.findByText(/access could not be checked/i)).toBeVisible();
  expect(
    api.mock.calls.some(([, options]) => options?.method === "PATCH"),
  ).toBe(false);
});

it("validates and saves only modified fields, then refreshes the Project cache", async () => {
  const updated = {
    ...project,
    name: "Updated Project",
    updatedAt: "2026-10-20T10:00:00Z",
  };
  api.mockImplementation(async (path, options) => {
    if (options?.method === "PATCH") return updated;
    if (path.endsWith("/settings-access")) return { canUpdateProject: true };
    if (path.endsWith("/visibility")) return { canManageVisibility: true };
    throw new Error(`Unexpected API request: ${path}`);
  });
  const client = mount();
  const name = await openName();
  expect(name).toHaveFocus();
  fireEvent.change(name, { target: { value: "   " } });
  fireEvent.click(save());
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Project name is required.",
  );
  expect(name).toBeInvalid();
  expect(patches()).toHaveLength(0);

  fireEvent.change(name, { target: { value: "Updated Project" } });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  fireEvent.click(save());
  await screen.findByText("Saved");
  expect(editName()).toHaveFocus();
  const patch = api.mock.calls.find(
    ([, options]) => options?.method === "PATCH",
  );
  expect(patch?.[0]).toBe("/iam/projects/project-1");
  expect(JSON.parse(patch?.[1]?.body as string)).toEqual({
    name: "Updated Project",
  });
  expect(client.getQueryData(projectKeys.detail("org-1", "project-1"))).toEqual(
    updated,
  );
});

it("sends null when clearing the description and reports a denied mutation", async () => {
  api.mockImplementation(async (path, options) => {
    if (options?.method === "PATCH")
      throw new ApiError(403, "FORBIDDEN", "Forbidden");
    if (path.endsWith("/settings-access")) return { canUpdateProject: true };
    if (path.endsWith("/visibility")) return { canManageVisibility: true };
    throw new Error(`Unexpected API request: ${path}`);
  });
  mount();
  await waitFor(() => expect(editDescription()).toBeEnabled());
  fireEvent.click(editDescription());
  const description = screen.getByRole("textbox", { name: "Description" });
  fireEvent.change(description, { target: { value: "" } });
  fireEvent.click(save());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "do not have permission",
  );
  const patch = api.mock.calls.find(
    ([, options]) => options?.method === "PATCH",
  );
  expect(JSON.parse(patch?.[1]?.body as string)).toEqual({ description: null });
});

it("keeps project deletion disabled for Project Leaders and allows only Organization Managers to delete", async () => {
  api.mockImplementation(async (path, options) => {
    if (options?.method === "DELETE") return undefined;
    if (path.endsWith("/settings-access")) return { canUpdateProject: true };
    if (path.endsWith("/visibility")) return { canManageVisibility: true };
    throw new Error(`Unexpected API request: ${path}`);
  });

  // 1. Project Leader (canDeleteProject = false) cannot delete
  const { unmount } = render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectSettings project={project} canDeleteProject={false} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(editName()).toBeEnabled());
  const leaderDeleteBtn = screen.getByRole("button", { name: "Delete project" });
  expect(leaderDeleteBtn).toBeDisabled();
  expect(
    screen.getByText(/Only Organization Managers can delete a project/i),
  ).toBeVisible();
  unmount();

  // 2. Organization Manager (canDeleteProject = true) must type the exact code to delete
  const onDeleted = vi.fn();
  const client = mount(project, { canDeleteProject: true, onDeleted });
  await waitFor(() => expect(editName()).toBeEnabled());
  const managerDeleteBtn = screen.getByRole("button", { name: "Delete project" });
  expect(managerDeleteBtn).toBeEnabled();

  fireEvent.click(managerDeleteBtn);
  const code = screen.getByRole("textbox", { name: /CONTINUUM_CORE/ });
  expect(code).toHaveFocus();
  const confirmBtn = screen.getByRole("button", { name: "Delete permanently" });
  for (const wrong of ["", "continuum_core"]) {
    fireEvent.change(code, { target: { value: wrong } });
    fireEvent.click(confirmBtn);
    expect(screen.getByRole("alert")).toHaveTextContent("does not match");
  }
  expect(
    api.mock.calls.some(([, options]) => options?.method === "DELETE"),
  ).toBe(false);

  fireEvent.change(code, { target: { value: "CONTINUUM_CORE" } });
  fireEvent.click(confirmBtn);

  await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  const deleteCall = api.mock.calls.find(
    ([, options]) => options?.method === "DELETE",
  );
  expect(deleteCall?.[0]).toBe("/iam/projects/project-1");
  expect(
    client.getQueryData(projectKeys.detail("org-1", "project-1")),
  ).toBeUndefined();
});

it.each([
  [403, "Only Organization Managers have permission"],
  [404, "unavailable in the current Organization"],
  [500, "could not be deleted"],
])("keeps the delete confirmation open after a %s failure", async (status, text) => {
  api.mockImplementation(async (path, options) => {
    if (options?.method === "DELETE")
      throw new ApiError(status as number, undefined, "Sensitive backend text");
    if (path.endsWith("/settings-access")) return { canUpdateProject: true };
    return { canManageVisibility: true };
  });
  const onDeleted = vi.fn();
  mount(project, { canDeleteProject: true, onDeleted });
  await waitFor(() => expect(editName()).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Delete project" }));
  fireEvent.change(screen.getByRole("textbox", { name: /CONTINUUM_CORE/ }), {
    target: { value: "CONTINUUM_CORE" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(text as string);
  expect(screen.queryByText("Sensitive backend text")).not.toBeInTheDocument();
  expect(onDeleted).not.toHaveBeenCalled();
});

it("discards the draft on Escape and sends nothing for an unchanged value", async () => {
  mount();
  const name = await openName();
  fireEvent.change(name, { target: { value: "Draft" } });
  fireEvent.keyDown(name, { key: "Escape" });
  expect(editName()).toHaveFocus();
  expect(await openName()).toHaveValue("Continuum Core");
  fireEvent.click(save());
  expect(editName()).toHaveFocus();
  expect(patches()).toHaveLength(0);
});

it("blocks overwriting a value changed in another session until it is reloaded", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = (value: Project) => (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProjectSettings project={value} />
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(view(project));
  const name = await openName();
  fireEvent.change(name, { target: { value: "My draft" } });

  // A change to another field does not conflict with this one.
  rerender(view({ ...project, description: "Other", updatedAt: "2026-10-02T00:00:00Z" }));
  expect(save()).toBeEnabled();

  rerender(view({ ...project, name: "Remote name", updatedAt: "2026-10-03T00:00:00Z" }));
  expect(screen.getByText(/changed in another session/)).toBeVisible();
  expect(name).toHaveValue("My draft");
  expect(save()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Load latest" }));
  expect(name).toHaveValue("Remote name");
  expect(save()).toBeEnabled();
  expect(patches()).toHaveLength(0);
});
