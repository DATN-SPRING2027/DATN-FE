"use client";

import { useTranslations } from "next-intl";
import {
  BookOpenIcon,
  CloseIcon,
  CpuIcon,
  ExternalLinkIcon,
  SparkleIcon,
} from "@/icons";
import type { JavisCompactCitation } from "../useJavisVoice";

export default function JavisCitationPeek({
  citation,
  projectId,
  onClose,
}: {
  citation: JavisCompactCitation;
  projectId?: string;
  onClose: () => void;
}) {
  const t = useTranslations("meetings");

  const sourceLabel =
    citation.kind === "document"
      ? t("javisSourceDocument")
      : citation.kind === "operational"
        ? t("javisSourceOperational")
        : t("javisSourceSession");

  const targetHref = projectId
    ? citation.kind === "document"
      ? `/projects/${projectId}/documents`
      : `/projects/${projectId}/work`
    : null;

  return (
    <section
      aria-label={sourceLabel}
      className="absolute inset-0 z-20 flex min-h-0 flex-col overflow-hidden bg-white text-start dark:bg-gray-900"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-brand-700 dark:text-brand-300">
          {citation.kind === "document" ? (
            <BookOpenIcon className="size-4 shrink-0" />
          ) : citation.kind === "operational" ? (
            <CpuIcon className="size-4 shrink-0" />
          ) : (
            <SparkleIcon className="size-4 shrink-0" />
          )}
          <span className="shrink-0 rounded bg-brand-50 px-1.5 py-0.5 tabular-nums dark:bg-brand-500/15">
            {`[${citation.ref}]`}
          </span>
          <span className="truncate">{sourceLabel}</span>
        </span>
        <button
          type="button"
          aria-label={t("javisClosePreview")}
          title={t("javisClosePreview")}
          onClick={onClose}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <CloseIcon className="size-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div className="min-w-0">
          <h3 className="text-sm leading-5 font-semibold break-words text-gray-900 dark:text-gray-100">
            {citation.title}
          </h3>
          {citation.subtitle && (
            <p className="mt-1 text-xs font-medium break-words text-gray-500 dark:text-gray-400">
              {citation.subtitle}
            </p>
          )}
          {citation.tool && (
            <p className="mt-1 truncate text-xs font-mono text-gray-500 dark:text-gray-400">
              {citation.tool}
            </p>
          )}
        </div>

        {citation.snippet && (
          <div className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/60">
            <p className="text-xs leading-5 break-words whitespace-pre-wrap text-gray-700 dark:text-gray-200">
              {citation.snippet}
            </p>
          </div>
        )}
      </div>

      {targetHref && (
        <footer className="shrink-0 border-t border-gray-100 px-4 py-3 dark:border-gray-800">
          <a
            href={targetHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-800 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
          >
            <span>
              {t(
                citation.kind === "document"
                  ? "javisOpenDocument"
                  : "javisOpenWorkBoard",
              )}
            </span>
            <ExternalLinkIcon className="size-4 shrink-0" />
          </a>
        </footer>
      )}
    </section>
  );
}
