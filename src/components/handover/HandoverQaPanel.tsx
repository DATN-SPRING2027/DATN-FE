"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import HandoverAiCoverageWarning from "./HandoverAiCoverageWarning";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { isAccessOrResourceUnavailableError } from "@/lib/api-client";
import Button from "@/components/ui/button/Button";
import Badge from "@/components/ui/badge/Badge";
import {
  AlertIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ChatIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClipboardListIcon,
  DocsIcon,
  ShootingStarIcon,
} from "@/icons";
import type {
  HandoverAnswerDto,
  HandoverQuestionTurnDto,
  HandoverSummaryDto,
} from "@/lib/queries/handovers/handover.types";
import { useAskHandoverQuestionMutation } from "@/lib/queries/handovers/useHandovers";
import {
  buildSourceWorkspaceHref,
  extractHandoverErrorMessage,
  formatShortId,
} from "./handover-ui.utils";

export type HandoverQaActorRole = "DEPARTING" | "SUCCESSOR" | "COORDINATOR";

export interface HandoverQaScopeContext {
  userId?: string | null;
  organizationId?: string | null;
  projectId?: string | null;
  actorRole?: HandoverQaActorRole;
}

export const MAX_HANDOVER_QA_HISTORY = 20;

export interface HandoverQaSessionState {
  question: string;
  history: Array<{ q: string; a: HandoverAnswerDto }>;
  expandedSections: Record<string, boolean>;
  localError: string | null;
  lastFailedQuestion: string | null;
  lastConsumedPromptId?: number | null;
  pendingQuestion: string | null;
  isSubmitting: boolean;
}

export interface HandoverQaTurnToken {
  scopeKey: string;
  generation: number;
  turnId: number;
  question: string;
}

export interface HandoverQaSessionController {
  scopeKey: string | null;
  generation: number;
  sessionState: HandoverQaSessionState;
  beginTurn: (trimmedQuestion: string) => HandoverQaTurnToken | null;
  completeTurn: (
    token: HandoverQaTurnToken,
    answer: HandoverAnswerDto,
  ) => void;
  failTurn: (
    token: HandoverQaTurnToken,
    errorMessage: string,
    isAccessLost: boolean,
  ) => void;
  updateSessionState: (
    updater: (prev: HandoverQaSessionState) => HandoverQaSessionState,
  ) => void;
  /** Clear conversation history & invalidate in-flight turns while preserving any unsent draft text. */
  clearHistory: () => void;
  resetSessionState: () => void;
}

export function createEmptyQaSessionState(): HandoverQaSessionState {
  return {
    question: "",
    history: [],
    expandedSections: {},
    localError: null,
    lastFailedQuestion: null,
    lastConsumedPromptId: null,
    pendingQuestion: null,
    isSubmitting: false,
  };
}

export function buildHandoverQaScopeKey(
  handover: HandoverSummaryDto,
  context?: HandoverQaScopeContext,
): string {
  const userId = context?.userId?.trim() || "anonymous";
  const organizationId = context?.organizationId?.trim() || "unknown-org";
  const projectId = context?.projectId?.trim() || handover.projectId;
  const actorRole = context?.actorRole ?? "SUCCESSOR";
  return [
    userId,
    organizationId,
    projectId,
    handover.id,
    handover.publishedRevisionId ?? "none",
    String(handover.assignmentVersion),
    actorRole,
  ].join(":");
}

