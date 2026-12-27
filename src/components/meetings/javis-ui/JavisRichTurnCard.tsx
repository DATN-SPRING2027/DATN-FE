"use client";

import { Fragment, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  AlertCircleIcon,
  BookOpenIcon,
  CpuIcon,
  ExternalLinkIcon,
  FilePlusIcon,
  MeetingBotIcon,
  TaskCheckIcon,
} from "@/icons";
import type {
  JavisCompactCitation,
  JavisTurnItem,
  JavisUiKpiMetric,
} from "../useJavisVoice";

const CITATION_GROUP_RE = /(\[(?:[RS]?\d+(?:\s*,\s*[RS]?\d+)*)\])/g;
const INLINE_STYLE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
const TABLE_SEP_RE = /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/;

function renderInlineMarkdownWithCitations(
  text: string,
  citationMap: Readonly<Record<string, JavisCompactCitation>>,
  onInspectCitation: (citation: JavisCompactCitation) => void,
) {
  const styledParts = text.split(INLINE_STYLE_RE);
  return styledParts.map((segment, sIdx) => {
    if (segment.startsWith("**") && segment.endsWith("**") && segment.length > 4) {
      return (
        <strong key={`b-${sIdx}`} className="font-semibold text-gray-900 dark:text-white">
          {renderProseWithCitations(segment.slice(2, -2), citationMap, onInspectCitation)}
        </strong>
      );
    }
    if (segment.startsWith("`") && segment.endsWith("`") && segment.length > 2) {
      return (
        <code
          key={`c-${sIdx}`}
          className="rounded bg-gray-200/75 px-1 py-0.5 font-mono text-[12px] text-gray-900 dark:bg-gray-700/80 dark:text-gray-100"
        >
          {segment.slice(1, -1)}
        </code>
      );
    }
    return (
      <Fragment key={`t-${sIdx}`}>
        {renderProseWithCitations(segment, citationMap, onInspectCitation)}
      </Fragment>
    );
  });
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function renderMarkdownWithCitations(
  markdown: string,
  citationMap: Readonly<Record<string, JavisCompactCitation>>,
  onInspectCitation: (citation: JavisCompactCitation) => void,
) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    // Markdown table block (header + |---| + rows)
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      TABLE_SEP_RE.test(lines[i + 1] ?? "")
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").trim().includes("|")) {
        rows.push(splitTableRow(lines[i] ?? ""));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="max-w-full overflow-x-auto rounded-lg border border-gray-200 bg-white dark:border-gray-700/80 dark:bg-gray-900"
        >
          <table className="w-full border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/70">
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-2.5 py-1.5 font-semibold text-gray-700 dark:text-gray-200"
                  >
                    {renderInlineMarkdownWithCitations(h, citationMap, onInspectCitation)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-2.5 py-1.5 align-top leading-5 text-gray-700 dark:text-gray-200"
                    >
                      {renderInlineMarkdownWithCitations(cell, citationMap, onInspectCitation)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Headings (#, ##, ###, ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <p
          key={`h-${i}`}
          className="pt-1 text-sm font-semibold leading-5 text-gray-900 dark:text-white"
        >
          {renderInlineMarkdownWithCitations(
            headingMatch[2],
            citationMap,
            onInspectCitation,
          )}
        </p>,
      );
      i += 1;
      continue;
    }

    // Unordered or ordered list block
    if (/^(?:[-*•]|\d+[.)])\s+/.test(trimmed)) {
      const ordered = /^\d+[.)]\s+/.test(trimmed);
      const items: string[] = [];
      while (
        i < lines.length &&
        (ordered
          ? /^\d+[.)]\s+/.test((lines[i] ?? "").trim())
          : /^[-*•]\s+/.test((lines[i] ?? "").trim()))
      ) {
        items.push((lines[i] ?? "").trim().replace(/^(?:[-*•]|\d+[.)])\s+/, ""));
        i += 1;
      }
      const ListTag = ordered ? "ol" : "ul";
      blocks.push(
        <ListTag
          key={`list-${i}`}
          className={`space-y-1 ps-4 text-sm leading-6 text-gray-800 dark:text-gray-100 ${ordered ? "list-decimal" : "list-disc"}`}
        >
          {items.map((item, idx) => (
            <li key={idx} className="break-words">
              {renderInlineMarkdownWithCitations(item, citationMap, onInspectCitation)}
            </li>
          ))}
        </ListTag>,
      );
      continue;
    }

    // Regular paragraph (group contiguous non-structural lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = (lines[i] ?? "").trim();
      if (
        !cur ||
        /^(#{1,4})\s+/.test(cur) ||
        /^(?:[-*•]|\d+[.)])\s+/.test(cur) ||
        (cur.includes("|") &&
          i + 1 < lines.length &&
          TABLE_SEP_RE.test(lines[i + 1] ?? ""))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    blocks.push(
      <p
        key={`p-${i}`}
        className="text-sm leading-6 break-words text-gray-800 dark:text-gray-100"
      >
        {renderInlineMarkdownWithCitations(
          paraLines.join("\n"),
          citationMap,
          onInspectCitation,
        )}
      </p>,
    );
  }
  return blocks;
}

