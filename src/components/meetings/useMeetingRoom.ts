"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  ConnectionState,
  DisconnectReason,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type LocalParticipant,
  type RemoteParticipant,
} from "livekit-client";
import {
  decodeMeetingMessage,
  MEETING_CHAT_TOPIC,
  type MeetingJoin,
  type ReceivedMeetingMessage,
} from "@/lib/queries/meetings/meeting-data";
import type { MeetingPreferences } from "./MeetingPrejoin";
import useMeetingReactions from "./useMeetingReactions";

export type MeetingMediaSource =
  Track.Source.Microphone | Track.Source.Camera | Track.Source.ScreenShare;

// Capture separately so a dismissed or timed-out picker cannot publish later.
async function enableMedia(
  local: LocalParticipant,
  source: MeetingMediaSource,
  signal: AbortSignal,
  deviceId?: string,
) {
  const publication = local.getTrackPublication(source);
  if (publication?.track) {
    publication.track.stop();
    await local.unpublishTrack(publication.track);
    if (signal.aborted) return;
  }
  const tracks =
    source === Track.Source.ScreenShare
      ? await local.createScreenTracks({ audio: true })
      : await local.createTracks(
          source === Track.Source.Microphone
            ? {
                audio: {
                  deviceId: deviceId || undefined,
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                  channelCount: 1,
                },
              }
            : { video: { deviceId: deviceId || undefined } },
        );
  const stop = () => tracks.forEach((track) => track.stop());
  if (signal.aborted) {
    stop();
    return;
  }
  signal.addEventListener("abort", stop, { once: true });
  try {
    const results = await Promise.allSettled(
      tracks.map((track) => local.publishTrack(track)),
    );
    if (
      signal.aborted ||
      results.some((result) => result.status === "rejected")
    ) {
      stop();
      await Promise.allSettled(
        tracks.map((track) => local.unpublishTrack(track)),
      );
      if (!signal.aborted) throw new Error("Track publication failed");
    }
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

export default function useMeetingRoom(
  credentials: MeetingJoin,
  preferences: MeetingPreferences,
  onDisconnected: (reason?: DisconnectReason) => void,
) {
  const [room, setRoom] = useState<Room | null>(null);
  const { reactions, sendReaction } = useMeetingReactions(room);
  const [, refresh] = useReducer((value: number) => value + 1, 0);
  const [connection, setConnection] = useState(ConnectionState.Connecting);
  const [messages, setMessages] = useState<ReceivedMeetingMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState(false);
  const [busyCount, setBusyCount] = useState(0);
  const [pendingActions, setPendingActions] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const nativeActions = useRef(new Map<string, symbol>());
  const cancellations = useRef(new Map<symbol, () => void>());
  const active = useRef(false);

  const perform = useCallback(
    async <T>(
      operation: (signal: AbortSignal) => Promise<T>,
      failure = "action",
      options: {
        key?: string;
        timeoutMs?: number;
        disposeLate?: (result: T) => Promise<unknown> | void;
      } = {},
    ) => {
      const key = options.key || failure;
      if (nativeActions.current.has(key)) {
        setError("pending");
        return false;
      }
      const id = Symbol(key);
      nativeActions.current.set(key, id);
      setPendingActions(new Set(nativeActions.current.keys()));
      setBusyCount((count) => count + 1);
      setError(null);
      return new Promise<boolean>((resolve) => {
        const controller = new AbortController();
        let settled = false;
        const finish = (error?: string, success = false) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          cancellations.current.delete(id);
          if (active.current) {
            setBusyCount((count) => Math.max(0, count - 1));
            if (error) setError(error);
            refresh();
          }
          resolve(success);
        };
        const release = () => {
          if (nativeActions.current.get(key) !== id) return;
          nativeActions.current.delete(key);
          if (active.current)
            setPendingActions(new Set(nativeActions.current.keys()));
        };
        const timer = setTimeout(() => {
          controller.abort();
          finish("timeout");
        }, options.timeoutMs ?? 15_000);
        cancellations.current.set(id, () => {
          controller.abort();
          finish();
        });
        Promise.resolve()
          .then(() => {
            controller.signal.throwIfAborted();
            return operation(controller.signal);
          })
          .then(
            async (value) => {
              if (settled || !active.current) {
                try {
                  await options.disposeLate?.(value);
                } catch {
                  console.warn("Meeting media cleanup failed");
                  if (active.current) setError("cleanup");
                }
              }
              finish(undefined, !controller.signal.aborted);
              release();
            },
            () => {
              finish(failure);
              release();
            },
          );
      });
    },
    [],
  );
  const cancelOperations = useCallback(() => {
    Array.from(cancellations.current.values()).forEach((cancel) => cancel());
  }, []);

  useEffect(() => {
    // Each effect owns its transport. A disposed StrictMode connection must never
    // disconnect or publish tracks into the next effect's live connection.
    const session = new Room({
      adaptiveStream: true,
      dynacast: true,
      disconnectOnPageLeave: true,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      videoCaptureDefaults: {
        resolution: { width: 1280, height: 720 },
        frameRate: { ideal: 30, max: 30 },
      },
      publishDefaults: {
        videoCodec: "vp8",
        simulcast: true,
        videoEncoding: { maxBitrate: 1_500_000, maxFramerate: 30 },
        videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
      },
    });
    active.current = true;
    const pendingCancellations = cancellations.current;
    const pendingNativeActions = nativeActions.current;
    let disposed = false;
    const updated = () => {
      if (!disposed) refresh();
    };
    const stateChanged = (state: ConnectionState) => {
      if (!disposed) setConnection(state);
    };
    const disconnected = (reason?: DisconnectReason) => {
      if (!disposed) onDisconnected(reason);
    };
    const receive = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) => {
      if (disposed || !participant || topic !== MEETING_CHAT_TOPIC) return;
      const message = decodeMeetingMessage(payload);
      if (!message) return;
      setMessages((current) =>
        current.some(
          (item) =>
            item.id === message.id &&
            item.senderIdentity === participant.identity,
        )
          ? current
          : [
              ...current,
              {
                ...message,
                senderIdentity: participant.identity,
                senderName: participant.name || participant.identity,
              },
            ].slice(-200),
      );
    };
    const deviceFailure = () => {
      if (!disposed) setDeviceError(true);
    };
    session
      .on(RoomEvent.ConnectionStateChanged, stateChanged)
      .on(RoomEvent.Disconnected, disconnected)
      .on(RoomEvent.DataReceived, receive)
      .on(RoomEvent.MediaDevicesError, deviceFailure);
    const updateEvents = [
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.ActiveSpeakersChanged,
      RoomEvent.ParticipantAttributesChanged,
      RoomEvent.ParticipantNameChanged,
      RoomEvent.ConnectionQualityChanged,
      RoomEvent.AudioPlaybackStatusChanged,
    ];
    updateEvents.forEach((event) => session.on(event, updated));
    const connect = async () => {
      try {
        await session.connect(credentials.serverUrl, credentials.token, {
          autoSubscribe: false,
        });
        if (disposed) {
          await session.disconnect();
          return;
        }
        setRoom(session);
        setPendingActions(new Set(nativeActions.current.keys()));
        setBusyCount(cancellations.current.size);
        void session.startAudio().catch(() => {
          if (!disposed) setError("playback");
        });
        await Promise.all([
          preferences.microphone &&
            perform(
              (signal) =>
                enableMedia(
                  session.localParticipant,
                  Track.Source.Microphone,
                  signal,
                  preferences.devices.microphoneId,
                ),
              "device",
              { key: Track.Source.Microphone },
            ),
          preferences.camera &&
            perform(
              (signal) =>
                enableMedia(
                  session.localParticipant,
                  Track.Source.Camera,
                  signal,
                  preferences.devices.cameraId,
                ),
              "device",
              { key: Track.Source.Camera },
            ),
        ]);
        if (disposed) return;
        if (preferences.devices.speakerId)
          await session.switchActiveDevice(
            "audiooutput",
            preferences.devices.speakerId,
          );
        refresh();
      } catch {
        if (!disposed) setError("connection");
      }
    };
    void connect();
    return () => {
      disposed = true;
      active.current = false;
      Array.from(pendingCancellations.values()).forEach((cancel) => cancel());
      pendingNativeActions.clear();
      session
        .off(RoomEvent.ConnectionStateChanged, stateChanged)
        .off(RoomEvent.Disconnected, disconnected)
        .off(RoomEvent.DataReceived, receive)
        .off(RoomEvent.MediaDevicesError, deviceFailure);
      updateEvents.forEach((event) => session.off(event, updated));
      void session.disconnect();
    };
  }, [
    credentials.serverUrl,
    credentials.token,
    onDisconnected,
    preferences,
    perform,
  ]);

  const setMediaEnabled = (
    source: MeetingMediaSource,
    enabled: boolean,
    deviceId?: string,
  ) => {
    if (!room) return;
    return perform(
      async (signal) => {
        if (enabled)
          await enableMedia(room.localParticipant, source, signal, deviceId);
        else {
          const sources =
            source === Track.Source.ScreenShare
              ? [source, Track.Source.ScreenShareAudio]
              : [source];
          await Promise.all(
            sources.map(async (trackSource) => {
              const track =
                room.localParticipant.getTrackPublication(trackSource)?.track;
              if (track) {
                track.stop();
                await room.localParticipant.unpublishTrack(track);
              }
            }),
          );
        }
      },
      source === Track.Source.ScreenShare ? "screen" : "device",
      {
        key: source,
        timeoutMs:
          source === Track.Source.ScreenShare && enabled ? 120_000 : 15_000,
      },
    );
  };

  const sendMessage = async (content: string) => {
    if (
      !content.trim() ||
      content.length > 2000 ||
      !room ||
      room.state !== ConnectionState.Connected
    )
      return false;
    const message = {
      id: crypto.randomUUID(),
      content: content.trim(),
      sentAt: Date.now(),
    };
    try {
      await room.localParticipant.publishData(
        new TextEncoder().encode(JSON.stringify(message)),
        { reliable: true, topic: MEETING_CHAT_TOPIC },
      );
      setMessages((current) =>
        [
          ...current,
          {
            ...message,
            senderIdentity: room.localParticipant.identity,
            senderName:
              room.localParticipant.name || room.localParticipant.identity,
          },
        ].slice(-200),
      );
      return true;
    } catch {
      setError("chat");
      return false;
    }
  };

  return {
    room,
    connection,
    messages,
    reactions,
    sendReaction,
    error,
    clearError: () => setError(null),
    deviceError,
    clearDeviceError: () => setDeviceError(false),
    busy: busyCount > 0,
    pendingActions,
    cancelOperations,
    perform,
    setMediaEnabled,
    sendMessage,
  };
}