export function useScopedHandoverQaSession(
  scopeKey: string | null,
  enabled = true,
): HandoverQaSessionController {
  const effectiveScopeKey = enabled && scopeKey ? scopeKey : null;
  const [scopedSession, setScopedSession] = useState<{
    scopeKey: string | null;
    generation: number;
    activeTurnId: number | null;
    state: HandoverQaSessionState;
  }>(() => ({
    scopeKey: effectiveScopeKey,
    generation: 1,
    activeTurnId: null,
    state: createEmptyQaSessionState(),
  }));

  const liveRef = useRef<{
    scopeKey: string | null;
    generation: number;
    activeTurnId: number | null;
    nextTurnId: number;
  }>({
    scopeKey: effectiveScopeKey,
    generation: 1,
    activeTurnId: null,
    nextTurnId: 1,
  });

  if (scopedSession.scopeKey !== effectiveScopeKey) {
    setScopedSession((prev) => ({
      scopeKey: effectiveScopeKey,
      generation: prev.generation + 1,
      activeTurnId: null,
      state: createEmptyQaSessionState(),
    }));
  }

  const isScopeAligned =
    effectiveScopeKey !== null && scopedSession.scopeKey === effectiveScopeKey;
  const currentGeneration = scopedSession.generation;

  useEffect(() => {
    liveRef.current.scopeKey = scopedSession.scopeKey;
    liveRef.current.generation = scopedSession.generation;
    liveRef.current.activeTurnId = scopedSession.activeTurnId;
  }, [
    scopedSession.scopeKey,
    scopedSession.generation,
    scopedSession.activeTurnId,
  ]);

  const sessionState = isScopeAligned
    ? scopedSession.state
    : createEmptyQaSessionState();

  const beginTurn = useCallback(
    (trimmedQuestion: string): HandoverQaTurnToken | null => {
      if (!effectiveScopeKey || !isScopeAligned) return null;
      const live = liveRef.current;
      if (
        live.activeTurnId !== null &&
        live.scopeKey === effectiveScopeKey &&
        live.generation === currentGeneration
      ) {
        return null;
      }
      const turnId = live.nextTurnId++;
      live.scopeKey = effectiveScopeKey;
      live.generation = currentGeneration;
      live.activeTurnId = turnId;
      const token: HandoverQaTurnToken = {
        scopeKey: effectiveScopeKey,
        generation: currentGeneration,
        turnId,
        question: trimmedQuestion,
      };
      setScopedSession((prev) => {
        if (
          prev.scopeKey !== token.scopeKey ||
          prev.generation !== token.generation ||
          prev.activeTurnId !== null
        ) {
          return prev;
        }
        return {
          ...prev,
          activeTurnId: token.turnId,
          state: {
            ...prev.state,
            question:
              prev.state.question.trim() === trimmedQuestion
                ? ""
                : prev.state.question,
            pendingQuestion: trimmedQuestion,
            isSubmitting: true,
            localError: null,
            lastFailedQuestion: null,
          },
        };
      });
      return token;
    },
    [effectiveScopeKey, isScopeAligned, currentGeneration],
  );

  const completeTurn = useCallback(
    (token: HandoverQaTurnToken, answer: HandoverAnswerDto) => {
      const live = liveRef.current;
      if (
        live.scopeKey === token.scopeKey &&
        live.generation === token.generation &&
        live.activeTurnId === token.turnId
      ) {
        live.activeTurnId = null;
      }
      setScopedSession((prev) => {
        if (
          prev.scopeKey !== token.scopeKey ||
          prev.generation !== token.generation ||
          prev.activeTurnId !== token.turnId
        ) {
          return prev;
        }
        return {
          ...prev,
          activeTurnId: null,
          state: {
            ...prev.state,
            history: [
              { q: token.question, a: answer },
              ...prev.state.history,
            ].slice(0, MAX_HANDOVER_QA_HISTORY),
            question:
              prev.state.question.trim() === token.question
                ? ""
                : prev.state.question,
            pendingQuestion: null,
            isSubmitting: false,
            localError: null,
            lastFailedQuestion: null,
          },
        };
      });
    },
    [],
  );

  const failTurn = useCallback(
    (
      token: HandoverQaTurnToken,
      errorMessage: string,
      isAccessLost: boolean,
    ) => {
      const live = liveRef.current;
      if (
        live.scopeKey === token.scopeKey &&
        live.generation === token.generation &&
        live.activeTurnId === token.turnId
      ) {
        live.activeTurnId = null;
        if (isAccessLost) {
          live.generation += 1;
        }
      }
      setScopedSession((prev) => {
        if (
          prev.scopeKey !== token.scopeKey ||
          prev.generation !== token.generation ||
          prev.activeTurnId !== token.turnId
        ) {
          return prev;
        }
        if (isAccessLost) {
          return {
            scopeKey: prev.scopeKey,
            generation: prev.generation + 1,
            activeTurnId: null,
            state: {
              ...createEmptyQaSessionState(),
              localError: errorMessage,
            },
          };
        }
        return {
          ...prev,
          activeTurnId: null,
          state: {
            ...prev.state,
            question: prev.state.question.trim()
              ? prev.state.question
              : token.question,
            pendingQuestion: null,
            isSubmitting: false,
            localError: errorMessage,
            lastFailedQuestion: token.question,
          },
        };
      });
    },
    [],
  );

  const updateSessionState = useCallback(
    (updater: (prev: HandoverQaSessionState) => HandoverQaSessionState) => {
      const capturedScopeKey = effectiveScopeKey;
      const capturedGeneration = currentGeneration;
      if (!capturedScopeKey || !isScopeAligned) return;
      setScopedSession((prev) => {
        if (
          prev.scopeKey !== capturedScopeKey ||
          prev.generation !== capturedGeneration
        ) {
          return prev;
        }
        return {
          ...prev,
          state: updater(prev.state),
        };
      });
    },
    [effectiveScopeKey, isScopeAligned, currentGeneration],
  );

  const clearHistory = useCallback(() => {
    liveRef.current.activeTurnId = null;
    liveRef.current.generation += 1;
    setScopedSession((prev) => ({
      scopeKey: prev.scopeKey,
      generation: prev.generation + 1,
      activeTurnId: null,
      state: {
        ...createEmptyQaSessionState(),
        question: prev.state.question,
        lastConsumedPromptId: prev.state.lastConsumedPromptId,
      },
    }));
  }, []);

  const resetSessionState = useCallback(() => {
    liveRef.current.activeTurnId = null;
    liveRef.current.generation += 1;
    setScopedSession((prev) => ({
      scopeKey: prev.scopeKey,
      generation: prev.generation + 1,
      activeTurnId: null,
      state: createEmptyQaSessionState(),
    }));
  }, []);

  return {
    scopeKey: effectiveScopeKey,
    generation: currentGeneration,
    sessionState,
    beginTurn,
    completeTurn,
    failTurn,
    updateSessionState,
    clearHistory,
    resetSessionState,
  };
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
  organizationId,
  currentUserId,
  actorRole = "SUCCESSOR",
  sourceTitles,
  sourceCount,
  hasOnlyTaskNoteSources = false,
  queuedPrompt = null,
  onConsumeQueuedPrompt,
  compact = false,
  variant = "card",
  onJumpNotes,
  onJumpSources,
  session,
  sessionState,
  onSessionStateChange,
}: {
  projectId: string;
  handover: HandoverSummaryDto;
  organizationId?: string;
  currentUserId?: string;
  actorRole?: HandoverQaActorRole;
  sourceTitles?: Record<string, string>;
  sourceCount?: number;
  hasOnlyTaskNoteSources?: boolean;
  queuedPrompt?: { id: number; text: string; scopeKey: string } | null;
  onConsumeQueuedPrompt?: (promptId: number) => void;
  compact?: boolean;
  variant?: "card" | "chat";
  onJumpNotes?: () => void;
  onJumpSources?: () => void;
  session?: HandoverQaSessionController;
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
  const inputId = useId();
  const askMutation = useAskHandoverQuestionMutation(projectId, handover.id);
  const scopeKey = buildHandoverQaScopeKey(handover, {
    userId: currentUserId,
    organizationId,
    projectId,
    actorRole,
  });

  const hasController = Boolean(session);
  const hasLegacyControlledState =
    !hasController && Boolean(sessionState && onSessionStateChange);
  const uncontrolledSession = useScopedHandoverQaSession(
    scopeKey,
    !hasController && !hasLegacyControlledState,
  );
  const activeController = hasController ? session! : uncontrolledSession;

  const activeSession = hasLegacyControlledState
    ? sessionState!
    : activeController.sessionState;

  const updateSession = (
    updater: (prev: HandoverQaSessionState) => HandoverQaSessionState,
  ) => {
    if (hasLegacyControlledState) {
      onSessionStateChange!(updater);
      return;
    }
    activeController.updateSessionState(updater);
  };

  const clearHistory = () => {
    if (hasLegacyControlledState) {
      legacyGenerationRef.current += 1;
      legacyInFlightRef.current = false;
      onSessionStateChange!((prev) => ({
        ...createEmptyQaSessionState(),
        question: prev.question,
        lastConsumedPromptId: prev.lastConsumedPromptId,
      }));
      return;
    }
    activeController.clearHistory();
  };

  const activeScopeRef = useRef(scopeKey);
  const legacyGenerationRef = useRef(1);
  const legacyInFlightRef = useRef(false);
  const isDeparting = actorRole === "DEPARTING";
  const isCoordinator = actorRole === "COORDINATOR";
  const isSubmitting = activeSession.isSubmitting;
  const pendingQuestion = activeSession.pendingQuestion;
  const lastQueuedPromptIdRef = useRef<number | null>(null);
  const submitQuestionRef = useRef<(raw: string) => Promise<void>>(async () => {});
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeScopeRef.current !== scopeKey) {
      legacyGenerationRef.current += 1;
      legacyInFlightRef.current = false;
    }
    activeScopeRef.current = scopeKey;
    lastQueuedPromptIdRef.current = null;
  }, [scopeKey]);

  const { question, history, expandedSections, localError, lastFailedQuestion } =
    activeSession;

  const latestHistoryRef = useRef(history);
  latestHistoryRef.current = history;

  useEffect(() => {
    if (variant !== "chat") return;
    if (history.length === 0 && !pendingQuestion) return;
    chatEndRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [variant, history.length, pendingQuestion]);

  const buildConversationHistoryPayload = (): HandoverQuestionTurnDto[] => {
    const chronological = [...latestHistoryRef.current].reverse().slice(-4);
    const turns: HandoverQuestionTurnDto[] = [];
    for (const entry of chronological) {
      const userContent = entry.q.trim().slice(0, 2000);
      if (!userContent) continue;
      turns.push({ role: "user", content: userContent });
      const assistantRaw = entry.a.sections
        .map((section) => section.text.trim())
        .filter(Boolean)
        .join("\n\n")
        .trim();
      const assistantContent = (
        assistantRaw ||
        (entry.a.answerStatus === "INSUFFICIENT_EVIDENCE"
          ? t("statusInsufficient")
          : entry.a.message)
      )
        .trim()
        .slice(0, 2000);
      if (assistantContent) {
        turns.push({ role: "assistant", content: assistantContent });
      }
    }
    return turns.slice(-8);
  };

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || !handover.publishedRevisionId) {
      return;
    }
    const conversationHistory = buildConversationHistoryPayload();

    if (hasLegacyControlledState) {
      if (legacyInFlightRef.current || activeSession.isSubmitting) return;
      legacyInFlightRef.current = true;
      const requestScopeKey = scopeKey;
      const requestGeneration = legacyGenerationRef.current;
      onSessionStateChange!((prev) => ({
        ...prev,
        question: prev.question.trim() === trimmed ? "" : prev.question,
        pendingQuestion: trimmed,
        isSubmitting: true,
        localError: null,
        lastFailedQuestion: null,
      }));
      try {
        const res = await askMutation.mutateAsync({
          revisionId: handover.publishedRevisionId,
          assignmentVersion: handover.assignmentVersion,
          question: trimmed,
          ...(conversationHistory.length > 0
            ? { history: conversationHistory }
            : {}),
        });
        if (
          activeScopeRef.current !== requestScopeKey ||
          legacyGenerationRef.current !== requestGeneration
        ) {
          return;
        }
        onSessionStateChange!((prev) => ({
          ...prev,
          history: [{ q: trimmed, a: res.data }, ...prev.history].slice(
            0,
            MAX_HANDOVER_QA_HISTORY,
          ),
          question: prev.question.trim() === trimmed ? "" : prev.question,
          pendingQuestion: null,
          isSubmitting: false,
          localError: null,
          lastFailedQuestion: null,
        }));
      } catch (err) {
        if (
          activeScopeRef.current !== requestScopeKey ||
          legacyGenerationRef.current !== requestGeneration
        ) {
          return;
        }
        if (isAccessOrResourceUnavailableError(err)) {
          legacyGenerationRef.current += 1;
          onSessionStateChange!(() => ({
            ...createEmptyQaSessionState(),
            localError: extractHandoverErrorMessage(
              err,
              t("answerErrorFallback"),
            ),
          }));
        } else {
          onSessionStateChange!((prev) => ({
            ...prev,
            question: prev.question.trim() ? prev.question : trimmed,
            pendingQuestion: null,
            isSubmitting: false,
            localError: extractHandoverErrorMessage(
              err,
              t("answerErrorFallback"),
            ),
            lastFailedQuestion: trimmed,
          }));
        }
      } finally {
        if (
          activeScopeRef.current === requestScopeKey &&
          legacyGenerationRef.current === requestGeneration
        ) {
          legacyInFlightRef.current = false;
        }
      }
      return;
    }

    const token = activeController.beginTurn(trimmed);
    if (!token) {
      return;
    }

    try {
      const res = await askMutation.mutateAsync({
        revisionId: handover.publishedRevisionId,
        assignmentVersion: handover.assignmentVersion,
        question: trimmed,
        ...(conversationHistory.length > 0
          ? { history: conversationHistory }
          : {}),
      });
      activeController.completeTurn(token, res.data);
    } catch (err) {
      activeController.failTurn(
        token,
        extractHandoverErrorMessage(err, t("answerErrorFallback")),
        isAccessOrResourceUnavailableError(err),
      );
    }
  };
  submitQuestionRef.current = submitQuestion;

  useEffect(() => {
    if (
      !queuedPrompt ||
      queuedPrompt.scopeKey !== scopeKey ||
      !handover.publishedRevisionId ||
      isSubmitting ||
      lastQueuedPromptIdRef.current === queuedPrompt.id ||
      activeSession.lastConsumedPromptId === queuedPrompt.id
    ) {
      return;
    }
    lastQueuedPromptIdRef.current = queuedPrompt.id;
    onConsumeQueuedPrompt?.(queuedPrompt.id);
    const text = queuedPrompt.text.trim();
    if (!text) return;
    updateSession((prev) => ({
      ...prev,
      question: text,
      lastConsumedPromptId: queuedPrompt.id,
    }));
    void submitQuestionRef.current(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedPrompt?.id, scopeKey, isSubmitting, activeSession.lastConsumedPromptId]);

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

  const renderChatAnswer = (entry: { q: string; a: HandoverAnswerDto }) => {
    const isAnswered =
      entry.a.answerStatus === "ANSWERED" && entry.a.sections.length > 0;

    if (!isAnswered) {
      const fallbackAction =
        isDeparting || isCoordinator ? onJumpSources : onJumpNotes;
      const fallbackActionLabel = isDeparting
        ? t("chatInsufficientCtaDeparting")
        : isCoordinator
          ? t("chatInsufficientCtaCoordinator")
          : t("chatInsufficientCtaSuccessor");
      const insufficientGuideKey = isDeparting
        ? "chatInsufficientGuideDeparting"
        : isCoordinator
          ? "chatInsufficientGuideCoordinator"
          : "chatInsufficientGuideSuccessor";

      const hasCoverageWarning = Boolean(
        entry.a.warnings?.includes("AI_EVIDENCE_INCOMPLETE"),
      );

      return (
        <div className="space-y-2.5">
          <div className="rounded-xl border border-warning-200/80 bg-warning-50/60 p-3.5 text-sm leading-6 text-gray-800 dark:border-warning-500/25 dark:bg-warning-500/10 dark:text-gray-200">
            <p className="[overflow-wrap:anywhere]">
              {t(insufficientGuideKey)}
            </p>
            {fallbackAction && (
              <button
                type="button"
                onClick={fallbackAction}
                className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-warning-300/80 bg-white px-3 py-1.5 text-xs font-semibold text-warning-800 shadow-theme-xs transition-colors hover:bg-warning-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-warning-500/35 dark:bg-gray-900 dark:text-warning-300 dark:hover:bg-warning-500/15"
              >
                <span>{fallbackActionLabel}</span>
                <ArrowRightIcon
                  className="size-3.5 rtl:rotate-180"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
          {hasCoverageWarning && (
            <div className="flex flex-wrap items-center gap-1.5">
              <HandoverAiCoverageWarning
                variant="inline"
                warnings={entry.a.warnings}
                coverage={entry.a.coverage}
                projectId={projectId}
                sourceTitles={sourceTitles}
              />
            </div>
          )}
        </div>
      );
    }

    const uniqueSources = new Map<
      string,
      {
        title: string;
        version: string | number;
        href: string | null;
      }
    >();
    let hasPackageContext = false;

    for (const sec of entry.a.sections) {
      if (sec.groundedInPackageContext) {
        hasPackageContext = true;
      }
      for (const cit of sec.citations) {
        const key = `${cit.source.kind}:${cit.source.id}:${cit.source.version}`;
        if (uniqueSources.has(key)) continue;
        const resolvedTitle =
          sourceTitles?.[`${cit.source.kind}:${cit.source.id}`] ??
          sourceTitles?.[cit.source.id] ??
          `${formatHandoverSourceKind(cit.source.kind, localeCode)} #${formatShortId(cit.source.id)}`;
        uniqueSources.set(key, {
          title: resolvedTitle,
          version: cit.source.version,
          href: buildSourceWorkspaceHref(
            projectId,
            cit.source.kind,
            cit.source.id,
          ),
        });
      }
    }

    const sourceList = Array.from(uniqueSources.entries());
    const hasCoverageWarning = Boolean(
      entry.a.warnings?.includes("AI_EVIDENCE_INCOMPLETE"),
    );

    return (
      <div className="space-y-3">
        <div className="space-y-3">
          {entry.a.sections.map((sec, sIdx) => {
            const { title, body } = parseAndCleanSectionText(sec.text);
            return (
              <div key={sIdx} className="space-y-1.5">
                {entry.a.sections.length > 1 && title && (
                  <h4 className="text-xs font-semibold tracking-tight text-gray-900 dark:text-white">
                    {title}
                  </h4>
                )}
                <div className="text-sm leading-6 text-gray-800 [overflow-wrap:anywhere] dark:text-gray-200">
                  <MarkdownDocumentView markdown={body} compact />
                </div>
              </div>
            );
          })}
        </div>

        {(sourceList.length > 0 || hasPackageContext || hasCoverageWarning) && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-gray-100 pt-2.5 dark:border-gray-800/80">
            {(sourceList.length > 0 || hasPackageContext) && (
              <span className="me-1 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                {t("sourcesLabel")}:
              </span>
            )}
            {sourceList.map(([key, src]) =>
              src.href ? (
                <Link
                  key={key}
                  href={src.href}
                  title={src.title}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200/90 bg-gray-50/80 px-2.5 py-1 text-[11px] font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                >
                  <DocsIcon
                    className="size-3 shrink-0 text-brand-500 dark:text-brand-400"
                    aria-hidden="true"
                  />
                  <span className="max-w-[200px] truncate">{src.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-gray-400 tabular-nums dark:text-gray-500">
                    v{src.version}
                  </span>
                  <span aria-hidden="true" className="text-[10px] opacity-70">
                    ↗
                  </span>
                </Link>
              ) : (
                <span
                  key={key}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200/90 bg-gray-50/80 px-2.5 py-1 text-[11px] font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-200"
                >
                  <DocsIcon
                    className="size-3 shrink-0 text-brand-500 dark:text-brand-400"
                    aria-hidden="true"
                  />
                  <span className="max-w-[200px] truncate">{src.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-gray-400 tabular-nums dark:text-gray-500">
                    v{src.version}
                  </span>
                </span>
              ),
            )}
            {hasPackageContext && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-brand-200/70 bg-brand-50/60 px-2.5 py-1 text-[11px] font-medium text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300">
                <CheckCircleIcon
                  className="size-3 shrink-0"
                  aria-hidden="true"
                />
                <span>{t("packageContextSourceBadge")}</span>
              </span>
            )}
            {hasCoverageWarning && (
              <HandoverAiCoverageWarning
                variant="inline"
                warnings={entry.a.warnings}
                coverage={entry.a.coverage}
                projectId={projectId}
                sourceTitles={sourceTitles}
              />
            )}
          </div>
        )}
      </div>
    );
  };

  if (variant === "chat") {
    const chronologicalHistory = [...history].reverse();
    const chatStarterCards = isDeparting
      ? [
          {
            title: t("departingPrompt1Label"),
            prompt: t("departingPrompt1"),
            Icon: CheckCircleIcon,
          },
          {
            title: t("departingPrompt2Label"),
            prompt: t("departingPrompt2"),
            Icon: DocsIcon,
          },
          {
            title: t("departingPrompt3Label"),
            prompt: t("departingPrompt3"),
            Icon: ChatIcon,
          },
        ]
      : isCoordinator
        ? [
            {
              title: t("coordinatorPrompt1Label"),
              prompt: t("coordinatorPrompt1"),
              Icon: ClipboardListIcon,
            },
            {
              title: t("coordinatorPrompt2Label"),
              prompt: t("coordinatorPrompt2"),
              Icon: DocsIcon,
            },
            {
              title: t("coordinatorPrompt3Label"),
              prompt: t("coordinatorPrompt3"),
              Icon: ChatIcon,
            },
          ]
        : [
            {
              title: t("compactPrompt1Label"),
              prompt: t5("qaPrompt1"),
              Icon: ClipboardListIcon,
            },
            {
              title: t("compactPrompt2Label"),
              prompt: t5("qaPrompt2"),
              Icon: DocsIcon,
            },
            {
              title: t("compactPrompt3Label"),
              prompt: t5("qaPrompt3"),
              Icon: ArrowRightIcon,
            },
          ];

    const chatHeroTitleKey = isDeparting
      ? "chatHeroTitleDeparting"
      : isCoordinator
        ? "chatHeroTitleCoordinator"
        : "chatHeroTitle";
    const chatHeroSubtitleKey = isDeparting
      ? "chatHeroSubtitleDeparting"
      : isCoordinator
        ? "chatHeroSubtitleCoordinator"
        : "chatHeroSubtitle";
    const chatPlaceholderKey = isDeparting
      ? "compactPlaceholderDeparting"
      : isCoordinator
        ? "compactPlaceholderCoordinator"
        : "compactPlaceholder";

    return (
      <section
        data-qa-variant="chat"
        data-actor-role={actorRole}
        className={
          compact
            ? "flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
            : "flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-theme-xs lg:min-h-[calc(100dvh-13rem)] dark:border-gray-800 dark:bg-gray-900"
        }
      >
        {/* AI Chat Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 sm:px-5 dark:border-gray-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-200/70 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
            >
              <ShootingStarIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                {t("compactTitle")}
              </h2>
              <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                {t("compactSubtitle")}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {typeof sourceCount === "number" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200/80 bg-gray-50 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
                <DocsIcon
                  className="size-3.5 text-brand-500 dark:text-brand-400"
                  aria-hidden="true"
                />
                <span>
                  {t("chatSourcesPill", { count: String(sourceCount) })}
                </span>
              </span>
            )}
            {history.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="cursor-pointer rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
              >
                {t5("qaClearHistory")}
              </button>
            )}
          </div>
        </div>

        {/* Scrollable AI Chat Canvas */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          {hasOnlyTaskNoteSources && (
            <div
              role="status"
              className="mx-auto mb-5 flex max-w-3xl items-start gap-2.5 rounded-xl border border-warning-200 bg-warning-50/75 px-3.5 py-2.5 text-xs leading-5 text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300"
            >
              <AlertIcon
                className="mt-0.5 size-4 shrink-0 text-warning-600 dark:text-warning-400"
                aria-hidden="true"
              />
              <span>{t("taskNotesOnlyNotice")}</span>
            </div>
          )}

          {chronologicalHistory.length === 0 && !isSubmitting ? (
            /* Centered AI Chat Welcome Hero */
            <div className="mx-auto flex max-w-2xl flex-col items-center py-6 text-center sm:py-10">
              <span
                aria-hidden="true"
                className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 shadow-theme-xs ring-1 ring-brand-200/70 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
              >
                <ShootingStarIcon className="size-6" />
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-tight text-gray-900 sm:text-xl dark:text-white">
                {t(chatHeroTitleKey)}
              </h3>
              <p className="mt-1.5 max-w-lg text-xs leading-5 text-gray-500 sm:text-sm dark:text-gray-400">
                {t(chatHeroSubtitleKey)}
              </p>

              <div
                className={
                  compact
                    ? "mt-5 grid w-full grid-cols-1 gap-2.5"
                    : "mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-3"
                }
              >
                {chatStarterCards.map((card, idx) => {
                  const CardIcon = card.Icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        updateSession((prev) => ({
                          ...prev,
                          question: card.prompt,
                        }));
                        void submitQuestion(card.prompt);
                      }}
                      className="group flex cursor-pointer flex-col items-start gap-2 rounded-2xl border border-gray-200/90 bg-gray-50/50 p-3.5 text-start transition-all hover:border-brand-300 hover:bg-white hover:shadow-theme-xs disabled:opacity-50 dark:border-gray-800 dark:bg-gray-800/40 dark:hover:border-brand-500/40 dark:hover:bg-gray-800/80"
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"
                      >
                        <CardIcon className="size-3.5" />
                      </span>
                      <span className="text-xs font-semibold text-gray-900 dark:text-white">
                        {card.title}
                      </span>
                      <span className="line-clamp-2 text-[11px] leading-4 text-gray-500 dark:text-gray-400">
                        {card.prompt}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Chronological Chat Message Stream */
            <div className="mx-auto max-w-3xl space-y-6">
              {chronologicalHistory.map((entry, idx) => (
                <div key={`${idx}-${entry.q}`} className="space-y-4">
                  {/* Right-aligned User Message Bubble */}
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-ee-sm bg-brand-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-theme-xs [overflow-wrap:anywhere] dark:bg-brand-500">
                      {entry.q}
                    </div>
                  </div>

                  {/* Left-aligned AI Assistant Response */}
                  <article className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-200/70 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
                    >
                      <ShootingStarIcon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-gray-900 dark:text-white">
                          {t("compactTitle")}
                        </span>
                        {entry.a.answerStatus !== "ANSWERED" && (
                          <Badge color="warning" size="sm">
                            {t("statusInsufficient")}
                          </Badge>
                        )}
                      </div>
                      {renderChatAnswer(entry)}
                    </div>
                  </article>
                </div>
              ))}

              {isSubmitting && (
                <div className="space-y-4">
                  {pendingQuestion && (
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-ee-sm bg-brand-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-theme-xs [overflow-wrap:anywhere] dark:bg-brand-500">
                        {pendingQuestion}
                      </div>
                    </div>
                  )}
                  <div role="status" className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-200/70 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
                    >
                      <ShootingStarIcon className="size-4 animate-pulse" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-2 pt-1">
                      <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        {t("asking")}
                      </p>
                      <div className="h-3 w-3/4 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100 dark:bg-gray-800/70" />
                    </div>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          )}
        </div>

        {/* Bottom-Anchored Capsule Composer (AI Chat Style) */}
        <div className="border-t border-gray-100 bg-white/95 px-4 py-3.5 sm:px-6 dark:border-gray-800 dark:bg-gray-900/95">
          <form onSubmit={handleAsk} className="mx-auto max-w-3xl space-y-2">
            {localError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2 text-xs text-error-700 [overflow-wrap:anywhere] dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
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

            <div className="flex items-end gap-2 rounded-2xl border border-gray-300/90 bg-gray-50/70 p-2 shadow-theme-xs transition-all focus-within:border-brand-500 focus-within:bg-white focus-within:ring-3 focus-within:ring-brand-500/15 dark:border-gray-700 dark:bg-gray-800/70 dark:focus-within:border-brand-400 dark:focus-within:bg-gray-900">
              <label htmlFor={inputId} className="sr-only">
                {t("questionLabel")}
              </label>
              <textarea
                id={inputId}
                rows={compact ? 2 : 1}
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
                placeholder={t(chatPlaceholderKey)}
                className="max-h-36 min-h-9 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm leading-5 text-gray-900 placeholder:text-gray-500 focus:outline-none dark:text-white dark:placeholder:text-gray-400"
              />
              <button
                type="submit"
                aria-label={t("compactAskCta")}
                title={t("compactAskCta")}
                disabled={!question.trim() || isSubmitting}
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-brand-600 text-white shadow-theme-xs transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500 disabled:shadow-none dark:bg-brand-500 dark:hover:bg-brand-400 dark:disabled:bg-gray-700 dark:disabled:text-gray-400"
              >
                <ArrowUpIcon className="size-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-center text-[11px] text-gray-400 dark:text-gray-500">
              {t("chatComposerFootnote")}
            </p>
          </form>
        </div>
      </section>
    );
  }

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
              onClick={clearHistory}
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
            <label htmlFor={inputId} className="sr-only">
              {t("questionLabel")}
            </label>
            <textarea
              id={inputId}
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
