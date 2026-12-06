"use client";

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

  if (!visible || !javisVoice || (!hasMyPendingDraft && voiceState === "IDLE")) {
    return null;
  }

  const statusLabel =
    voiceState === "LISTENING"
      ? t("javisStatusListening")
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
        : t("javisStatusSpeaking");

  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-20 mx-auto flex max-w-md justify-center px-14">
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
    </div>
  );
}
