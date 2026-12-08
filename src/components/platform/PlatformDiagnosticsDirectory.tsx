"use client";

import { lazy, Suspense, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api-client";
import styles from "./diagnostics/TraceDesk.module.css";
import explorerStyles from "./diagnostics/RagTraceExplorer.module.css";
import TracingWorkspace from "./diagnostics/TracingWorkspace";
import RagQualityOverview from "./diagnostics/RagQualityOverview";
import LiveRagTraceExplorer from "./diagnostics/LiveRagTraceExplorer";
import DiagnosticsOverview, { diagnosticsHref } from "./diagnostics/DiagnosticsOverview";
import { isReadAccessLost } from "./PlatformOperationsUi";
import PlatformRagTraceProvider from "./ui/PlatformRagTraceProvider";
import {
  safeRequestIdPattern,
  usePlatformRequestTraceQuery,
  type PlatformAuditEvent,
} from "@/lib/queries/platform/usePlatformOperations";
import type { PlatformOperationsViewModel } from "./usePlatformOperationsViewModel";

const RagTraceExplorer = lazy(() => import("./diagnostics/RagTraceExplorer"));

export default function PlatformDiagnosticsDirectory({
  model,
}: {
  model: PlatformOperationsViewModel;
}) {
  return (
    <PlatformRagTraceProvider>
      <PlatformDiagnosticsContent model={model} />
    </PlatformRagTraceProvider>
  );
}

function PlatformDiagnosticsContent({
  model,
}: {
  model: PlatformOperationsViewModel;
}) {
  const t = useTranslations("platformConsole.operations.traceDesk");
  const format = useFormatter();
  const { canReadDiagnostics } = model;
  const router = useRouter();
  const params = useSearchParams();
  const requestParam = params?.get("requestId") ?? "";
  const view = params?.get("view");
  const sample = view === "sample";
  const quality = view === "quality";
  const liveAudit = view === "live" || (!view && Boolean(requestParam));
  const requests = view === "requests" || (!view && !requestParam);
  const traceId = safeRequestIdPattern.test(requestParam) ? requestParam : "";
  const trace = usePlatformRequestTraceQuery(traceId, canReadDiagnostics && liveAudit);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const events = trace.data?.events ?? [];
  const selectedEvent =
    events.find((event) => event.eventId === selectedEventId) ?? events[0];

  function submitLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requestId = String(new FormData(event.currentTarget).get("requestId") ?? "").trim();
    if (!safeRequestIdPattern.test(requestId)) return;
    setSelectedEventId(null);
    if (requestId === traceId) void trace.refetch();
    else router.push(diagnosticsHref(requestId));
  }

  if (!canReadDiagnostics) {
    return (
      <div className={styles.page}>
        <div className={styles.accessNotice} role="status">
          <span className={styles.noticeGlyph} aria-hidden="true">
            !
          </span>
          <div>
            <strong>{t("accessTitle")}</strong>
            <p>{t("accessBody")}</p>
          </div>
        </div>
      </div>
    );
  }

  const queryHasError =
    trace.isError && (!trace.data || isReadAccessLost(trace.error));
  const traceNotFound = trace.error instanceof ApiError &&
    trace.error.code === "PLATFORM_REQUEST_TRACE_NOT_FOUND";

  const sourceNavigation = (
    <nav className={explorerStyles.sourceNavigation} aria-label={t("sourceNavigation")}>
      <Link href="/platform/diagnostics?view=requests" aria-current={requests ? "page" : undefined}>
        {t("requestsSource")}
      </Link>
      <Link href={diagnosticsHref(traceId, "live")} aria-current={liveAudit ? "page" : undefined}>
        {t("liveSource")}
      </Link>
      <Link href={diagnosticsHref(traceId, "quality")} aria-current={quality ? "page" : undefined}>
        {t("qualitySource")}
      </Link>
      <Link href={diagnosticsHref(traceId, "sample")} aria-current={sample ? "page" : undefined}>
        {t("sampleSource")}
      </Link>
    </nav>
  );

  if (requests) {
    return (
      <TracingWorkspace
        category={t("workspaceCategory")}
        title={t("requestsSource")}
        description={t("requestsDescription")}
        source={t("requestsSource")}
        sourceDetail={t("requestsSourceDetail")}
        compact={Boolean(params?.get("traceId"))}
        navigation={sourceNavigation}
      >
        <LiveRagTraceExplorer traceId={params?.get("traceId") ?? ""} enabled={canReadDiagnostics} />
      </TracingWorkspace>
    );
  }

  if (sample) {
    return (
      <Suspense fallback={<p role="status">{t("sampleLoading")}</p>}>
        <RagTraceExplorer navigation={sourceNavigation} />
      </Suspense>
    );
  }

  if (quality) {
    return (
      <TracingWorkspace
        category={t("workspaceCategory")}
        title={t("qualitySource")}
        description={t("qualityDescription")}
        source={t("benchmarkSource")}
        sourceDetail={t("benchmarkSourceDetail")}
        navigation={sourceNavigation}
      >
        <RagQualityOverview />
      </TracingWorkspace>
    );
  }

  return (
    <TracingWorkspace
      category={t("workspaceCategory")}
      title={t("title")}
      description={t("subtitle")}
      source={t("liveSource")}
      sourceDetail={t("liveSourceDetail")}
      navigation={sourceNavigation}
    >
      <div className={styles.workspace}>
        {traceId && (
          <Link className={styles.backLink} href={diagnosticsHref()}>
            <span aria-hidden="true">←</span> {t("backToRequests")}
          </Link>
        )}
        {requestParam && !traceId && (
          <div className={styles.errorState} role="alert">{t("invalidRequestId")}</div>
        )}
        <section className={explorerStyles.queryPanel} aria-label={t("lookupLabel")}>
          <form className={explorerStyles.queryForm} onSubmit={submitLookup}>
            <Search size={17} strokeWidth={1.8} aria-hidden="true" />
            <label className={explorerStyles.srOnly} htmlFor="trace-request-id">{t("lookupLabel")}</label>
            <input
              key={traceId}
              id="trace-request-id"
              name="requestId"
              defaultValue={traceId}
              maxLength={128}
              pattern="\s*[A-Za-z0-9._:\x2D]+\s*"
              required
              placeholder={t("placeholder")}
              autoComplete="off"
              spellCheck={false}
            />
            <kbd aria-hidden="true">↵</kbd>
            <button type="submit" disabled={trace.isFetching}>
              {trace.isFetching ? t("searching") : t("lookupAction")}
            </button>
          </form>
        </section>

        {!traceId && <DiagnosticsOverview model={model} />}

        <div className={styles.contractNote} role="note">
          <span className={styles.contractIcon} aria-hidden="true">
            i
          </span>
          <p>{t("liveCoverageNote")}</p>
        </div>

        {trace.data &&
          !isReadAccessLost(trace.error) &&
          (trace.isFetching || trace.isRefetchError) && (
            <div
              className={styles.refreshNotice}
              role="status"
              aria-live="polite"
            >
              <span className={styles.refreshDot} aria-hidden="true" />
              {trace.isFetching ? t("refreshing") : t("refreshFailed")}
              {trace.isRefetchError && (
                <button type="button" onClick={() => void trace.refetch()}>
                  {t("retry")}
                </button>
              )}
            </div>
          )}

        {trace.isPending && traceId && !trace.data ? (
          renderTraceLoading(t("loading"))
        ) : queryHasError ? (
          <div className={styles.errorState} role="alert">
            <span className={styles.errorGlyph} aria-hidden="true">
              !
            </span>
            <div>
              <strong>{t(traceNotFound ? "requestNotFound" : "errorTitle")}</strong>
              <p>
                {t(traceNotFound ? "requestNotFoundBody" : isReadAccessLost(trace.error) ? "accessLost" : "errorBody")}
              </p>
            </div>
            {!traceNotFound && (
              <button type="button" onClick={() => void trace.refetch()}>
                {t("retry")}
              </button>
            )}
          </div>
        ) : trace.data ? (
          renderTraceResult({
            requestId: trace.data.requestId,
            events,
            selectedEvent,
            truncated: trace.data.truncated,
            formatDate: (value) =>
              format.dateTime(new Date(value), {
                dateStyle: "medium",
                timeStyle: "medium",
              }),
            onSelect: setSelectedEventId,
          })
        ) : null}
      </div>
    </TracingWorkspace>
  );

  function renderTraceResult({
    requestId: resultRequestId,
    events: resultEvents,
    selectedEvent: resultSelectedEvent,
    truncated,
    formatDate,
    onSelect,
  }: {
    requestId: string;
    events: readonly PlatformAuditEvent[];
    selectedEvent: PlatformAuditEvent | undefined;
    truncated: boolean;
    formatDate: (value: string) => string;
    onSelect: (eventId: string) => void;
  }) {
    return (
      <div key={`result-${resultRequestId}`} className={styles.result}>
        <div className={styles.resultHeading}>
          <div>
            <div className={styles.resultKicker}>{t("resultKicker")}</div>
            <h3>{t("resultTitle")}</h3>
          </div>
          <div className={styles.resultMeta}>
            <span className={styles.requestPill} title={resultRequestId}>
              {resultRequestId}
            </span>
            <span className={styles.eventCount}>
              {t("eventCount", { count: resultEvents.length })}
            </span>
          </div>
        </div>

        {truncated && (
          <div className={styles.truncationNote} role="status">
            <span aria-hidden="true">↘</span>
            <p>{t("truncatedNote")}</p>
          </div>
        )}

        {resultEvents.length === 0 ? (
          <div className={styles.noEvents}>
            <div className={styles.noEventsGlyph} aria-hidden="true">
              ∅
            </div>
            <div>
              <strong>{t("noEventsTitle")}</strong>
              <p>{t("noEventsBody")}</p>
            </div>
          </div>
        ) : (
          <div className={styles.traceGrid}>
            <section
              className={styles.sequence}
              aria-labelledby="trace-sequence-title"
            >
              <div className={styles.sequenceHeader}>
                <div>
                  <span className={styles.panelOverline}>
                    {t("sequenceOverline")}
                  </span>
                  <h3 id="trace-sequence-title">{t("sequenceTitle")}</h3>
                </div>
                <span className={styles.sequenceLimit}>
                  {t("sequenceLimit")}
                </span>
              </div>
              <ol className={styles.eventList}>
                {resultEvents.map((event, index) => (
                  <li className={styles.eventItem} key={event.eventId}>
                    <button
                      type="button"
                      className={styles.eventButton}
                      data-selected={
                        resultSelectedEvent?.eventId === event.eventId
                      }
                      aria-current={
                        resultSelectedEvent?.eventId === event.eventId
                          ? "true"
                          : undefined
                      }
                      aria-label={t("eventAccessibleLabel", {
                        number: index + 1,
                        action: event.action,
                        resource: event.resourceType,
                      })}
                      onClick={() => onSelect(event.eventId)}
                    >
                      <span className={styles.eventRail} aria-hidden="true">
                        <span className={styles.eventNode} />
                      </span>
                      <span className={styles.eventContent}>
                        <span className={styles.eventTopline}>
                          <span className={styles.eventIndex}>
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <time
                            className={styles.eventTime}
                            dateTime={event.occurredAt}
                          >
                            {formatDate(event.occurredAt)}
                          </time>
                          <span className={styles.successTag}>
                            {t("success")}
                          </span>
                        </span>
                        <strong className={styles.eventAction}>
                          {event.action}
                        </strong>
                        <span className={styles.eventResource}>
                          <span>{event.resourceType}</span>
                          <span
                            className={styles.resourceSeparator}
                            aria-hidden="true"
                          >
                            /
                          </span>
                          <span className={styles.resourceId}>
                            {event.resourceId}
                          </span>
                        </span>
                      </span>
                      <span className={styles.eventChevron} aria-hidden="true">
                        ›
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className={styles.orderFootnote}>{t("orderFootnote")}</p>
            </section>

            {resultSelectedEvent &&
              renderEventInspector(resultSelectedEvent, formatDate)}
          </div>
        )}
      </div>
    );
  }

  function renderEventInspector(
    event: PlatformAuditEvent,
    formatDate: (value: string) => string,
  ) {
    return (
      <aside
        className={styles.inspector}
        aria-labelledby="event-inspector-title"
      >
        <div className={styles.inspectorTop}>
          <span className={styles.inspectorGlyph} aria-hidden="true">
            ⌁
          </span>
          <div>
            <span className={styles.panelOverline}>
              {t("inspectorOverline")}
            </span>
            <h3 id="event-inspector-title">{t("inspectorTitle")}</h3>
          </div>
          <span className={styles.inspectorResult}>{event.result}</span>
        </div>
        <div className={styles.selectedAction}>
          <span>{t("actionLabel")}</span>
          <strong>{event.action}</strong>
          <p>
            {event.resourceType}
            <span aria-hidden="true"> / </span>
            {event.resourceId}
          </p>
        </div>
        <dl className={styles.detailList}>
          {renderDetail(t("occurredAt"), formatDate(event.occurredAt))}
          {renderDetail(t("actor"), event.actorUserId)}
          {renderDetail(t("eventId"), event.eventId, true)}
          {renderDetail(t("scope"), event.scope)}
          {event.organizationId &&
            renderDetail(t("organization"), event.organizationId, true)}
          {event.reasonCode && renderDetail(t("reasonCode"), event.reasonCode)}
          {event.requestId &&
            renderDetail(t("requestId"), event.requestId, true)}
        </dl>
        {event.changedFields && event.changedFields.length > 0 && (
          <div className={styles.changedFields}>
            <span>{t("changedFields")}</span>
            <div>
              {event.changedFields.map((field) => (
                <code key={field}>{field}</code>
              ))}
            </div>
          </div>
        )}
        <div className={styles.inspectorFootnote}>
          <span aria-hidden="true">i</span>
          <p>{t("inspectorFootnote")}</p>
        </div>
      </aside>
    );
  }

  function renderDetail(label: string, value: string, mono = false) {
    return (
      <div className={styles.detail}>
        <dt>{label}</dt>
        <dd className={mono ? styles.mono : undefined}>{value || "—"}</dd>
      </div>
    );
  }

  function renderTraceLoading(label: string) {
    return (
      <div className={styles.loadingState} role="status" aria-busy="true">
        <span className={styles.srOnly}>{label}</span>
        <div className={styles.loadingSequence} aria-hidden="true">
          {[0, 1, 2, 3].map((item) => (
            <div className={styles.loadingRow} key={item}>
              <span />
              <div>
                <i />
                <i />
              </div>
            </div>
          ))}
        </div>
        <div className={styles.loadingInspector} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  }

}
