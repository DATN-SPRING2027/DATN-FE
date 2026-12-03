"use client";

import { Fragment, useEffect, useRef, useState } from "react";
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
import type { JavisVoiceController } from "./useJavisVoice";

export type MeetingPanel = "participants" | "chat" | "javis";

const CITATION_SPLIT_RE = /(\[(?:[RS]?\d+(?:\s*,\s*[RS]?\d+)*)\])/g;

function renderCitedText(text: string) {
  const parts = text.split(CITATION_SPLIT_RE);
  return parts.map((part, idx) => {
    if (part.startsWith("[") && part.endsWith("]") && part.length <= 16) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
        >
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export default function MeetingSidePanel({
  panel,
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
  const [privateMode, setPrivateMode] = useState(false);
  const [javisDraft, setJavisDraft] = useState("");
  const [javisSending, setJavisSending] = useState(false);
  const [javisSendFailed, setJavisSendFailed] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const javisLog = useRef<HTMLDivElement>(null);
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
        return t("javisStatusListening");
      case "THINKING":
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
          onClose();
        }
      }}
      className="absolute inset-y-0 end-0 z-20 flex min-h-0 w-full flex-col overflow-y-auto border-s border-gray-200 bg-white sm:w-80 xl:relative xl:z-auto xl:shrink-0 dark:border-gray-800 dark:bg-gray-900"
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
        <div className="flex min-h-0 flex-1 flex-col">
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
                  onClick={() => setPrivateMode(value)}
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
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 px-5 py-3 dark:border-gray-800">
                <span
                  role="status"
                  className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-200"
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 rounded-full ${
                      javisVoice?.voiceState === "SPEAKING" ||
                      javisVoice?.voiceState === "LISTENING"
                        ? "bg-success-500 dark:bg-success-400"
                        : javisVoice?.voiceState === "THINKING"
                          ? "bg-warning-500 dark:bg-warning-400"
                          : "bg-gray-400 dark:bg-gray-500"
                    }`}
                  />
                  {voiceStateLabel()}
                </span>
                <div className="flex items-center gap-2">
                  {javisVoice?.voiceState === "SPEAKING" && !privateMode && (
                    <button
                      type="button"
                      onClick={() => void javisVoice.stopJavis()}
                      className="rounded-md border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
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
                    >
                      {t("removeJavis")}
                    </Button>
                  )}
                </div>
              </div>

              <div
                ref={javisLog}
                role="log"
                aria-live="polite"
                className="min-h-20 flex-1 space-y-4 overflow-y-auto px-5 py-4"
              >
                {!visibleTurns.length && !activeProposal && (
                  <p className="py-8 text-center text-sm leading-6 text-gray-500 dark:text-gray-400">
                    {t(privateMode ? "javisEmptyPrivate" : "javisEmptyRoom")}
                  </p>
                )}

                {visibleTurns.map((turn) => (
                  <div
                    key={turn.turnId}
                    className="space-y-2 rounded-xl border border-gray-100 bg-gray-50/70 p-3 dark:border-gray-800 dark:bg-gray-800/50"
                  >
                    {turn.query && (
                      <div className="text-start">
                        <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                          {turn.speakerName}
                        </p>
                        <p className="mt-0.5 text-sm text-gray-800 dark:text-gray-100">
                          {turn.query}
                        </p>
                      </div>
                    )}
                    {turn.toolName && !turn.output && (
                      <p className="text-xs text-brand-600 dark:text-brand-300">
                        {t("javisStatusThinking")} ({turn.toolName})
                      </p>
                    )}
                    {turn.output && (
                      <div className="border-t border-gray-200/70 pt-2 text-start dark:border-gray-700/70">
                        <p className="text-xs font-semibold text-brand-600 dark:text-brand-300">
                          Javis
                        </p>
                        <p className="mt-0.5 text-sm leading-6 break-words whitespace-pre-wrap text-gray-800 dark:text-gray-100">
                          {renderCitedText(turn.output)}
                        </p>
                      </div>
                    )}
                  </div>
                ))}

                {activeProposal && (
                  <div className="rounded-xl border border-warning-200 bg-warning-50/70 p-3.5 dark:border-warning-500/30 dark:bg-warning-500/10">
                    <p className="text-xs font-semibold text-warning-800 dark:text-warning-200">
                      {t("javisProposalTitle")}
                    </p>
                    <p className="mt-1 text-sm text-gray-800 dark:text-gray-100">
                      {activeProposal.summary}
                    </p>
                    {localIdentity !== `user:${activeProposal.actorId}` && (
                      <p className="mt-1.5 text-xs text-gray-600 dark:text-gray-300">
                        {t("javisProposalOwnerOnly", {
                          name: activeProposal.speakerName,
                        })}
                      </p>
                    )}
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          !connected ||
                          localIdentity !== `user:${activeProposal.actorId}` ||
                          activeProposal.status !== "pending"
                        }
                        onClick={() =>
                          void javisVoice?.decideProposal(
                            activeScope,
                            activeProposal.proposalId,
                            "confirm",
                          )
                        }
                        className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-brand-500 dark:hover:bg-brand-600"
                      >
                        {t("javisConfirmAction")}
                      </button>
                      <button
                        type="button"
                        disabled={
                          !connected ||
                          localIdentity !== `user:${activeProposal.actorId}` ||
                          activeProposal.status !== "pending"
                        }
                        onClick={() =>
                          void javisVoice?.decideProposal(
                            activeScope,
                            activeProposal.proposalId,
                            "cancel",
                          )
                        }
                        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
                      >
                        {t("javisCancelAction")}
                      </button>
                    </div>
                  </div>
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
                    id="javis-live-draft"
                    rows={2}
                    maxLength={2000}
                    value={javisDraft}
                    onChange={(event) => setJavisDraft(event.target.value)}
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
            </>
          )}
        </div>
      )}
    </aside>
  );
}
