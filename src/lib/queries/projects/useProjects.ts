"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export type ProjectLeaderSummary = Readonly<{
  userId: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  roleCode?: "TEAM_LEADER" | "MEMBER" | "ADMIN";
}>;

export type Project = Readonly<{
  id: string;
  organizationId: string;
  name: string;
  code: string;
  description?: string | null;
  category?: string | null;
  coverImageUrl?: string | null;
  icon?: string | null;
  visibility: "PRIVATE" | "PUBLIC";
  status: "ACTIVE" | "ARCHIVED";
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  activeMemberCount?: number;
  effectiveLeaderCount?: number;
  leaders?: readonly ProjectLeaderSummary[];
  memberPreviews?: readonly ProjectLeaderSummary[];
  requiresLeaderRecovery?: boolean;
}>;
export type CreateProjectInput = Readonly<{
  name: string;
  code: string;
  description?: string;
  visibility?: "PRIVATE" | "PUBLIC";
  memberUserIds?: readonly string[];
  leaderUserIds?: readonly string[];
}>;
export type ProjectListInput = Readonly<{
  page: number;
  pageSize: number;
  status?: Project["status"];
  q?: string;
  includeTotal?: boolean;
}>;
export type ProjectList = Readonly<{
  data: readonly Project[];
  pagination: Readonly<{
    page: number;
    pageSize: number;
    totalItems?: number;
    totalPages?: number;
    hasMore?: boolean;
  }>;
}>;
export const projectKeys = {
  scope: (organizationId: string) => ["projects", organizationId] as const,
  list: (organizationId: string, input: ProjectListInput) =>
    ["projects", organizationId, "list", input] as const,
  detail: (organizationId: string, id: string) =>
    ["projects", organizationId, "detail", id] as const,
};

async function fetchProjectsPage(
  input: ProjectListInput,
  signal?: AbortSignal,
): Promise<ProjectList> {
  const params = new URLSearchParams({
    page: String(input.page),
    pageSize: String(input.pageSize),
  });
  if (input.status) params.set("status", input.status);
  if (input.q) params.set("q", input.q);
  if (input.includeTotal === false) params.set("includeTotal", "false");
  return apiClient<ProjectList>(`/iam/projects?${params}`, {
    signal,
    cache: "no-store",
  });
}

export function useProjectsQuery(
  organizationId: string,
  input: ProjectListInput,
  options: {
    enabled?: boolean;
    staleTime?: number;
    refetchOnWindowFocus?: boolean;
  } = {},
) {
  return useQuery({
    queryKey: projectKeys.list(organizationId, input),
    queryFn: ({ signal }) => fetchProjectsPage(input, signal),
    enabled: Boolean(organizationId) && options.enabled !== false,
    retry: false,
    staleTime: options.staleTime ?? 30_000,
    refetchOnWindowFocus: options.refetchOnWindowFocus ?? false,
  });
}

