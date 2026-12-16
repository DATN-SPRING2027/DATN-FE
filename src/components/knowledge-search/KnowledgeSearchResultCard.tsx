"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  DocsIcon,
  FileIcon,
  ShieldCheckIcon,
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

  const snippetSegments = splitHighlightedSnippet(item.snippet, query);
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

  const locatorText = item.sectionPath || item.heading;

  return (
    <article
      data-testid={`knowledge-search-result-${item.rank}`}
      className="rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
    >
      {/* Header row: Rank, Title, Source Type, Exact Version, Provenance */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span
            aria-label={t("results.rankLabel", { rank: item.rank })}
            className="mt-0.5 inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md bg-gray-100 px-1.5 text-xs font-semibold text-gray-700 tabular-nums dark:bg-gray-800 dark:text-gray-200"
          >
            {t("results.rankLabel", { rank: item.rank })}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-gray-900 dark:text-white">
              {item.title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                {item.sourceType === "WORK_REPORT" ? (
                  <FileIcon className="size-3 shrink-0" aria-hidden="true" />
                ) : (
                  <DocsIcon className="size-3 shrink-0" aria-hidden="true" />
                )}
                <span>{t(`filters.sourceTypes.${item.sourceType}`)}</span>
              </span>

              {item.versionNo !== null && (
                <span
                  title={t("results.versionIdLabel", {
                    id: item.documentVersionId,
                  })}
                  className="inline-flex items-center rounded-md bg-brand-50 px-2 py-0.5 font-medium text-brand-700 tabular-nums dark:bg-brand-500/15 dark:text-brand-300"
                >
                  {t("results.versionBadge", { version: item.versionNo })}
                </span>
              )}

              <span className="inline-flex items-center gap-1 rounded-md bg-success-50 px-2 py-0.5 font-medium text-success-700 dark:bg-success-500/15 dark:text-success-300">
                <ShieldCheckIcon className="size-3 shrink-0" aria-hidden="true" />
                <span>{tShared("provenance.verifiedKnowledge")}</span>
              </span>

              {item.taskLinked && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-light-50 px-2 py-0.5 font-medium text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-300">
                  <TaskIcon className="size-3 shrink-0" aria-hidden="true" />
                  <span>{t("results.taskLinkedBadge")}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Locator line: Section path / heading & page */}
      {(locatorText || pageLabel) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
          {locatorText && (
            <span className="min-w-0 truncate font-medium text-gray-600 dark:text-gray-300">
              {locatorText}
            </span>
          )}
          {locatorText && pageLabel && <span aria-hidden="true">·</span>}
          {pageLabel && <span className="tabular-nums">{pageLabel}</span>}
        </div>
      )}

      {/* Evidence snippet (safe text tokenization, zero raw HTML) */}
      <p className="mt-2.5 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        {snippetSegments.map((segment, index) =>
          segment.highlighted ? (
            <mark
              key={index}
              className="rounded-xs bg-warning-100 px-0.5 text-gray-900 dark:bg-warning-500/25 dark:text-warning-100"
            >
              {segment.text}
            </mark>
          ) : (
            <span key={index}>{segment.text}</span>
          ),
        )}
      </p>

      {/* Live revocation / authorization error surfaced cleanly on this card */}
      {openSourceError && (
        <div
          role="alert"
          data-testid={`knowledge-search-result-error-${item.rank}`}
          className="mt-3 flex items-start gap-2 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-200"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{openSourceError}</span>
        </div>
      )}

      {/* Result Actions (§11.4) */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
        {item.navigation.canOpenSource && (
          <button
            type="button"
            data-testid={`knowledge-search-open-source-${item.rank}`}
            disabled={isOpeningSource}
            aria-busy={isOpeningSource}
            onClick={() => onOpenSource(item)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60"
          >
            <DocsIcon className="size-3.5 shrink-0" aria-hidden="true" />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <BookOpenIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("results.inspectSection")}</span>
          </button>
        )}

        {taskHref && (
          <Link
            href={taskHref}
            data-testid={`knowledge-search-open-task-${item.rank}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <TaskIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{tShared("citations.openRelatedTask")}</span>
          </Link>
        )}

        {item.navigation.canOpenInAiChat && (
          <Link
            href={aiChatHref}
            data-testid={`knowledge-search-open-ai-chat-${item.rank}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50/60 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:text-brand-300"
          >
            <SparkleIcon className="size-3.5 shrink-0 text-brand-500" aria-hidden="true" />
            <span>{tShared("citations.openInAiChat")}</span>
          </Link>
        )}
      </div>
    </article>
  );
}
