"use client";

import { useEffect, useRef } from "react";
import { Track, type Participant } from "livekit-client";
import { useTranslations } from "next-intl";
import {
  MeetingBotIcon,
  MeetingHandIcon,
  MeetingMicOffIcon,
  PinIcon,
} from "@/icons";
import {
  MEETING_HAND_ATTRIBUTE,
  meetingInitials,
} from "@/lib/queries/meetings/meeting-data";
import type { JavisVoiceDetail, JavisVoiceState } from "./useJavisVoice";

export default function MeetingVideoTile({
  participant,
  source = Track.Source.Camera,
  pinned = false,
  onPin,
  fill = false,
  compact = false,
  javisBrainConnected = false,
  javisVoiceState = "IDLE",
  javisVoiceDetail = null,
}: {
  participant: Participant;
  source?: Track.Source;
  pinned?: boolean;
  onPin?: () => void;
  fill?: boolean;
  compact?: boolean;
  javisBrainConnected?: boolean;
  javisVoiceState?: JavisVoiceState;
  javisVoiceDetail?: JavisVoiceDetail;
}) {
  const t = useTranslations("meetings");
  const video = useRef<HTMLVideoElement>(null);
  const publication = participant.getTrackPublication(source);
  const track = publication?.track;
  const hasVideo = Boolean(track && !publication?.isMuted);
  const isJavis = participant.identity === "javis";
  const name = isJavis ? "Javis" : participant.name || participant.identity;
  const javisActiveAudio =
    isJavis &&
    javisBrainConnected &&
    (javisVoiceState === "SPEAKING" || javisVoiceState === "LISTENING");
  const javisThinking =
    isJavis && javisBrainConnected && javisVoiceState === "THINKING";
  const javisThinkingLabel =
    javisVoiceDetail === "transcribing"
      ? t("javisStatusTranscribing")
      : javisVoiceDetail === "querying_project"
        ? t("javisToolExecuteCode")
        : javisVoiceDetail === "searching_docs"
          ? t("javisToolSearchDocs")
          : javisVoiceDetail === "synthesizing"
            ? t("javisStatusSynthesizing")
            : t("javisStatusThinking");
  const javisTileStatus = !javisBrainConnected
    ? t("brainDisconnectedShort")
    : javisVoiceState === "LISTENING"
      ? t("javisStatusListening")
      : javisVoiceState === "THINKING"
        ? javisThinkingLabel
        : javisVoiceState === "SPEAKING"
          ? t("javisStatusSpeaking")
          : t("brainConnectedShort");
  useEffect(() => {
    const element = video.current;
    if (!element || !track || track.kind !== Track.Kind.Video) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);

  return (
    <article
      aria-label={
        source === Track.Source.ScreenShare ? t("screenBy", { name }) : name
      }
      className={`group relative flex w-full min-w-0 items-center justify-center overflow-hidden ${source === Track.Source.ScreenShare ? "" : "rounded-xl"} ${compact ? "bg-gray-900/80" : "bg-gray-900"} text-white ${fill ? "h-full min-h-0" : "aspect-video min-h-28"} ${participant.isSpeaking || javisActiveAudio ? "ring-2 ring-success-400 ring-offset-2 ring-offset-gray-50 dark:ring-offset-gray-950" : javisThinking ? "ring-2 ring-brand-400 ring-offset-2 ring-offset-gray-50 dark:ring-offset-gray-950" : ""}`}
    >
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        style={
          compact
            ? {
                display:
                  "var(--meeting-presentation-member-media-display, block)",
              }
            : undefined
        }
        className={`absolute inset-0 size-full ${source === Track.Source.ScreenShare ? "object-contain" : "object-cover"} ${participant.isLocal && source === Track.Source.Camera ? "-scale-x-100" : ""} ${hasVideo ? "" : "invisible"}`}
      />
      {!hasVideo && (
        <div
          style={
            compact
              ? {
                  display:
                    "var(--meeting-presentation-member-media-display, flex)",
                }
              : undefined
          }
          className={`flex flex-col items-center gap-3 ${compact ? "py-2" : "py-5"}`}
        >
          <div className="relative flex items-center justify-center">
            {isJavis && !compact && javisVoiceState === "LISTENING" && (
              <span
                aria-hidden="true"
                className="absolute -inset-2 rounded-full border-2 border-success-400/50 animate-ping"
              />
            )}
            {isJavis && !compact && javisVoiceState === "THINKING" && (
              <span
                aria-hidden="true"
                className="absolute -inset-2 rounded-full border-2 border-brand-400/25 border-t-brand-400 animate-spin"
              />
            )}
            {isJavis && !compact && javisVoiceState === "SPEAKING" && (
              <span
                aria-hidden="true"
                className="absolute -inset-2 rounded-full bg-success-400/20 animate-pulse"
              />
            )}
            <span
              className={`relative flex items-center justify-center rounded-full font-medium transition-colors ${compact ? "size-8 text-sm" : "size-16 text-xl"} ${
                !isJavis
                  ? "bg-gray-800 text-gray-100"
                  : javisVoiceState === "LISTENING" ||
                      javisVoiceState === "SPEAKING"
                    ? "bg-success-500/25 text-success-200 ring-2 ring-success-400/60"
                    : javisVoiceState === "THINKING"
                      ? "bg-brand-500/25 text-brand-100 ring-1 ring-brand-400/50"
                      : "bg-brand-500/20 text-brand-200"
              }`}
            >
              {isJavis ? (
                <MeetingBotIcon
                  className={compact ? "size-5" : "size-9"}
                  strokeWidth={1.5}
                />
              ) : (
                meetingInitials(name)
              )}
            </span>
          </div>
          {isJavis && !compact && (
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex max-w-64 items-center gap-2 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                !javisBrainConnected
                  ? "bg-gray-800/90 text-gray-400 ring-1 ring-gray-700"
                  : javisVoiceState === "LISTENING" ||
                      javisVoiceState === "SPEAKING"
                    ? "bg-success-500/20 text-success-200 ring-1 ring-success-400/40"
                    : javisVoiceState === "THINKING"
                      ? "bg-brand-500/20 text-brand-100 ring-1 ring-brand-400/40"
                      : "bg-gray-800/90 text-gray-200 ring-1 ring-gray-700"
              }`}
            >
              {javisBrainConnected && javisVoiceState === "THINKING" ? (
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full border-2 border-brand-300/30 border-t-brand-300 animate-spin"
                />
              ) : javisBrainConnected &&
                (javisVoiceState === "LISTENING" ||
                  javisVoiceState === "SPEAKING") ? (
                <span
                  aria-hidden="true"
                  className="inline-flex items-end gap-0.5 h-3 shrink-0"
                >
                  <span className="w-0.5 h-2 rounded-full bg-success-300 animate-pulse" />
                  <span className="w-0.5 h-3 rounded-full bg-success-300 animate-bounce" />
                  <span className="w-0.5 h-1.5 rounded-full bg-success-300 animate-pulse" />
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className={`size-2 shrink-0 rounded-full ${javisBrainConnected ? "bg-success-400" : "bg-gray-500"}`}
                />
              )}
              <span className="truncate">{javisTileStatus}</span>
            </span>
          )}
        </div>
      )}
      <div
        className={`absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-linear-to-t from-gray-950/90 to-transparent ${compact ? "px-2 pt-4 pb-2" : "px-3 pt-7 pb-3"}`}
        style={
          source === Track.Source.ScreenShare
            ? {
                paddingInlineEnd:
                  "var(--meeting-presentation-caption-padding, 8rem)",
                bottom: "var(--meeting-presentation-caption-bottom, 0px)",
                top: "var(--meeting-presentation-caption-top, auto)",
                paddingTop:
                  "var(--meeting-presentation-caption-padding-top, 28px)",
                paddingBottom:
                  "var(--meeting-presentation-caption-padding-bottom, 12px)",
              }
            : compact
              ? {
                  paddingTop:
                    "var(--meeting-presentation-member-caption-padding-top, 16px)",
                  paddingBottom:
                    "var(--meeting-presentation-member-caption-padding-bottom, 8px)",
                }
              : undefined
        }
      >
        <span
          className={`flex min-w-0 items-center gap-1 font-medium ${compact ? "text-xs" : "text-sm"}`}
        >
          <span className="truncate" title={name}>
            {source === Track.Source.ScreenShare
              ? t("screenBy", { name })
              : name}
          </span>
          {participant.isLocal && (
            <span className="shrink-0">· {t("you")}</span>
          )}
          {isJavis && <span className="shrink-0">· AI</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {source !== Track.Source.ScreenShare &&
            participant.attributes[MEETING_HAND_ATTRIBUTE] === "raised" && (
              <MeetingHandIcon
                className="size-4 text-warning-300"
                aria-label={t("handRaised")}
              />
            )}
          {source !== Track.Source.ScreenShare &&
            !participant.isMicrophoneEnabled && (
              <MeetingMicOffIcon
                className="size-4 text-gray-300"
                aria-label={t("microphoneOff")}
              />
            )}
        </span>
      </div>
      {onPin && (
        <button
          type="button"
          aria-label={t(pinned ? "unpin" : "pin", { name })}
          aria-pressed={pinned}
          onClick={onPin}
          className={`absolute end-2 top-2 flex size-11 items-center justify-center rounded-lg bg-gray-950/70 text-white transition-opacity hover:bg-gray-800 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white ${pinned ? "opacity-100" : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"}`}
        >
          <PinIcon className="size-4" />
        </button>
      )}
    </article>
  );
}

export function MeetingParticipantAudio({
  participant,
}: {
  participant: Participant;
}) {
  const microphone = participant.getTrackPublication(
    Track.Source.Microphone,
  )?.track;
  const screenAudio = participant.getTrackPublication(
    Track.Source.ScreenShareAudio,
  )?.track;
  const microphoneElement = useRef<HTMLAudioElement>(null);
  const screenElement = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = microphoneElement.current;
    if (!element || !microphone || participant.isLocal) return;
    microphone.attach(element);
    return () => {
      microphone.detach(element);
    };
  }, [microphone, participant.isLocal]);
  useEffect(() => {
    const element = screenElement.current;
    if (!element || !screenAudio || participant.isLocal) return;
    screenAudio.attach(element);
    return () => {
      screenAudio.detach(element);
    };
  }, [screenAudio, participant.isLocal]);
  return (
    <>
      <audio ref={microphoneElement} autoPlay />
      <audio ref={screenElement} autoPlay />
    </>
  );
}
