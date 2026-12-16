"use client";

import { useTranslations } from "next-intl";
import { tr } from "@/i18n/tr";
import { Link } from "@/i18n/navigation";
import { ArrowUpRightIcon, DocsIcon, HandShakeIcon } from "@/icons";
import {
  buildDocumentHref,
  buildHandoverHref,
  buildWorkReportHref,
} from "@/lib/navigation/context-links";
import type {
  AiContinuumSourceRef,
  AiEvidenceItem,
  AiSuggestedAction,
  TaskAssistantCitationDto,
} from "@/lib/queries/task-assistant/task-assistant.types";

export interface TaskAssistantSourcesListProps {
  projectId: string;
  returnUrl: string;
  citations: readonly TaskAssistantCitationDto[];
  evidence: readonly AiEvidenceItem[];
  linkedSources: readonly AiContinuumSourceRef[];
  suggestedActions: readonly AiSuggestedAction[];
}

function resolveCitationHref(
  projectId: string,
  returnUrl: string,
  citation: TaskAssistantCitationDto,
  evidence: readonly AiEvidenceItem[],
): string | null {
  const matched = evidence.find(
    (item) =>
      (citation.sagDocumentId && item.sagDocumentId === citation.sagDocumentId) ||
      (citation.documentId && item.continuumSource?.id === citation.documentId),
  );
  const continuum = matched?.continuumSource;
  if (continuum?.kind === "WORK_REPORT") {
    return buildWorkReportHref({
      projectId,
      reportId: continuum.id,
      returnUrl,
    });
  }
  if (continuum?.kind === "PROJECT_DOCUMENT") {
    return buildDocumentHref({
      projectId,
      documentId: continuum.id,
      version: continuum.version ?? citation.versionNo ?? undefined,
      returnUrl,
    });
  }
  if (citation.documentId && !matched) {
    return buildDocumentHref({
      projectId,
      documentId: citation.documentId,
      version: citation.versionNo ?? undefined,
      returnUrl,
    });
  }
  return null;
}

export default function TaskAssistantSourcesList({
  projectId,
  returnUrl,
  citations,
  evidence,
  linkedSources,
  suggestedActions,
}: TaskAssistantSourcesListProps) {
  const t = useTranslations("taskAssistant");

  const handoverActions = suggestedActions.filter(
    (action) => action.kind === "OPEN_HANDOVER",
  );
  const hasCitations = citations.length > 0;
  const hasLinkedSources = linkedSources.length > 0;

  if (!hasCitations && !hasLinkedSources && handoverActions.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="task-assistant-sources"
      className="mt-2.5 space-y-2 border-t border-gray-200/80 pt-2.5 dark:border-gray-700/80"
    >
      {hasCitations && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
            {tr(t, "sources.citationsHeading", `Verified citations (${citations.length})`, {
              count: citations.length,
            })}
          </p>
          <ul className="space-y-1.5">
            {citations.map((citation) => {
              const href = resolveCitationHref(
                projectId,
                returnUrl,
                citation,
                evidence,
              );
              const matched = evidence.find(
                (item) =>
                  (citation.sagDocumentId &&
                    item.sagDocumentId === citation.sagDocumentId) ||
                  (citation.documentId &&
                    item.continuumSource?.id === citation.documentId),
              );
              const title =
                citation.documentName ||
                matched?.continuumSource?.title ||
                citation.label ||
                citation.documentId ||
                citation.sourceId;
              const pageLabel =
                citation.pageFrom && citation.pageTo && citation.pageTo !== citation.pageFrom
                  ? tr(
                      t,
                      "sources.pageRange",
                      `p. ${citation.pageFrom}–${citation.pageTo}`,
                      { from: citation.pageFrom, to: citation.pageTo },
                    )
                  : citation.pageFrom
                    ? tr(t, "sources.pageSingle", `p. ${citation.pageFrom}`, {
                        from: citation.pageFrom,
                      })
                    : null;

              return (
                <li
                  key={`${citation.number}-${citation.documentId ?? citation.sourceId}-${citation.versionNo ?? "x"}`}
                  className="rounded-lg border border-gray-200 bg-gray-50/80 p-2 text-xs dark:border-gray-700 dark:bg-gray-800/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded bg-brand-100 px-1 font-mono text-[11px] font-bold text-brand-700 tabular-nums dark:bg-brand-500/20 dark:text-brand-300">
                        [{citation.number}]
                      </span>
                      <span className="truncate font-medium text-gray-900 dark:text-gray-100">
                        {title}
                      </span>
                      {typeof citation.versionNo === "number" && (
                        <span className="shrink-0 rounded bg-success-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-success-800 tabular-nums dark:bg-success-500/20 dark:text-success-300">
                          {tr(t, "sources.versionBadge", `v${citation.versionNo}`, {
                            version: citation.versionNo,
                          })}
                        </span>
                      )}
                      {matched?.taskLinked && (
                        <span className="shrink-0 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                          {tr(t, "sources.taskLinkedBadge", "Linked to task")}
                        </span>
                      )}
                    </div>
                    {href && (
                      <Link
                        href={href}
                        className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-brand-600 hover:text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:text-brand-400 dark:hover:text-brand-300"
                      >
                        <span>{tr(t, "sources.openSource", "Open source")}</span>
                        <ArrowUpRightIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                  {(citation.sectionPath || citation.heading || pageLabel) && (
                    <p className="mt-1 truncate text-[11px] text-gray-500 dark:text-gray-400">
                      {[citation.sectionPath, citation.heading, pageLabel]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!hasCitations && hasLinkedSources && (
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
            {tr(
              t,
              "sources.linkedHeading",
              `Linked approved sources (${linkedSources.length})`,
              { count: linkedSources.length },
            )}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {linkedSources.map((src) => {
              const href =
                src.kind === "WORK_REPORT"
                  ? buildWorkReportHref({
                      projectId,
                      reportId: src.id,
                      returnUrl,
                    })
                  : buildDocumentHref({
                      projectId,
                      documentId: src.id,
                      version: src.version ?? undefined,
                      returnUrl,
                    });
              return (
                <Link
                  key={`${src.kind}-${src.id}`}
                  href={href}
                  className="inline-flex max-w-full items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-gray-700 transition-colors hover:border-brand-300 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:text-brand-300"
                >
                  <DocsIcon className="h-3 w-3 shrink-0 text-gray-400" aria-hidden="true" />
                  <span className="truncate">{src.title ?? src.id}</span>
                  {src.version !== null && (
                    <span className="font-mono text-[10px] text-gray-500 tabular-nums dark:text-gray-400">
                      v{src.version}
                    </span>
                  )}
                  <ArrowUpRightIcon className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {handoverActions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {handoverActions.map((action) => (
            <Link
              key={action.targetId}
              href={buildHandoverHref({
                projectId,
                handoverId: action.targetId,
                section: "tasks",
                returnUrl,
              })}
              className="inline-flex max-w-full items-center gap-1 rounded-md border border-brand-200 bg-brand-50/70 px-2 py-1 text-[11px] font-medium text-brand-700 transition-colors hover:bg-brand-100/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25"
            >
              <HandShakeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {tr(t, "sources.openHandover", "Open handover")}: {action.label}
              </span>
              <ArrowUpRightIcon className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
