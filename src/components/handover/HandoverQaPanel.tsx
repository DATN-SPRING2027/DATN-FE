"use client";

import { useEffect, useRef, useState } from "react";
import HandoverAiCoverageWarning from "./HandoverAiCoverageWarning";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Button from "@/components/ui/button/Button";
import Badge from "@/components/ui/badge/Badge";
import { AlertIcon, ChatIcon, ChevronDownIcon, DocsIcon } from "@/icons";
import type {
  HandoverAnswerDto,
  HandoverSummaryDto,
} from "@/lib/queries/handovers/handover.types";
import { useAskHandoverQuestionMutation } from "@/lib/queries/handovers/useHandovers";
import {
  buildSourceWorkspaceHref,
  extractHandoverErrorMessage,
  formatShortId,
} from "./handover-ui.utils";

export interface HandoverQaSessionState {
  question: string;
  history: Array<{ q: string; a: HandoverAnswerDto }>;
  expandedSections: Record<string, boolean>;
  localError: string | null;
  lastFailedQuestion: string | null;
}

export function createEmptyQaSessionState(): HandoverQaSessionState {
  return {
    question: "",
    history: [],
    expandedSections: {},
    localError: null,
    lastFailedQuestion: null,
  };
}

export function buildHandoverQaScopeKey(handover: HandoverSummaryDto): string {
  return `${handover.id}:${handover.publishedRevisionId ?? "none"}:${handover.assignmentVersion}`;
}

