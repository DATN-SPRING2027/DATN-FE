"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import {
  ListFilter,
  MessageSquareText,
  MessagesSquare,
  Search,
} from "lucide-react";
import TraceTabRail from "./TraceTabRail";
import FormattedChatAnswer from "@/components/ai-chat/FormattedChatAnswer";
import { useFormatter, useTranslations } from "next-intl";
import { latestCheckpointForStage } from "./ragTraceView";
import type { RagTraceDetail, RagTraceEvidence } from "./ragTrace.types";
import styles from "./RagTraceInvestigation.module.css";

const tabs = ["retrieval", "answer", "conversation", "context"] as const;
export type InvestigationTab = (typeof tabs)[number];
type Tab = InvestigationTab;
const tabIcons = {
  retrieval: Search,
  answer: MessageSquareText,
  conversation: MessagesSquare,
  context: ListFilter,
};
const sourceKeys = {
  "E-42": "policy",
  "E-17": "lockout",
  "E-90": "checklist",
} as const;
type SourceId = string;
const history = [
  { key: "firstQuestion", role: "user", included: false },
  { key: "firstReply", role: "assistant", included: false },
  { key: "followUp", role: "user", included: true },
  { key: "followUpReply", role: "assistant", included: true },
] as const;

export default function RagTraceInvestigation({
  detail,
  active,
  tab: controlledTab,
  onTabChange,
  sample = false,
}: {
  detail: RagTraceDetail;
  active: boolean;
  sample?: boolean;
  tab?: InvestigationTab;
  onTabChange?: (tab: InvestigationTab) => void;
}) {
  const t = useTranslations("platformConsole.ragTrace.investigation");
  const trace = useTranslations("platformConsole.ragTrace");
  const format = useFormatter();
  const id = useId();
  const historyViewport = useRef<HTMLDivElement>(null);
  const readingViewport = useRef<HTMLElement>(null);
  const tracedMessage = useRef<HTMLLIElement>(null);
  const historyOffset = useRef<number | null>(null);
  const [localTab, setLocalTab] = useState<Tab>("retrieval");
  const tab = controlledTab ?? localTab;
  const embedded = controlledTab !== undefined;
  const [source, setSource] = useState<SourceId>();
  const answered = detail.trace.answerStatus === "answered";
  const content = detail.content;
  const searchCapture = content?.modelContext.retrieval;
  const generation = content?.modelContext.generation;
  const toolResponses =
    content?.modelContext.messages.filter(
      (message) => message.role === "tool",
    ) ?? [];
  const question =
    content?.question ?? (sample ? t("sample.question") : trace("notRecorded"));
  const answer =
    content?.answer ??
    (sample
      ? t(answered ? "sample.answer" : "sample.noAnswer")
      : trace("notRecorded"));
  const sources =
    content?.sources ??
    (sample
      ? Object.entries(sourceKeys).map(([unitRef, key]) => ({
          unitRef,
          title: t(`sample.sources.${key}.title`),
          excerpt: t(`sample.sources.${key}.excerpt`),
        }))
      : []);
  const messages =
    content?.messages ??
    (sample
      ? [
          ...history.map((item) => ({
            messageId: item.key,
            role: item.role,
            content: t(`sample.history.${item.key}`),
            traced: false,
          })),
          {
            messageId: "traced-question",
            role: "user" as const,
            content: question,
            traced: true,
          },
          {
            messageId: "traced-answer",
            role: "assistant" as const,
            content: answer,
            traced: true,
          },
        ]
      : []);
  const tracedUserId = messages.find(
    (message) => message.traced && message.role === "user",
  )?.messageId;
  const contextMessages =
    content?.modelContext.messages ??
    (sample
      ? history
          .filter((item) => item.included)
          .map((item) => ({
            role: item.role,
            content: t(`sample.history.${item.key}`),
          }))
      : []);
  const lastContextUser = contextMessages.findLastIndex(
    (message) => message.role === "user",
  );
  const contextRecorded = content
    ? content.modelContext.coverage !== "not_recorded"
    : sample;
  const retrieval = latestCheckpointForStage(detail, "retrieval_selected");
  const retrievalRecorded = retrieval && retrieval.coverage !== "not_recorded";
  const retrieved: RagTraceEvidence[] = retrievalRecorded
    ? [...retrieval.items]
        .filter((item) => item.disposition === "present")
        .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
    : sources.map((item) => ({
        unitRef: item.unitRef,
        disposition: "present" as const,
      }));
  const modelInput = latestCheckpointForStage(detail, "model_input");
  const modelSources = content
    ? content.modelContext.sources
    : modelInput?.coverage !== "not_recorded"
      ? (modelInput?.items ?? []).filter(
          (item) => item.disposition === "present",
        )
      : [];
  const citations = latestCheckpointForStage(detail, "final_citation");
  const selected =
    retrieved.find((item) => item.unitRef === source) ?? retrieved[0];
  const removals = [
    modelInput,
    latestCheckpointForStage(detail, "tool_pack"),
  ].flatMap((checkpoint) =>
    checkpoint?.coverage !== "not_recorded" ? (checkpoint?.items ?? []) : [],
  );
  function removalFor(unitRef: SourceId) {
    if (modelSources.some((item) => item.unitRef === unitRef)) return undefined;
    return removals.find(
      (item) => item.unitRef === unitRef && item.disposition === "removed",
    )?.reason;
  }
  const selectedRemoval = selected && removalFor(selected.unitRef);
  const selectedWasIncluded = modelSources.some(
    (item) => item.unitRef === selected?.unitRef,
  );

  function jumpToTracedMessage(animate = false) {
    const viewport = historyViewport.current;
    const message = tracedMessage.current;
    if (!viewport || !message) return;
    const top =
      viewport.scrollTop +
      message.getBoundingClientRect().top -
      viewport.getBoundingClientRect().top -
      viewport.clientTop;
    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
    if (animate && !reduceMotion)
      viewport.scrollTo({ top, behavior: "smooth" });
    else viewport.scrollTop = top;
  }

  useLayoutEffect(() => {
    const viewport =
      tab === "conversation"
        ? historyViewport.current
        : readingViewport.current;
    if (!active || !viewport) return;
    let frame = 0;
    function fitHistory() {
      if (!viewport) return;
      const available = Math.max(
        160,
        window.innerHeight - viewport.getBoundingClientRect().top - 24,
      );
      viewport.style.setProperty(
        "--reading-available-height",
        `${available}px`,
      );
    }
    function scheduleFit() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fitHistory);
    }
    fitHistory();
    if (tab === "conversation") {
      // Restore only after fitting so the browser clamps against the final viewport.
      if (historyOffset.current === null) jumpToTracedMessage();
      else viewport.scrollTop = historyOffset.current;
    }
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(scheduleFit);
    if (viewport.parentElement) observer?.observe(viewport.parentElement);
    window.addEventListener("resize", scheduleFit);
    window.addEventListener("scroll", scheduleFit, true);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", scheduleFit);
      window.removeEventListener("scroll", scheduleFit, true);
    };
  }, [active, tab, source]);

  function selectTab(next: Tab) {
    if (onTabChange) onTabChange(next);
    else {
      setLocalTab(next);
      document.getElementById(`${id}-tab-${next}`)?.focus();
    }
  }

  function openSource(unitRef: SourceId) {
    setSource(unitRef);
    selectTab("retrieval");
  }

  function sourceTitle(unitRef: SourceId) {
    return (
      sources.find((item) => item.unitRef === unitRef)?.title ??
      content?.modelContext.sources.find((item) => item.unitRef === unitRef)
        ?.title ??
      unitRef
    );
  }

  const recordedCitations =
    citations && citations.coverage !== "not_recorded"
      ? citations.items.flatMap((item) =>
          item.disposition === "present" && item.citationNumber != null
            ? [
                {
                  unitRef: item.unitRef,
                  number: item.citationNumber,
                },
              ]
            : [],
        )
      : [];
  const citationButtons = recordedCitations.map(({ unitRef, number }) => (
    <button
      key={unitRef}
      type="button"
      className={styles.citation}
      onClick={() => openSource(unitRef)}
      aria-label={t("openCitation", { number, title: sourceTitle(unitRef) })}
    >
      [{format.number(number)}]
    </button>
  ));

  function renderAssistantMessage(content: string, includeCitations = false) {
    return (
      <div className={styles.messageProse}>
        <FormattedChatAnswer
          content={content}
          citations={includeCitations ? recordedCitations : []}
          sessionCitations={[]}
          citationJumpAria={(label) => t("inspectCitation", { label })}
          onClickToken={(item) => {
            const citation =
              item.type === "document" &&
              recordedCitations.find(({ number }) => number === item.number);
            if (citation) openSource(citation.unitRef);
          }}
        />
        {includeCitations && recordedCitations.length > 0 && (
          <div className={styles.messageCitations}>{citationButtons}</div>
        )}
      </div>
    );
  }

  return (
    <section
      id="trace-investigation"
      data-embedded={embedded}
      className={styles.review}
      aria-labelledby={`${id}-heading`}
    >
      <h3 id={`${id}-heading`} className="sr-only">
        {t("title")}
      </h3>
      {!embedded && (
        <TraceTabRail
          id={id}
          label={t("title")}
          items={tabs.map((value) => {
            const Icon = tabIcons[value];
            return {
              value,
              label: t(`tabs.${value}`),
              icon: <Icon size={16} aria-hidden="true" />,
            };
          })}
          active={tab}
          onSelect={selectTab}
        />
      )}

      {!embedded &&
        tabs
          .filter((item) => item !== tab)
          .map((item) => (
            <div
              key={item}
              id={`${id}-panel-${item}`}
              role="tabpanel"
              aria-labelledby={`${id}-tab-${item}`}
              hidden
            />
          ))}
      <div
        key={tab}
        id={embedded ? undefined : `${id}-panel-${tab}`}
        role={embedded ? undefined : "tabpanel"}
        aria-labelledby={embedded ? undefined : `${id}-tab-${tab}`}
        className={styles.panel}
        tabIndex={0}
      >
        {tab === "retrieval" && (
          <>
            <div className={styles.query}>
              <span>{t(sample ? "query" : "question")}</span>
              <p>{sample ? t("sample.query") : question}</p>
            </div>
            {content && (
              <section
                className={styles.searchDiagnostics}
                aria-label={t("searchAttempts")}
              >
                <div className={styles.searchDiagnosticsHeader}>
                  <h4>{t("searchAttempts")}</h4>
                  {searchCapture?.sourceCount != null && (
                    <span data-empty={searchCapture.sourceCount === 0}>
                      {t("mountedSources", {
                        count: searchCapture.sourceCount,
                      })}
                    </span>
                  )}
                </div>
                {searchCapture?.sourceCount === 0 && (
                  <p className={styles.searchWarning}>{t("emptyScope")}</p>
                )}
                {searchCapture ? (
                  <>
                    {searchCapture.searches.length === 0 ? (
                      <p className={styles.muted}>{t("noSearchCalls")}</p>
                    ) : (
                      <ol className={styles.searchAttempts}>
                        {searchCapture.searches.map((search, index) => (
                          <li key={index}>
                            <div>
                              <code>{search.query}</code>
                              <strong>
                                {t("searchResults", {
                                  count: search.resultCount,
                                })}
                              </strong>
                            </div>
                            {search.reason &&
                              (search.reason !== "no_sources" ||
                                searchCapture.sourceCount !== 0) && (
                                <span>
                                  {t(
                                    search.reason === "no_sources"
                                      ? "emptyScope"
                                      : "emptyResults",
                                  )}
                                </span>
                              )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </>
                ) : (
                  <p className={styles.muted}>{t("searchCaptureMissing")}</p>
                )}
                {toolResponses.length > 0 && (
                  <details
                    className={styles.toolResponses}
                    open={!searchCapture}
                  >
                    <summary>
                      {t("toolResponses", { count: toolResponses.length })}
                    </summary>
                    {toolResponses.map((message, index) => (
                      <pre key={index}>{message.content}</pre>
                    ))}
                  </details>
                )}
              </section>
            )}
            {(retrieved.length > 0 || searchCapture?.sourceCount !== 0) && (
              <div
                className={styles.retrievalLayout}
                data-empty={retrieved.length === 0}
              >
                <div className={styles.sources}>
                  <h4>
                    {retrievalRecorded
                      ? t("retrieved", { count: retrieved.length })
                      : t("availableSources", { count: retrieved.length })}
                  </h4>
                  {!retrievalRecorded && (
                    <p className={styles.muted}>{t("retrievalUnavailable")}</p>
                  )}
                  {retrieved.length === 0 && (
                    <p className={styles.muted}>{t("noSources")}</p>
                  )}
                  <ul>
                    {retrieved.map((item) => (
                      <li key={item.unitRef}>
                        <button
                          type="button"
                          aria-label={t(
                            item.rank == null
                              ? "unrankedSource"
                              : "rankedSource",
                            {
                              rank:
                                item.rank == null
                                  ? ""
                                  : format.number(item.rank),
                              title: sourceTitle(item.unitRef),
                              reference: item.unitRef,
                            },
                          )}
                          aria-pressed={selected?.unitRef === item.unitRef}
                          onClick={() => setSource(item.unitRef)}
                        >
                          <span className={styles.rank}>
                            {item.rank == null ? "–" : format.number(item.rank)}
                          </span>
                          <span>
                            <strong>{sourceTitle(item.unitRef)}</strong>
                            <small>{item.unitRef}</small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                {selected && (
                  <article
                    ref={readingViewport}
                    className={styles.sourceDetail}
                    key={selected.unitRef}
                    tabIndex={0}
                  >
                    <p className={styles.sourceRef}>
                      <code>{selected.unitRef}</code>
                      {selected.versionRef && (
                        <code>{selected.versionRef}</code>
                      )}
                    </p>
                    <h4>{sourceTitle(selected.unitRef)}</h4>
                    <blockquote>
                      {sources.find((item) => item.unitRef === selected.unitRef)
                        ?.excerpt || trace("notRecorded")}
                    </blockquote>
                    {sample && Object.hasOwn(sourceKeys, selected.unitRef) && (
                      <div className={styles.reviewNote}>
                        <strong>{t("relevance")}</strong>
                        <p>
                          {t(
                            `sample.sources.${sourceKeys[selected.unitRef as keyof typeof sourceKeys]}.review`,
                          )}
                        </p>
                      </div>
                    )}
                    {(selectedRemoval || selectedWasIncluded) && (
                      <div
                        className={styles.sourceFate}
                        data-removed={Boolean(selectedRemoval)}
                      >
                        <div>
                          <strong>
                            {t(
                              selectedRemoval
                                ? "excludedFromContext"
                                : "includedInContext",
                            )}
                          </strong>
                          {selectedRemoval && (
                            <p>{trace(`reason.${selectedRemoval}`)}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          className={styles.textAction}
                          onClick={() => selectTab("context")}
                        >
                          {t("viewContext")}
                        </button>
                      </div>
                    )}
                  </article>
                )}
              </div>
            )}
          </>
        )}

        {tab === "answer" && (
          <div className={styles.answerLayout}>
            <div className={styles.answerBody}>
              <section
                ref={readingViewport}
                className={styles.readingViewport}
                aria-label={t("answerContent")}
                tabIndex={0}
              >
                <div className={styles.query}>
                  <span>{t("question")}</span>
                  <p>{question}</p>
                </div>
                <header className={styles.answerHeader}>
                  <h4>{t("response")}</h4>
                  <span data-outcome={answered ? "answered" : "no-answer"}>
                    {trace(
                      `status.${detail.trace.answerStatus ?? detail.trace.runtimeState}`,
                    )}
                  </span>
                </header>
                {renderAssistantMessage(answer, true)}
              </section>
            </div>
            <aside
              className={styles.answerReview}
              aria-label={t("reviewTitle")}
            >
              <h4>{t("reviewTitle")}</h4>
              {generation && (
                <section
                  className={styles.generationVerdict}
                  aria-label={t("generation.title")}
                  data-rejected={generation.gate === "no_claim_citations"}
                >
                  <strong>
                    {t(
                      generation.groundingRequired
                        ? `generation.${generation.gate}`
                        : "generation.notRequired",
                    )}
                  </strong>
                  <p>
                    {t(
                      !generation.groundingRequired
                        ? "generation.notRequiredDescription"
                        : generation.gate === "accepted"
                          ? "generation.acceptedDescription"
                          : generation.traceableCitationCount > 0
                            ? "generation.unmappedDescription"
                            : "generation.emptyDescription",
                    )}
                  </p>
                  <dl>
                    <div>
                      <dt>{t("generation.traceable")}</dt>
                      <dd>{generation.traceableCitationCount}</dd>
                    </div>
                    <div>
                      <dt>{t("generation.markers")}</dt>
                      <dd>{generation.citationMarkerCount}</dd>
                    </div>
                    <div>
                      <dt>{t("generation.mapped")}</dt>
                      <dd>{generation.mappedCitationCount}</dd>
                    </div>
                    <div>
                      <dt>{t("generation.draft")}</dt>
                      <dd>
                        {t("generation.characters", {
                          count: generation.draftCharacters,
                        })}
                      </dd>
                    </div>
                  </dl>
                  {generation.reason && (
                    <span className={styles.verdictReason}>
                      {t("generation.reason")} <code>{generation.reason}</code>
                    </span>
                  )}
                </section>
              )}
              {sample && (
                <p>
                  {t(
                    answered ? "sample.answerReview" : "sample.noAnswerReview",
                  )}
                </p>
              )}
              <p className={styles.muted}>{t("noScore")}</p>
              <div className={styles.reviewActions}>
                <button
                  type="button"
                  className={styles.textAction}
                  onClick={() => selectTab("conversation")}
                >
                  {t("seeConversation")}
                </button>
                <button
                  type="button"
                  className={styles.textAction}
                  onClick={() => selectTab("context")}
                >
                  {t("seeContext")}
                </button>
              </div>
            </aside>
          </div>
        )}

        {tab === "conversation" && (
          <section
            className={styles.conversation}
            aria-label={t("conversation")}
          >
            <div className={styles.conversationHeader}>
              <h4>{t("conversation")}</h4>
              <button
                type="button"
                className={styles.textAction}
                disabled={!tracedUserId}
                onClick={() => jumpToTracedMessage(true)}
              >
                {t("jumpToCurrentTurn")}
              </button>
            </div>
            {content?.conversationCoverage === "partial" && (
              <p className={styles.captureNotice} role="note">
                {t("historyPartial")}
              </p>
            )}
            <div
              ref={historyViewport}
              className={`${styles.readingViewport} ${styles.historyViewport}`}
              role="region"
              aria-label={t("scrollableHistory")}
              tabIndex={0}
              onScroll={(event) => {
                if (active)
                  historyOffset.current = event.currentTarget.scrollTop;
              }}
            >
              <ol className={styles.turns} aria-label={t("conversation")}>
                {messages.length === 0 && (
                  <li className={styles.muted}>
                    {t("conversationUnavailable")}
                  </li>
                )}
                {messages.map((message) => (
                  <li
                    key={message.messageId}
                    data-role={message.role}
                    data-current={message.traced}
                    ref={
                      message.messageId === tracedUserId
                        ? tracedMessage
                        : undefined
                    }
                  >
                    <div className={styles.messageLabel}>
                      {t(`roles.${message.role}`)}
                      {message.messageId === tracedUserId && (
                        <span className={styles.current}>
                          {t("currentTurn")}
                        </span>
                      )}
                    </div>
                    {message.role === "user" ? (
                      <p className={styles.userBubble}>{message.content}</p>
                    ) : (
                      renderAssistantMessage(
                        message.traced &&
                          message.role === "assistant" &&
                          content?.answer != null
                          ? content.answer
                          : message.content,
                        message.traced && message.role === "assistant",
                      )
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        {tab === "context" && (
          <section
            ref={readingViewport}
            className={`${styles.context} ${styles.readingViewport}`}
            aria-label={t("modelContext")}
            tabIndex={0}
          >
            <h4>{t("modelContext")}</h4>
            <p className={styles.muted}>{t("contextIntro")}</p>
            {!contextRecorded && (
              <p className={styles.unavailable}>{t("contextUnavailable")}</p>
            )}
            {contextRecorded && (
              <>
                <div className={styles.contextBlock}>
                  <h5>
                    {t(sample ? "priorMessages" : "capturedModelMessages")}
                  </h5>
                  <ul className={styles.includedTurns}>
                    {contextMessages.map((message, index) => {
                      const role =
                        message.role === "user" ||
                        message.role === "assistant" ||
                        message.role === "system" ||
                        message.role === "tool"
                          ? t(`roles.${message.role}`)
                          : message.role;
                      const label = `${t("messageNumber", { number: index + (sample ? 3 : 1) })} · ${role}`;
                      const body =
                        message.role === "assistant" ? (
                          renderAssistantMessage(message.content)
                        ) : (
                          <span className={styles.contextMessageText}>
                            {message.content}
                          </span>
                        );
                      return (
                        <li key={index}>
                          {content ? (
                            <details
                              className={styles.contextMessage}
                              open={
                                index === lastContextUser ||
                                (message.role === "tool" &&
                                  message.content.length < 1000)
                              }
                            >
                              <summary>
                                <strong>{label}</strong>
                                <span>
                                  {t("payloadChars", {
                                    count: message.content.length,
                                  })}
                                </span>
                              </summary>
                              <div>{body}</div>
                            </details>
                          ) : (
                            <>
                              <strong>{label}</strong>
                              {body}
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                {sample && (
                  <div className={styles.contextBlock}>
                    <h5>{t("currentQuestion")}</h5>
                    <p className={styles.contextQuestion}>{question}</p>
                  </div>
                )}
                <div className={styles.contextBlock}>
                  <h5>{t("documentExcerpts")}</h5>
                  {contextRecorded ? (
                    <>
                      {modelSources.length > 0 ? (
                        <ul className={styles.contextSources}>
                          {modelSources.map((item) => (
                            <li key={item.unitRef}>
                              <button
                                type="button"
                                className={styles.textAction}
                                onClick={() => openSource(item.unitRef)}
                              >
                                {sourceTitle(item.unitRef)}{" "}
                                <code>{item.unitRef}</code>
                              </button>
                              <p>
                                {("excerpt" in item
                                  ? item.excerpt
                                  : sources.find(
                                      (candidate) =>
                                        candidate.unitRef === item.unitRef,
                                    )?.excerpt) || trace("notRecorded")}
                              </p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className={styles.muted}>
                          {modelInput?.coverage === "complete" &&
                          !modelInput.items.some(
                            (item) => item.disposition === "present",
                          )
                            ? t("noModelEvidence")
                            : t("contextSourcesUnavailable")}
                        </p>
                      )}
                      {retrieved.some((item) => removalFor(item.unitRef)) && (
                        <ul className={styles.removals}>
                          {retrieved.flatMap((item) => {
                            const reason = removalFor(item.unitRef);
                            return reason
                              ? [
                                  <li key={item.unitRef}>
                                    <code>{item.unitRef}</code>{" "}
                                    {trace(`reason.${reason}`)}
                                  </li>,
                                ]
                              : [];
                          })}
                        </ul>
                      )}
                    </>
                  ) : (
                    <p className={styles.muted}>{trace("notRecorded")}</p>
                  )}
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </section>
  );
}
