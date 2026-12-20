import { Fragment, type ReactNode } from "react";
import type { AiChatCitation, AiChatSessionCitation } from "@/lib/queries/ai-chat/ai-chat.types";
import { cn } from "@/utils";
import { tokenizeTextWithCitations, type CitationItemToken } from "./citation-utils";

function renderBoldAndCodeText(
  rawText: string,
  keyPrefix: string,
): ReactNode[] {
  const parts = rawText.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.filter(Boolean).map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={key}
          className="font-mono rounded-md bg-gray-100 px-1.5 py-0.5 text-xs text-brand-600 dark:bg-white/10 dark:text-brand-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong
          key={key}
          className="font-semibold text-gray-900 dark:text-white"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={key}>{part}</Fragment>;
  });
}

function renderInlineWithCitations(
  line: string,
  citations: readonly Pick<AiChatCitation, "number">[],
  sessionCitations: readonly Pick<AiChatSessionCitation, "ref">[],
  citationJumpAria: (label: string) => string,
  onClickToken: (item: CitationItemToken) => void,
): ReactNode {
  const tokens = tokenizeTextWithCitations(line);
  return tokens.map((token, idx) => {
    if (token.kind === "text") {
      return (
        <Fragment key={`txt-${idx}`}>
          {renderBoldAndCodeText(token.text, `seg-${idx}`)}
        </Fragment>
      );
    }
    return (
      <span
        key={`cit-${idx}`}
        className="mx-0.5 inline-flex flex-wrap items-center gap-1 align-baseline"
      >
        {token.items.map((item, subIdx) => {
          const isSession = item.type === "session";
          const isRuntime = item.type === "runtime";
          const matched = isSession
            ? sessionCitations.some((sc) => sc.ref === item.ref)
            : isRuntime
              ? true
              : citations.some((c) => c.number === item.number);
          return (
            <button
              key={`${item.label}-${subIdx}`}
              type="button"
              onClick={() => onClickToken(item)}
              aria-label={citationJumpAria(item.label)}
              className={cn(
                "inline-flex items-center rounded px-1.5 py-0.5 text-xs leading-none font-semibold tabular-nums transition-colors",
                isSession
                  ? "bg-warning-500/15 text-warning-700 hover:bg-warning-500/25 dark:text-warning-300"
                  : isRuntime
                    ? "bg-success-500/15 text-success-700 hover:bg-success-500/25 dark:text-success-300"
                    : matched
                      ? "bg-brand-500/15 text-brand-600 hover:bg-brand-500/25 dark:text-brand-300"
                      : "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300",
              )}
            >
              [{item.label}]
            </button>
          );
        })}
      </span>
    );
  });
}

function isGfmTableSeparator(line: string): boolean {
  return /^\s*\|?\s*:?-{2,}:?(?:\s*\|\s*:?-{2,}:?)+\s*\|?\s*$/.test(line);
}

function splitGfmTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function parseGfmColumnAlignments(
  separatorLine: string,
): Array<"text-start" | "text-center" | "text-end"> {
  return splitGfmTableRow(separatorLine).map((col) => {
    const marker = col.trim();
    if (marker.startsWith(":") && marker.endsWith(":")) return "text-center";
    if (marker.endsWith(":")) return "text-end";
    return "text-start";
  });
}

