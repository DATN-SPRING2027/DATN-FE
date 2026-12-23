"use client";

import { useTranslations } from "next-intl";
import { tr } from "@/i18n/tr";
import AssistantMarkdownContent from "@/components/chat/AssistantMarkdownContent";
import { AlertCircleIcon, LockIcon, RefreshIcon } from "@/icons";
import type {
  TaskAssistantSectionTitleKey,
  TaskAssistantTurn,
} from "@/lib/queries/task-assistant/task-assistant.types";
import TaskAssistantProvenanceBadge from "./TaskAssistantProvenanceBadge";
import TaskAssistantSourcesList from "./TaskAssistantSourcesList";

export interface TaskAssistantMessageCardProps {
  projectId: string;
  returnUrl: string;
  turn: TaskAssistantTurn;
  currentContextRevision: string | null;
  onRetry: (question: string) => void;
}

function sectionHeadingText(
  t: ReturnType<typeof useTranslations>,
  titleKey: TaskAssistantSectionTitleKey,
): string {
  switch (titleKey) {
    case "operationalFacts":
      return tr(
        t,
        "provenance.operationalFactsTitle",
        "Current operational facts (Task record — no document citation)",
      );
    case "verifiedKnowledge":
      return tr(
        t,
        "provenance.verifiedKnowledgeTitle",
        "Verified project knowledge (cited sources)",
      );
    case "userProvided":
      return tr(
        t,
        "provenance.userProvidedTitle",
        "User-provided information",
      );
    case "unreviewedExcluded":
      return tr(
        t,
        "provenance.unreviewedExcludedTitle",
        "Unreviewed notes excluded",
      );
    case "missingInfo":
      return tr(t, "provenance.missingInfoTitle", "Unavailable information");
    case "actionRefused":
      return tr(t, "provenance.actionRefusedTitle", "Read-only assistant notice");
  }
}

