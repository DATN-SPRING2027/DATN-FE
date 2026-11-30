"use client";

import {
  useMemo,
  useId,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  BarChart3,
  BookmarkPlus,
  Braces,
  Clock3,
  Columns3,
  Database,
  Filter,
  Search,
  Workflow,
  X,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import RagTraceDetailView from "./RagTraceDetailView";
import RagTraceRunCompare from "./RagTraceRunCompare";
import TracingWorkspace from "./TracingWorkspace";
import TraceTabRail from "./TraceTabRail";
import styles from "./RagTraceExplorer.module.css";
import { answeredTrace, trimmedTrace } from "./ragTrace.testFixtures";
import type { RagTraceDetail, RagTraceSpan } from "./ragTrace.types";

const sampleRequestId = "req_rag_knowledge_8217";

function identifyRun(
  base: RagTraceDetail,
  identity: {
    traceId: string;
    runId: string;
    startedAt: string;
    durationMs: number;
    requestId: string;
  },
): RagTraceDetail {
  return {
    ...base,
    spans: base.spans.map((span) =>
      span.kind === "request" && span.parentSpanId === null
        ? { ...span, durationMs: identity.durationMs }
        : span,
    ),
    trace: {
      ...base.trace,
      ...identity,
    },
  };
}

const sampleRuns = [
  identifyRun(trimmedTrace, {
    traceId: "trace_rag_q8217_02",
    runId: "run_4f09b",
    requestId: sampleRequestId,
    startedAt: "2026-11-28T10:42:36+07:00",
    durationMs: 1886,
  }),
  identifyRun(answeredTrace, {
    traceId: "trace_rag_q8217_01",
    runId: "run_6d31a",
    requestId: sampleRequestId,
    startedAt: "2026-11-28T10:39:12+07:00",
    durationMs: 1480,
  }),
];

type RootRow = {
  key: string;
  trace: RagTraceDetail;
  span?: RagTraceSpan;
};
type ExplorerTab = "observations" | "detail" | "compare";
type Scope = "traces" | "observations";
type QuickView = "all" | "no_answer" | "capture_gap" | "slow";
type StatusFacet = "all" | "answered" | "no_answer" | "capture_gap";
type Display = "table" | "chart";
type ChartMode = "latency" | "waterfall";
type TimeRange = "fixture" | "5m" | "1h";
type SortKey = "started" | "duration" | "name" | "status";
type SortDirection = "asc" | "desc";
type SavedView = {
  id: string;
  name: string;
  query: string;
  scope: Scope;
  quickView: QuickView;
  facet: StatusFacet;
  display: Display;
  chartMode?: ChartMode;
  timeRange: TimeRange;
  sortKey: SortKey;
  sortDirection: SortDirection;
};

const savedViewsStorageKey = "continuum.rag-trace-preview.saved-views.v1";
const savedViewsChangedEvent = "continuum:rag-trace-saved-views";

function subscribeToSavedViews(onChange: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("storage", onChange);
  window.addEventListener(savedViewsChangedEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(savedViewsChangedEvent, onChange);
  };
}

function readSavedViewsSnapshot() {
  try {
    return window.localStorage.getItem(savedViewsStorageKey) ?? "[]";
  } catch {
    return "[]";
  }
}

function readServerSavedViewsSnapshot() {
  return "[]";
}

function parseSavedViews(snapshot: string): SavedView[] {
  try {
    const parsed: unknown = JSON.parse(snapshot);
    return Array.isArray(parsed) ? parsed.filter(isSavedView) : [];
  } catch {
    return [];
  }
}

function persistSavedViews(views: SavedView[]) {
  try {
    window.localStorage.setItem(savedViewsStorageKey, JSON.stringify(views));
    window.dispatchEvent(new Event(savedViewsChangedEvent));
  } catch {
    // Local persistence is optional; the current view remains usable in memory.
  }
}

function rootStatus(trace: RagTraceDetail) {
  return trace.trace.answerStatus ?? trace.trace.runtimeState;
}

function rowStatus(row: RootRow) {
  return row.span?.status ?? rootStatus(row.trace);
}

function duration(row: RootRow) {
  return row.span?.durationMs ?? (row.span ? null : row.trace.trace.durationMs);
}

function startedAt(row: RootRow): number | null {
  const start = Date.parse(row.trace.trace.startedAt);
  if (!Number.isFinite(start)) return null;
  if (!row.span) return start;
  return row.span.startOffsetMs === null ? null : start + row.span.startOffsetMs;
}

function rowSearchText(row: RootRow) {
  const span = row.span;
  const evidence = row.trace.checkpoints.flatMap((checkpoint) =>
    checkpoint.items.map((item) => item.unitRef),
  );
  return [
    row.trace.trace.traceId,
    row.trace.trace.runId,
    row.trace.trace.requestId,
    span?.spanId,
    span?.kind,
    span?.reason,
    rowStatus(row),
    ...evidence,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function parseQuery(query: string) {
  return query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((term) => {
      const field = /^(status|name|latency|duration|trace|request|id):(.+)$/i.exec(
        term,
      );
      if (!field) return { field: "text", value: term.toLowerCase() };
      return {
        field: field[1].toLowerCase(),
        value: field[2].toLowerCase(),
      };
    });
}

function queryMatches(row: RootRow, query: string) {
  return parseQuery(query).every(({ field, value }) => {
    if (field === "text") return rowSearchText(row).includes(value);
    if (field === "status") return rowStatus(row).toLowerCase().includes(value);
    if (field === "name") {
      return (row.span?.kind ?? "request").toLowerCase().includes(value);
    }
    if (field === "trace") return row.trace.trace.traceId.toLowerCase().includes(value);
    if (field === "request") return row.trace.trace.requestId.toLowerCase().includes(value);
    if (field === "id") {
      return [row.trace.trace.traceId, row.trace.trace.requestId, row.span?.spanId]
        .filter(Boolean)
        .some((candidate) => candidate!.toLowerCase().includes(value));
    }
    if (field === "latency" || field === "duration") {
      const measured = duration(row);
      if (measured === null || measured === undefined) return false;
      const comparison = /^(>=|<=|>|<)(\d+(?:\.\d+)?)$/.exec(value);
      if (!comparison) return `${measured}`.includes(value);
      const threshold = Number(comparison[2]);
      return comparison[1] === ">"
        ? measured > threshold
        : comparison[1] === "<"
          ? measured < threshold
          : comparison[1] === ">="
            ? measured >= threshold
            : measured <= threshold;
    }
    return rowSearchText(row).includes(value);
  });
}

function matchesFacet(row: RootRow, facet: StatusFacet) {
  if (facet === "all") return true;
  if (facet === "capture_gap") return row.trace.trace.captureState !== "recorded";
  return rootStatus(row.trace) === facet;
}

function matchesQuickView(row: RootRow, quickView: QuickView) {
  if (quickView === "all") return true;
  if (quickView === "no_answer") return rootStatus(row.trace) === "no_answer";
  if (quickView === "capture_gap") return row.trace.trace.captureState !== "recorded";
  return (duration(row) ?? 0) > 1500;
}

function matchesTimeRange(
  row: RootRow,
  timeRange: TimeRange,
  newestTimestamp: number,
) {
  if (timeRange === "fixture") return true;
  const start = startedAt(row);
  if (start === null) return false;
  const limitMs = timeRange === "5m" ? 5 * 60 * 1000 : 60 * 60 * 1000;
  return start <= newestTimestamp && newestTimestamp - start <= limitMs;
}

function isSavedView(value: unknown): value is SavedView {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<SavedView>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    typeof candidate.query === "string" &&
    ["traces", "observations"].includes(candidate.scope ?? "") &&
    ["all", "no_answer", "capture_gap", "slow"].includes(candidate.quickView ?? "") &&
    ["all", "answered", "no_answer", "capture_gap"].includes(candidate.facet ?? "") &&
    ["table", "chart"].includes(candidate.display ?? "") &&
    (candidate.chartMode === undefined || ["latency", "waterfall"].includes(candidate.chartMode)) &&
    ["fixture", "5m", "1h"].includes(candidate.timeRange ?? "") &&
    ["started", "duration", "name", "status"].includes(candidate.sortKey ?? "") &&
    ["asc", "desc"].includes(candidate.sortDirection ?? "")
  );
}

export default function RagTraceExplorer({ navigation }: { navigation?: ReactNode }) {
  const t = useTranslations("platformConsole.ragTrace");
  const format = useFormatter();
  const explorerId = useId();
  const [workspaceTab, setWorkspaceTab] = useState<ExplorerTab>("observations");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [scope, setScope] = useState<Scope>("traces");
  const [quickView, setQuickView] = useState<QuickView>("all");
  const [facet, setFacet] = useState<StatusFacet>("all");
  const [display, setDisplay] = useState<Display>("chart");
  const [chartMode, setChartMode] = useState<ChartMode>("latency");
  const [timeRange, setTimeRange] = useState<TimeRange>("fixture");
  const [sortKey, setSortKey] = useState<SortKey>("started");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [showTraceColumn, setShowTraceColumn] = useState(true);
  const [selectedTraceId, setSelectedTraceId] = useState(
    sampleRuns[0].trace.traceId,
  );
  const [selectedSpanId, setSelectedSpanId] = useState<string>();
  const [baselineId, setBaselineId] = useState(sampleRuns[1].trace.traceId);
  const [candidateId, setCandidateId] = useState(sampleRuns[0].trace.traceId);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [savedViewName, setSavedViewName] = useState("");
  const savedViewsSnapshot = useSyncExternalStore(
    subscribeToSavedViews,
    readSavedViewsSnapshot,
    readServerSavedViewsSnapshot,
  );
  const savedViews = useMemo(
    () => parseSavedViews(savedViewsSnapshot),
    [savedViewsSnapshot],
  );

  const rootRows = useMemo<RootRow[]>(
    () =>
      [...sampleRuns]
        .sort(
          (left, right) =>
            new Date(right.trace.startedAt).getTime() -
            new Date(left.trace.startedAt).getTime(),
        )
        .map((trace) => ({ key: trace.trace.traceId, trace })),
    [],
  );
  const newestSampleTimestamp = Math.max(
    0,
    ...rootRows.flatMap((root) => [
      startedAt(root) ?? 0,
      ...root.trace.spans.map((span) => startedAt({ ...root, span }) ?? 0),
    ]),
  );

  const rows = useMemo(() => {
    const source =
      scope === "traces"
        ? rootRows
        : rootRows.flatMap((root) =>
            root.trace.spans.map((span) => ({
              key: `${root.key}:${span.spanId}`,
              trace: root.trace,
              span,
            })),
          );
    const filtered = source.filter(
      (row) =>
        queryMatches(row, submittedQuery) &&
        matchesFacet(row, facet) &&
        matchesQuickView(row, quickView) &&
        matchesTimeRange(row, timeRange, newestSampleTimestamp),
    );
    const sortValue = (row: RootRow) => {
      if (sortKey === "started") return startedAt(row);
      if (sortKey === "duration") return duration(row);
      if (sortKey === "name") return row.span?.kind ?? "request";
      return rowStatus(row);
    };
    return filtered.sort((left, right) => {
      const leftValue = sortValue(left);
      const rightValue = sortValue(right);
      if (leftValue == null && rightValue == null) return 0;
      if (leftValue === null || leftValue === undefined) return 1;
      if (rightValue === null || rightValue === undefined) return -1;
      const compared =
        typeof leftValue === "number" && typeof rightValue === "number"
          ? leftValue - rightValue
          : String(leftValue).localeCompare(String(rightValue));
      return compared * (sortDirection === "asc" ? 1 : -1);
    });
  }, [
    facet,
    newestSampleTimestamp,
    quickView,
    rootRows,
    scope,
    sortDirection,
    sortKey,
    submittedQuery,
    timeRange,
  ]);

  const facetCounts = useMemo(
    () => {
      const source =
        scope === "traces"
          ? rootRows
          : rootRows.flatMap((root) =>
              root.trace.spans.map((span) => ({
                key: `${root.key}:${span.spanId}`,
                trace: root.trace,
                span,
              })),
            );
      const matchingTraceIds = new Set(
        source
          .filter(
            (row) =>
              queryMatches(row, submittedQuery) &&
              matchesQuickView(row, quickView) &&
              matchesTimeRange(row, timeRange, newestSampleTimestamp),
          )
          .map((row) => row.trace.trace.traceId),
      );
      const matchingRuns = rootRows.filter((row) =>
        matchingTraceIds.has(row.trace.trace.traceId),
      );
      return {
        all: matchingRuns.length,
        answered: matchingRuns.filter(
          (row) => rootStatus(row.trace) === "answered",
        ).length,
        no_answer: matchingRuns.filter(
          (row) => rootStatus(row.trace) === "no_answer",
        ).length,
        capture_gap: matchingRuns.filter(
          (row) => row.trace.trace.captureState !== "recorded",
        ).length,
      };
    },
    [
      newestSampleTimestamp,
      quickView,
      rootRows,
      scope,
      submittedQuery,
      timeRange,
    ],
  );
  const selectedObservation = rows.find(
    (row) =>
      row.key ===
      (selectedSpanId
        ? `${selectedTraceId}:${selectedSpanId}`
        : selectedTraceId),
  ) ?? rows[0];
  const selectedTrace = selectedObservation?.trace;
  const selectedDuration = selectedObservation
    ? duration(selectedObservation)
    : selectedTrace?.trace.durationMs;

  function submitQuery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedQuery(query.trim());
  }

  function chooseRow(row: RootRow) {
    setSelectedTraceId(row.trace.trace.traceId);
    setSelectedSpanId(row.span?.spanId);
    if (scope === "observations") setScope("observations");
  }

  function chooseSort(nextKey: SortKey) {
    if (sortKey === nextKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextKey);
    setSortDirection(
      nextKey === "started" || nextKey === "duration" ? "desc" : "asc",
    );
  }

  function saveCurrentView(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = savedViewName.trim();
    if (!name) return;
    persistSavedViews([
      ...savedViews,
      {
        id: Date.now().toString(36),
        name,
        query: submittedQuery,
        scope,
        quickView,
        facet,
        display,
        chartMode,
        timeRange,
        sortKey,
        sortDirection,
      },
    ]);
    setSavedViewName("");
    setShowSaveForm(false);
  }

  function applySavedView(view: SavedView) {
    setQuery(view.query);
    setSubmittedQuery(view.query);
    setScope(view.scope);
    setQuickView(view.quickView);
    setFacet(view.facet);
    setDisplay(view.display);
    setChartMode(view.chartMode ?? "latency");
    setTimeRange(view.timeRange);
    setSortKey(view.sortKey);
    setSortDirection(view.sortDirection);
  }

  function openWorkspaceTab(next: ExplorerTab) {
    setWorkspaceTab(next);
    document.getElementById(`${explorerId}-tab-${next}`)?.focus();
  }

  function elapsed(value: number | null | undefined) {
    if (value == null) return t("notRecorded");
    return format.number(value >= 1000 ? value / 1000 : value, {
      style: "unit",
      unit: value >= 1000 ? "second" : "millisecond",
      unitDisplay: "short",
      maximumFractionDigits: value >= 1000 ? 2 : 3,
    });
  }

  const statusFacets: StatusFacet[] = ["all", "answered", "no_answer", "capture_gap"];
  const quickViews: QuickView[] = ["all", "no_answer", "capture_gap", "slow"];
  const rootScopeRows = rows.filter((row) => !row.span);
  const comparisonRows = [...rootScopeRows].sort(
    (left, right) =>
      new Date(right.trace.trace.startedAt).getTime() -
      new Date(left.trace.trace.startedAt).getTime(),
  );
  const compareAvailable = scope === "traces" && comparisonRows.length > 1;
  const baseline = comparisonRows.find((row) => row.key === baselineId) ?? comparisonRows[1];
  const candidate = comparisonRows.find((row) => row.key === candidateId && row.key !== baseline?.key) ?? comparisonRows.find((row) => row.key !== baseline?.key);
  const measuredDurations = rows.map(duration).filter((value): value is number => value !== null);
  const maxDuration = measuredDurations.length ? Math.max(...measuredDurations) : null;
  const timingFor = (row: RootRow) => {
    const start = row.span ? row.span.startOffsetMs : 0;
    const length = duration(row);
    return start !== null && start >= 0 && length !== null && length >= 0
      ? { start, length }
      : null;
  };
  const recordedTimings = rows.map(timingFor).filter((timing) => timing !== null);
  const timelineEnd = Math.max(1, ...recordedTimings.map(({ start, length }) => start + length));

  return (
    <TracingWorkspace
      category={t("observations.kicker")}
      title={t("observations.title")}
      description={t("observations.subtitle")}
      source={t("observations.sample")}
      sourceDetail={t("observations.sampleRange")}
      compact={workspaceTab !== "observations"}
      navigation={navigation}
    >

      <TraceTabRail
        id={explorerId}
        label={t("workspaceTabs.explorerLabel")}
        items={[
          { value: "observations", label: t("workspaceTabs.observationList") },
          { value: "detail", label: t("workspaceTabs.traceDetail"), disabled: !selectedTrace },
          { value: "compare", label: t("workspaceTabs.comparison"), disabled: !compareAvailable },
        ]}
        active={workspaceTab}
        onSelect={setWorkspaceTab}
      />

      <div id={`${explorerId}-panel-observations`} role="tabpanel" aria-labelledby={`${explorerId}-tab-observations`} hidden={workspaceTab !== "observations"} tabIndex={0} className={styles.workspacePanel}>
        <section className={styles.queryPanel} aria-label={t("observations.queryTitle")}>
          <form className={styles.queryForm} onSubmit={submitQuery}>
            <Search size={17} strokeWidth={1.8} aria-hidden="true" />
            <label className={styles.srOnly} htmlFor="rag-observations-query">
              {t("observations.queryLabel")}
            </label>
            <input
              id="rag-observations-query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("observations.queryPlaceholder")}
              autoComplete="off"
              spellCheck={false}
            />
            <kbd>↵</kbd>
            <button type="submit">{t("observations.runQuery")}</button>
          </form>
          <div className={styles.queryHint}>
            <span>{t("observations.queryHint")}</span>
            <span className={styles.queryExamples}>
              <code>status:no_answer</code>
              <code>name:retrieval</code>
              <code>latency:&gt;500</code>
            </span>
          </div>
        </section>

        {submittedQuery.trim() && (
          <div className={styles.queryChips} aria-label={t("observations.appliedFilters")}>
            <span>{t("observations.appliedFilters")}</span>
            {submittedQuery.split(/\s+/).filter(Boolean).map((term, index, terms) => (
              <button
                type="button"
                key={`${term}-${index}`}
                aria-label={t("observations.removeFilter", { filter: term })}
                onClick={() => {
                  const remaining = terms.filter((_, termIndex) => termIndex !== index).join(" ");
                  setQuery(remaining);
                  setSubmittedQuery(remaining);
                }}
              >
                <code>{term}</code><X size={11} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}

        <section className={styles.explorerBody} aria-label={t("observations.explorerLabel")}>
          <div className={styles.toolbar}>
            <nav className={styles.quickViews} aria-label={t("observations.savedViews")}>
              {quickViews.map((view) => (
                <button
                  key={view}
                  type="button"
                  data-active={quickView === view}
                  aria-pressed={quickView === view}
                  onClick={() => setQuickView(view)}
                >
                  {t(`observations.quickViews.${view}`)}
                  {view === "all" && <span>{facetCounts.all}</span>}
                </button>
              ))}
              {savedViews.length > 0 && <span className={styles.savedViewDivider} aria-hidden="true" />}
              {savedViews.map((view) => (
                <span className={styles.savedViewChip} key={view.id}>
                  <button type="button" onClick={() => applySavedView(view)}>
                    {view.name}
                  </button>
                  <button
                    type="button"
                    aria-label={t("observations.removeSavedView", { name: view.name })}
                    onClick={() => persistSavedViews(savedViews.filter((saved) => saved.id !== view.id))}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
              <button
                className={styles.saveViewButton}
                type="button"
                aria-expanded={showSaveForm}
                aria-controls="rag-trace-save-view"
                onClick={() => setShowSaveForm((open) => !open)}
              >
                <BookmarkPlus size={13} aria-hidden="true" />
                {t("observations.saveView")}
              </button>
            </nav>
            <div className={styles.scopeSwitch} role="group" aria-label={t("observations.scope")}>
              <button
                type="button"
                data-active={scope === "traces"}
                aria-pressed={scope === "traces"}
                onClick={() => {
                  setScope("traces");
                  setSelectedSpanId(undefined);
                }}
              >
                <Columns3 size={14} aria-hidden="true" />
                {t("observations.rootOnly")}
              </button>
              <button
                type="button"
                data-active={scope === "observations"}
                aria-pressed={scope === "observations"}
                onClick={() => setScope("observations")}
              >
                <Workflow size={14} aria-hidden="true" />
                {t("observations.allSteps")}
              </button>
            </div>
          </div>

          {showSaveForm && (
            <form className={styles.savedViewForm} id="rag-trace-save-view" onSubmit={saveCurrentView}>
              <label htmlFor="rag-trace-view-name">{t("observations.viewName")}</label>
              <input
                id="rag-trace-view-name"
                value={savedViewName}
                onChange={(event) => setSavedViewName(event.target.value)}
                maxLength={40}
                autoFocus
                required
              />
              <button type="submit" disabled={!savedViewName.trim()}>{t("observations.save")}</button>
              <button type="button" onClick={() => setShowSaveForm(false)}>{t("observations.cancel")}</button>
              <small>{t("observations.savedLocally")}</small>
            </form>
          )}

          <div className={styles.facetsAndDisplay}>
            <div className={styles.facets} aria-label={t("observations.statusFacets")}>
              <span className={styles.facetLabel}>
                <Filter size={13} aria-hidden="true" /> {t("observations.status")}
              </span>
              {statusFacets.map((item) => (
                <button
                  key={item}
                  type="button"
                  data-active={facet === item}
                  aria-pressed={facet === item}
                  onClick={() => setFacet(item)}
                >
                  {t(`observations.facets.${item}`)}
                  <span>{facetCounts[item]}</span>
                </button>
              ))}
            </div>
            <div className={styles.displaySwitch} role="group" aria-label={t("observations.display")}>
              <button
                type="button"
                data-active={display === "table"}
                aria-pressed={display === "table"}
                onClick={() => setDisplay("table")}
                aria-label={t("observations.table")}
              >
                <Columns3 size={15} aria-hidden="true" />
                <span>{t("observations.table")}</span>
              </button>
              <button
                type="button"
                data-active={display === "chart"}
                aria-pressed={display === "chart"}
                onClick={() => setDisplay("chart")}
                aria-label={t("observations.chart")}
              >
                <BarChart3 size={15} aria-hidden="true" />
                <span>{t("observations.chart")}</span>
              </button>
            </div>
          </div>

          <div className={styles.resultCaption}>
            <div>
              <span className={styles.resultGlyph} aria-hidden="true">
                <Database size={14} />
              </span>
              <strong>{format.number(rows.length)}</strong>
              <span>{t(scope === "traces" ? "observations.traceCount" : "observations.resultCount", { count: rows.length })}</span>
              <span className={styles.resultSeparator} aria-hidden="true" />
              <span>{t("observations.fixtureOnly")}</span>
            </div>
            <label className={styles.timeControl}>
              <Clock3 size={13} aria-hidden="true" />
              <span>{t("observations.timeRange.label")}</span>
              <select
                aria-label={t("observations.timeRange.label")}
                value={timeRange}
                onChange={(event) => setTimeRange(event.target.value as TimeRange)}
              >
                <option value="fixture">{t("observations.timeRange.fixture")}</option>
                <option value="1h">{t("observations.timeRange.1h")}</option>
                <option value="5m">{t("observations.timeRange.5m")}</option>
              </select>
            </label>
            {display === "table" && (
              <label className={styles.columnToggle}>
                <input
                  type="checkbox"
                  checked={showTraceColumn}
                  onChange={(event) => setShowTraceColumn(event.target.checked)}
                />
                <span>{t("observations.columns.trace")}</span>
              </label>
            )}
          </div>

          {rows.length > 0 ? (
            <div className={styles.resultsLayout}>
              <div className={styles.resultsPanel}>
                {display === "table" ? (
                  <div className={styles.tableScroll}>
                    <table
                      className={styles.observationTable}
                      role="table"
                      data-show-trace={showTraceColumn}
                      aria-label={t("observations.table")}
                    >
                      <thead role="rowgroup">
                        <tr role="row">
                          <th role="columnheader" scope="col" aria-sort={sortKey === "name" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                            <button className={styles.sortHeader} type="button" onClick={() => chooseSort("name")}>
                              {t("observations.columns.name")}<span aria-hidden="true">{sortKey === "name" ? (sortDirection === "asc" ? "↑" : "↓") : "↕"}</span>
                            </button>
                          </th>
                          <th role="columnheader" scope="col" aria-sort={sortKey === "started" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                            <button className={styles.sortHeader} type="button" onClick={() => chooseSort("started")}>
                              {t("observations.columns.started")}<span aria-hidden="true">{sortKey === "started" ? (sortDirection === "asc" ? "↑" : "↓") : "↕"}</span>
                            </button>
                          </th>
                          <th role="columnheader" scope="col" aria-sort={sortKey === "duration" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                            <button className={styles.sortHeader} type="button" onClick={() => chooseSort("duration")}>
                              {t("observations.columns.latency")}<span aria-hidden="true">{sortKey === "duration" ? (sortDirection === "asc" ? "↑" : "↓") : "↕"}</span>
                            </button>
                          </th>
                          <th role="columnheader" scope="col" aria-sort={sortKey === "status" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                            <button className={styles.sortHeader} type="button" onClick={() => chooseSort("status")}>
                              {t("observations.columns.status")}<span aria-hidden="true">{sortKey === "status" ? (sortDirection === "asc" ? "↑" : "↓") : "↕"}</span>
                            </button>
                          </th>
                          {showTraceColumn && <th role="columnheader" scope="col">{t("observations.columns.trace")}</th>}
                        </tr>
                      </thead>
                      <tbody role="rowgroup">
                        {rows.map((row) => {
                          const selected = row.key === selectedObservation?.key;
                          const status = rowStatus(row);
                          const started = startedAt(row);
                          const latency = duration(row);
                          return (
                            <tr role="row" key={row.key} data-selected={selected}>
                              <td role="cell">
                                <button
                                  type="button"
                                  className={styles.rowSelect}
                                  aria-pressed={selected}
                                  onClick={() => chooseRow(row)}
                                >
                                  <span className={styles.rowMarker} aria-hidden="true" />
                                  <span className={styles.rowName}>
                                    <strong>{row.span ? t(`span.${row.span.kind}`) : t("observations.rootName")}</strong>
                                    <small>{row.span?.spanId ?? row.trace.trace.requestId}</small>
                                  </span>
                                </button>
                              </td>
                              <td role="cell">
                                <span className={styles.startTime}>
                                  {started === null ? t("observations.unknownStart") : format.dateTime(new Date(started), {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    second: "2-digit",
                                    ...(row.span ? { fractionalSecondDigits: 3 as const } : {}),
                                  })}
                                </span>
                                <small className={styles.startDate}>
                                  {started === null ? null : format.dateTime(new Date(started), { month: "short", day: "2-digit" })}
                                </small>
                              </td>
                              <td role="cell" className={styles.latencyCell}>
                                {elapsed(latency)}
                                {latency !== null && maxDuration !== null && maxDuration > 0 && (
                                  <span className={styles.latencyMark} aria-hidden="true">
                                    <span style={{ inlineSize: `${(latency / maxDuration) * 100}%` }} />
                                  </span>
                                )}
                              </td>
                              <td role="cell">
                                <span className={styles.status} data-status={status}>
                                  <span aria-hidden="true" />
                                  {t(`status.${status}`)}
                                </span>
                              </td>
                              {showTraceColumn && <td role="cell">
                                <code className={styles.traceCode}>{row.trace.trace.traceId}</code>
                              </td>}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className={styles.chart} role="region" aria-label={chartMode === "latency" ? t("observations.chartDescription", { count: rows.length }) : t("observations.waterfallDescription")}>
                    <div className={styles.chartModes} role="group" aria-label={t("observations.chartModes")}>
                      <button type="button" aria-pressed={chartMode === "latency"} onClick={() => setChartMode("latency")}>{t("observations.latencyChart")}</button>
                      <button type="button" aria-pressed={chartMode === "waterfall"} onClick={() => setChartMode("waterfall")}>{t("observations.waterfallChart")}</button>
                    </div>
                    <div className={styles.chartSummary}>
                      {t("observations.measuredSummary", { measured: chartMode === "latency" ? measuredDurations.length : recordedTimings.length, total: rows.length })}
                    </div>
                    {chartMode === "latency" ? <>
                    <div className={styles.chartScale} aria-hidden="true">
                      <span>{t("observations.latencyAxis")}</span>
                      <span className={styles.chartTicks}>
                        {maxDuration !== null && <><span>{elapsed(0)}</span>{maxDuration > 0 && <><span>{elapsed(maxDuration / 2)}</span><span>{elapsed(maxDuration)}</span></>}</>}
                      </span>
                      <span />
                    </div>
                    <ol>
                      {rows.map((row) => {
                        const ms = duration(row);
                        const max = maxDuration && maxDuration > 0 ? maxDuration : 1;
                        return (
                          <li key={row.key}>
                            <button type="button" className={styles.durationRow} aria-pressed={row.key === selectedObservation?.key} onClick={() => chooseRow(row)} title={ms === null ? t("observations.unrecordedDuration") : elapsed(ms)}>
                              <span className={styles.chartLabel}>
                                <strong>{row.span ? t(`span.${row.span.kind}`) : row.trace.trace.runId}</strong>
                                <small>{row.trace.trace.traceId}</small>
                              </span>
                              <span className={styles.chartTrack}>
                                {ms !== null && <span className={styles.chartBar} style={{ inlineSize: `${(ms / max) * 100}%` }} />}
                              </span>
                              <span className={styles.chartValue}>{ms === null ? t("observations.unrecordedDuration") : elapsed(ms)}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                    <p>{t("observations.chartFooter")}</p>
                    </> : <div className={styles.chartTimeline}>
                      <p>{t("observations.waterfallHelp")}</p>
                      <div className={styles.timelineScale} aria-hidden="true">
                        <span>{t("observations.waterfallAxis")}</span>
                        <span className={styles.timelineTicks}>
                          <span>{elapsed(0)}</span><span>{elapsed(timelineEnd / 2)}</span><span>{elapsed(timelineEnd)}</span>
                        </span>
                        <span />
                      </div>
                      {recordedTimings.length === 0 && <p>{t("observations.waterfallNoData")}</p>}
                      <ol className={styles.timelineRows}>
                        {rows.map((row) => {
                          const timing = timingFor(row);
                          const range = timing ? `${elapsed(timing.start)} → ${elapsed(timing.start + timing.length)}` : t("observations.waterfallMissing");
                          return <li key={row.key}>
                            <button type="button" className={styles.timelineRow} aria-pressed={row.key === selectedObservation?.key} onClick={() => chooseRow(row)} title={range}>
                              <span className={styles.timelineLabel}>
                                <strong>{row.span ? t(`span.${row.span.kind}`) : t("observations.rootName")}</strong>
                                <small>{row.trace.trace.runId ?? row.trace.trace.traceId}</small>
                              </span>
                              <span className={styles.timelineTrack} aria-hidden="true">
                                {timing && <span className={styles.timelineBar} style={{ insetInlineStart: `${timing.start / timelineEnd * 100}%`, inlineSize: `${timing.length / timelineEnd * 100}%` }} />}
                              </span>
                              <span className={timing ? styles.timelineValue : styles.timelineMissing}>{range}</span>
                            </button>
                          </li>;
                        })}
                      </ol>
                    </div>}
                  </div>
                )}
                {compareAvailable && (
                  <div className={styles.tableFooter}>
                    <span>{sortKey === "started" && sortDirection === "desc" ? t("observations.sortedNewest") : ""}</span>
                    <button
                      type="button"
                      aria-controls={`${explorerId}-panel-compare`}
                      onClick={() => openWorkspaceTab("compare")}
                    >
                      <ArrowUpRight size={13} aria-hidden="true" />
                      {t("explorer.compare.toggle")}
                    </button>
                  </div>
                )}
              </div>

              <aside className={styles.peek} aria-label={t("observations.selectedObservation")}>
                {selectedTrace && selectedObservation ? (
                  <>
                    <div className={styles.peekTopline}>
                      <span>{t("observations.peekLabel")}</span>
                      <span className={styles.peekStatus} data-status={rowStatus(selectedObservation)}>
                        {t(`status.${rowStatus(selectedObservation)}`)}
                      </span>
                    </div>
                    <h2>{selectedObservation.span ? t(`span.${selectedObservation.span.kind}`) : t("observations.rootName")}</h2>
                    <code className={styles.peekId}>{selectedObservation.span?.spanId ?? selectedTrace.trace.traceId}</code>
                    <dl className={styles.peekStats}>
                      <div><dt>{t("observations.columns.latency")}</dt><dd>{elapsed(selectedDuration)}</dd></div>
                      <div><dt>{t("observations.outcome")}</dt><dd>{t(`status.${rootStatus(selectedTrace)}`)}</dd></div>
                      <div><dt>{t("observations.evidenceUnits")}</dt><dd>{format.number(new Set(selectedTrace.checkpoints.filter((checkpoint) => checkpoint.coverage !== "not_recorded").flatMap((checkpoint) => checkpoint.items.map((item) => item.unitRef))).size)}</dd></div>
                      {selectedObservation.span && (
                        <div className={styles.peekTrace}>
                          <dt>{t("observations.traceId")}</dt>
                          <dd><code>{selectedTrace.trace.traceId}</code></dd>
                        </div>
                      )}
                    </dl>
                    <div className={styles.peekCapture} data-capture={selectedTrace.trace.captureState}>
                      <span className={styles.captureMark} aria-hidden="true" />
                      <strong>{t(`captureState.${selectedTrace.trace.captureState}`)}</strong>
                    </div>
                    <button className={styles.openTrace} type="button" onClick={() => openWorkspaceTab("detail")}>
                      <Braces size={15} aria-hidden="true" />
                      {t("observations.openTrace")}
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <div className={styles.emptyPeek}>
                    <span><Database size={17} aria-hidden="true" /></span>
                    <strong>{t("observations.noSelection")}</strong>
                    <p>{t("observations.selectRow")}</p>
                  </div>
                )}
              </aside>
            </div>
          ) : (
            <div className={styles.emptyResults} role="status">
              <span><Search size={18} aria-hidden="true" /></span>
              <strong>{t("explorer.noMatchesTitle")}</strong>
              <p>{t("observations.emptyResults")}</p>
              <button type="button" onClick={() => { setQuery(""); setSubmittedQuery(""); setFacet("all"); setQuickView("all"); setTimeRange("fixture"); }}>
                {t("observations.clearFilters")}
              </button>
            </div>
          )}

        </section>

        <footer className={styles.provenance}>
          <span className={styles.provenanceIcon}><Database size={13} aria-hidden="true" /></span>
          <p>{t("observations.provenance")}</p>
        </footer>
      </div>

      <div id={`${explorerId}-panel-detail`} role="tabpanel" aria-labelledby={`${explorerId}-tab-detail`} hidden={workspaceTab !== "detail"} tabIndex={0}>
        {workspaceTab === "detail" && selectedTrace && (
          <RagTraceDetailView detail={selectedTrace} initialSpanId={selectedObservation?.span?.spanId} showSampleInvestigation />
        )}
      </div>

      <div id={`${explorerId}-panel-compare`} role="tabpanel" aria-labelledby={`${explorerId}-tab-compare`} hidden={workspaceTab !== "compare"} tabIndex={0} className={styles.workspacePanel}>
        {workspaceTab === "compare" && compareAvailable && baseline && candidate && (
          <div className={styles.comparison} id="rag-run-comparison">
            <div className={styles.compareControls}>
              <label>
                {t("explorer.compare.selectBaseline")}
                <select value={baseline.key} onChange={(event) => { if (event.target.value === candidate.key) setCandidateId(baseline.key); setBaselineId(event.target.value); }}>
                  {comparisonRows.map((row) => <option key={row.key} value={row.key}>{row.trace.trace.runId ?? row.key}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => { setBaselineId(candidate.key); setCandidateId(baseline.key); }}>{t("explorer.compare.swapRuns")}</button>
              <label>
                {t("explorer.compare.selectCandidate")}
                <select value={candidate.key} onChange={(event) => { if (event.target.value === baseline.key) setBaselineId(candidate.key); setCandidateId(event.target.value); }}>
                  {comparisonRows.map((row) => <option key={row.key} value={row.key}>{row.trace.trace.runId ?? row.key}</option>)}
                </select>
              </label>
            </div>
            <RagTraceRunCompare latest={candidate.trace} previous={baseline.trace} />
          </div>
        )}
      </div>
    </TracingWorkspace>
  );
}
