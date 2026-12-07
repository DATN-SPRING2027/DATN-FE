"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { AlertIcon, ChevronDownIcon, DocsIcon, InfoIcon } from "@/icons";
import type {
  HandoverAiCoverageDto,
  HandoverAiWarning,
  SourceRefDto,
} from "@/lib/queries/handovers/handover.types";
import {
  buildSourceWorkspaceHref,
  formatHandoverSourceKind,
  formatShortId,
} from "./handover-ui.utils";

function sourceRefKey(ref: SourceRefDto): string {
  return `${ref.kind}:${ref.id.trim().toLowerCase()}:${ref.version.trim() || "1"}`;
}

function dedupeSources(
  sources: readonly SourceRefDto[] | undefined,
): SourceRefDto[] {
  if (!sources?.length) return [];
  const seen = new Set<string>();
  const out: SourceRefDto[] = [];
  for (const s of sources) {
    const key = sourceRefKey(s);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

export default function HandoverAiCoverageWarning({
  warnings,
  coverage,
  variant = "banner",
  projectId,
  sourceTitles,
}: {
  warnings?: readonly HandoverAiWarning[];
  coverage?: HandoverAiCoverageDto | null;
  variant?: "banner" | "inline";
  projectId?: string;
  sourceTitles?: Record<string, string>;
}) {
  const t = useTranslations("handover.aiCoverage");
  const common = useTranslations("common");
  const localeCode = common("localeCode");
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();

  if (!warnings?.includes("AI_EVIDENCE_INCOMPLETE")) return null;

  const used = dedupeSources(coverage?.includedSources);
  const usedKeys = new Set(used.map((s) => sourceRefKey(s)));
  const skipped = dedupeSources(coverage?.skippedSources).filter(
    (s) => !usedKeys.has(sourceRefKey(s)),
  );
  const truncated = dedupeSources(coverage?.truncatedSources);
  const hasSourceBreakdown =
    used.length > 0 || skipped.length > 0 || truncated.length > 0;

  const formatSourceLabel = (ref: SourceRefDto): string => {
    return `${ref.kind}:${formatShortId(ref.id)} v${ref.version}`;
  };

  const resolveReadableTitle = (ref: SourceRefDto): string => {
    return (
      sourceTitles?.[`${ref.kind}:${ref.id}`] ??
      sourceTitles?.[ref.id] ??
      `${formatHandoverSourceKind(ref.kind, localeCode)} #${formatShortId(ref.id)}`
    );
  };

  if (variant === "inline") {
    const totalSources = Math.max(
      coverage?.requestedSources ?? 0,
      used.length + skipped.length,
    );
    const hasSkipped = skipped.length > 0;

    const pillLabel =
      hasSkipped && totalSources > 0
        ? t("chatPillSkipped", {
            skipped: String(skipped.length),
            total: String(totalSources),
          })
        : truncated.length > 0 && totalSources > 0
          ? t("chatPillShortened", {
              shortened: String(truncated.length),
              total: String(totalSources),
            })
          : t("chatPillPartial");

    const renderReadableChip = (
      ref: SourceRefDto,
      tone: "neutral" | "warning",
      prefix: string,
    ) => {
      const title = resolveReadableTitle(ref);
      const href = projectId
        ? buildSourceWorkspaceHref(projectId, ref.kind, ref.id)
        : null;
      const chipClasses =
        tone === "warning"
          ? "inline-flex max-w-full items-center gap-1.5 rounded-lg border border-warning-300/80 bg-warning-50/70 px-2 py-0.5 text-[11px] font-medium text-warning-900 transition-colors hover:border-warning-400 hover:bg-warning-100/80 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-200 dark:hover:bg-warning-500/25"
          : "inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200/90 bg-white px-2 py-0.5 text-[11px] font-medium text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15 dark:hover:text-brand-300";

      const content = (
        <>
          <DocsIcon className="size-3 shrink-0 opacity-75" aria-hidden="true" />
          <span className="max-w-[220px] truncate">{title}</span>
          <span className="shrink-0 font-mono text-[10px] opacity-65 tabular-nums">
            v{ref.version}
          </span>
          {href && (
            <span aria-hidden="true" className="text-[10px] opacity-65">
              ↗
            </span>
          )}
        </>
      );

      return href ? (
        <Link
          key={`${prefix}-${sourceRefKey(ref)}`}
          href={href}
          title={title}
          className={chipClasses}
        >
          {content}
        </Link>
      ) : (
        <span
          key={`${prefix}-${sourceRefKey(ref)}`}
          title={title}
          className={chipClasses}
        >
          {content}
        </span>
      );
    };

    return (
      <>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((prev) => !prev)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
            hasSkipped
              ? "border-warning-200/90 bg-warning-50/70 text-warning-800 hover:border-warning-300 hover:bg-warning-100/70 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300 dark:hover:bg-warning-500/20"
              : "border-gray-200/90 bg-gray-50/80 text-gray-600 hover:border-gray-300 hover:bg-gray-100 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:text-white"
          }`}
        >
          {hasSkipped ? (
            <AlertIcon className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <InfoIcon className="size-3 shrink-0" aria-hidden="true" />
          )}
          <span>{pillLabel}</span>
          <ChevronDownIcon
            className={`size-3 shrink-0 transition-transform duration-150 ${
              expanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {expanded && (
          <div
            id={detailsId}
            role="region"
            aria-label={pillLabel}
            className="mt-1.5 basis-full space-y-2.5 rounded-xl border border-gray-200/85 bg-gray-50/75 p-3 text-xs leading-5 text-gray-700 dark:border-gray-800 dark:bg-gray-800/45 dark:text-gray-300"
          >
            <p className="text-[11px] leading-5 text-gray-600 dark:text-gray-300">
              {totalSources > 0
                ? t("chatSummaryWithCounts", {
                    used: String(used.length),
                    total: String(totalSources),
                  })
                : t("chatSummaryFallback")}
            </p>

            {skipped.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-warning-800 tabular-nums dark:text-warning-300">
                  {t("chatSkippedGroup", { count: String(skipped.length) })}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {skipped.map((ref) =>
                    renderReadableChip(ref, "warning", "inline-skipped"),
                  )}
                </div>
              </div>
            )}

            {truncated.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-gray-700 tabular-nums dark:text-gray-200">
                  {t("chatShortenedGroup", { count: String(truncated.length) })}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {truncated.map((ref) =>
                    renderReadableChip(ref, "neutral", "inline-truncated"),
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <div
      role="status"
      className="mt-3 flex items-start gap-2.5 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-3 text-xs leading-5 text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-200"
    >
      <AlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-2 [overflow-wrap:anywhere]">
        <p>
          <strong className="font-semibold">{t("title")}</strong>{" "}
          {t("description")}
        </p>

        {hasSourceBreakdown && (
          <div className="space-y-1.5 border-t border-warning-200/80 pt-2 dark:border-warning-500/20">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold tabular-nums">
                {t("usedSourcesLabel", { count: String(used.length) })}
              </span>
              {used.length === 0 ? (
                <span className="text-warning-700/80 dark:text-warning-300/80">
                  {t("noneLabel")}
                </span>
              ) : (
                used.map((ref) => (
                  <span
                    key={`used-${sourceRefKey(ref)}`}
                    className="inline-flex items-center gap-1 rounded-md border border-warning-300/80 bg-white/80 px-2 py-0.5 font-medium text-warning-900 tabular-nums dark:border-warning-500/30 dark:bg-gray-900/60 dark:text-warning-100"
                  >
                    <DocsIcon className="size-3 shrink-0" aria-hidden="true" />
                    <span>{formatSourceLabel(ref)}</span>
                  </span>
                ))
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold tabular-nums">
                {t("skippedSourcesLabel", { count: String(skipped.length) })}
              </span>
              {skipped.length === 0 ? (
                <span className="text-warning-700/80 dark:text-warning-300/80">
                  {t("noneLabel")}
                </span>
              ) : (
                skipped.map((ref) => (
                  <span
                    key={`skipped-${sourceRefKey(ref)}`}
                    className="inline-flex items-center gap-1 rounded-md border border-warning-300/80 bg-warning-100/80 px-2 py-0.5 font-medium text-warning-900 tabular-nums dark:border-warning-500/20 dark:bg-warning-500/20 dark:text-warning-100"
                  >
                    <DocsIcon className="size-3 shrink-0" aria-hidden="true" />
                    <span>{formatSourceLabel(ref)}</span>
                  </span>
                ))
              )}
            </div>

            {truncated.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold tabular-nums">
                  {t("truncatedSourcesLabel", {
                    count: String(truncated.length),
                  })}
                </span>
                {truncated.map((ref) => (
                  <span
                    key={`truncated-${sourceRefKey(ref)}`}
                    className="inline-flex items-center gap-1 rounded-md border border-warning-300/80 bg-white/80 px-2 py-0.5 font-medium text-warning-900 tabular-nums dark:border-warning-500/30 dark:bg-gray-900/60 dark:text-warning-100"
                  >
                    <DocsIcon className="size-3 shrink-0" aria-hidden="true" />
                    <span>{formatSourceLabel(ref)}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