function statusPillTone(status: string): string {
  const upper = status.toUpperCase();
  if (upper === "DONE" || upper === "COMPLETED") {
    return "border-success-200 bg-success-50 text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300";
  }
  if (upper === "BLOCKED") {
    return "border-error-200 bg-error-50 text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300";
  }
  if (upper === "IN_PROGRESS" || upper === "REVIEW") {
    return "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300";
  }
  return "border-gray-200 bg-gray-100 text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300";
}

function kpiMetricTone(key: JavisUiKpiMetric["key"]): string {
  if (key === "done") {
    return "text-success-700 dark:text-success-300";
  }
  if (key === "blocked" || key === "overdue") {
    return "text-error-700 dark:text-error-300";
  }
  if (key === "in_progress") {
    return "text-brand-700 dark:text-brand-300";
  }
  return "text-gray-900 dark:text-gray-100";
}

function renderProseWithCitations(
  text: string,
  citationMap: Readonly<Record<string, JavisCompactCitation>>,
  onInspectCitation: (citation: JavisCompactCitation) => void,
) {
  const tokens = text.split(CITATION_GROUP_RE);
  return tokens.map((token, idx) => {
    if (token.startsWith("[") && token.endsWith("]") && token.length <= 32) {
      const refs = token
        .slice(1, -1)
        .split(/\s*,\s*/)
        .filter(Boolean);
      if (refs.length > 0) {
        return (
          <span key={idx} className="mx-0.5 inline-flex flex-wrap items-center gap-1 align-baseline">
            {refs.map((ref) => {
              const target = citationMap[ref];
              const badgeText = `[${ref}]`;
              if (target) {
                return (
                  <button
                    key={ref}
                    type="button"
                    onClick={() => onInspectCitation(target)}
                    className="inline-flex cursor-pointer items-center rounded border border-brand-200 bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-500 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25"
                  >
                    {badgeText}
                  </button>
                );
              }
              return (
                <span
                  key={ref}
                  className="inline-flex items-center rounded bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                >
                  {badgeText}
                </span>
              );
            })}
          </span>
        );
      }
    }
    return <Fragment key={idx}>{token}</Fragment>;
  });
}

