"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  CloseLineIcon,
  DocsIcon,
  ShieldCheckIcon,
  SparkleIcon,
} from "@/icons";
import type { KnowledgeSearchItem } from "@/lib/queries/knowledge-search/knowledge-search.types";
import {
  buildKnowledgeSearchAiChatHref,
  splitHighlightedSnippet,
} from "./knowledge-search.utils";

export interface KnowledgeSearchSectionModalProps {
  readonly item: KnowledgeSearchItem | null;
  readonly query: string;
  readonly returnUrl: string;
  readonly isOpeningSource: boolean;
  readonly openSourceError: string | null;
  readonly onClose: () => void;
  readonly onOpenSource: (item: KnowledgeSearchItem) => void;
}

export default function KnowledgeSearchSectionModal({
  item,
  query,
  returnUrl,
  isOpeningSource,
  openSourceError,
  onClose,
  onOpenSource,
}: KnowledgeSearchSectionModalProps) {
  const t = useTranslations("knowledgeSearch");
  const tShared = useTranslations("aiShared");
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!item) return;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const segments = splitHighlightedSnippet(item.snippet, query);
  const aiChatHref = buildKnowledgeSearchAiChatHref(
    item.navigation.aiChatContextRef,
    returnUrl,
  );
  const locatorParts: string[] = [];
  if (item.sectionPath) {
    locatorParts.push(item.sectionPath);
  } else if (item.heading) {
    locatorParts.push(item.heading);
  }
  if (item.pageFrom !== null) {
    locatorParts.push(
      item.pageTo !== null && item.pageTo !== item.pageFrom
        ? t("results.pageRange", { from: item.pageFrom, to: item.pageTo })
        : t("results.pageSingle", { page: item.pageFrom }),
    );
  }

  return (
    <div
      className="fixed inset-0 z-99999 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="knowledge-section-preview-title"
        data-testid="knowledge-search-section-modal"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xl dark:border-gray-800 dark:bg-gray-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4 dark:border-gray-800">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-[11px] font-medium text-success-700 dark:bg-success-500/15 dark:text-success-300">
                <ShieldCheckIcon className="size-3 shrink-0" aria-hidden="true" />
                <span>{tShared("provenance.verifiedKnowledge")}</span>
              </span>
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                {t("sectionPreview.title")}
              </span>
            </div>
            <h2
              id="knowledge-section-preview-title"
              className="truncate text-base font-semibold text-gray-900 dark:text-white"
            >
              {item.title}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label={t("sectionPreview.close")}
            onClick={onClose}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
          >
            <CloseLineIcon className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-xs sm:grid-cols-2 dark:border-gray-800 dark:bg-gray-800/60">
            <div>
              <dt className="font-medium text-gray-500 dark:text-gray-400">
                {t("sectionPreview.version")}
              </dt>
              <dd className="mt-0.5 font-medium text-gray-900 tabular-nums dark:text-gray-100">
                {item.versionNo !== null
                  ? tShared("citations.version", { version: item.versionNo })
                  : item.documentVersionId}
                <span className="ms-1.5 text-[11px] font-normal text-gray-500 dark:text-gray-400">
                  ({item.documentVersionId})
                </span>
              </dd>
            </div>
            {locatorParts.length > 0 && (
              <div>
                <dt className="font-medium text-gray-500 dark:text-gray-400">
                  {t("sectionPreview.locator")}
                </dt>
                <dd className="mt-0.5 font-medium text-gray-900 tabular-nums dark:text-gray-100">
                  {locatorParts.join(" · ")}
                </dd>
              </div>
            )}
          </dl>

          <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm leading-relaxed text-gray-800 dark:border-gray-800 dark:bg-gray-950/60 dark:text-gray-200">
            {segments.map((segment, index) =>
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
          </div>

          {openSourceError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-200"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{openSourceError}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200 px-5 py-3.5 dark:border-gray-800">
          {item.navigation.canOpenInAiChat && (
            <Link
              href={aiChatHref}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <SparkleIcon className="size-3.5 shrink-0 text-brand-500" aria-hidden="true" />
              <span>{tShared("citations.openInAiChat")}</span>
            </Link>
          )}
          {item.navigation.canOpenSource && (
            <button
              type="button"
              disabled={isOpeningSource}
              aria-busy={isOpeningSource}
              onClick={() => onOpenSource(item)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60"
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
        </div>
      </div>
    </div>
  );
}
