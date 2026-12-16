"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import AssistantMarkdownContent from "@/components/chat/AssistantMarkdownContent";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import {
  AlertIcon,
  ArrowRightIcon,
  ChatIcon,
  DocsIcon,
  LockIcon,
} from "@/icons";
import type {
  HandoverCopilotAskResponseDto,
  HandoverCopilotWorkspaceDto,
} from "@/lib/queries/handovers/handover-copilot.types";
import { useAskHandoverCopilotMutation } from "@/lib/queries/handovers/useHandoverCopilot";
import {
  buildHandoverReturnUrl,
  buildSourceWorkspaceHref,
  extractHandoverErrorMessage,
  formatHandoverSourceKind,
} from "../handover-ui.utils";

interface CopilotTurn {
  id: number;
  question: string;
  response: HandoverCopilotAskResponseDto;
}

export default function HandoverCopilotAskAi({
  userId,
  organizationId,
  projectId,
  workspace,
  localeCode,
  onJumpToWorkflow,
}: {
  userId: string;
  organizationId: string;
  projectId: string;
  workspace: HandoverCopilotWorkspaceDto;
  localeCode: string;
  onJumpToWorkflow?: () => void;
}) {
  const t = useTranslations("handoverCopilot.ask");
  const tRoot = useTranslations("handoverCopilot");
  const inputId = useId();
  const { context, capabilities, overview } = workspace;

  // Scope key guarantees immediate reset on user, org, project, handover, revision, or assignment change
  const scopeKey = [
    userId,
    organizationId,
    projectId,
    context.handoverId,
    context.publishedRevisionId ?? "none",
    String(context.assignmentVersion),
    context.copilotRole,
  ].join(":");

  const [sessionState, setSessionState] = useState<{
    scopeKey: string;
    question: string;
    turns: CopilotTurn[];
    localError: string | null;
  }>({
    scopeKey,
    question: "",
    turns: [],
    localError: null,
  });
  const question =
    sessionState.scopeKey === scopeKey ? sessionState.question : "";
  const turns = sessionState.scopeKey === scopeKey ? sessionState.turns : [];
  const localError =
    sessionState.scopeKey === scopeKey ? sessionState.localError : null;

  const scopeRef = useRef(scopeKey);
  const abortRef = useRef<AbortController | null>(null);
  const nextTurnIdRef = useRef(1);

  const askMutation = useAskHandoverCopilotMutation(
    projectId,
    context.handoverId,
  );

  // Abort in-flight requests whenever principal/org/project/handover/revision/assignment changes
  useEffect(() => {
    scopeRef.current = scopeKey;
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [scopeKey]);

  const setScopedQuestion = (nextQuestion: string) => {
    setSessionState((prev) =>
      prev.scopeKey === scopeKey
        ? { ...prev, question: nextQuestion }
        : {
            scopeKey,
            question: nextQuestion,
            turns: [],
            localError: null,
          },
    );
  };

  const setScopedError = (nextError: string | null) => {
    setSessionState((prev) =>
      prev.scopeKey === scopeKey
        ? { ...prev, localError: nextError }
        : {
            scopeKey,
            question: "",
            turns: [],
            localError: nextError,
          },
    );
  };

  const sourceTitleByKey = new Map<string, string>();
  for (const ev of overview.availableEvidence) {
    sourceTitleByKey.set(`${ev.kind}:${ev.id}`, ev.title);
    sourceTitleByKey.set(ev.id, ev.title);
  }
  const returnUrl = buildHandoverReturnUrl(projectId, context.handoverId, {
    section: "copilot",
  });

  const submitQuestion = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || !context.publishedRevisionId || !capabilities.canAskAi) {
      return;
    }
    setScopedError(null);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const capturedScope = scopeKey;

    const history = turns
      .slice(0, 4)
      .reverse()
      .flatMap((entry) => {
        const assistantText = entry.response.sections
          .map((s) => s.text.trim())
          .filter(Boolean)
          .join("\n\n")
          .slice(0, 2000);
        return [
          { role: "user" as const, content: entry.question.slice(0, 2000) },
          ...(assistantText
            ? [{ role: "assistant" as const, content: assistantText }]
            : []),
        ];
      });

    try {
      const res = await askMutation.mutateAsync({
        input: {
          revisionId: context.publishedRevisionId,
          assignmentVersion: context.assignmentVersion,
          question: trimmed,
          ...(history.length > 0 ? { history } : {}),
        },
        signal: controller.signal,
      });

      // Discard stale response if user switched handover/revision/assignment in-flight
      if (
        scopeRef.current !== capturedScope ||
        res.data.context.contextId !== context.handoverId ||
        res.data.context.contextRevision !== context.publishedRevisionId ||
        res.data.context.assignmentVersion !== context.assignmentVersion
      ) {
        return;
      }

      const id = nextTurnIdRef.current++;
      setSessionState((prev) => {
        const existingTurns = prev.scopeKey === capturedScope ? prev.turns : [];
        return {
          scopeKey: capturedScope,
          question: "",
          localError: null,
          turns: [
            { id, question: trimmed, response: res.data },
            ...existingTurns,
          ].slice(0, 15),
        };
      });
    } catch (err) {
      if (controller.signal.aborted || scopeRef.current !== capturedScope) {
        return;
      }
      setScopedError(extractHandoverErrorMessage(err, t("errorFallback")));
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  const starters = [t("starter1"), t("starter2"), t("starter3")];

  return (
    <section
      aria-label={t("heading")}
      className="min-w-0 space-y-4 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ChatIcon
              className="size-4.5 shrink-0 text-brand-600 dark:text-brand-400"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
              {t("heading")}
            </h2>
            <Badge color="light" size="sm">
              <span className="inline-flex items-center gap-1">
                <LockIcon className="size-3" aria-hidden="true" />
                <span>{tRoot("badgeReadOnly")}</span>
              </span>
            </Badge>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {context.copilotRole === "DEPARTING"
              ? t("departingPrivacyNote")
              : t("subtitle")}
          </p>
        </div>

        {turns.length > 0 && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              abortRef.current?.abort();
              setSessionState({
                scopeKey,
                question: "",
                turns: [],
                localError: null,
              });
            }}
          >
            {t("clearCta")}
          </Button>
        )}
      </div>

      {/* Question Input Form */}
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-gray-700 dark:text-gray-300"
        >
          {t("inputLabel")}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={inputId}
            type="text"
            value={question}
            onChange={(e) => setScopedQuestion(e.target.value)}
            placeholder={t("inputPlaceholder")}
            disabled={!capabilities.canAskAi || askMutation.isPending}
            maxLength={4000}
            className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-950 dark:text-white"
          />
          <Button
            type="submit"
            size="sm"
            variant="primary"
            disabled={
              !capabilities.canAskAi ||
              askMutation.isPending ||
              question.trim().length === 0
            }
            aria-busy={askMutation.isPending ? "true" : undefined}
          >
            {askMutation.isPending ? t("sending") : t("sendCta")}
          </Button>
        </div>

        {turns.length === 0 && capabilities.canAskAi && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {starters.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={askMutation.isPending}
                onClick={() => void submitQuestion(prompt)}
                className="cursor-pointer rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-start text-xs text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50/40 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-300 dark:hover:border-brand-500/40"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
      </form>

      {localError && (
        <p role="alert" className="text-xs text-error-600 dark:text-error-400">
          {localError}
        </p>
      )}

      {/* Conversation Turns (Rendered strictly via safe AssistantMarkdownContent — C05c) */}
      {turns.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-200 px-4 py-4 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
          {t("emptyHint")}
        </p>
      ) : (
        <div className="space-y-4">
          {turns.map((turn) => {
            const { response } = turn;
            return (
              <article
                key={turn.id}
                className="space-y-3 rounded-xl border border-gray-200/80 bg-gray-50/40 p-3.5 dark:border-gray-800 dark:bg-gray-800/20"
              >
                <p className="text-xs font-semibold text-gray-900 [overflow-wrap:anywhere] dark:text-white">
                  {turn.question}
                </p>

                {response.answerStatus === "ACTION_NOT_PERMITTED" ? (
                  <div className="rounded-xl border border-warning-200 bg-warning-50/60 p-3 text-xs text-warning-900 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-200">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertIcon className="size-4 shrink-0" aria-hidden="true" />
                      <span>{t("actionNotPermittedTitle")}</span>
                    </p>
                    <p className="mt-1">{response.message}</p>
                    {onJumpToWorkflow && response.suggestedActions.length > 0 && (
                      <div className="mt-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={onJumpToWorkflow}
                        >
                          <span>{t("actionNotPermittedCta")}</span>
                          <ArrowRightIcon
                            className="size-3.5 rtl:rotate-180"
                            aria-hidden="true"
                          />
                        </Button>
                      </div>
                    )}
                  </div>
                ) : response.revokedBySecurityGuard ? (
                  <div className="rounded-xl border border-error-200 bg-error-50/60 p-3 text-xs text-error-800 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-200">
                    <p className="font-semibold">{t("revokedTitle")}</p>
                    <p className="mt-1">{t("revokedBody")}</p>
                  </div>
                ) : response.sections.length === 0 ? (
                  <div className="rounded-xl border border-warning-200/80 bg-warning-50/50 p-3 text-xs text-warning-900 dark:border-warning-500/25 dark:bg-warning-500/10 dark:text-warning-200">
                    <p className="font-semibold">{t("insufficientTitle")}</p>
                    <p className="mt-1">{response.message}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {response.sections.map((section, idx) => (
                      <div
                        key={idx}
                        className="space-y-2 rounded-lg border border-gray-200/80 bg-white p-3 dark:border-gray-700 dark:bg-gray-900"
                      >
                        <AssistantMarkdownContent
                          content={section.text}
                          compact
                        />

                        {section.groundedInPackageContext &&
                          section.citations.length === 0 && (
                            <Badge color="light" size="sm">
                              {t("packageGroundedBadge")}
                            </Badge>
                          )}

                        {section.citations.length > 0 && (
                          <div className="border-t border-gray-100 pt-2 dark:border-gray-800">
                            <p className="mb-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                              {t("citationsHeading")}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {section.citations.map((cit, cIdx) => {
                                const title =
                                  sourceTitleByKey.get(
                                    `${cit.source.kind}:${cit.source.id}`,
                                  ) ??
                                  sourceTitleByKey.get(cit.source.id) ??
                                  formatHandoverSourceKind(
                                    cit.source.kind,
                                    localeCode,
                                  );
                                const href = buildSourceWorkspaceHref(
                                  projectId,
                                  cit.source.kind,
                                  cit.source.id,
                                  {
                                    version: cit.source.version,
                                    returnUrl,
                                  },
                                );
                                return href ? (
                                  <Link
                                    key={`${cit.source.id}-${cIdx}`}
                                    href={href}
                                    className="inline-flex items-center gap-1 rounded-md border border-brand-200/80 bg-brand-50/60 px-2 py-1 text-[11px] font-medium text-brand-700 hover:bg-brand-100/70 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300"
                                  >
                                    <DocsIcon
                                      className="size-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="max-w-[200px] truncate">
                                      {title}
                                    </span>
                                    <span className="font-mono tabular-nums">
                                      v{cit.source.version}
                                    </span>
                                  </Link>
                                ) : (
                                  <span
                                    key={`${cit.source.id}-${cIdx}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-100 px-2 py-1 text-[11px] font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                                  >
                                    <span>{title}</span>
                                    <span className="font-mono tabular-nums">
                                      v{cit.source.version}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