function parseAndCleanSectionText(
  rawText: string,
  fallbackTitle?: string,
): { title: string | null; body: string } {
  let text = rawText.trim();
  let extractedTitle: string | null = fallbackTitle ?? null;

  const bracketMatch = text.match(/^\[([^\]]+)\]\s*([\s\S]*)$/);
  if (bracketMatch) {
    extractedTitle = bracketMatch[1].trim();
    text = bracketMatch[2].trim();
  }

  // Strip noisy ASCII banner lines (====, ----) while preserving fenced code blocks
  const cleaned = text
    .replace(/'''([a-zA-Z0-9_-]*)/g, "```$1")
    .replace(/[#\s]*={3,}[#\s]*/g, "\n")
    .replace(/[#\s]*-{4,}[#\s]*/g, "\n")
    .replace(/\s*#\s*(\d+\.\s+[^\n#]+?)\s*#/g, "\n• $1: ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    title: extractedTitle,
    body: cleaned || text,
  };
}

import { MarkdownDocumentView } from "@/components/work-notes/MarkdownArtifactStrip";
import { formatHandoverSourceKind } from "./handover-ui.utils";

export default function HandoverQaPanel({
  projectId,
  handover,
  sourceTitles,
  hasOnlyTaskNoteSources = false,
  queuedPrompt = null,
  compact = false,
  sessionState,
  onSessionStateChange,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  sourceTitles?: Record<string, string>;
  hasOnlyTaskNoteSources?: boolean;
  queuedPrompt?: { id: number; text: string; scopeKey: string } | null;
  compact?: boolean;
  sessionState?: HandoverQaSessionState;
  onSessionStateChange?: (
    updater: (prev: HandoverQaSessionState) => HandoverQaSessionState,
  ) => void;
}) {
  const t = useTranslations("handover.qa");
  const t5 = useTranslations("handover.fiveStep");
  const tHandover = useTranslations("handover");
  const common = useTranslations("common");
  const localeCode = common("localeCode");
  const askMutation = useAskHandoverQuestionMutation(projectId, handover.id);
  const scopeKey = buildHandoverQaScopeKey(handover);
  const [uncontrolledSession, setUncontrolledSession] = useState<{
    scopeKey: string;
    state: HandoverQaSessionState;
  }>(() => ({
    scopeKey,
    state: createEmptyQaSessionState(),
  }));

  const isControlled = Boolean(sessionState && onSessionStateChange);
  const activeSession = isControlled
    ? sessionState!
    : uncontrolledSession.scopeKey === scopeKey
      ? uncontrolledSession.state
      : createEmptyQaSessionState();

  const updateSession = (
    updater: (prev: HandoverQaSessionState) => HandoverQaSessionState,
  ) => {
    if (isControlled) {
      onSessionStateChange!(updater);
      return;
    }
    setUncontrolledSession((prev) => {
      const base =
        prev.scopeKey === scopeKey ? prev.state : createEmptyQaSessionState();
      return { scopeKey, state: updater(base) };
    });
  };

  const activeScopeRef = useRef(scopeKey);
  useEffect(() => {
    activeScopeRef.current = scopeKey;
  }, [scopeKey]);

  const questionInFlight = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const lastQueuedPromptIdRef = useRef<number | null>(null);
  const submitQuestionRef = useRef<(raw: string) => Promise<void>>(async () => {});

  const { question, history, expandedSections, localError, lastFailedQuestion } =
    activeSession;

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || !handover.publishedRevisionId || questionInFlight.current) {
      return;
    }
    questionInFlight.current = true;
    setIsSubmitting(true);
    const requestScopeKey = scopeKey;
    updateSession((prev) => ({
      ...prev,
      localError: null,
      lastFailedQuestion: null,
    }));

    try {
      const res = await askMutation.mutateAsync({
        revisionId: handover.publishedRevisionId,
        assignmentVersion: handover.assignmentVersion,
        question: trimmed,
      });
      if (activeScopeRef.current !== requestScopeKey) return;
      updateSession((prev) => ({
        ...prev,
        history: [{ q: trimmed, a: res.data }, ...prev.history],
        question: prev.question.trim() === trimmed ? "" : prev.question,
        localError: null,
        lastFailedQuestion: null,
      }));
    } catch (err) {
      if (activeScopeRef.current !== requestScopeKey) return;
      updateSession((prev) => ({
        ...prev,
        localError: extractHandoverErrorMessage(err, t("answerErrorFallback")),
        lastFailedQuestion: trimmed,
      }));
    } finally {
      questionInFlight.current = false;
      setIsSubmitting(false);
    }
  };
  submitQuestionRef.current = submitQuestion;

  useEffect(() => {
    if (
      !queuedPrompt ||
      queuedPrompt.scopeKey !== scopeKey ||
      !handover.publishedRevisionId ||
      isSubmitting ||
      questionInFlight.current ||
      lastQueuedPromptIdRef.current === queuedPrompt.id
    ) {
      return;
    }
    lastQueuedPromptIdRef.current = queuedPrompt.id;
    const text = queuedPrompt.text.trim();
    if (!text) return;
    updateSession((prev) => ({ ...prev, question: text }));
    void submitQuestionRef.current(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedPrompt?.id, scopeKey, isSubmitting]);

  if (!handover.publishedRevisionId) {
    return (
      <section className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center dark:border-gray-800 dark:bg-gray-900">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {t("noRevisionNotice")}
        </p>
      </section>
    );
  }

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuestion(question);
  };

  const starterPrompts = [
    {
      label: compact ? t("compactPrompt1Label") : t5("qaPrompt1"),
      prompt: t5("qaPrompt1"),
    },
    {
      label: compact ? t("compactPrompt2Label") : t5("qaPrompt2"),
      prompt: t5("qaPrompt2"),
    },
    {
      label: compact ? t("compactPrompt3Label") : t5("qaPrompt3"),
      prompt: t5("qaPrompt3"),
    },
  ];

  const resolveSummaryMessage = (answer: HandoverAnswerDto): string => {
    if (
      answer.message ===
      "Answered from authorized published handover sources."
    ) {
      return t5("qaGroundedSummary", {
        count: String(answer.sections.length),
      });
    }
    if (
      answer.message ===
      "Insufficient grounded evidence in the authorized published handover sources."
    ) {
      return t5("qaInsufficientSummary");
    }
    return answer.message;
  };

  return (
    <div className="space-y-4">
      {/* Question Composer Card */}
      <section
        className={
          compact
            ? "rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
            : "rounded-2xl border border-gray-200 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-200/60 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
              <ChatIcon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                {compact ? t("compactTitle") : t("title")}
              </h2>
              <p className="mt-0.5 text-xs leading-5 text-gray-600 dark:text-gray-400">
                {compact ? t("compactSubtitle") : t("subtitle")}
              </p>
            </div>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() =>
                updateSession((prev) => ({
                  ...prev,
                  history: [],
                  expandedSections: {},
                }))
              }
              className="shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
            >
              {t5("qaClearHistory")}
            </button>
          )}
        </div>

        {/* Quick Starter Prompts */}
        {hasOnlyTaskNoteSources && (
          <div
            role="status"
            className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-warning-200 bg-warning-50/75 px-3.5 py-2.5 text-xs leading-5 text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300"
          >
            <AlertIcon
              className="mt-0.5 size-4 shrink-0 text-warning-600 dark:text-warning-400"
              aria-hidden="true"
            />
            <span>{t("taskNotesOnlyNotice")}</span>
          </div>
        )}

        <div className="mt-3.5 space-y-2">
          {!compact && (
            <p className="text-[11px] font-semibold tracking-wider text-gray-500 uppercase dark:text-gray-400">
              {t5("qaQuickPromptsLabel")}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {starterPrompts.map((item, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  updateSession((prev) => ({ ...prev, question: item.prompt }));
                  void submitQuestion(item.prompt);
                }}
                className="cursor-pointer rounded-lg border border-brand-200/80 bg-brand-50/60 px-2.5 py-1.5 text-start text-xs font-medium text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-100/70 disabled:opacity-50 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleAsk} className="mt-3.5 space-y-2.5">
          {localError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs text-error-700 [overflow-wrap:anywhere] dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
            >
              <span className="min-w-0 flex-1">{localError}</span>
              {lastFailedQuestion && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => void submitQuestion(lastFailedQuestion)}
                >
                  {tHandover("retry")}
                </Button>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            <label htmlFor="handover-qa-input" className="sr-only">
              {t("questionLabel")}
            </label>
            <textarea
              id="handover-qa-input"
              rows={2}
              value={question}
              onChange={(e) => {
                const nextValue = e.target.value;
                updateSession((prev) => ({ ...prev, question: nextValue }));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (question.trim() && !isSubmitting) {
                    void submitQuestion(question);
                  }
                }
              }}
              placeholder={
                compact ? t("compactPlaceholder") : t("questionPlaceholder")
              }
              className="w-full resize-none rounded-xl border border-gray-300 bg-gray-50/40 px-3.5 py-2.5 text-sm text-gray-900 transition-colors placeholder:text-gray-500 focus:border-brand-500 focus:bg-white focus:ring-3 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800/60 dark:text-white dark:placeholder:text-gray-400 dark:focus:border-brand-400 dark:focus:bg-gray-800"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!question.trim() || isSubmitting}
                isLoading={isSubmitting}
                className="disabled:opacity-100 disabled:bg-gray-200 disabled:text-gray-600 disabled:shadow-none dark:disabled:bg-gray-800 dark:disabled:text-gray-400"
              >
                {isSubmitting
                  ? t("asking")
                  : compact
                    ? t("compactAskCta")
                    : t("askCta")}
              </Button>
              {compact && (
                <span className="text-[11px] text-gray-500 dark:text-gray-400">
                  {t("compactEnterHint")}
                </span>
              )}
            </div>
          </div>
        </form>
      </section>

      {/* Answer Thread */}
      {history.map((entry, idx) => (
        <article
          key={`${idx}-${entry.q}`}
          className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
        >
          {/* Question & Status Header */}
          <div className="border-b border-gray-100 bg-gray-50/70 px-5 py-3.5 dark:border-gray-800 dark:bg-gray-800/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
                  Q
                </span>
                <p className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere] dark:text-white">
                  {entry.q}
                </p>
              </div>
              <Badge
                color={
                  entry.a.answerStatus === "ANSWERED" ? "success" : "warning"
                }
                size="sm"
              >
                {entry.a.answerStatus === "ANSWERED"
                  ? t("statusAnswered")
                  : t("statusInsufficient")}
              </Badge>
            </div>

            <p className="mt-1.5 ps-8.5 text-xs leading-5 text-gray-600 [overflow-wrap:anywhere] dark:text-gray-400">
              {resolveSummaryMessage(entry.a)}
            </p>
          </div>

          <div className="p-5">
            <HandoverAiCoverageWarning
              warnings={entry.a.warnings}
              coverage={entry.a.coverage}
            />

            {/* Structured Cited Source Cards */}
            {entry.a.sections.length > 0 && (
              <div className="space-y-3">
                {entry.a.sections.map((sec, sIdx) => {
                  const primaryCitation = sec.citations[0];
                  const lookupTitle = primaryCitation
                    ? (sourceTitles?.[
                        `${primaryCitation.source.kind}:${primaryCitation.source.id}`
                      ] ?? sourceTitles?.[primaryCitation.source.id])
                    : undefined;
                  const { title, body } = parseAndCleanSectionText(
                    sec.text,
                    lookupTitle,
                  );
                  const displayTitle =
                    title ??
                    t5("qaSectionDefaultTitle", {
                      index: String(sIdx + 1),
                    });
                  const primaryHref = primaryCitation
                    ? buildSourceWorkspaceHref(
                        projectId,
                        primaryCitation.source.kind,
                        primaryCitation.source.id,
                      )
                    : null;

                  const sectionKey = `${idx}-${sIdx}`;
                  const isExpanded = Boolean(expandedSections[sectionKey]);
                  const isLongExcerpt =
                    body.length > 220 || body.split("\n").length > 3;
                  const isRedundantBody =
                    body.trim().toLowerCase() ===
                    displayTitle.trim().toLowerCase();

                  return (
                    <div
                      key={sIdx}
                      className="rounded-xl border border-gray-200/90 bg-gray-50/50 p-4 transition-colors hover:border-gray-300/90 dark:border-gray-800 dark:bg-gray-800/40 dark:hover:border-gray-700"
                    >
                      {/* Card Top Bar: Number + Document Title + Type Badge + Open Link */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700 ring-1 ring-brand-200/80 tabular-nums dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
                            {sIdx + 1}
                          </span>
                          <DocsIcon className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
                          <h3 className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                            {displayTitle}
                          </h3>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {primaryCitation && (
                            <Badge color="info" size="sm">
                              {formatHandoverSourceKind(
                                primaryCitation.source.kind,
                                localeCode,
                              )}{" "}
                              · v{primaryCitation.source.version}
                            </Badge>
                          )}
                          {primaryHref && (
                            <Link
                              href={primaryHref}
                              className="inline-flex items-center gap-1 rounded-lg border border-brand-200/80 bg-white px-2.5 py-1 text-xs font-semibold text-brand-600 shadow-theme-xs transition-colors hover:bg-brand-50 dark:border-brand-500/30 dark:bg-gray-900 dark:text-brand-400 dark:hover:bg-brand-500/15"
                            >
                              <span>{t5("qaOpenSource")}</span>
                              <span aria-hidden="true">↗</span>
                            </Link>
                          )}
                        </div>
                      </div>

                      {/* Excerpt Body with 3-Line Clamp & Expand Button */}
                      {!isRedundantBody && (
                        <div className="mt-2.5 ps-8.5">
                          {isExpanded ? (
                            <div className="text-sm leading-6 text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300">
                              <MarkdownDocumentView markdown={body} compact />
                            </div>
                          ) : (
                            <p
                              className={`whitespace-pre-line text-sm leading-6 text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300 ${
                                isLongExcerpt ? "line-clamp-3" : ""
                              }`}
                            >
                              {body}
                            </p>
                          )}

                          {isLongExcerpt && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSession((prev) => ({
                                  ...prev,
                                  expandedSections: {
                                    ...prev.expandedSections,
                                    [sectionKey]: !prev.expandedSections[sectionKey],
                                  },
                                }))
                              }
                              className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
                            >
                              <span>
                                {isExpanded
                                  ? t5("qaCollapseExcerpt")
                                  : t5("qaExpandExcerpt")}
                              </span>
                              <ChevronDownIcon
                                className={`h-3.5 w-3.5 transition-transform ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                              />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Subtle Citation Reference Pills */}
                      {sec.citations.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 ps-8.5">
                          {sec.citations.map((cit, cIdx) => {
                            const href = buildSourceWorkspaceHref(
                              projectId,
                              cit.source.kind,
                              cit.source.id,
                            );
                            const label = `${cit.source.kind}:${formatShortId(cit.source.id)} v${cit.source.version} (${cit.locator.value})`;
                            return href ? (
                              <Link
                                key={cIdx}
                                href={href}
                                className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[11px] text-gray-700 transition-colors hover:bg-brand-50 hover:text-brand-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                              >
                                <DocsIcon className="h-3 w-3" />
                                <span>{label}</span>
                              </Link>
                            ) : (
                              <span
                                key={cIdx}
                                className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[11px] text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                              >
                                <DocsIcon className="h-3 w-3" />
                                <span>{label}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
