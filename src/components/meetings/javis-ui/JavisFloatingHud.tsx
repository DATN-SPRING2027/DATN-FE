"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import {
  CpuIcon,
  KanbanCardIcon,
  StopSquareIcon,
  VoiceWaveIcon,
} from "@/icons";
import type { JavisVoiceController } from "../useJavisVoice";

export default function JavisFloatingHud({
  visible,
  localIdentity,
  javisVoice,
  onOpenPanel,
}: {
  visible: boolean;
  localIdentity: string;
  javisVoice?: JavisVoiceController;
  onOpenPanel: () => void;
}) {
  const t = useTranslations("meetings");

  const proposal = javisVoice?.pendingProposal ?? null;
  const hasMyPendingDraft = Boolean(
    proposal &&
      proposal.status === "pending" &&
      localIdentity === `user:${proposal.actorId}`,
  );
  const voiceState = javisVoice?.voiceState ?? "IDLE";
  const presenceMode = javisVoice?.presenceMode ?? "ACTIVE_COHOST";
  const liveCaption = javisVoice?.liveCaption ?? null;
  const pttActive = Boolean(javisVoice?.pttActive);

  // Alt+J push-to-talk shortcut for noisy rooms & explicit AI address
  useEffect(() => {
    if (!visible || !javisVoice) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && event.key.toLowerCase() === "j" && !event.repeat) {
        event.preventDefault();
        void javisVoice.setPushToTalk(!javisVoice.pttActive);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, javisVoice]);

  const showIdleModePill =
    presenceMode === "SILENT_SCRIBE" ||
    presenceMode === "PUSH_TO_TALK" ||
    pttActive;

  if (
    !visible ||
    !javisVoice ||
    (!hasMyPendingDraft && voiceState === "IDLE" && !showIdleModePill && !liveCaption)
  ) {
    return null;
  }

  const statusLabel =
    pttActive
      ? t("javisPttActive")
      : voiceState === "LISTENING"
        ? javisVoice.voiceDetail === "waiting_incomplete"
          ? t("javisStatusWaitingIncomplete")
          : t("javisStatusListening")
        : voiceState === "THINKING"
          ? javisVoice.voiceDetail === "transcribing"
            ? t("javisStatusTranscribing")
            : javisVoice.voiceDetail === "querying_project"
              ? t("javisToolExecuteCode")
              : javisVoice.voiceDetail === "searching_docs"
                ? t("javisToolSearchDocs")
                : javisVoice.voiceDetail === "synthesizing"
                  ? t("javisStatusSynthesizing")
                  : t("javisStatusThinking")
          : voiceState === "SPEAKING"
            ? t("javisStatusSpeaking")
            : presenceMode === "SILENT_SCRIBE"
              ? t("javisModeSilentScribe")
              : t("javisModePushToTalk");

  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-20 mx-auto flex max-w-xl flex-col items-center gap-2 px-14">
      {hasMyPendingDraft ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-full border border-warning-300 bg-white/95 py-1.5 ps-3 pe-1.5 shadow-theme-sm backdrop-blur-xs dark:border-warning-500/40 dark:bg-gray-900/95"
        >
          <KanbanCardIcon className="size-4 shrink-0 text-warning-600 dark:text-warning-400" />
          <span className="truncate text-xs font-medium text-gray-900 dark:text-gray-100">
            {t("javisDraftPendingHud")}
          </span>
          <button
            type="button"
            onClick={onOpenPanel}
            className="shrink-0 rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-brand-500 dark:bg-brand-500 dark:hover:bg-brand-400"
          >
            {t("javisReviewDraft")}
          </button>
        </div>
      ) : (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-full border border-gray-200 bg-white/95 py-1.5 ps-3 pe-2 shadow-theme-sm backdrop-blur-xs dark:border-gray-700 dark:bg-gray-900/95"
        >
          <button
            type="button"
            onClick={onOpenPanel}
            className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-gray-800 hover:text-brand-600 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-gray-100 dark:hover:text-brand-300"
          >
            {voiceState === "THINKING" ? (
              <CpuIcon className="size-4 shrink-0 text-warning-600 dark:text-warning-400" />
            ) : (
              <VoiceWaveIcon className="size-4 shrink-0 text-brand-600 dark:text-brand-400" />
            )}
            <span className="truncate">{statusLabel}</span>
          </button>
          {javisVoice.ttsDegraded && voiceState === "SPEAKING" && (
            <span className="rounded-full bg-warning-50 px-2 py-0.5 text-[10px] font-medium text-warning-700 dark:bg-warning-500/15 dark:text-warning-300">
              {t("javisTtsDegraded")}
            </span>
          )}
          {presenceMode === "PUSH_TO_TALK" && voiceState !== "SPEAKING" && (
            <button
              type="button"
              aria-pressed={pttActive}
              onClick={() => void javisVoice.setPushToTalk(!pttActive)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${
                pttActive
                  ? "bg-brand-600 text-white"
                  : "bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200"
              }`}
            >
              {pttActive ? t("javisPttActive") : t("javisPttHold")}
            </button>
          )}
          {voiceState === "SPEAKING" && (
            <button
              type="button"
              aria-label={t("javisStopSpeaking")}
              title={t("javisStopSpeaking")}
              onClick={() => void javisVoice.stopJavis()}
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
            >
              <StopSquareIcon className="size-3.5" />
            </button>
          )}
        </div>
      )}

      {liveCaption && (
        <div
          role="region"
          aria-label={t("javisLiveCaptionLabel")}
          aria-live="polite"
          className="pointer-events-auto max-w-lg rounded-xl border border-gray-200/80 bg-gray-900/88 px-3.5 py-2 text-center text-xs leading-5 text-white shadow-theme-md backdrop-blur-xs dark:border-gray-700 dark:bg-gray-950/92"
        >
          {liveCaption}
        </div>
      )}
    </div>
  );
}