export default function JavisRichTurnCard({
  turn,
  projectId,
  onInspectCitation,
  onPrefillDraft,
}: {
  turn: JavisTurnItem;
  projectId?: string;
  onInspectCitation: (citation: JavisCompactCitation) => void;
  onPrefillDraft: (text: string) => void;
}) {
  const t = useTranslations("meetings");

  const kpiLabel = (key: JavisUiKpiMetric["key"]): string => {
    switch (key) {
      case "done":
        return t("javisKpiDone");
      case "in_progress":
        return t("javisKpiInProgress");
      case "blocked":
        return t("javisKpiBlocked");
      case "overdue":
        return t("javisKpiOverdue");
      default:
        return t("javisKpiTotal");
    }
  };

  const toolLabel = (toolName: string): string => {
    if (toolName === "search_docs") return t("javisToolSearchDocs");
    if (toolName === "list_docs") return t("javisToolListDocs");
    return t("javisToolExecuteCode");
  };

  const workBoardHref = projectId ? `/projects/${projectId}/work` : null;
  const documentsHref = projectId ? `/projects/${projectId}/documents` : null;

  return (
    <article className="min-w-0 space-y-2.5 rounded-xl border border-gray-200/80 bg-gray-50/75 p-3.5 text-start dark:border-gray-800 dark:bg-gray-800/45">
      {turn.query && (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-gray-600 dark:text-gray-300">
            {turn.speakerName}
          </p>
          <p className="mt-0.5 text-sm leading-5 break-words text-gray-900 dark:text-gray-100">
            {turn.query}
          </p>
        </div>
      )}

      {turn.toolName && !turn.output && (
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-100 bg-brand-50/70 px-2.5 py-2 text-xs font-medium text-brand-700 dark:border-brand-500/20 dark:bg-brand-500/10 dark:text-brand-300">
          {turn.toolName === "search_docs" || turn.toolName === "list_docs" ? (
            <BookOpenIcon className="size-3.5 shrink-0" />
          ) : (
            <CpuIcon className="size-3.5 shrink-0" />
          )}
          <span className="truncate">{toolLabel(turn.toolName)}</span>
        </div>
      )}

      {turn.output && (
        <div
          className={
            turn.query
              ? "min-w-0 space-y-2.5 border-t border-gray-200/80 pt-2.5 dark:border-gray-700/70"
              : "min-w-0 space-y-2.5"
          }
        >
          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-300">
              <MeetingBotIcon className="size-3.5 shrink-0" />
              <span>Javis</span>
            </span>
            <button
              type="button"
              onClick={() =>
                onPrefillDraft(
                  `${t("javisPinPromptPrefix")}${turn.output?.slice(0, 240) ?? ""}`,
                )
              }
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-200/70 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-gray-400 dark:hover:bg-gray-700/60 dark:hover:text-gray-200"
            >
              <FilePlusIcon className="size-3.5 shrink-0" />
              <span>{t("javisPinToNote")}</span>
            </button>
          </div>

          <div className="min-w-0 space-y-2">
            {renderMarkdownWithCitations(
              turn.output,
              turn.citationMap,
              onInspectCitation,
            )}
          </div>

          {turn.uiBlocks.map((block, bIdx) => {
            if (block.kind === "kpi_strip" && block.metrics.length > 0) {
              return (
                <div
                  key={`kpi-${bIdx}`}
                  className="grid min-w-0 grid-cols-2 gap-2"
                >
                  {block.metrics.map((metric) => (
                    <div
                      key={metric.key}
                      className="min-w-0 rounded-lg border border-gray-200 bg-white px-2.5 py-2 dark:border-gray-700/80 dark:bg-gray-900"
                    >
                      <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                        {kpiLabel(metric.key)}
                      </p>
                      <p
                        className={`mt-0.5 text-lg leading-6 font-semibold tabular-nums ${kpiMetricTone(metric.key)}`}
                      >
                        {metric.count}
                      </p>
                    </div>
                  ))}
                </div>
              );
            }

            if (block.kind === "task_list" && block.items.length > 0) {
              return (
                <div
                  key={`tasks-${bIdx}`}
                  className="min-w-0 rounded-lg border border-gray-200 bg-white dark:border-gray-700/80 dark:bg-gray-900"
                >
                  <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                    {block.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex min-w-0 items-center justify-between gap-2 px-2.5 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                              {item.key}
                            </span>
                            <p className="truncate text-xs font-medium text-gray-900 dark:text-gray-100">
                              {item.title}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-xs font-medium ${statusPillTone(item.status)}`}
                        >
                          {item.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex min-w-0 items-center justify-between gap-2 border-t border-gray-100 px-2.5 py-1.5 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    <span className="truncate tabular-nums">
                      {t("javisShowingTasks", {
                        shown: block.totalShown,
                        total: block.totalAvailable,
                      })}
                    </span>
                    {workBoardHref && (
                      <a
                        href={workBoardHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-600 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-brand-300 dark:hover:text-brand-200"
                      >
                        <span>{t("javisOpenWorkBoard")}</span>
                        <ExternalLinkIcon className="size-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              );
            }

            if (block.kind === "receipt_list" && block.items.length > 0) {
              const allOk = block.items.every((item) => item.ok);
              const allFailed = block.items.every((item) => !item.ok);
              const containerTone = allOk
                ? "border-success-200 bg-success-25 dark:border-success-500/30 dark:bg-success-500/10"
                : allFailed
                  ? "border-error-200 bg-error-25 dark:border-error-500/30 dark:bg-error-500/10"
                  : "border-warning-200 bg-warning-25 dark:border-warning-500/30 dark:bg-warning-500/10";
              return (
                <div
                  key={`receipts-${bIdx}`}
                  className={`min-w-0 space-y-1.5 rounded-lg border p-2.5 ${containerTone}`}
                >
                  {block.items.map((receipt, rIdx) => {
                    const href =
                      receipt.entityKind === "document"
                        ? documentsHref
                        : workBoardHref;
                    return (
                      <div
                        key={`${receipt.tool}-${rIdx}`}
                        className="flex min-w-0 items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          {receipt.ok ? (
                            <TaskCheckIcon className="size-3.5 shrink-0 text-success-600 dark:text-success-400" />
                          ) : (
                            <AlertCircleIcon className="size-3.5 shrink-0 text-error-600 dark:text-error-400" />
                          )}
                          {receipt.key && (
                            <span
                              className={`shrink-0 font-semibold tabular-nums ${
                                receipt.ok
                                  ? "text-success-800 dark:text-success-200"
                                  : "text-error-800 dark:text-error-200"
                              }`}
                            >
                              {receipt.key}
                            </span>
                          )}
                          <span className="truncate font-medium text-gray-900 dark:text-gray-100">
                            {receipt.title}
                          </span>
                        </div>
                        {!receipt.ok ? (
                          <span className="shrink-0 rounded border border-error-200 bg-error-50 px-1.5 py-0.5 font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300">
                            {t("javisActionFailed")}
                          </span>
                        ) : href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t(
                              receipt.entityKind === "document"
                                ? "javisOpenDocument"
                                : "javisOpenWorkBoard",
                            )}
                            className="inline-flex shrink-0 items-center gap-1 font-medium text-success-700 hover:text-success-800 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-success-300 dark:hover:text-success-200"
                          >
                            <ExternalLinkIcon className="size-3.5" />
                          </a>
                        ) : (
                          <span className="shrink-0 font-medium text-success-700 dark:text-success-300">
                            {t("javisActionCompleted")}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            }

            return null;
          })}
        </div>
      )}
    </article>
  );
}
