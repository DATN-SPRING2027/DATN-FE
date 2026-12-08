"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type {
  HandoverParticipantView,
  SourceRefKind,
} from "@/lib/queries/handovers/handover.types";
import KnowledgeAvailabilityBadge from "@/components/common/KnowledgeAvailabilityBadge";
import Badge from "@/components/ui/badge/Badge";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BanCircleIcon,
  BookOpenIcon,
  ChevronDownIcon,
  ClipboardListIcon,
  DocsIcon,
  LockIcon,
  PencilIcon,
  SearchIcon,
} from "@/icons";
import { buildSourceWorkspaceHref } from "./handover-ui.utils";

type ParticipantSource = HandoverParticipantView["sources"][number];

const SEARCH_THRESHOLD = 6;

function renderSourceKindIcon(kind: SourceRefKind) {
  switch (kind) {
    case "TASK_NOTE":
      return <PencilIcon className="size-3.5" aria-hidden="true" />;
    case "WORK_REPORT":
      return <ClipboardListIcon className="size-3.5" aria-hidden="true" />;
    case "KNOWLEDGE_OBJECT":
      return <BookOpenIcon className="size-3.5" aria-hidden="true" />;
    case "PROJECT_DOCUMENT":
    default:
      return <DocsIcon className="size-3.5" aria-hidden="true" />;
  }
}

function getSourceIconTone(kind: SourceRefKind): string {
  switch (kind) {
    case "TASK_NOTE":
      return "bg-success-50 text-success-700 group-hover:bg-success-100 dark:bg-success-500/15 dark:text-success-300";
    case "WORK_REPORT":
      return "bg-warning-50 text-warning-700 group-hover:bg-warning-100 dark:bg-warning-500/15 dark:text-warning-300";
    case "KNOWLEDGE_OBJECT":
      return "bg-brand-50 text-brand-700 group-hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300";
    case "PROJECT_DOCUMENT":
    default:
      return "bg-gray-100 text-gray-600 group-hover:bg-brand-50 group-hover:text-brand-600 dark:bg-gray-800 dark:text-gray-300 dark:group-hover:bg-brand-500/15 dark:group-hover:text-brand-300";
  }
}

