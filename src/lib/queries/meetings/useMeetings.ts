"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  meetingKeys,
  type Meeting,
  type MeetingJoin,
  type MeetingPage,
} from "./meeting-data";

export function useMeetings(
  organizationId: string,
  projectId: string,
  status: "ALL" | Meeting["status"] = "ALL",
) {
  return useInfiniteQuery({
    queryKey: meetingKeys.list(organizationId, projectId, status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => {
      const query = new URLSearchParams({ limit: "20" });
      if (status !== "ALL") query.set("status", status);
      if (pageParam) query.set("afterId", pageParam);
      return apiClient<MeetingPage>(
        `/meetings/projects/${encodeURIComponent(projectId)}?${query}`,
        { signal, cache: "no-store" },
      );
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: Boolean(organizationId && projectId),
    retry: false,
    refetchInterval: 15_000,
  });
}

export function useMeeting(organizationId: string, meetingId: string) {
  return useQuery({
    queryKey: meetingKeys.detail(organizationId, meetingId),
    queryFn: ({ signal }) =>
      apiClient<Meeting>(`/meetings/${encodeURIComponent(meetingId)}`, {
        signal,
        cache: "no-store",
      }),
    enabled: Boolean(organizationId && meetingId),
    retry: false,
    refetchInterval: 5_000,
  });
}

export function useMeetingActions(organizationId: string, projectId: string) {
  const client = useQueryClient();
  const refresh = (meeting: Meeting) => {
    client.setQueryData(
      meetingKeys.detail(organizationId, meeting.id),
      meeting,
    );
    void client.invalidateQueries({
      queryKey: meetingKeys.listScope(organizationId, projectId),
    });
  };
  const create = useMutation({
    mutationFn: (title: string) =>
      apiClient<Meeting>(
        `/meetings/projects/${encodeURIComponent(projectId)}`,
        { method: "POST", body: JSON.stringify({ title: title.trim() }) },
      ),
    onSuccess: refresh,
  });
  const end = useMutation({
    mutationFn: (meetingId: string) =>
      apiClient<Meeting>(`/meetings/${encodeURIComponent(meetingId)}/end`, {
        method: "POST",
        body: "{}",
      }),
    onSuccess: refresh,
  });
  const javis = useMutation({
    mutationFn: ({
      meetingId,
      invite,
    }: {
      meetingId: string;
      invite: boolean;
    }) =>
      apiClient<Meeting>(`/meetings/${encodeURIComponent(meetingId)}/javis`, {
        method: invite ? "POST" : "DELETE",
        ...(invite ? { body: "{}" } : {}),
      }),
    onSuccess: refresh,
  });
  return { create, end, javis };
}

// Admission credentials belong only to the active component, never the query cache.
export function joinMeeting(
  meetingId: string,
  signal?: AbortSignal,
): Promise<MeetingJoin> {
  return apiClient<MeetingJoin>(
    `/meetings/${encodeURIComponent(meetingId)}/join`,
    { method: "POST", body: "{}", cache: "no-store", signal },
  );
}