export default function FormattedChatAnswer({
  content,
  citations,
  sessionCitations,
  citationJumpAria,
  onClickToken,
}: {
  content: string;
  citations: readonly Pick<AiChatCitation, "number">[];
  sessionCitations: readonly Pick<AiChatSessionCitation, "ref">[];
  citationJumpAria: (label: string) => string;
  onClickToken: (item: CitationItemToken) => void;
}) {
  const blocks = content.split(/(```[\s\S]*?```)/g).filter(Boolean);

  const renderNonTableLines = (lines: string[], keyPrefix: string) => {
    const joined = lines.join("\n").trim();
    if (!joined) return null;

    if (lines.every((line) => /^[-*•]\s+/.test(line.trim()))) {
      return (
        <ul key={`ul-${keyPrefix}`} className="list-disc space-y-1.5 ps-5">
          {lines.map((line, lineIdx) => (
            <li key={lineIdx}>
              {renderInlineWithCitations(
                line.trim().replace(/^[-*•]\s+/, ""),
                citations,
                sessionCitations,
                citationJumpAria,
                onClickToken,
              )}
            </li>
          ))}
        </ul>
      );
    }

    if (lines.every((line) => /^\d+[.)]\s+/.test(line.trim()))) {
      const startMatch = lines[0]?.trim().match(/^(\d+)[.)]\s+/);
      const startNum = startMatch ? Number.parseInt(startMatch[1], 10) : 1;
      return (
        <ol
          key={`ol-${keyPrefix}`}
          start={startNum > 1 ? startNum : undefined}
          className="list-decimal space-y-1.5 ps-5"
        >
          {lines.map((line, lineIdx) => (
            <li key={lineIdx}>
              {renderInlineWithCitations(
                line.trim().replace(/^\d+[.)]\s+/, ""),
                citations,
                sessionCitations,
                citationJumpAria,
                onClickToken,
              )}
            </li>
          ))}
        </ol>
      );
    }

    if (lines.length === 1 && /^#{1,3}\s+/.test(joined)) {
      const headingText = joined.replace(/^#{1,3}\s+/, "");
      return (
        <h4
          key={`h-${keyPrefix}`}
          className="pt-1 text-base font-semibold text-gray-900 dark:text-white"
        >
          {renderInlineWithCitations(
            headingText,
            citations,
            sessionCitations,
            citationJumpAria,
            onClickToken,
          )}
        </h4>
      );
    }

    return (
      <p key={`p-${keyPrefix}`} className="whitespace-pre-wrap">
        {renderInlineWithCitations(
          joined,
          citations,
          sessionCitations,
          citationJumpAria,
          onClickToken,
        )}
      </p>
    );
  };

  return (
    <div className="min-w-0 space-y-3 text-sm leading-7 [overflow-wrap:anywhere] text-gray-800 dark:text-gray-100">
      {blocks.map((block, blockIdx) => {
        if (block.startsWith("```") && block.endsWith("```")) {
          const stripped = block
            .slice(3, -3)
            .replace(/^[a-zA-Z0-9_-]+\r?\n/, "");
          return (
            <pre
              key={`code-${blockIdx}`}
              className="font-mono overflow-x-auto rounded-2xl border border-gray-200/80 bg-gray-950 p-4 text-xs leading-relaxed text-gray-100 dark:border-white/10 dark:bg-gpt-sidebar"
            >
              <code>{stripped}</code>
            </pre>
          );
        }

        const paragraphs = block.split(/\n{2,}/);
        return paragraphs.map((para, paraIdx) => {
          const trimmed = para.trim();
          if (!trimmed) return null;
          const lines = trimmed.split(/\r?\n/);

          const sepIdx = lines.findIndex(
            (line, idx) =>
              idx >= 1 &&
              isGfmTableSeparator(line) &&
              lines[idx - 1]?.includes("|"),
          );

          if (sepIdx >= 1) {
            const headerIdx = sepIdx - 1;
            const beforeLines = lines.slice(0, headerIdx);
            const alignments = parseGfmColumnAlignments(lines[sepIdx] ?? "");
            const headers = splitGfmTableRow(lines[headerIdx] ?? "");
            let tableEnd = sepIdx + 1;
            while (
              tableEnd < lines.length &&
              lines[tableEnd]?.trim().includes("|")
            ) {
              tableEnd += 1;
            }
            const bodyRows = lines
              .slice(sepIdx + 1, tableEnd)
              .map(splitGfmTableRow);
            const afterLines = lines.slice(tableEnd);
            const keyBase = `${blockIdx}-${paraIdx}`;

            return (
              <Fragment key={`tbl-wrap-${keyBase}`}>
                {beforeLines.length > 0 &&
                  renderNonTableLines(beforeLines, `${keyBase}-pre`)}
                <div className="overflow-x-auto rounded-xl border border-gray-200/80 dark:border-white/10">
                  <table className="w-full border-collapse text-xs leading-5 tabular-nums">
                    <thead className="border-b border-gray-200/80 bg-gray-50/90 text-gray-700 dark:border-white/10 dark:bg-white/5 dark:text-gray-200">
                      <tr>
                        {headers.map((headerCell, colIdx) => (
                          <th
                            key={`th-${colIdx}`}
                            scope="col"
                            className={cn(
                              "px-3 py-2 font-semibold",
                              alignments[colIdx] ?? "text-start",
                            )}
                          >
                            {renderInlineWithCitations(
                              headerCell,
                              citations,
                              sessionCitations,
                              citationJumpAria,
                              onClickToken,
                            )}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200/70 dark:divide-white/10">
                      {bodyRows.map((rowCells, rowIdx) => (
                        <tr
                          key={`tr-${rowIdx}`}
                          className="bg-white/60 transition-colors hover:bg-gray-50/70 dark:bg-transparent dark:hover:bg-white/5"
                        >
                          {headers.map((_h, colIdx) => (
                            <td
                              key={`td-${rowIdx}-${colIdx}`}
                              className={cn(
                                "px-3 py-2 align-top text-gray-700 dark:text-gray-200",
                                alignments[colIdx] ?? "text-start",
                              )}
                            >
                              {renderInlineWithCitations(
                                rowCells[colIdx] ?? "",
                                citations,
                                sessionCitations,
                                citationJumpAria,
                                onClickToken,
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {afterLines.length > 0 &&
                  renderNonTableLines(afterLines, `${keyBase}-post`)}
              </Fragment>
            );
          }

          return renderNonTableLines(lines, `${blockIdx}-${paraIdx}`);
        });
      })}
    </div>
  );
}