export default function HandoverSourcesCard({
  projectId,
  sources,
  driftedSourcesCount,
  revokedSourcesCount = 0,
  returnUrl = null,
  variant = "default",
  layout = "list",
  defaultVisibleCount = 6,
  onOpenAllSection,
}: {
  projectId: string;
  sources: readonly ParticipantSource[];
  driftedSourcesCount: number;
  revokedSourcesCount?: number;
  returnUrl?: string | null;
  variant?: "default" | "rail";
  layout?: "list" | "grid";
  defaultVisibleCount?: number;
  onOpenAllSection?: () => void;
}) {
  const t = useTranslations("handover.participant");
  const tPreflight = useTranslations("handover.preflight");
  const [expanded, setExpanded] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedKind, setSelectedKind] = useState<SourceRefKind | "ALL">(
    "ALL",
  );

  const kindCounts = useMemo(() => {
    const map = new Map<SourceRefKind, number>();
    for (const source of sources) {
      map.set(source.kind, (map.get(source.kind) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [sources]);

  const showKindFilters = kindCounts.length > 1;
  const singleKind = kindCounts.length === 1 ? kindCounts[0]![0] : null;
  const showSearch = sources.length > SEARCH_THRESHOLD;

  const filteredSources = useMemo(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    return sources.filter((source) => {
      if (selectedKind !== "ALL" && source.kind !== selectedKind) {
        return false;
      }
      if (!normalizedQuery) return true;
      return source.title.toLowerCase().includes(normalizedQuery);
    });
  }, [sources, selectedKind, searchTerm]);

  const isFiltering =
    selectedKind !== "ALL" || searchTerm.trim().length > 0;
  const shouldClamp =
    !expanded && !isFiltering && filteredSources.length > defaultVisibleCount;
  const visibleSources = shouldClamp
    ? filteredSources.slice(0, defaultVisibleCount)
    : filteredSources;
  const hiddenCount = filteredSources.length - visibleSources.length;

  const isRail = variant === "rail";
  const isGrid = layout === "grid";

  return (
    <section
      className={
        isRail || isGrid
          ? "min-w-0 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-gray-900"
          : "min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5 dark:border-gray-800 dark:bg-gray-900"
      }
    >
      {/* Header Row (inline search when in wide 2-col grid layout) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          {(isRail || isGrid) && (
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
            >
              <DocsIcon className="size-4" />
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("sources")}
              </h2>
              {sources.length > 0 && (
                <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                  {sources.length}
                </span>
              )}
              {isGrid && singleKind && sources.length > 0 && (
                <span className="inline-flex items-center rounded-md bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600 ring-1 ring-gray-200/80 dark:bg-gray-800/70 dark:text-gray-300 dark:ring-gray-700">
                  {t(`sourceKind.${singleKind}`)}
                </span>
              )}
              {driftedSourcesCount > 0 && (
                <Badge color="warning" size="sm">
                  {t("driftedSourcesCount", {
                    count: String(driftedSourcesCount),
                  })}
                </Badge>
              )}
              {revokedSourcesCount > 0 && (
                <Badge color="error" size="sm">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <BanCircleIcon className="size-3" aria-hidden="true" />
                    <span>
                      {t("revokedSourcesCount", {
                        count: String(revokedSourcesCount),
                      })}
                    </span>
                  </span>
                </Badge>
              )}
            </div>
            {(isRail || isGrid) && sources.length > 0 && (
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                {t("sourcesSubtitle")}
              </p>
            )}
          </div>
        </div>

        {/* Inline Controls on Grid Header */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isGrid && showSearch && (
            <div className="relative w-full sm:w-52">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-gray-400 dark:text-gray-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                aria-label={t("sourcesSearchAria")}
                placeholder={t("sourcesSearchPlaceholder")}
                className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-1.5 ps-8 pe-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800/70 dark:text-white dark:placeholder:text-gray-500 dark:focus:border-brand-500 dark:focus:bg-gray-900"
              />
            </div>
          )}

          {onOpenAllSection && sources.length > 0 && (
            <button
              type="button"
              onClick={onOpenAllSection}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-brand-300 dark:hover:bg-brand-500/15"
            >
              <span>{t("openSourcesSectionCta")}</span>
              <ArrowRightIcon
                className="size-3.5 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>

      {/* Stacked Search (for narrow rail) + Kind Filter Pills (when >= 2 kinds exist) */}
      {((!isGrid && showSearch) || showKindFilters) && (
        <div className="mt-3 space-y-2">
          {!isGrid && showSearch && (
            <div className="relative">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-gray-400 dark:text-gray-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                aria-label={t("sourcesSearchAria")}
                placeholder={t("sourcesSearchPlaceholder")}
                className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-1.5 ps-8 pe-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/15 focus:outline-none dark:border-gray-700 dark:bg-gray-800/70 dark:text-white dark:placeholder:text-gray-500 dark:focus:border-brand-500 dark:focus:bg-gray-900"
              />
            </div>
          )}

          {showKindFilters && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedKind("ALL")}
                className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium tabular-nums transition-colors ${
                  selectedKind === "ALL"
                    ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200/70 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                }`}
              >
                {t("sourcesFilterAll")} ({sources.length})
              </button>
              {kindCounts.map(([kind, count]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setSelectedKind(kind)}
                  className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium tabular-nums transition-colors ${
                    selectedKind === kind
                      ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200/70 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                  }`}
                >
                  {t(`sourceKind.${kind}`)} ({count})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* List / Grid or Empty State */}
      {sources.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-gray-200 px-3.5 py-3 text-xs text-gray-600 dark:border-gray-800 dark:text-gray-400">
          {t("noSources")}
        </p>
      ) : filteredSources.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-gray-200 px-3.5 py-3 text-xs text-gray-600 dark:border-gray-800 dark:text-gray-400">
          {t("sourcesNoMatches")}
        </p>
      ) : isGrid ? (
        /* Compact 2-Column File Card Grid (eliminates wide-column whitespace & repeated kind labels) */
        <>
          <ul className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {visibleSources.map((source) => {
              const availabilitySummary =
                source.knowledgeAvailability ??
                (source.knowledgeIndexState
                  ? { indexState: source.knowledgeIndexState }
                  : null);
              const isRevoked = availabilitySummary?.indexState === "REVOKED";
              const href = isRevoked
                ? null
                : buildSourceWorkspaceHref(projectId, source.kind, source.id, {
                    version:
                      source.kind === "PROJECT_DOCUMENT"
                        ? source.version
                        : undefined,
                    returnUrl,
                  });
              const displayTitle = isRevoked
                ? tPreflight("revokedSourceOpaqueLabel")
                : source.title;
              const showItemKindSubtitle = showKindFilters;
              return (
                <li
                  key={`${source.kind}:${source.id}:${source.version}`}
                  className="group flex min-w-0 items-center gap-2.5 rounded-xl border border-gray-200/80 bg-gray-50/50 px-3 py-2.5 transition-all hover:border-brand-300 hover:bg-white hover:shadow-theme-xs dark:border-gray-800 dark:bg-gray-800/35 dark:hover:border-brand-500/40 dark:hover:bg-gray-800/80"
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      isRevoked
                        ? "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-300"
                        : getSourceIconTone(source.kind)
                    }`}
                  >
                    {isRevoked ? (
                      <LockIcon className="size-3.5" aria-hidden="true" />
                    ) : (
                      renderSourceKindIcon(source.kind)
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    {href ? (
                      <Link
                        href={href}
                        title={displayTitle}
                        className="inline-flex max-w-full items-center gap-1 text-xs font-semibold text-gray-900 transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm dark:text-gray-100 dark:hover:text-brand-300"
                      >
                        <span className="truncate">{displayTitle}</span>
                        <ArrowUpRightIcon
                          className="size-3 shrink-0 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100 dark:text-gray-500"
                          aria-hidden="true"
                        />
                      </Link>
                    ) : (
                      <span
                        title={displayTitle}
                        className="block truncate text-xs font-semibold text-gray-900 sm:text-sm dark:text-gray-100"
                      >
                        {displayTitle}
                      </span>
                    )}
                    {showItemKindSubtitle && (
                      <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                        {t(`sourceKind.${source.kind}`)}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 text-xs">
                    {availabilitySummary && (
                      <KnowledgeAvailabilityBadge
                        availability={availabilitySummary}
                        variant="compact"
                        showReviewPill={false}
                      />
                    )}
                    <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-gray-700 ring-1 ring-gray-200/80 dark:bg-gray-900 dark:text-gray-300 dark:ring-gray-700">
                      v{source.version}
                    </span>
                    {source.isCurrent === false && !isRevoked && (
                      <Badge color="warning" size="sm">
                        {t("sourceDriftedBadge")}
                      </Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {!isFiltering && filteredSources.length > defaultVisibleCount && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-gray-200/80 bg-gray-50/70 px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                <span className="tabular-nums">
                  {expanded
                    ? t("sourcesShowLess")
                    : t("sourcesShowMore", { count: String(hiddenCount) })}
                </span>
                <ChevronDownIcon
                  className={`size-3.5 transition-transform duration-200 ${
                    expanded ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
          )}
        </>
      ) : (
        /* Compact Single-Column Rail List (ideal for narrow 4-col sticky sidebar) */
        <>
          <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-800/80">
            {visibleSources.map((source) => {
              const availabilitySummary =
                source.knowledgeAvailability ??
                (source.knowledgeIndexState
                  ? { indexState: source.knowledgeIndexState }
                  : null);
              const isRevoked = availabilitySummary?.indexState === "REVOKED";
              const href = isRevoked
                ? null
                : buildSourceWorkspaceHref(projectId, source.kind, source.id, {
                    version:
                      source.kind === "PROJECT_DOCUMENT"
                        ? source.version
                        : undefined,
                    returnUrl,
                  });
              const displayTitle = isRevoked
                ? tPreflight("revokedSourceOpaqueLabel")
                : source.title;
              return (
                <li
                  key={`${source.kind}:${source.id}:${source.version}`}
                  className="group flex min-w-0 items-center gap-2.5 py-2.5 first:pt-1 last:pb-1"
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      isRevoked
                        ? "bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-300"
                        : getSourceIconTone(source.kind)
                    }`}
                  >
                    {isRevoked ? (
                      <LockIcon className="size-3.5" aria-hidden="true" />
                    ) : (
                      renderSourceKindIcon(source.kind)
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    {href ? (
                      <Link
                        href={href}
                        title={displayTitle}
                        className="inline-flex max-w-full items-center gap-1 text-sm font-medium text-gray-900 transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-100 dark:hover:text-brand-300"
                      >
                        <span className="truncate">{displayTitle}</span>
                        <ArrowUpRightIcon
                          className="size-3 shrink-0 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100 dark:text-gray-500"
                          aria-hidden="true"
                        />
                      </Link>
                    ) : (
                      <span
                        title={displayTitle}
                        className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100"
                      >
                        {displayTitle}
                      </span>
                    )}
                    {showKindFilters && (
                      <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                        {t(`sourceKind.${source.kind}`)}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 text-xs">
                    {availabilitySummary && (
                      <KnowledgeAvailabilityBadge
                        availability={availabilitySummary}
                        variant="compact"
                        showReviewPill={false}
                      />
                    )}
                    <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                      v{source.version}
                    </span>
                    {source.isCurrent === false && !isRevoked && (
                      <Badge color="warning" size="sm">
                        {t("sourceDriftedBadge")}
                      </Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {!isFiltering && filteredSources.length > defaultVisibleCount && (
            <div className="mt-3 border-t border-gray-100 pt-2.5 dark:border-gray-800">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-gray-50 px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:bg-gray-800/70 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                <span className="tabular-nums">
                  {expanded
                    ? t("sourcesShowLess")
                    : t("sourcesShowMore", { count: String(hiddenCount) })}
                </span>
                <ChevronDownIcon
                  className={`size-3.5 transition-transform duration-200 ${
                    expanded ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
