"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import {
  AlertCircleIcon,
  CalenderIcon,
  CheckCircleIcon,
  CheckLineIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FilePlusIcon,
  RefreshIcon,
  ShareIcon,
} from "@/icons";
import {
  useProjectTaskSummaryQuery,
  type BackendProjectTaskSummary,
} from "@/lib/queries/tasks/useTasks";
import { WorkPriorityLabel, WorkStatusBadge } from "./WorkStatusBadge";
import type { WorkItem, WorkPerson, WorkPriority } from "./work-types";

const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;
const PAGE_SIZE = 5;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

type BreakdownRow = Readonly<{
  id: string;
  label: string;
  count: number;
  barClass: string;
  dotClass: string;
  initials?: string;
}>;

const STATUS_META: Record<string, { barClass: string; dotClass: string }> = {
  DONE: { barClass: "bg-success-500", dotClass: "bg-success-500" },
  IN_PROGRESS: { barClass: "bg-brand-500", dotClass: "bg-brand-500" },
  IN_REVIEW: { barClass: "bg-theme-purple-500", dotClass: "bg-theme-purple-500" },
  BLOCKED: { barClass: "bg-error-500", dotClass: "bg-error-500" },
  TODO: { barClass: "bg-warning-500", dotClass: "bg-warning-500" },
  CANCELLED: { barClass: "bg-gray-400 dark:bg-gray-500", dotClass: "bg-gray-400 dark:bg-gray-500" },
};

const PRIORITY_META: Record<string, { barClass: string; dotClass: string }> = {
  HIGH: { barClass: "bg-error-500", dotClass: "bg-error-500" },
  MEDIUM: { barClass: "bg-warning-500", dotClass: "bg-warning-500" },
  LOW: { barClass: "bg-success-500", dotClass: "bg-success-500" },
};

const TYPE_META: Record<string, { barClass: string; dotClass: string }> = {
  TASK: { barClass: "bg-brand-500", dotClass: "bg-brand-500" },
  STORY: { barClass: "bg-success-500", dotClass: "bg-success-500" },
  BUG: { barClass: "bg-error-500", dotClass: "bg-error-500" },
};

const ASSIGNEE_COLORS = [
  { barClass: "bg-brand-500", dotClass: "bg-brand-500" },
  { barClass: "bg-success-500", dotClass: "bg-success-500" },
  { barClass: "bg-theme-purple-500", dotClass: "bg-theme-purple-500" },
  { barClass: "bg-warning-500", dotClass: "bg-warning-500" },
  { barClass: "bg-blue-light-500", dotClass: "bg-blue-light-500" },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function formatAsOfTimestamp(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function countByKey(
  entries: readonly { key: string | null; count: number }[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const entry of entries) {
    const key = entry.key ?? "__unassigned__";
    map.set(key, (map.get(key) ?? 0) + entry.count);
  }
  return map;
}

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parsePreviewDueTimestamp(raw: string): number {
  const trimmed = raw.trim();
  const match = DATE_ONLY_PATTERN.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    // Date-only deadlines remain on time through the end of that calendar day.
    return new Date(year, month, day, 23, 59, 59, 999).getTime();
  }
  return Date.parse(trimmed);
}

function computePreviewSummary(
  items: readonly WorkItem[],
): BackendProjectTaskSummary {
  const nowDate = new Date();
  const now = nowDate.getTime();
  const sevenDaysAgo = now - SEVEN_DAYS_MS;
  const endOfSevenDaysAhead = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate() + 7,
    23,
    59,
    59,
    999,
  ).getTime();

  const statusCounts = new Map<string, number>();
  const priorityCounts = new Map<string, number>();
  const typeCounts = new Map<string, number>();
  const assigneeCounts = new Map<string | null, number>();

  let completed = 0;
  let createdLast7Days = 0;
  let dueNext7Days = 0;
  let overdue = 0;

  for (const item of items) {
    statusCounts.set(item.status, (statusCounts.get(item.status) ?? 0) + 1);
    priorityCounts.set(item.priority, (priorityCounts.get(item.priority) ?? 0) + 1);
    typeCounts.set(item.type, (typeCounts.get(item.type) ?? 0) + 1);
    const assigneeKey =
      item.assignee?.id && item.assignee.id !== "unassigned"
        ? item.assignee.id
        : null;
    assigneeCounts.set(assigneeKey, (assigneeCounts.get(assigneeKey) ?? 0) + 1);

    if (item.status === "DONE") {
      completed += 1;
    }
    const createdTs = Date.parse(item.createdAt);
    if (!Number.isNaN(createdTs) && createdTs >= sevenDaysAgo && createdTs <= now) {
      createdLast7Days += 1;
    }
    if (
      item.dueDate &&
      item.status !== "DONE" &&
      (item.status as string) !== "CANCELLED"
    ) {
      const dueTs = parsePreviewDueTimestamp(item.dueDate);
      if (!Number.isNaN(dueTs)) {
        if (dueTs < now) overdue += 1;
        else if (dueTs <= endOfSevenDaysAhead) dueNext7Days += 1;
      }
    }
  }

  return {
    asOf: new Date(now).toISOString(),
    total: items.length,
    byStatus: Array.from(statusCounts, ([key, count]) => ({ key, count })),
    byPriority: Array.from(priorityCounts, ([key, count]) => ({ key, count })),
    byType: Array.from(typeCounts, ([key, count]) => ({ key, count })),
    byAssignee: Array.from(assigneeCounts, ([key, count]) => ({ key, count })).sort(
      (a, b) => b.count - a.count,
    ),
    overdue,
    dueNext7Days,
    completedLast7Days: completed,
    createdLast7Days,
  };
}