export function useInfiniteProjectsQuery(
  organizationId: string,
  input: Omit<ProjectListInput, "page">,
  options: {
    enabled?: boolean;
    staleTime?: number;
    refetchOnWindowFocus?: boolean;
  } = {},
) {
  return useInfiniteQuery({
    queryKey: ["projects", organizationId, "infinite-list", input],
    queryFn: ({ pageParam, signal }) =>
      fetchProjectsPage({ ...input, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (
        lastPage.pagination.totalPages !== undefined &&
        lastPage.pagination.page < lastPage.pagination.totalPages
      ) {
        return lastPage.pagination.page + 1;
      }
      if (lastPage.pagination.hasMore) return lastPage.pagination.page + 1;
      return undefined;
    },
    enabled: Boolean(organizationId) && options.enabled !== false,
    retry: false,
    staleTime: options.staleTime ?? 30_000,
    refetchOnWindowFocus: options.refetchOnWindowFocus ?? false,
  });
}

/**
 * The Project as last returned by a list of the same Organization, so a detail
 * page can open while its own request is in flight. It is placeholder data only:
 * it is never written to the detail cache, and an error response replaces it.
 */
function findListedProject(
  client: QueryClient,
  organizationId: string,
  id: string,
): Project | undefined {
  let newest: Project | undefined;
  let newestAt = 0;
  for (const query of client.getQueryCache().findAll({
    queryKey: projectKeys.scope(organizationId),
  })) {
    const kind = query.queryKey[2];
    if (kind !== "list" && kind !== "infinite-list") continue;
    if (query.state.status !== "success") continue;
    const cached = query.state.data as
      | ProjectList
      | InfiniteData<ProjectList>
      | undefined;
    const pages = cached && "pages" in cached ? cached.pages : [cached];
    const match = pages
      .flatMap((page) => page?.data ?? [])
      .find(
        (project) =>
          project.id === id && project.organizationId === organizationId,
      );
    if (match && query.state.dataUpdatedAt >= newestAt) {
      newest = match;
      newestAt = query.state.dataUpdatedAt;
    }
  }
  return newest;
}

export function useProjectQuery(organizationId: string, id: string) {
  const client = useQueryClient();
  return useQuery<Project>({
    queryKey: projectKeys.detail(organizationId, id),
    queryFn: ({ signal }) =>
      apiClient<Project>(`/iam/projects/${encodeURIComponent(id)}`, {
        signal,
        cache: "no-store",
      }),
    enabled: Boolean(organizationId && id),
    placeholderData: () => findListedProject(client, organizationId, id),
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
export function useCreateProjectMutation(organizationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      name,
      code,
      description,
      visibility,
      memberUserIds,
      leaderUserIds,
    }: CreateProjectInput) =>
      apiClient<Project>("/iam/projects", {
        method: "POST",
        body: JSON.stringify({
          name,
          code,
          ...(description !== undefined ? { description } : {}),
          ...(visibility && visibility !== "PRIVATE" ? { visibility } : {}),
          ...(memberUserIds && memberUserIds.length > 0
            ? { memberUserIds }
            : {}),
          ...(leaderUserIds && leaderUserIds.length > 0
            ? { leaderUserIds }
            : {}),
        }),
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: projectKeys.scope(organizationId) }),
  });
}

export type UpdateProjectInput = Readonly<{
  name?: string;
  description?: string | null;
}>;

export function useUpdateProjectMutation(
  organizationId: string,
  projectId: string,
) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["project-update", organizationId, projectId],
    retry: false,
    networkMode: "always",
    mutationFn: async (input: UpdateProjectInput) => {
      const result = await apiClient<Project>(
        `/iam/projects/${encodeURIComponent(projectId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (
        !result ||
        result.id !== projectId ||
        result.organizationId !== organizationId ||
        result.status !== "ACTIVE" ||
        typeof result.name !== "string" ||
        typeof result.code !== "string" ||
        typeof result.createdBy !== "string" ||
        (result.description != null &&
          typeof result.description !== "string") ||
        !Number.isFinite(Date.parse(result.createdAt)) ||
        !Number.isFinite(Date.parse(result.updatedAt))
      ) {
        throw new Error("Invalid project update response");
      }
      return result;
    },
    onSuccess: async (updated) => {
      await client.cancelQueries({
        queryKey: projectKeys.detail(organizationId, projectId),
      });
      client.setQueryData(
        projectKeys.detail(organizationId, projectId),
        updated,
      );
      await client.invalidateQueries({
        queryKey: [...projectKeys.scope(organizationId), "list"],
      });
    },
  });
}

export function useDeleteProjectMutation(
  organizationId: string,
  projectId: string,
) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["project-delete", organizationId, projectId],
    retry: false,
    networkMode: "always",
    mutationFn: async () => {
      await apiClient<void>(
        `/iam/projects/${encodeURIComponent(projectId)}`,
        {
          method: "DELETE",
          signal: AbortSignal.timeout(15_000),
        },
      );
    },
    onSuccess: async () => {
      await client.cancelQueries({
        queryKey: projectKeys.detail(organizationId, projectId),
      });
      client.removeQueries({
        queryKey: projectKeys.detail(organizationId, projectId),
      });
      await client.invalidateQueries({
        queryKey: projectKeys.scope(organizationId),
      });
    },
  });
}
