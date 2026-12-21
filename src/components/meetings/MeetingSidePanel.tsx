"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { Participant } from "livekit-client";
import {
  CloseIcon,
  MeetingBotIcon,
  MeetingHandIcon,
  MeetingMicOffIcon,
  PaperPlaneIcon,
} from "@/icons";
import {
  MEETING_HAND_ATTRIBUTE,
  meetingInitials,
  type ReceivedMeetingMessage,
} from "@/lib/queries/meetings/meeting-data";
import Button from "@/components/ui/button/Button";
import JavisCitationPeek from "./javis-ui/JavisCitationPeek";
import JavisDraftCard from "./javis-ui/JavisDraftCard";
import JavisRichTurnCard from "./javis-ui/JavisRichTurnCard";
import {
  JAVIS_VOICE_PRESETS,
  type JavisCompactCitation,
  type JavisPresenceMode,
  type JavisVoiceController,
} from "./useJavisVoice";

export type MeetingPanel = "participants" | "chat" | "javis";

export default function MeetingSidePanel({
  panel,
  projectId,
  participants,
  messages,
  localIdentity,
  hostIdentity,
  connected,
  onClose,
  onSend,
  canManage,
  javisPresent,
  javisBrainConnected = false,
  javisPending,
  javisError,
  onJavis,
  javisVoice,
}: {
  panel: MeetingPanel;
  projectId?: string;
  participants: Participant[];
  messages: ReceivedMeetingMessage[];
  localIdentity: string;
  hostIdentity: string;
  connected: boolean;
  onClose: () => void;
  onSend: (content: string) => Promise<boolean>;
  canManage: boolean;
  javisPresent: boolean;
  javisBrainConnected?: boolean;
  javisPending: boolean;
  javisError: boolean;
  onJavis: () => void;
  javisVoice?: JavisVoiceController;
}) {
  const t = useTranslations("meetings");
  const format = useFormatter();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const ownedPendingProposal =
    javisVoice?.pendingProposal?.status === "pending" &&
    localIdentity === `user:${javisVoice.pendingProposal.actorId}`
      ? javisVoice.pendingProposal
      : null;
  const targetProposalKey =
    panel === "javis" && ownedPendingProposal
      ? ownedPendingProposal.proposalId
      : null;
  const [privateMode, setPrivateMode] = useState(
    () => ownedPendingProposal?.scope === "PRIVATE",
  );
  const [syncedProposalId, setSyncedProposalId] = useState<string | null>(
    targetProposalKey,
  );
  if (targetProposalKey && targetProposalKey !== syncedProposalId) {
    setSyncedProposalId(targetProposalKey);
    setPrivateMode(ownedPendingProposal?.scope === "PRIVATE");
  }
  const [javisDraft, setJavisDraft] = useState("");
  const [javisSending, setJavisSending] = useState(false);
  const [javisSendFailed, setJavisSendFailed] = useState(false);
  const [inspectedCitation, setInspectedCitation] =
    useState<JavisCompactCitation | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const javisLog = useRef<HTMLDivElement>(null);
  const javisComposerRef = useRef<HTMLTextAreaElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  const activeScope = privateMode ? "PRIVATE" : "ROOM";
  const javisLiveReady = Boolean(
    javisBrainConnected && javisPresent && javisVoice,
  );
  const visibleTurns = javisVoice
    ? privateMode
      ? javisVoice.privateTurns
      : javisVoice.roomTurns
    : [];
  const activeProposal =
    javisVoice?.pendingProposal &&
    javisVoice.pendingProposal.scope === activeScope
      ? javisVoice.pendingProposal
      : null;

  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, [panel]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, panel]);

  useEffect(() => {
    if (javisLog.current)
      javisLog.current.scrollTop = javisLog.current.scrollHeight;
  }, [visibleTurns.length, activeProposal?.proposalId, panel, privateMode]);

  const voiceStateLabel = () => {
    switch (javisVoice?.voiceState) {
      case "LISTENING":
        if (javisVoice.voiceDetail === "waiting_incomplete") {
          return t("javisStatusWaitingIncomplete");
        }
        return t("javisStatusListening");
      case "THINKING":
        if (javisVoice.voiceDetail === "transcribing") {
          return t("javisStatusTranscribing");
        }
        if (javisVoice.voiceDetail === "querying_project") {
          return t("javisToolExecuteCode");
        }
        if (javisVoice.voiceDetail === "searching_docs") {
          return t("javisToolSearchDocs");
        }
        if (javisVoice.voiceDetail === "synthesizing") {
          return t("javisStatusSynthesizing");
        }
        return t("javisStatusThinking");
      case "SPEAKING":
        return t("javisStatusSpeaking");
      default:
        return t("javisStatusIdle");
    }
  };

  return (
    <aside
      aria-label={t(panel)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (inspectedCitation) {
            setInspectedCitation(null);
            return;
          }
          onClose();
        }
      }}
      className="absolute inset-y-0 end-0 z-20 flex min-h-0 w-full flex-col overflow-hidden border-s border-gray-200 bg-white sm:w-80 xl:relative xl:z-auto xl:w-80 xl:max-w-80 xl:shrink-0 [contain:inline-size] dark:border-gray-800 dark:bg-gray-900"
    >
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-gray-100 px-5 dark:border-gray-800">
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
          {t(panel)}
          {panel === "participants" ? ` (${participants.length})` : ""}
        </h2>
        <button
          ref={close}
          type="button"
          aria-label={t("closePanel")}
          title={t("closePanel")}
          onClick={onClose}
          className="flex size-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <CloseIcon className="size-5" />
        </button>
      </header>
      {panel === "participants" && (
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {participants.map((participant) => {
            const isJavis = participant.identity === "javis";
            const name = isJavis
              ? "Javis"
              : participant.name || participant.identity;
            return (
              <div
                key={participant.identity}
                className="flex items-center gap-3 py-3"
              >
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-medium ${isJavis ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"}`}
                >
                  {isJavis ? (
                    <MeetingBotIcon className="size-5" />
                  ) : (
                    meetingInitials(name)
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                    {name}
                    {isJavis ? " · AI" : ""}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500 dark:text-gray-400">
                    {participant.identity === localIdentity && (
                      <span>{t("you")}</span>
                    )}
                    {participant.identity === hostIdentity && (
                      <span className="font-medium text-gray-700 dark:text-gray-200">
                        {t("host")}
                      </span>
                    )}
                    <span>
                      {isJavis
                        ? t(
                            javisBrainConnected
                              ? "brainConnectedShort"
                              : "brainDisconnectedShort",
                          )
                        : t(
                            participant.isMicrophoneEnabled
                              ? "microphoneOn"
                              : "microphoneOff",
                          )}
                    </span>
                  </p>
                </div>
                {participant.attributes[MEETING_HAND_ATTRIBUTE] ===
                  "raised" && (
                  <MeetingHandIcon
                    aria-label={t("handRaised")}
                    className="size-4 text-warning-600 dark:text-warning-300"
                  />
                )}
                {!participant.isMicrophoneEnabled && (
                  <MeetingMicOffIcon
                    aria-label={t("microphoneOff")}
                    className="size-4 text-gray-400 dark:text-gray-500"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      {panel === "chat" && (
        <>
          <p className="shrink-0 border-b border-gray-100 px-5 py-3 text-xs leading-5 text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {t("chatPrivacy")}
          </p>
          <div
            ref={log}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            className="min-h-20 flex-1 space-y-5 overflow-y-auto px-5 py-5"
          >
            {!messages.length && (
              <p className="py-8 text-center text-sm leading-6 text-gray-500 dark:text-gray-400">
                {t("chatEmpty")}
              </p>
            )}
            {messages.map((message) => (
              <div key={`${message.senderIdentity}:${message.id}`}>
                <div className="mb-1 flex items-baseline gap-2">
                  <span className="truncate text-xs font-semibold text-gray-700 dark:text-gray-200">
                    {message.senderName}
                    {message.senderIdentity === localIdentity
                      ? ` · ${t("you")}`
                      : ""}
                  </span>
                  <time
                    className="shrink-0 text-xs text-gray-400 dark:text-gray-500"
                    dateTime={new Date(message.sentAt).toISOString()}
                  >
                    {format.dateTime(new Date(message.sentAt), {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
                <p className="text-sm leading-6 break-words whitespace-pre-wrap text-gray-700 dark:text-gray-300">
                  {message.content}
                </p>
              </div>
            ))}
          </div>
          <form
            className="shrink-0 border-t border-gray-100 p-4 dark:border-gray-800"
            onSubmit={(event) => {
              event.preventDefault();
              if (!draft.trim() || sending) return;
              setSending(true);
              setSendFailed(false);
              void onSend(draft)
                .then((sent) => {
                  if (sent) setDraft("");
                  else setSendFailed(true);
                })
                .finally(() => setSending(false));
            }}
          >
            <label className="sr-only" htmlFor="meeting-chat-message">
              {t("messageLabel")}
            </label>
            <div className="flex items-end gap-2">
              <textarea
                id="meeting-chat-message"
                rows={2}
                maxLength={2000}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                disabled={!connected || sending}
                placeholder={t("messagePlaceholder")}
                className="min-h-16 min-w-0 flex-1 resize-none rounded-lg border border-gray-200 bg-transparent px-3 py-2 text-sm leading-6 text-gray-800 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:opacity-50 dark:border-gray-700 dark:text-gray-100 dark:focus:ring-brand-500/20"
              />
              <button
                type="submit"
                aria-label={t("send")}
                title={t("send")}
                disabled={!connected || !draft.trim() || sending}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand-500 text-white hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-brand-500 dark:hover:bg-brand-600"
              >
                <PaperPlaneIcon className="size-5" />
              </button>
            </div>
            <div className="mt-2 flex justify-between text-xs text-gray-500 dark:text-gray-400">
              <span role="status">
                {sendFailed
                  ? t("chatFailed")
                  : !connected
                    ? t("reconnecting")
                    : ""}
              </span>
              <span>{draft.length}/2000</span>
            </div>
          </form>
        </>
      )}
      {panel === "javis" && (
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 px-5 pt-4">
            <div
              role="group"
              aria-label={t("javisScope")}
              className="flex gap-5 border-b border-gray-200 dark:border-gray-700"
            >
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  onClick={() => {
                    setPrivateMode(value);
                    setInspectedCitation(null);
                  }}
                  aria-pressed={privateMode === value}
                  className={`min-h-11 border-b-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-brand-500 ${privateMode === value ? "border-brand-500 text-brand-600 dark:text-brand-300" : "border-transparent text-gray-500 dark:text-gray-400"}`}
                >
                  {t(value ? "privateAi" : "sharedAi")}
                </button>
              ))}
            </div>
          </div>

          {!javisLiveReady ? (
            <div className="flex min-h-0 flex-1 flex-col px-5 py-5">
              <MeetingBotIcon
                className="mb-4 size-8 text-gray-400 dark:text-gray-500"
                strokeWidth={1.5}
              />
              <h3 className="text-base font-medium text-gray-900 dark:text-gray-100">
                {t("brainDisconnectedTitle")}
              </h3>
              <p className="mt-3 text-sm leading-6 text-gray-500 dark:text-gray-400">
                {t(privateMode ? "privateAiUnavailable" : "sharedAiUnavailable")}
              </p>
              {!privateMode && canManage && (
                <div className="mt-6">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={javisPending || !connected}
                    isLoading={javisPending}
                    onClick={onJavis}
                  >
                    {t(javisPresent ? "removeJavis" : "inviteJavis")}
                  </Button>
                </div>
              )}
              {javisError && (
                <p
                  role="alert"
                  className="mt-3 text-sm text-error-700 dark:text-error-300"
                >
                  {t("javisFailed")}
                </p>
              )}
              <div className="mt-auto pt-8">
                <label
                  htmlFor="javis-draft"
                  className="mb-2 block text-xs text-gray-500 dark:text-gray-400"
                >
                  {t(privateMode ? "privateAiHint" : "sharedAiHint")}
                </label>
                <textarea
                  id="javis-draft"
                  rows={2}
                  disabled
                  placeholder={t("aiNotAvailable")}
                  className="w-full resize-none rounded-lg border border-gray-200 bg-gray-50 px-3 py-3 text-sm text-gray-500 disabled:cursor-not-allowed dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2.5 dark:border-gray-800">
                <span
                  role="status"
                  className="inline-flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-200"
                >
                  {javisVoice?.voiceState === "THINKING" ? (
                    <span
                      aria-hidden="true"
                      className="size-3 shrink-0 rounded-full border-2 border-brand-500/30 border-t-brand-500 animate-spin dark:border-brand-400/30 dark:border-t-brand-400"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={`size-2 shrink-0 rounded-full ${
                        javisVoice?.voiceState === "SPEAKING" ||
                        javisVoice?.voiceState === "LISTENING"
                          ? "bg-success-500 animate-pulse dark:bg-success-400"
                          : "bg-success-500/80 dark:bg-success-400/80"
                      }`}
                    />
                  )}
                  <span className="truncate">{voiceStateLabel()}</span>
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {javisVoice?.voiceState === "SPEAKING" && !privateMode && (
                    <button
                      type="button"
                      onClick={() => void javisVoice.stopJavis()}
                      className="shrink-0 rounded-md border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                    >
                      {t("javisStopSpeaking")}
                    </button>
                  )}
                  {!privateMode && canManage && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={javisPending || !connected}
                      isLoading={javisPending}
                      onClick={onJavis}
                      className="shrink-0 whitespace-nowrap"
                    >
                      {t("removeJavis")}
                    </Button>
                  )}
                </div>
              </div>

              <div className="shrink-0 space-y-2 border-b border-gray-100 bg-gray-50/70 px-4 py-2.5 text-xs dark:border-gray-800 dark:bg-gray-900/60">
                <p className="text-[11px] leading-4 text-gray-500 dark:text-gray-400">
                  {t("javisConsentNotice")}
                </p>
                {!privateMode && javisVoice && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className="truncate text-[10px] font-medium text-gray-500 dark:text-gray-400">
                          {t("javisPresenceMode")}
                        </span>
                        <select
                          aria-label={t("javisPresenceMode")}
                          disabled={!canManage}
                          value={javisVoice.presenceMode}
                          onChange={(e) =>
                            void javisVoice.setJavisConfig({
                              presenceMode: e.target.value as JavisPresenceMode,
                            })
                          }
                          className="w-full min-w-0 truncate rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-gray-700 disabled:opacity-70 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                        >
                          <option value="ACTIVE_COHOST">
                            {t("javisModeActiveCohost")}
                          </option>
                          <option value="ON_DEMAND_MENTION">
                            {t("javisModeOnDemand")}
                          </option>
                          <option value="SILENT_SCRIBE">
                            {t("javisModeSilentScribe")}
                          </option>
                          <option value="PUSH_TO_TALK">
                            {t("javisModePushToTalk")}
                          </option>
                        </select>
                      </label>
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className="truncate text-[10px] font-medium text-gray-500 dark:text-gray-400">
                          {t("javisVoicePreset")}
                        </span>
                        <select
                          aria-label={t("javisVoicePreset")}
                          value={javisVoice.ttsVoice}
                          onChange={(e) =>
                            void javisVoice.setJavisConfig({
                              voice: e.target.value,
                            })
                          }
                          className="w-full min-w-0 truncate rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                        >
                          {JAVIS_VOICE_PRESETS.map((preset) => (
                            <option key={preset.id} value={preset.id}>
                              {preset.label} ({preset.accent})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={javisVoice.localMuted}
                        onClick={() => javisVoice.toggleLocalMute()}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          javisVoice.localMuted
                            ? "border-warning-300 bg-warning-50 text-warning-700 dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-300"
                            : "border-gray-200 bg-white text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                        }`}
                      >
                        {t(
                          javisVoice.localMuted
                            ? "javisUnmuteLocal"
                            : "javisMuteLocal",
                        )}
                      </button>
                      {javisVoice.presenceMode === "PUSH_TO_TALK" && (
                        <button
                          type="button"
                          aria-pressed={javisVoice.pttActive}
                          onClick={() =>
                            void javisVoice.setPushToTalk(!javisVoice.pttActive)
                          }
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            javisVoice.pttActive
                              ? "bg-brand-600 text-white"
                              : "border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-200"
                          }`}
                        >
                          {javisVoice.pttActive
                            ? t("javisPttActive")
                            : t("javisPttHold")}
                        </button>
                      )}
                    </div>
                    {javisVoice.liveCaption && (
                      <div
                        role="region"
                        aria-label={t("javisLiveCaptionLabel")}
                        className="rounded-lg border border-brand-200/80 bg-brand-50/70 px-2.5 py-1.5 text-[11px] leading-4 text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100"
                      >
                        {javisVoice.liveCaption}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div
                ref={javisLog}
                role="log"
                aria-live="polite"
                className="min-h-20 flex-1 space-y-3.5 overflow-y-auto px-4 py-4"
              >
                {!visibleTurns.length && !activeProposal && (
                  <div className="space-y-4 py-6">
                    <p className="text-center text-sm leading-6 text-gray-500 dark:text-gray-400">
                      {t(privateMode ? "javisEmptyPrivate" : "javisEmptyRoom")}
                    </p>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {(privateMode
                        ? [
                            t("javisQuickPromptMyWork"),
                            t("javisQuickPromptUnread"),
                          ]
                        : [
                            t("javisQuickPromptSprint"),
                            t("javisQuickPromptBlocked"),
                            t("javisQuickPromptCreateTask"),
                          ]
                      ).map((promptLabel) => (
                        <button
                          key={promptLabel}
                          type="button"
                          onClick={() => {
                            setJavisDraft(promptLabel);
                            javisComposerRef.current?.focus();
                          }}
                          className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                        >
                          {promptLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {visibleTurns.map((turn) => (
                  <JavisRichTurnCard
                    key={turn.turnId}
                    turn={turn}
                    projectId={projectId}
                    onInspectCitation={setInspectedCitation}
                    onPrefillDraft={(text) => {
                      setJavisDraft(text);
                      javisComposerRef.current?.focus();
                    }}
                  />
                ))}

                {javisVoice?.voiceState === "THINKING" &&
                  (!visibleTurns.length ||
                    Boolean(visibleTurns[visibleTurns.length - 1]?.output)) && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center gap-2.5 rounded-xl border border-brand-200/80 bg-brand-50/60 px-3.5 py-2.5 text-xs font-medium text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200"
                    >
                      <span
                        aria-hidden="true"
                        className="size-3.5 shrink-0 rounded-full border-2 border-brand-500/30 border-t-brand-500 animate-spin dark:border-brand-300/30 dark:border-t-brand-300"
                      />
                      <span className="truncate">{voiceStateLabel()}</span>
                    </div>
                  )}

                {activeProposal && javisVoice && (
                  <JavisDraftCard
                    key={activeProposal.proposalId}
                    proposal={activeProposal}
                    isOwner={localIdentity === `user:${activeProposal.actorId}`}
                    connected={connected}
                    activeScope={activeScope}
                    onDecide={javisVoice.decideProposal}
                  />
                )}
              </div>

              <form
                className="shrink-0 border-t border-gray-100 p-4 dark:border-gray-800"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!javisDraft.trim() || javisSending || !javisVoice) return;
                  setJavisSending(true);
                  setJavisSendFailed(false);
                  void javisVoice
                    .askJavis(activeScope, javisDraft)
                    .then((sent) => {
                      if (sent) setJavisDraft("");
                      else setJavisSendFailed(true);
                    })
                    .finally(() => setJavisSending(false));
                }}
              >
                <label
                  htmlFor="javis-live-draft"
                  className="mb-1.5 block text-xs text-gray-500 dark:text-gray-400"
                >
                  {t(privateMode ? "privateAiHint" : "sharedAiHint")}
                </label>
                <div className="flex items-end gap-2">
                  <textarea
                    ref={javisComposerRef}
                    id="javis-live-draft"
                    rows={2}
                    maxLength={2000}
                    value={javisDraft}
                    onChange={(event) => setJavisDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    disabled={!connected || javisSending}
                    placeholder={t(
                      privateMode
                        ? "javisPlaceholderPrivate"
                        : "javisPlaceholderRoom",
                    )}
                    className="min-h-16 min-w-0 flex-1 resize-none rounded-lg border border-gray-200 bg-transparent px-3 py-2 text-sm leading-6 text-gray-800 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:opacity-50 dark:border-gray-700 dark:text-gray-100 dark:focus:ring-brand-500/20"
                  />
                  <button
                    type="submit"
                    aria-label={t("send")}
                    title={t("send")}
                    disabled={!connected || !javisDraft.trim() || javisSending}
                    className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand-500 text-white hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-brand-500 dark:hover:bg-brand-600"
                  >
                    <PaperPlaneIcon className="size-5" />
                  </button>
                </div>
                {javisSendFailed && (
                  <p
                    role="alert"
                    className="mt-2 text-xs text-error-700 dark:text-error-300"
                  >
                    {t("chatFailed")}
                  </p>
                )}
              </form>

              {inspectedCitation && (
                <JavisCitationPeek
                  citation={inspectedCitation}
                  projectId={projectId}
                  onClose={() => setInspectedCitation(null)}
                />
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
