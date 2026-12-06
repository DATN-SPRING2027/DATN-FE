"use client";

import { useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  Track,
  type DisconnectReason,
  type Room,
} from "livekit-client";
import { useFormatter, useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import { Modal } from "@/components/ui/modal";
import { useModal } from "@/hooks/useModal";
import {
  ChatIcon,
  CloseIcon,
  CopyIcon,
  GroupIcon,
  MeetingBotIcon,
  MeetingCameraIcon,
  MeetingCameraOffIcon,
  MeetingGridIcon,
  MeetingHandIcon,
  MeetingLeaveIcon,
  MeetingMicIcon,
  MeetingMicOffIcon,
  MeetingShareIcon,
  MeetingShareOffIcon,
  MeetingSpeakerIcon,
  MaximizeIcon,
  MinimizeIcon,
  SettingsIcon,
  VolumeUpIcon,
} from "@/icons";
import {
  MEETING_HAND_ATTRIBUTE,
  type Meeting,
  type MeetingJoin,
} from "@/lib/queries/meetings/meeting-data";
import { useMeetingActions } from "@/lib/queries/meetings/useMeetings";
import MeetingControl from "./MeetingControl";
import MeetingDeviceFields, {
  type MeetingDevices,
} from "./MeetingDeviceFields";
import type { MeetingPreferences } from "./MeetingPrejoin";
import MeetingSidePanel, { type MeetingPanel } from "./MeetingSidePanel";
import MeetingMicrophoneMeter from "./MeetingMicrophoneMeter";
import MeetingSpeakerTest from "./MeetingSpeakerTest";
import MeetingVideoTile, { MeetingParticipantAudio } from "./MeetingVideoTile";
import useMeetingRoom from "./useMeetingRoom";
import MeetingState from "./MeetingState";
import MeetingGrid, { useMeetingGrid } from "./MeetingGrid";
import useMeetingSubscriptions from "./useMeetingSubscriptions";
import MeetingPresence from "./MeetingPresence";
import MeetingReactions, { MeetingReactionOverlay } from "./MeetingReactions";
import JavisFloatingHud from "./javis-ui/JavisFloatingHud";
import useJavisVoice from "./useJavisVoice";

type MeetingRoomProps = {
  meeting: Meeting;
  credentials: MeetingJoin;
  preferences: MeetingPreferences;
  onDisconnected: (reason?: DisconnectReason) => void;
  onLeave: () => void;
};

export default function MeetingRoom(props: MeetingRoomProps) {
  const t = useTranslations("meetings");
  const session = useMeetingRoom(
    props.credentials,
    props.preferences,
    props.onDisconnected,
  );
  if (!session.room)
    return (
      <div className="flex h-full flex-col items-center justify-center">
        <MeetingState
          error={session.error ? new Error(session.error) : undefined}
        />
        <Button variant="outline" onClick={props.onLeave}>
          {t("leave")}
        </Button>
      </div>
    );
  return (
    <ConnectedMeetingRoom
      {...props}
      session={{ ...session, room: session.room }}
    />
  );
}

function ConnectedMeetingRoom({
  meeting,
  preferences,
  onLeave,
  session,
}: MeetingRoomProps & {
  session: ReturnType<typeof useMeetingRoom> & { room: Room };
}) {
  const t = useTranslations("meetings");
  const format = useFormatter();
  const {
    room,
    connection,
    messages,
    reactions,
    sendReaction,
    error,
    clearError,
    deviceError,
    clearDeviceError,
    busy,
    pendingActions,
    cancelOperations,
    perform,
    setMediaEnabled,
    sendMessage,
  } = session;
  const [panel, setPanel] = useState<MeetingPanel | null>(null);
  const [lastReadMessageKey, setLastReadMessageKey] = useState<string | null>(
    null,
  );
  const [layout, setLayout] = useState<"grid" | "speaker">("grid");
  const [pinnedIdentity, setPinnedIdentity] = useState<string | null>(null);
  const [presentationMembersVisible, setPresentationMembersVisible] =
    useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [availableDevices, setAvailableDevices] = useState<MediaDeviceInfo[]>(
    [],
  );
  const [devices, setDevices] = useState<MeetingDevices>(preferences.devices);
  const settings = useModal();
  const ending = useModal();
  const actions = useMeetingActions(meeting.organizationId, meeting.projectId);
  const javisVoice = useJavisVoice(room);
  const local = room.localParticipant;
  const messageKey = (message: (typeof messages)[number]) =>
    `${message.senderIdentity}:${message.id}`;
  const lastReadIndex = messages.findIndex(
    (message) => messageKey(message) === lastReadMessageKey,
  );
  const unreadCount =
    panel === "chat"
      ? 0
      : messages
          .slice(lastReadIndex + 1)
          .filter((message) => message.senderIdentity !== local.identity)
          .length;
  const participants = [
    local,
    ...Array.from(room.remoteParticipants.values()).sort(
      (a, b) =>
        (a.joinedAt?.getTime() ?? 0) - (b.joinedAt?.getTime() ?? 0) ||
        a.identity.localeCompare(b.identity),
    ),
  ].filter((participant) => participant.identity);
  const connected = connection === ConnectionState.Connected;
  const raised = local.attributes[MEETING_HAND_ATTRIBUTE] === "raised";
  const screenSharer = participants.find(
    (participant) => participant.isScreenShareEnabled,
  );
  const pinned = participants.find(
    (participant) => participant.identity === pinnedIdentity,
  );
  const speaker =
    pinned ||
    (layout === "speaker"
      ? participants.find(
          (participant) => participant.isSpeaking && !participant.isLocal,
        ) ||
        participants.find((participant) => !participant.isLocal) ||
        local
      : undefined);
  const focused = screenSharer || speaker;
  const cameraParticipants =
    focused && !screenSharer
      ? participants.filter(
          (participant) => participant.identity !== focused.identity,
        )
      : participants;
  const grid = useMeetingGrid(
    cameraParticipants.length,
    Boolean(focused),
    Boolean(screenSharer),
  );
  const visibleCameras = cameraParticipants.slice(grid.start, grid.end);
  const visibleIdentities = visibleCameras.map(
    (participant) => participant.identity,
  );
  useMeetingSubscriptions(
    room,
    focused && !screenSharer
      ? [...visibleIdentities, focused.identity]
      : screenSharer && !presentationMembersVisible
        ? []
        : visibleIdentities,
    screenSharer?.identity,
  );
  const stage = useRef<HTMLDivElement>(null);
  const javisPresent =
    meeting.javis.state === "CONNECTING" ||
    meeting.javis.state === "CONNECTED" ||
    participants.some((participant) => participant.identity === "javis");

  useEffect(() => {
    const update = async () => {
      try {
        setAvailableDevices(await navigator.mediaDevices.enumerateDevices());
      } catch {
        setAnnouncement(t("deviceReadError"));
      }
    };
    void update();
    navigator.mediaDevices?.addEventListener("devicechange", update);
    return () =>
      navigator.mediaDevices?.removeEventListener("devicechange", update);
  }, [t]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);

  useEffect(() => {
    const update = () =>
      setFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  const markChatRead = () => {
    const last = messages.at(-1);
    setLastReadMessageKey(last ? messageKey(last) : null);
  };
  const togglePanel = (value: MeetingPanel) => {
    if (panel === "chat" || value === "chat") markChatRead();
    setPanel((current) => (current === value ? null : value));
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/projects/${meeting.projectId}/meetings/${meeting.id}`,
      );
      setAnnouncement(t("linkCopied"));
    } catch {
      setAnnouncement(t("copyFailed"));
    }
  };
  const switchDevice = (kind: keyof MeetingDevices, value: string) => {
    void (async () => {
      let changed = true;
      if (kind === "speakerId") {
        changed = await perform(
          async () => {
            if (
              !(await room.switchActiveDevice(
                "audiooutput",
                value || "default",
              ))
            )
              throw new Error("Device did not switch");
          },
          "device",
          { key: "audiooutput" },
        );
      } else {
        const source =
          kind === "microphoneId"
            ? Track.Source.Microphone
            : Track.Source.Camera;
        const enabled =
          kind === "microphoneId"
            ? local.isMicrophoneEnabled
            : local.isCameraEnabled;
        if (enabled)
          changed = (await setMediaEnabled(source, true, value)) ?? false;
      }
      if (changed) setDevices((current) => ({ ...current, [kind]: value }));
    })();
  };
  const inviteJavis = () =>
    actions.javis.mutate({ meetingId: meeting.id, invite: !javisPresent });

  return (
    <section
      ref={stage}
      data-meeting-room
      aria-label={meeting.title}
      className={`relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-gray-50 dark:bg-gray-950 ${fullscreen ? "h-dvh" : "h-full"}`}
    >
      <header className="flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-2.5 dark:border-gray-800 dark:bg-gray-900">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-gray-900 dark:text-gray-100">
            {meeting.title}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <span
              className={`size-1.5 rounded-full ${connected ? "bg-success-500" : "bg-warning-500"}`}
            />
            {t(
              connected
                ? "connected"
                : connection === ConnectionState.Connecting
                  ? "connecting"
                  : "reconnecting",
            )}
            <span aria-hidden="true">·</span>
            <time dateTime={meeting.createdAt}>
              {format.dateTime(new Date(meeting.createdAt), {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden max-w-56 min-w-0 sm:block">
            <MeetingPresence
              compact
              presence={{
                state: "AVAILABLE",
                participants: participants.map((participant) => ({
                  identity: participant.identity,
                  name: participant.name || participant.identity,
                  isAgent: participant.identity === "javis",
                })),
              }}
            />
          </div>
          <span className="hidden text-xs text-gray-500 sm:inline dark:text-gray-400">
            {t("peopleCount", {
              count: participants.filter(
                (participant) => participant.identity !== "javis",
              ).length,
              max: meeting.maxParticipants,
            })}
          </span>
          {meeting.canManage && (
            <button
              type="button"
              onClick={ending.openModal}
              className="min-h-11 rounded-lg px-3 text-xs font-medium text-error-700 hover:bg-error-50 focus-visible:outline-2 focus-visible:outline-error-500 dark:text-error-300 dark:hover:bg-error-500/10"
            >
              {t("endMeeting")}
            </button>
          )}
        </div>
      </header>
      {(announcement || error || deviceError || !room.canPlaybackAudio) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-5 py-3 text-sm dark:border-gray-800 dark:bg-gray-900">
          <p
            role={error || deviceError ? "alert" : "status"}
            className={
              error || deviceError
                ? "text-error-700 dark:text-error-300"
                : "text-gray-600 dark:text-gray-300"
            }
          >
            {error
              ? t(`roomErrors.${error}`)
              : deviceError
                ? t("devicePermissionError")
                : !room.canPlaybackAudio
                  ? t("playbackBlocked")
                  : announcement}
          </p>
          {!room.canPlaybackAudio ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void perform(() => room.startAudio())}
              startIcon={<VolumeUpIcon className="size-4" />}
            >
              {t("enableSound")}
            </Button>
          ) : (
            <button
              type="button"
              aria-label={t("dismiss")}
              className="flex size-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
              onClick={() => {
                setAnnouncement("");
                clearError();
                clearDeviceError();
              }}
            >
              <CloseIcon className="size-4" />
            </button>
          )}
        </div>
      )}
      <div className="relative flex min-h-[100px] flex-1 overflow-hidden">
        <div
          className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${screenSharer ? "" : "p-3 sm:p-4"}`}
        >
          <MeetingGrid
            model={grid}
            identities={visibleIdentities}
            presentation={Boolean(screenSharer)}
            presentationKey={screenSharer?.identity}
            onMembersVisibilityChange={setPresentationMembersVisible}
            renderTile={(identity) => {
              const participant = visibleCameras.find(
                (person) => person.identity === identity,
              )!;
              return (
                <MeetingVideoTile
                  fill
                  compact={Boolean(focused)}
                  participant={participant}
                  javisBrainConnected={meeting.javis.brainConnected}
                  javisVoiceState={javisVoice.voiceState}
                  javisVoiceDetail={javisVoice.voiceDetail}
                  pinned={!screenSharer && identity === pinnedIdentity}
                  onPin={
                    screenSharer
                      ? undefined
                      : () =>
                          setPinnedIdentity((current) =>
                            current === identity ? null : identity,
                          )
                  }
                />
              );
            }}
            focus={
              focused ? (
                <MeetingVideoTile
                  fill
                  participant={focused}
                  javisBrainConnected={meeting.javis.brainConnected}
                  javisVoiceState={javisVoice.voiceState}
                  javisVoiceDetail={javisVoice.voiceDetail}
                  source={
                    screenSharer
                      ? Track.Source.ScreenShare
                      : Track.Source.Camera
                  }
                  pinned={focused.identity === pinnedIdentity}
                  onPin={
                    screenSharer
                      ? undefined
                      : () =>
                          setPinnedIdentity((current) =>
                            current === focused.identity
                              ? null
                              : focused.identity,
                          )
                  }
                />
              ) : undefined
            }
          />
          <JavisFloatingHud
            visible={
              panel !== "javis" && javisPresent && meeting.javis.brainConnected
            }
            localIdentity={local.identity}
            javisVoice={javisVoice}
            onOpenPanel={() => setPanel("javis")}
          />
          <MeetingReactionOverlay reactions={reactions} />
          {participants
            .filter((participant) => !participant.isLocal)
            .map((participant) => (
              <MeetingParticipantAudio
                key={participant.identity}
                participant={participant}
              />
            ))}
        </div>
        {panel && (
          <MeetingSidePanel
            panel={panel}
            projectId={meeting.projectId}
            participants={participants}
            messages={messages}
            localIdentity={local.identity}
            hostIdentity={`user:${meeting.createdBy}`}
            connected={connected}
            onClose={() => {
              if (panel === "chat") markChatRead();
              setPanel(null);
            }}
            onSend={sendMessage}
            canManage={meeting.canManage}
            javisPresent={javisPresent}
            javisBrainConnected={meeting.javis.brainConnected}
            javisPending={actions.javis.isPending}
            javisError={actions.javis.isError}
            onJavis={inviteJavis}
            javisVoice={javisVoice}
          />
        )}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-gray-200 bg-white px-3 py-3 sm:gap-3 dark:border-gray-800 dark:bg-gray-900">
        <MeetingControl
          label={t(
            local.isMicrophoneEnabled ? "muteMicrophone" : "enableMicrophone",
          )}
          active={!local.isMicrophoneEnabled}
          pressed={local.isMicrophoneEnabled}
          disabled={!connected || pendingActions.has(Track.Source.Microphone)}
          onClick={() =>
            void setMediaEnabled(
              Track.Source.Microphone,
              !local.isMicrophoneEnabled,
              devices.microphoneId,
            )
          }
        >
          {local.isMicrophoneEnabled ? (
            <MeetingMicIcon className="size-5" />
          ) : (
            <MeetingMicOffIcon className="size-5" />
          )}
        </MeetingControl>
        <MeetingControl
          label={t(local.isCameraEnabled ? "disableCamera" : "enableCamera")}
          active={!local.isCameraEnabled}
          pressed={local.isCameraEnabled}
          disabled={!connected || pendingActions.has(Track.Source.Camera)}
          onClick={() =>
            void setMediaEnabled(
              Track.Source.Camera,
              !local.isCameraEnabled,
              devices.cameraId,
            )
          }
        >
          {local.isCameraEnabled ? (
            <MeetingCameraIcon className="size-5" />
          ) : (
            <MeetingCameraOffIcon className="size-5" />
          )}
        </MeetingControl>
        <MeetingControl
          label={t(local.isScreenShareEnabled ? "stopSharing" : "shareScreen")}
          active={local.isScreenShareEnabled}
          disabled={!connected || pendingActions.has(Track.Source.ScreenShare)}
          onClick={() =>
            void setMediaEnabled(
              Track.Source.ScreenShare,
              !local.isScreenShareEnabled,
            )
          }
        >
          {local.isScreenShareEnabled ? (
            <MeetingShareOffIcon className="size-5" />
          ) : (
            <MeetingShareIcon className="size-5" />
          )}
        </MeetingControl>
        <MeetingControl
          label={t(raised ? "lowerHand" : "raiseHand")}
          active={raised}
          disabled={!connected || pendingActions.has("hand")}
          onClick={() =>
            void perform(
              () =>
                local.setAttributes({
                  [MEETING_HAND_ATTRIBUTE]: raised ? "" : "raised",
                }),
              "action",
              { key: "hand" },
            )
          }
        >
          <MeetingHandIcon className="size-5" />
        </MeetingControl>
        <MeetingReactions disabled={!connected} onReact={sendReaction} />
        <span
          aria-hidden="true"
          className="mx-1 hidden h-6 w-px bg-gray-200 sm:block dark:bg-gray-700"
        />
        <MeetingControl label={t("copyLink")} onClick={() => void copyLink()}>
          <CopyIcon className="size-5" />
        </MeetingControl>
        <MeetingControl
          label={t(layout === "grid" ? "speakerLayout" : "gridLayout")}
          active={layout === "speaker"}
          onClick={() =>
            setLayout((current) => (current === "grid" ? "speaker" : "grid"))
          }
        >
          {layout === "grid" ? (
            <MeetingSpeakerIcon className="size-5" />
          ) : (
            <MeetingGridIcon className="size-5" />
          )}
        </MeetingControl>
        <MeetingControl
          label={t("participants")}
          active={panel === "participants"}
          onClick={() => togglePanel("participants")}
        >
          <GroupIcon className="size-5" />
        </MeetingControl>
        <MeetingControl
          label={
            unreadCount ? t("chatUnread", { count: unreadCount }) : t("chat")
          }
          active={panel === "chat"}
          onClick={() => togglePanel("chat")}
        >
          <span className="relative flex size-5 items-center justify-center">
            <ChatIcon className="size-5" />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -end-3 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-xs text-white dark:bg-brand-400 dark:text-gray-950"
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </span>
        </MeetingControl>
        <MeetingControl
          label={t("javis")}
          active={panel === "javis"}
          onClick={() => togglePanel("javis")}
        >
          <span className="relative flex size-5 items-center justify-center">
            <MeetingBotIcon className="size-5" />
            {panel !== "javis" &&
              javisVoice.pendingProposal?.status === "pending" &&
              local.identity === `user:${javisVoice.pendingProposal.actorId}` && (
                <span
                  aria-hidden="true"
                  className="absolute -end-1 -top-1 size-2.5 rounded-full bg-warning-500 ring-2 ring-white dark:bg-warning-400 dark:ring-gray-900"
                />
              )}
          </span>
        </MeetingControl>
        <MeetingControl label={t("settings")} onClick={settings.openModal}>
          <SettingsIcon className="size-5" />
        </MeetingControl>
        <MeetingControl
          label={t(fullscreen ? "exitFullscreen" : "fullscreen")}
          active={fullscreen}
          disabled={
            typeof document !== "undefined" && !document.fullscreenEnabled
          }
          onClick={() =>
            void perform(async () => {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await stage.current?.requestFullscreen();
            })
          }
        >
          {fullscreen ? (
            <MinimizeIcon className="size-5" />
          ) : (
            <MaximizeIcon className="size-5" />
          )}
        </MeetingControl>
        <MeetingControl label={t("leave")} danger onClick={onLeave}>
          <MeetingLeaveIcon className="size-5" />
          <span className="hidden sm:inline">{t("leave")}</span>
        </MeetingControl>
        {busy && (
          <Button size="sm" variant="outline" onClick={cancelOperations}>
            {t("cancelDeviceCheck")}
          </Button>
        )}
      </footer>
      <Modal
        isOpen={settings.isOpen}
        onClose={settings.closeModal}
        className="max-w-sm rounded-2xl p-6"
        ariaLabelledBy="meeting-settings-title"
      >
        <h2
          id="meeting-settings-title"
          className="mb-4 pe-8 text-lg font-semibold text-gray-900 dark:text-white"
        >
          {t("settings")}
        </h2>
        <MeetingDeviceFields
          devices={devices}
          availableDevices={availableDevices}
          onChange={switchDevice}
          disabled={pendingActions.size > 0 || !connected}
          supportsOutput={
            typeof HTMLMediaElement !== "undefined" &&
            "setSinkId" in HTMLMediaElement.prototype
          }
        />
        <MeetingMicrophoneMeter
          track={
            local.getTrackPublication(Track.Source.Microphone)?.track
              ?.mediaStreamTrack || null
          }
          enabled={local.isMicrophoneEnabled}
        />
        <MeetingSpeakerTest
          deviceId={devices.speakerId}
          disabled={busy || !connected}
        />
        {error && (
          <p
            role="alert"
            className="mt-4 text-sm text-error-700 dark:text-error-300"
          >
            {t(`roomErrors.${error}`)}
          </p>
        )}
        <div className="mt-4 flex justify-end">
          <Button variant="outline" onClick={settings.closeModal}>
            {t("done")}
          </Button>
        </div>
      </Modal>
      <Modal
        isOpen={ending.isOpen}
        onClose={() => {
          if (!actions.end.isPending) ending.closeModal();
        }}
        className="max-w-md rounded-2xl p-6 sm:p-8"
        ariaLabelledBy="end-meeting-title"
      >
        <h2
          id="end-meeting-title"
          className="pe-8 text-xl font-semibold text-gray-900 dark:text-white"
        >
          {t("endTitle")}
        </h2>
        <p className="mt-3 text-sm leading-6 text-gray-500 dark:text-gray-400">
          {t("endDescription")}
        </p>
        {actions.end.isError && (
          <p
            role="alert"
            className="mt-3 text-sm text-error-700 dark:text-error-300"
          >
            {t("endFailed")}
          </p>
        )}
        <div className="mt-7 flex flex-wrap justify-end gap-3">
          <Button
            variant="ghost"
            disabled={actions.end.isPending}
            onClick={ending.closeModal}
          >
            {t("cancel")}
          </Button>
          <Button
            variant="danger"
            isLoading={actions.end.isPending}
            onClick={() => actions.end.mutate(meeting.id)}
          >
            {t("endForEveryone")}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