export default function TaskAssistantMessageCard({
  projectId,
  returnUrl,
  turn,
  currentContextRevision,
  onRetry,
}: TaskAssistantMessageCardProps) {
  const t = useTranslations("taskAssistant");
  const tShared = useTranslations("aiShared");

  const isStale = Boolean(
    turn.status === "completed" &&
      currentContextRevision &&
      turn.contextRevision &&
      turn.contextRevision !== currentContextRevision,
  );

  const response = turn.response;

  return (
    <article
      data-testid={`task-assistant-turn-${turn.status}`}
      className="space-y-2.5"
    >
      {/* User Question */}
      <div className="flex justify-end">
        <div className="max-w-[90%] rounded-xl rounded-ee-xs bg-brand-600 px-3 py-2 text-start text-xs leading-5 text-white shadow-theme-xs dark:bg-brand-500">
          <p className="break-words whitespace-pre-wrap">{turn.question}</p>
        </div>
      </div>

      {/* Assistant Response / Status */}
      <div className="rounded-xl rounded-es-xs border border-gray-200 bg-white p-3 text-start shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
        {turn.status === "loading" && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300"
          >
            <span
              className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"
              aria-hidden="true"
            />
            <span>
              {tr(
                t,
                "states.answering",
                "Checking live Task state and authorized Project knowledge…",
              )}
            </span>
          </div>
        )}

        {turn.status === "cancelled" && (
          <p className="text-xs text-gray-500 italic dark:text-gray-400">
            {tr(
              t,
              "states.cancelledNotice",
              "Request cancelled because the Task or conversation changed.",
            )}
          </p>
        )}

        {turn.status === "error" && (
          <div role="alert" className="space-y-2">
            <div className="flex items-start gap-2 text-xs text-error-700 dark:text-error-300">
              <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold">
                  {turn.errorStatus === 401 ||
                  turn.errorStatus === 403 ||
                  turn.errorStatus === 404
                    ? tr(
                        t,
                        "states.unauthorizedTitle",
                        "Task Assistant unavailable",
                      )
                    : tr(
                        t,
                        "states.unavailableTitle",
                        "Task Assistant temporarily unavailable",
                      )}
                </p>
                <p className="text-gray-600 dark:text-gray-300">
                  {turn.errorStatus === 401 ||
                  turn.errorStatus === 403 ||
                  turn.errorStatus === 404
                    ? tr(
                        t,
                        "states.unauthorizedDescription",
                        "You do not have active Project membership or permission to use Task Assistant for this Task.",
                      )
                    : turn.errorCode === "KNOWLEDGE_SOURCE_AUTHORIZATION_UNAVAILABLE"
                      ? tr(
                          tShared,
                          "states.authzUnavailable",
                          "Unable to verify knowledge source authorization. Please try again.",
                        )
                      : tr(
                          t,
                          "states.unavailableDescription",
                          "Could not reach the assistant service. Try again in a moment.",
                        )}
                </p>
              </div>
            </div>
            {turn.errorStatus !== 401 &&
              turn.errorStatus !== 403 &&
              turn.errorStatus !== 404 && (
                <button
                  type="button"
                  onClick={() => onRetry(turn.question)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  <RefreshIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr(t, "actions.retry", "Try again")}</span>
                </button>
              )}
          </div>
        )}

        {turn.status === "completed" && response && (
          <div className="space-y-2.5">
            {/* Revision / Context banners */}
            {(isStale || response.contextRefreshed) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {response.contextRefreshed && (
                  <span className="inline-flex items-center rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                    {tr(
                      t,
                      "states.contextRefreshed",
                      "Task context updated to the latest state before answering.",
                    )}
                  </span>
                )}
                {isStale && (
                  <span
                    data-testid="task-assistant-stale-tag"
                    className="inline-flex items-center rounded-md border border-warning-200 bg-warning-50 px-2 py-0.5 text-[11px] font-medium text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300"
                  >
                    {tr(t, "states.staleTurnTag", "Previous revision")}
                  </span>
                )}
              </div>
            )}

            {/* Fail-closed revocation state */}
            {response.revokedBySecurityGuard ? (
              <div
                role="alert"
                data-testid="task-assistant-revoked-alert"
                className="flex items-start gap-2 rounded-lg border border-error-200 bg-error-50 p-2.5 text-xs text-error-800 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-200"
              >
                <LockIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold">
                    {tr(
                      t,
                      "states.revokedTitle",
                      "Answer withheld by security guard",
                    )}
                  </p>
                  <p>
                    {tr(
                      t,
                      "states.revokedDescription",
                      "A supporting knowledge source was revoked or became unauthorized while preparing this answer.",
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Model unavailable degraded notice */}
                {response.reasonCode === "AI_MODEL_UNAVAILABLE" && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-warning-200 bg-warning-50 px-2.5 py-2 text-xs text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-200"
                  >
                    <AlertCircleIcon
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {tr(
                        tShared,
                        "states.providerUnavailable",
                        "The AI model provider is temporarily unavailable. Deterministic information remains available.",
                      )}
                    </span>
                  </div>
                )}

                {/* Provenance-separated sections (prose rendered via safe AssistantMarkdownContent — C05c) */}
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {response.sections.map((section, idx) => {
                    const isMissingInfo = section.titleKey === "missingInfo";
                    if (isMissingInfo) {
                      return (
                        <section
                          key={`${section.provenance}-${section.titleKey}-${idx}`}
                          data-testid={`task-assistant-section-${section.provenance}`}
                          className="pt-2.5 first:pt-0 text-[11px] leading-4 text-gray-500 dark:text-gray-400"
                        >
                          <p className="break-words">{section.content}</p>
                        </section>
                      );
                    }

                    const showSecondaryHeading =
                      section.titleKey !== "operationalFacts" &&
                      section.titleKey !== "verifiedKnowledge";

                    return (
                      <section
                        key={`${section.provenance}-${section.titleKey}-${idx}`}
                        data-testid={`task-assistant-section-${section.provenance}`}
                        className="space-y-1.5 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TaskAssistantProvenanceBadge
                            provenance={section.provenance}
                          />
                          {showSecondaryHeading && (
                            <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                              {sectionHeadingText(t, section.titleKey)}
                            </span>
                          )}
                        </div>
                        <AssistantMarkdownContent
                          content={section.content}
                          compact
                        />
                        {response.reasonCode === "ACTION_NOT_PERMITTED_FOR_AI" &&
                          section.titleKey === "actionRefused" && (
                            <p className="text-[11px] font-medium text-brand-700 dark:text-brand-300">
                              {tr(
                                t,
                                "states.actionRefusedHint",
                                "Use the authorized Task Detail or Handover controls to make changes.",
                              )}
                            </p>
                          )}
                      </section>
                    );
                  })}
                </div>

                {/* User-provided refs */}
                {response.userProvidedRefs.some(
                  (r) => r.provenance === "USER_PROVIDED",
                ) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <TaskAssistantProvenanceBadge provenance="USER_PROVIDED" />
                    <span className="text-[11px] text-gray-500 dark:text-gray-400">
                      {tr(
                        t,
                        "provenance.userProvidedTitle",
                        "User-provided information",
                      )}
                    </span>
                  </div>
                )}

                {/* Citations & linked sources */}
                <TaskAssistantSourcesList
                  projectId={projectId}
                  returnUrl={returnUrl}
                  citations={response.citations}
                  evidence={response.evidence}
                  linkedSources={response.linkedSources}
                  suggestedActions={response.suggestedActions}
                />
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
