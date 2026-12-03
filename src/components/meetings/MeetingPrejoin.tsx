"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import {
  MeetingCameraIcon,
  MeetingCameraOffIcon,
  MeetingMicIcon,
  MeetingMicOffIcon,
  LockIcon,
} from "@/icons";
import {
  meetingInitials,
  type Meeting,
} from "@/lib/queries/meetings/meeting-data";
import MeetingControl from "./MeetingControl";
import MeetingMicrophoneMeter from "./MeetingMicrophoneMeter";
import MeetingSpeakerTest from "./MeetingSpeakerTest";
import MeetingPresence from "./MeetingPresence";
import MeetingDeviceFields, {
  DEFAULT_MEETING_DEVICES,
  type MeetingDevices,
} from "./MeetingDeviceFields";

export type MeetingPreferences = {
  microphone: boolean;
  camera: boolean;
  devices: MeetingDevices;
};

export default function MeetingPrejoin({
  meeting,
  userName,
  busy,
  error,
  onJoin,
}: {
  meeting: Meeting;
  userName: string;
  busy: boolean;
  error: string | null;
  onJoin: (preferences: MeetingPreferences) => void;
}) {
  const t = useTranslations("meetings");
  const [microphone, setMicrophone] = useState(false);
  const [camera, setCamera] = useState(false);
  const [devices, setDevices] = useState<MeetingDevices>(
    DEFAULT_MEETING_DEVICES,
  );
  const [availableDevices, setAvailableDevices] = useState<MediaDeviceInfo[]>(
    [],
  );
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [audioTrack, setAudioTrack] = useState<MediaStreamTrack | null>(null);
  const tracks = useRef<MediaStreamTrack[]>([]);
  const preview = useRef<HTMLVideoElement>(null);
  const operation = useRef(0);
  const pendingCancel = useRef<(() => void) | null>(null);
  const stopPreview = useCallback(() => {
    operation.current += 1;
    pendingCancel.current?.();
    pendingCancel.current = null;
    tracks.current.forEach((track) => track.stop());
    tracks.current = [];
    if (preview.current) preview.current.srcObject = null;
  }, []);

  const loadDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      setAvailableDevices(await navigator.mediaDevices.enumerateDevices());
    } catch {
      setDeviceError(t("deviceReadError"));
    }
  }, [t]);

  useEffect(() => {
    const readDevices = () => {
      void navigator.mediaDevices
        ?.enumerateDevices()
        .then(setAvailableDevices)
        .catch(() => setDeviceError(t("deviceReadError")));
    };
    readDevices();
    navigator.mediaDevices?.addEventListener("devicechange", readDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener("devicechange", readDevices);
      stopPreview();
    };
  }, [t, stopPreview]);

  const capture = async (
    nextMic: boolean,
    nextCamera: boolean,
    nextDevices = devices,
  ) => {
    if (requesting || busy) return;
    stopPreview();
    const current = operation.current;
    setDeviceError(null);
    setRequesting(true);
    let micReady = false;
    let cameraReady = false;
    const acquired: MediaStreamTrack[] = [];
    tracks.current = acquired;
    if (!navigator.mediaDevices?.getUserMedia) {
      setDeviceError(t("deviceUnsupported"));
    } else {
      for (const kind of ["audio", "video"] as const) {
        if (!(kind === "audio" ? nextMic : nextCamera)) continue;
        try {
          const deviceId =
            kind === "audio" ? nextDevices.microphoneId : nextDevices.cameraId;
          await new Promise<MediaStream>((resolve, reject) => {
            let settled = false;
            const cancel = () =>
              fail(new DOMException("Device check cancelled", "AbortError"));
            const fail = (error: unknown) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (pendingCancel.current === cancel)
                pendingCancel.current = null;
              reject(error);
            };
            const timer = setTimeout(
              () =>
                fail(
                  new DOMException("Device check timed out", "TimeoutError"),
                ),
              15_000,
            );
            pendingCancel.current = cancel;
            navigator.mediaDevices
              .getUserMedia({
                [kind]: deviceId ? { deviceId: { exact: deviceId } } : true,
              })
              .then((stream) => {
                if (settled || operation.current !== current) {
                  stream.getTracks().forEach((track) => track.stop());
                  if (!settled)
                    fail(
                      new DOMException("Device check cancelled", "AbortError"),
                    );
                  return;
                }
                settled = true;
                clearTimeout(timer);
                if (pendingCancel.current === cancel)
                  pendingCancel.current = null;
                acquired.push(...stream.getTracks());
                resolve(stream);
              }, fail);
          });
          if (operation.current !== current) return;
          if (kind === "audio") micReady = true;
          else cameraReady = true;
        } catch (error) {
          if (operation.current !== current) return;
          if (error instanceof DOMException && error.name === "TimeoutError") {
            stopPreview();
            setRequesting(false);
            setMicrophone(false);
            setCamera(false);
            setAudioTrack(null);
            setDeviceError(t("deviceTimeout"));
            return;
          }
          setDeviceError(t("devicePermissionError"));
        }
      }
    }
    if (operation.current !== current) {
      acquired.forEach((track) => track.stop());
      return;
    }
    tracks.current = acquired;
    setAudioTrack(acquired.find((track) => track.kind === "audio") || null);
    if (preview.current)
      preview.current.srcObject = new MediaStream(
        acquired.filter((track) => track.kind === "video"),
      );
    setMicrophone(micReady);
    setCamera(cameraReady);
    setRequesting(false);
    void loadDevices();
  };

  return (
    <section className="mx-auto grid w-full max-w-4xl items-start gap-5 py-3 sm:grid-cols-[minmax(0,1fr)_18rem] sm:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-8">
      <div>
        <div className="relative mx-auto flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-gray-900 dark:bg-gray-950">
          <video
            ref={preview}
            muted
            autoPlay
            playsInline
            aria-label={t("preview")}
            className={`absolute inset-0 size-full -scale-x-100 object-cover ${camera ? "" : "invisible"}`}
          />
          {!camera && (
            <div className="flex flex-col items-center gap-2 text-gray-300">
              <span className="flex size-16 items-center justify-center rounded-full bg-gray-800 text-xl font-medium text-white">
                {meetingInitials(userName)}
              </span>
              <span className="text-sm">{t("cameraOff")}</span>
            </div>
          )}
          <span
            title={`${userName} · ${t("you")}`}
            className="absolute start-4 end-28 bottom-4 flex min-w-0 items-center gap-1 text-sm font-medium text-white"
          >
            <span className="truncate">{userName}</span>
            <span className="shrink-0">· {t("you")}</span>
          </span>
          <div className="absolute end-3 bottom-3 flex gap-2">
            <MeetingControl
              disabled={requesting || busy}
              active={!microphone}
              pressed={microphone}
              label={t(microphone ? "muteMicrophone" : "enableMicrophone")}
              onClick={() => void capture(!microphone, camera)}
            >
              {microphone ? (
                <MeetingMicIcon className="size-5" />
              ) : (
                <MeetingMicOffIcon className="size-5" />
              )}
            </MeetingControl>
            <MeetingControl
              disabled={requesting || busy}
              active={!camera}
              pressed={camera}
              label={t(camera ? "disableCamera" : "enableCamera")}
              onClick={() => void capture(microphone, !camera)}
            >
              {camera ? (
                <MeetingCameraIcon className="size-5" />
              ) : (
                <MeetingCameraOffIcon className="size-5" />
              )}
            </MeetingControl>
          </div>
        </div>
        <p className="mt-2 text-xs leading-5 text-gray-500 dark:text-gray-400">
          {t("previewHint")}
        </p>
        <MeetingMicrophoneMeter track={audioTrack} enabled={microphone} />
        {requesting && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span
              role="status"
              className="text-sm text-gray-500 dark:text-gray-400"
            >
              {t("checkingDevices")}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                stopPreview();
                setRequesting(false);
                setMicrophone(false);
                setCamera(false);
                setAudioTrack(null);
                setDeviceError(null);
              }}
            >
              {t("cancelDeviceCheck")}
            </Button>
          </div>
        )}
        {deviceError && (
          <p
            role="alert"
            className="mt-3 text-sm leading-6 text-error-700 dark:text-error-300"
          >
            {deviceError}
          </p>
        )}
      </div>
      <div className="min-w-0">
        <h1 className="text-xl leading-7 font-semibold tracking-tight break-words text-gray-900 dark:text-white">
          {meeting.title}
        </h1>
        <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-gray-500 dark:text-gray-400">
          <LockIcon className="mt-0.5 size-3.5 shrink-0" />
          {t("projectOnly")}
        </p>
        <div className="mt-4">
          <MeetingDeviceFields
            devices={devices}
            availableDevices={availableDevices}
            disabled={busy || requesting}
            supportsOutput={
              typeof HTMLMediaElement !== "undefined" &&
              "setSinkId" in HTMLMediaElement.prototype
            }
            onChange={(kind, value) => {
              const next = { ...devices, [kind]: value };
              setDevices(next);
              if ((microphone || camera) && kind !== "speakerId")
                void capture(microphone, camera, next);
            }}
          />
          <MeetingSpeakerTest
            deviceId={devices.speakerId}
            disabled={busy || requesting}
          />
        </div>
        <MeetingPresence presence={meeting.presence} />
        {error && (
          <p
            role="alert"
            className="mb-4 text-sm leading-6 text-error-700 dark:text-error-300"
          >
            {error}
          </p>
        )}
        <Button
          className="w-full"
          disabled={busy || requesting}
          isLoading={busy}
          onClick={() => {
            const preferences = { microphone, camera, devices };
            stopPreview();
            setMicrophone(false);
            setCamera(false);
            onJoin(preferences);
          }}
        >
          {t(busy ? "joining" : "join")}
        </Button>
        <p className="mt-2 text-center text-xs leading-5 text-gray-500 dark:text-gray-400">
          {t("joinHint", { count: meeting.maxParticipants })}
        </p>
      </div>
    </section>
  );
}
