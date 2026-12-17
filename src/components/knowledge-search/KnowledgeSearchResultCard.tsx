"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  DocsIcon,
  FileIcon,
  SparkleIcon,
  TaskIcon,
} from "@/icons";
import { buildTaskHref } from "@/lib/navigation/context-links";
import type { KnowledgeSearchItem } from "@/lib/queries/knowledge-search/knowledge-search.types";
import {
  buildKnowledgeSearchAiChatHref,
  splitHighlightedSnippet,
} from "./knowledge-search.utils";

export interface KnowledgeSearchResultCardProps {
  readonly item: KnowledgeSearchItem;
  readonly query: string;
  readonly projectId: string;
  readonly returnUrl: string;
  readonly isOpeningSource: boolean;
  readonly openSourceError: string | null;
  readonly onOpenSource: (item: KnowledgeSearchItem) => void;
  readonly onInspectSection: (item: KnowledgeSearchItem) => void;
}

function stripLeadingDuplicateTitle(
  text: string,
  title: string,
  versionNo: number | null,
): string {
  const trimmed = text.trim();
  const cleanTitle = title.trim();
  if (!trimmed || !cleanTitle) return trimmed;

  const versionPrefix =
    versionNo !== null ? `${cleanTitle} (v${versionNo})` : "";
  if (
    versionPrefix &&
    trimmed.toLowerCase().startsWith(versionPrefix.toLowerCase())
  ) {
    const rest = trimmed
      .slice(versionPrefix.length)
      .replace(/^[\s>·:\-–—]+/u, "")
      .trim();
    if (rest) return rest;
  }
  if (trimmed.toLowerCase().startsWith(cleanTitle.toLowerCase())) {
    const rest = trimmed
      .slice(cleanTitle.length)
      .replace(/^[\s>·:\-–—]+/u, "")
      .trim();
    if (rest) return rest;
  }
  return trimmed;
}

export default function KnowledgeSearchResultCard({
  item,
  query,
  projectId,
  returnUrl,
  isOpeningSource,
  openSourceError,
  onOpenSource,
  onInspectSection,
}: KnowledgeSearchResultCardProps) {
  const t = useTranslations("knowledgeSearch");
  const tShared = useTranslations("aiShared");

  const rawLocator = item.sectionPath || item.heading || "";
  const locatorText = stripLeadingDuplicateTitle(
    rawLocator,
    item.title,
    item.versionNo,
  );
  const cleanedSnippet = stripLeadingDuplicateTitle(
    item.snippet,
    item.title,
    item.versionNo,
  );
  const snippetSegments = splitHighlightedSnippet(cleanedSnippet, query);

  const aiChatHref = buildKnowledgeSearchAiChatHref(
    item.navigation.aiChatContextRef,
    returnUrl,
  );
  const taskHref =
    item.navigation.canOpenTask && item.relatedTaskId
      ? buildTaskHref({
          projectId,
          taskId: item.relatedTaskId,
          returnUrl,
        })
      : null;

  const pageLabel =
    item.pageFrom !== null
      ? item.pageTo !== null && item.pageTo !== item.pageFrom
        ? t("results.pageRange", { from: item.pageFrom, to: item.pageTo })
        : t("results.pageSingle", { page: item.pageFrom })
      : null;

  return (
    <article
      data-testid={`knowledge-search-result-${item.rank}`}
      className="px-4 py-3.5 transition-colors hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
    >
      {/* Row 1: Clickable Title + quiet Source Type & Exact Version */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-x-3">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          {item.sourceType === "WORK_REPORT" ? (
            <FileIcon
              className="mt-0.5 size-4 shrink-0 text-gray-400 dark:text-gray-500"
              aria-hidden="true"
            />
          ) : (
            <DocsIcon
              className="mt-0.5 size-4 shrink-0 text-gray-400 dark:text-gray-500"
              aria-hidden="true"
            />
          )}

          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            {item.navigation.canOpenSource ? (
              <button
                type="button"
                disabled={isOpeningSource}
                onClick={() => onOpenSource(item)}
                className="min-w-0 cursor-pointer text-start text-sm font-semibold text-gray-900 transition-colors hover:text-brand-700 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60 sm:truncate dark:text-white dark:hover:text-brand-300"
              >
                {item.title}
              </button>
            ) : (
              <h3 className="min-w-0 text-sm font-semibold text-gray-900 sm:truncate dark:text-white">
                {item.title}
              </h3>
            )}

            <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
              {t(`filters.sourceTypes.${item.sourceType}`)}
              {item.versionNo !== null
                ? ` · ${t("results.versionBadge", { version: item.versionNo })}`
                : ""}
            </span>

            {item.taskLinked && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-blue-light-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-300">
                <TaskIcon className="size-3 shrink-0" aria-hidden="true" />
                <span>{t("results.taskLinkedBadge")}</span>
              </span>
            )}
          </div>
        </div>

        {(locatorText || pageLabel) && (
          <div className="flex shrink-0 items-center gap-1.5 ps-6 text-xs text-gray-500 sm:ps-0 dark:text-gray-400">
            {locatorText && (
              <span className="max-w-xs truncate">{locatorText}</span>
            )}
            {locatorText && pageLabel && <span aria-hidden="true">·</span>}
            {pageLabel && <span className="tabular-nums">{pageLabel}</span>}
          </div>
        )}
      </div>

      {/* Row 2: Clean Evidence Snippet (stop-words excluded from highlight) */}
      <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-gray-700 dark:text-gray-300">
        {snippetSegments.map((segment, index) =>
          segment.highlighted ? (
            <mark
              key={index}
              className="rounded-xs bg-warning-100/90 px-0.5 text-gray-900 dark:bg-warning-500/25 dark:text-warning-100"
            >
              {segment.text}
            </mark>
          ) : (
            <span key={index}>{segment.text}</span>
          ),
        )}
      </p>

      {/* Live revocation / authorization error surfaced cleanly on this row */}
      {openSourceError && (
        <div
          role="alert"
          data-testid={`knowledge-search-result-error-${item.rank}`}
          className="mt-2.5 flex items-start gap-2 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-200"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{openSourceError}</span>
        </div>
      )}

      {/* Row 3: Lightweight inline action links (zero bulky button wall) */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1">
        {item.navigation.canOpenSource && (
          <button
            type="button"
            data-testid={`knowledge-search-open-source-${item.rank}`}
            disabled={isOpeningSource}
            aria-busy={isOpeningSource}
            onClick={() => onOpenSource(item)}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60 dark:text-brand-300 dark:hover:bg-brand-500/15"
          >
            <span>
              {isOpeningSource
                ? t("results.openingSource")
                : tShared("citations.openSource")}
            </span>
            <ArrowUpRightIcon className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}

        {item.navigation.canOpenSection && (
          <button
            type="button"
            data-testid={`knowledge-search-inspect-section-${item.rank}`}
            onClick={() => onInspectSection(item)}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
          >
            <BookOpenIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("results.inspectSection")}</span>
          </button>
        )}

        {taskHref && (
          <Link
            href={taskHref}
            data-testid={`knowledge-search-open-task-${item.rank}`}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
          >
            <TaskIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{tShared("citations.openRelatedTask")}</span>
          </Link>
        )}

        {item.navigation.canOpenInAiChat && (
          <Link
            href={aiChatHref}
            data-testid={`knowledge-search-open-ai-chat-${item.rank}`}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-300 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
          >
            <SparkleIcon className="size-3.5 shrink-0 text-brand-500" aria-hidden="true" />
            <span>{tShared("citations.openInAiChat")}</span>
          </Link>
        )}
      </div>
    </article>
  );
}