export default function WorkReportsView({
  projectId,
  items,
  people,
  isPreview = false,
  onOpenItem,
}: {
  projectId: string;
  items: readonly WorkItem[];
  people?: readonly WorkPerson[];
  isPreview?: boolean;
  onOpenItem: (item: WorkItem, trigger: HTMLButtonElement) => void;
}) {
  const t = useTranslations("work.reports");
  const workT = useTranslations("work");
  const commonT = useTranslations("common");
  const locale = useLocale();

  const [copiedLink, setCopiedLink] = useState(false);
  const [tablePriorityFilter, setTablePriorityFilter] = useState<WorkPriority | "ALL">("ALL");
  const [page, setPage] = useState(1);

  const shouldUseLiveSummary = !isPreview && OBJECT_ID_PATTERN.test(projectId);
  const summaryQuery = useProjectTaskSummaryQuery(shouldUseLiveSummary ? projectId : "");

  const previewSummary = useMemo(
    () => (shouldUseLiveSummary ? null : computePreviewSummary(items)),
    [items, shouldUseLiveSummary],
  );

  const summary = shouldUseLiveSummary ? summaryQuery.data : previewSummary;

  const peopleById = useMemo(() => {
    const map = new Map<string, WorkPerson>();
    for (const person of people ?? []) {
      map.set(person.id, person);
    }
    for (const item of items) {
      if (item.assignee?.id && item.assignee.id !== "unassigned" && !map.has(item.assignee.id)) {
        map.set(item.assignee.id, item.assignee);
      }
    }
    return map;
  }, [people, items]);

  const filteredItems = useMemo(
    () =>
      tablePriorityFilter === "ALL"
        ? items
        : items.filter((item) => item.priority === tablePriorityFilter),
    [items, tablePriorityFilter],
  );

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredItems.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  function handleCopyReportLink() {
    if (typeof window !== "undefined") {
      void navigator.clipboard?.writeText(window.location.href);
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  if (shouldUseLiveSummary && summaryQuery.isPending && !summaryQuery.data) {
    return (
      <section
        aria-label={t("sectionLabel")}
        aria-busy="true"
        role="status"
        className="min-w-0 space-y-5"
      >
        <span className="sr-only">{t("loading")}</span>
        <div className="h-16 animate-pulse rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-24 animate-pulse rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-48 animate-pulse rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
            />
          ))}
        </div>
      </section>
    );
  }

  if (shouldUseLiveSummary && summaryQuery.isError && !summaryQuery.data) {
    return (
      <section aria-label={t("sectionLabel")} className="min-w-0">
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error-200 bg-error-50 px-5 py-4 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("loadError")}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={summaryQuery.isFetching}
            aria-busy={summaryQuery.isFetching}
            onClick={() => void summaryQuery.refetch()}
          >
            {commonT("retry")}
          </Button>
        </div>
      </section>
    );
  }

  const total = summary?.total ?? 0;
  const statusMap = countByKey(summary?.byStatus ?? []);
  const priorityMap = countByKey(summary?.byPriority ?? []);
  const typeMap = countByKey(summary?.byType ?? []);

  const statusOrder = ["DONE", "IN_PROGRESS", "IN_REVIEW", "BLOCKED", "TODO"] as const;
  const statusRows: BreakdownRow[] = [
    ...statusOrder.map((key) => ({
      id: key,
      label: workT(`statuses.${key}`),
      count: statusMap.get(key) ?? 0,
      barClass: STATUS_META[key].barClass,
      dotClass: STATUS_META[key].dotClass,
    })),
    ...((statusMap.get("CANCELLED") ?? 0) > 0
      ? [
          {
            id: "CANCELLED",
            label: t("cancelledStatus"),
            count: statusMap.get("CANCELLED") ?? 0,
            barClass: STATUS_META.CANCELLED.barClass,
            dotClass: STATUS_META.CANCELLED.dotClass,
          },
        ]
      : []),
  ];

  const priorityRows: BreakdownRow[] = (["HIGH", "MEDIUM", "LOW"] as const).map(
    (key) => ({
      id: key,
      label: workT(`priorities.${key}`),
      count: priorityMap.get(key) ?? 0,
      barClass: PRIORITY_META[key].barClass,
      dotClass: PRIORITY_META[key].dotClass,
    }),
  );

  const typeRows: BreakdownRow[] = (["TASK", "STORY", "BUG"] as const).map(
    (key) => ({
      id: key,
      label: workT(`types.${key}`),
      count: typeMap.get(key) ?? 0,
      barClass: TYPE_META[key].barClass,
      dotClass: TYPE_META[key].dotClass,
    }),
  );

  const assigneeRows: BreakdownRow[] = [...(summary?.byAssignee ?? [])]
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count)
    .map((entry, index) => {
      const palette = ASSIGNEE_COLORS[index % ASSIGNEE_COLORS.length];
      if (!entry.key || entry.key === "unassigned") {
        const label = t("unassigned");
        return {
          id: "__unassigned__",
          label,
          count: entry.count,
          barClass: "bg-gray-400 dark:bg-gray-500",
          dotClass: "bg-gray-400 dark:bg-gray-500",
          initials: "—",
        };
      }
      const person = peopleById.get(entry.key);
      const label = person?.name ?? entry.key.slice(-6);
      return {
        id: entry.key,
        label,
        count: entry.count,
        barClass: palette.barClass,
        dotClass: palette.dotClass,
        initials: person?.initials ?? getInitials(label),
      };
    });

  const completedValue = summary?.completedLast7Days ?? 0;
  const createdValue = summary?.createdLast7Days ?? 0;
  const dueSoonValue = summary?.dueNext7Days ?? 0;
  const overdueValue = summary?.overdue ?? 0;

  return (
    <section
      aria-label={t("sectionLabel")}
      className="min-w-0 space-y-5"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200/90 bg-white px-5 py-4 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-gray-900 sm:text-base dark:text-white">
              {t("title")}
            </h2>
            <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 tabular-nums dark:bg-brand-500/15 dark:text-brand-300">
              {workT("workItemCount", { count: total })}
            </span>
            {!shouldUseLiveSummary && (
              <span className="inline-flex items-center rounded-full border border-warning-200 bg-warning-50 px-2 py-0.5 text-[11px] font-medium text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300">
                {workT("previewData")}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {t("subtitle")}
            {shouldUseLiveSummary && summary?.asOf ? (
              <span className="ms-2 tabular-nums text-gray-400 dark:text-gray-500">
                · {t("asOf", { time: formatAsOfTimestamp(summary.asOf, locale) })}
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {shouldUseLiveSummary && (
            <button
              type="button"
              onClick={() => void summaryQuery.refetch()}
              disabled={summaryQuery.isFetching}
              aria-busy={summaryQuery.isFetching}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
            >
              <RefreshIcon
                className={`h-3.5 w-3.5 shrink-0 ${summaryQuery.isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{summaryQuery.isFetching ? t("refreshing") : t("refresh")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyReportLink}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            {copiedLink ? (
              <>
                <CheckLineIcon className="h-3.5 w-3.5 shrink-0 text-success-600 dark:text-success-400" aria-hidden="true" />
                <span>{workT("linkCopied")}</span>
              </>
            ) : (
              <>
                <ShareIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{workT("shareSpace")}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Refetch Error Banner (never masked by empty state) */}
      {shouldUseLiveSummary && summaryQuery.isRefetchError && summaryQuery.data && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-xs font-medium text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("refreshError")}</span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={summaryQuery.isFetching}
            aria-busy={summaryQuery.isFetching}
            onClick={() => void summaryQuery.refetch()}
          >
            {commonT("retry")}
          </Button>
        </div>
      )}

      {total === 0 ? (
        <div
          role="status"
          className="rounded-xl border border-dashed border-gray-300 bg-gray-50/70 px-6 py-10 text-center dark:border-gray-700 dark:bg-gray-900/40"
        >
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
            {t("emptyTitle")}
          </h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {t("emptyDescription")}
          </p>
        </div>
      ) : (
        <>
          {/* 4 Live KPI Metric Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiMetricCard
              icon={<CheckCircleIcon className="h-5 w-5" aria-hidden="true" />}
              iconTone="bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300"
              value={numberFormatter.format(completedValue)}
              label={t("kpiCompletedLabel")}
              windowLabel={
                shouldUseLiveSummary
                  ? t("kpiCompletedWindow")
                  : t("kpiCompletedPreviewWindow")
              }
            />
            <KpiMetricCard
              icon={<FilePlusIcon className="h-5 w-5" aria-hidden="true" />}
              iconTone="bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
              value={numberFormatter.format(createdValue)}
              label={t("kpiCreatedLabel")}
              windowLabel={t("kpiCreatedWindow")}
            />
            <KpiMetricCard
              icon={<CalenderIcon className="h-5 w-5" aria-hidden="true" />}
              iconTone="bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-300"
              value={numberFormatter.format(dueSoonValue)}
              label={t("kpiDueSoonLabel")}
              windowLabel={t("kpiDueSoonWindow")}
            />
            <KpiMetricCard
              icon={<AlertCircleIcon className="h-5 w-5" aria-hidden="true" />}
              iconTone={
                overdueValue > 0
                  ? "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-300"
                  : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
              }
              value={numberFormatter.format(overdueValue)}
              valueTone={
                overdueValue > 0
                  ? "text-error-700 dark:text-error-300"
                  : undefined
              }
              label={t("kpiOverdueLabel")}
              windowLabel={t("kpiOverdueWindow")}
            />
          </div>

          {/* 4 Live Breakdown Cards (Status, Priority, Type, Assignee) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <BreakdownCard
              title={t("byStatusTitle")}
              total={total}
              rows={statusRows}
              emptyText={t("noBreakdownData")}
              formatCount={(count, percent) =>
                t("countAndPercent", {
                  count: numberFormatter.format(count),
                  percent,
                })
              }
            />
            <BreakdownCard
              title={t("byPriorityTitle")}
              total={total}
              rows={priorityRows}
              emptyText={t("noBreakdownData")}
              formatCount={(count, percent) =>
                t("countAndPercent", {
                  count: numberFormatter.format(count),
                  percent,
                })
              }
            />
            <BreakdownCard
              title={t("byTypeTitle")}
              total={total}
              rows={typeRows}
              emptyText={t("noBreakdownData")}
              formatCount={(count, percent) =>
                t("countAndPercent", {
                  count: numberFormatter.format(count),
                  percent,
                })
              }
            />
            <BreakdownCard
              title={t("byAssigneeTitle")}
              total={total}
              rows={assigneeRows}
              emptyText={t("noBreakdownData")}
              formatCount={(count, percent) =>
                t("countAndPercent", {
                  count: numberFormatter.format(count),
                  percent,
                })
              }
            />
          </div>

          {/* Paginated Work Items Table */}
          <div className="overflow-hidden rounded-xl border border-gray-200/90 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3.5 dark:border-gray-800">
              <h3 className="text-sm font-semibold text-gray-900 tabular-nums dark:text-white">
                {t("tableTitle", { count: filteredItems.length })}
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label={t("filterPriorityLabel")}
                  value={tablePriorityFilter}
                  onChange={(event) => {
                    setTablePriorityFilter(
                      event.target.value as WorkPriority | "ALL",
                    );
                    setPage(1);
                  }}
                  className="h-8 cursor-pointer rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 outline-none focus-visible:border-brand-400 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200"
                >
                  <option value="ALL">{workT("allPriorities")}</option>
                  <option value="HIGH">{workT("priorities.HIGH")}</option>
                  <option value="MEDIUM">{workT("priorities.MEDIUM")}</option>
                  <option value="LOW">{workT("priorities.LOW")}</option>
                </select>
                <span className="tabular-nums text-gray-500 dark:text-gray-400">
                  {t("pageOf", { page: safePage, total: totalPages })}
                </span>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-gray-200 px-2.5 font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <ChevronLeftIcon className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                  <span>{t("previousPage")}</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-gray-200 px-2.5 font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <span>{t("nextPage")}</span>
                  <ChevronRightIcon className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="bg-gray-50/80 dark:bg-gray-900/60">
                  <tr>
                    <th className="px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      {t("colKey")}
                    </th>
                    <th className="px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      {t("colSummary")}
                    </th>
                    <th className="px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      {t("colType")}
                    </th>
                    <th className="px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      {t("colStatus")}
                    </th>
                    <th className="px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      {t("colPriority")}
                    </th>
                    <th className="px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      {t("colAssignee")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {pageItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-xs text-gray-500 dark:text-gray-400"
                      >
                        {t("tableEmpty")}
                      </td>
                    </tr>
                  ) : (
                    pageItems.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                      >
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(event) =>
                              onOpenItem(item, event.currentTarget)
                            }
                            className="cursor-pointer font-semibold tabular-nums text-brand-600 hover:underline dark:text-brand-400"
                          >
                            {item.key}
                          </button>
                        </td>
                        <td className="max-w-xs truncate px-4 py-2.5 font-medium text-gray-900 dark:text-white/90">
                          {item.title}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-gray-600 dark:text-gray-300">
                          {workT(`types.${item.type}`)}
                        </td>
                        <td className="px-4 py-2.5">
                          <WorkStatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-2.5">
                          <WorkPriorityLabel priority={item.priority} />
                        </td>
                        <td className="px-4 py-2.5 text-xs text-gray-700 dark:text-gray-300">
                          {item.assignee.name}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function KpiMetricCard({
  icon,
  iconTone,
  value,
  valueTone,
  label,
  windowLabel,
}: {
  icon: React.ReactNode;
  iconTone: string;
  value: string;
  valueTone?: string;
  label: string;
  windowLabel: string;
}) {
  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-gray-200/90 bg-white p-4 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconTone}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
          {label}
        </p>
        <p
          className={`mt-0.5 text-xl font-bold leading-6 tabular-nums ${
            valueTone ?? "text-gray-900 dark:text-white"
          }`}
        >
          {value}
        </p>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
          {windowLabel}
        </p>
      </div>
    </div>
  );
}

function BreakdownCard({
  title,
  total,
  rows,
  emptyText,
  formatCount,
}: {
  title: string;
  total: number;
  rows: readonly BreakdownRow[];
  emptyText: string;
  formatCount: (count: number, percent: number) => string;
}) {
  const nonZeroRows = rows.filter((row) => row.count > 0);

  return (
    <div className="rounded-xl border border-gray-200/90 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold tracking-tight text-gray-900 dark:text-white">
          {title}
        </h3>
        <span className="text-xs font-medium tabular-nums text-gray-500 dark:text-gray-400">
          {total}
        </span>
      </div>

      {rows.length === 0 || total === 0 ? (
        <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
          {emptyText}
        </p>
      ) : (
        <>
          {/* Proportional stacked bar */}
          <div
            aria-hidden="true"
            className="mt-3.5 flex h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
          >
            {nonZeroRows.map((row) => (
              <span
                key={row.id}
                className={`h-full ${row.barClass}`}
                style={{ width: `${(row.count / total) * 100}%` }}
              />
            ))}
          </div>

          <ul className="mt-4 space-y-2.5">
            {rows.map((row) => {
              const percent = total > 0 ? Math.round((row.count / total) * 100) : 0;
              return (
                <li
                  key={row.id}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,1.1fr)_auto] items-center gap-3 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-2 text-gray-700 dark:text-gray-200">
                    {row.initials ? (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[10px] font-semibold text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                        {row.initials}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${row.dotClass}`}
                      />
                    )}
                    <span className="truncate font-medium">{row.label}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-2 min-w-0 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                  >
                    <span
                      className={`block h-full rounded-full ${row.barClass}`}
                      style={{ width: `${percent}%` }}
                    />
                  </span>
                  <span className="shrink-0 text-end font-semibold tabular-nums text-gray-900 dark:text-white">
                    {formatCount(row.count, percent)}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
