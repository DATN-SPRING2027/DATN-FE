"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { DisconnectReason } from "livekit-client";
import { Link } from "@/i18n/navigation";
import { ApiError, isAccessOrResourceUnavailableError } from "@/lib/api-client";
import { useCurrentUserQuery } from "@/lib/queries/auth/useAuth";
import { useProjectQuery } from "@/lib/queries/projects/useProjects";
import { joinMeeting, useMeeting } from "@/lib/queries/meetings/useMeetings";
import type { MeetingJoin } from "@/lib/queries/meetings/meeting-data";
import { MeetingCameraOffIcon } from "@/icons";
import Button from "@/components/ui/button/Button";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import MeetingList from "./MeetingList";
import MeetingPrejoin, { type MeetingPreferences } from "./MeetingPrejoin";
import MeetingState, { meetingErrorKey } from "./MeetingState";

const MeetingRoom = dynamic(() => import("./MeetingRoom"), {
  ssr: false,
  loading: () => <MeetingState />,
});

function MeetingDetail({
  organizationId,
  projectId,
  meetingId,
  userName,
}: {
  organizationId: string;
  projectId: string;
  meetingId: string;
  userName: string;
}) {
  const t = useTranslations("meetings");
  const common = useTranslations("common");
  const query = useMeeting(organizationId, meetingId);
  const [admission, setAdmission] = useState<{
    credentials: MeetingJoin;
    preferences: MeetingPreferences;
  } | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [exitReason, setExitReason] = useState<
    "left" | "duplicate" | "disconnected" | null
  >(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const disconnected = useCallback((reason?: DisconnectReason) => {
    setAdmission(null);
    // Protocol reason 2 is DUPLICATE_IDENTITY; import the SDK only in the call bundle.
    setExitReason(reason === 2 ? "duplicate" : "disconnected");
  }, []);
  const leave = useCallback(() => {
    setAdmission(null);
    setExitReason("left");
  }, []);
  const enter = async (preferences: MeetingPreferences) => {
    if (joining) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setJoining(true);
    setJoinError(null);
    try {
      const credentials = await joinMeeting(meetingId, controller.signal);
      if (!controller.signal.aborted)
        setAdmission({ credentials, preferences });
    } catch (error) {
      if (!controller.signal.aborted)
        setJoinError(t(`errors.${meetingErrorKey(error)}`));
    } finally {
      if (!controller.signal.aborted) setJoining(false);
    }
  };

  const accessLost = isAccessOrResourceUnavailableError(query.error);
  if (query.isPending) return <MeetingState />;
  if (
    (query.isError && (!query.data || accessLost)) ||
    (query.data && query.data.projectId !== projectId)
  )
    return (
      <MeetingState
        error={
          query.error ||
          new ApiError(404, "MEETING_NOT_FOUND", "Meeting not found")
        }
        onRetry={() => void query.refetch()}
      />
    );
  const meeting = query.data;
  if (!meeting) return <MeetingState />;
  if (meeting.status === "ENDED" || exitReason) {
    const ended = meeting.status === "ENDED";
    return (
      <div className="flex h-full min-h-96 flex-col items-center justify-center px-6 py-12 text-center">
        <MeetingCameraOffIcon
          className="mb-6 size-10 text-gray-400 dark:text-gray-500"
          strokeWidth={1.4}
        />
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
          {t(ended ? "meetingEnded" : `exit.${exitReason}`)}
        </h1>
        <p className="mt-3 max-w-md text-sm leading-6 text-gray-500 dark:text-gray-400">
          {t(
            ended
              ? "meetingEndedDescription"
              : exitReason === "duplicate"
                ? "duplicateDescription"
                : "leftDescription",
          )}
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {!ended && (
            <Button
              onClick={() => {
                setExitReason(null);
                setJoinError(null);
                void query.refetch();
              }}
            >
              {t("rejoin")}
            </Button>
          )}
          <Link
            href={`/projects/${projectId}/meetings`}
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-gray-200 px-5 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            {t("backToMeetings")}
          </Link>
        </div>
      </div>
    );
  }
  if (admission)
    return (
      <MeetingRoom
        meeting={meeting}
        credentials={admission.credentials}
        preferences={admission.preferences}
        onDisconnected={disconnected}
        onLeave={leave}
      />
    );
  return (
    <div>
      <PageBreadcrumb
        pageTitle={t("prejoin")}
        homeLabel={common("home")}
        items={[{ label: t("title"), href: `/projects/${projectId}/meetings` }]}
      />
      <MeetingPrejoin
        meeting={{
          ...meeting,
          presence: query.isError ? undefined : meeting.presence,
        }}
        userName={userName}
        busy={joining}
        error={joinError}
        onJoin={(preferences) => void enter(preferences)}
      />
    </div>
  );
}

export default function MeetingWorkspace({
  projectId,
  meetingId,
}: {
  projectId: string;
  meetingId?: string;
}) {
  const user = useCurrentUserQuery();
  const organizationId = user.data?.organizationId || "";
  const project = useProjectQuery(organizationId, projectId);
  const noAccess =
    isAccessOrResourceUnavailableError(user.error) ||
    isAccessOrResourceUnavailableError(project.error);
  if (user.isPending || (project.isPending && organizationId))
    return <MeetingState />;
  if (noAccess || !organizationId || (project.isError && !project.data))
    return (
      <MeetingState
        error={
          user.error ||
          project.error ||
          new Error("Missing organization context")
        }
        onRetry={() => {
          void user.refetch();
          void project.refetch();
        }}
      />
    );
  if (meetingId)
    return (
      <MeetingDetail
        key={`${organizationId}:${meetingId}`}
        organizationId={organizationId}
        projectId={projectId}
        meetingId={meetingId}
        userName={user.data?.name || ""}
      />
    );
  return (
    <div>
      <MeetingList
        key={`${organizationId}:${projectId}`}
        organizationId={organizationId}
        projectId={projectId}
        projectName={project.data?.name}
      />
    </div>
  );
}
