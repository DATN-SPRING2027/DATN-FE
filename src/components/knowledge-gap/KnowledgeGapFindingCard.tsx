"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Badge from "@/components/ui/badge/Badge";
import Button from "@/components/ui/button/Button";
import { ArrowRightIcon, MoreDotIcon } from "@/icons";
import type {
  KnowledgeGapAuthorizedAction,
  KnowledgeGapFindingDto,
  KnowledgeGapSeverity,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";
import {
  buildActionHref,
  lifecycleBadgeColor,
  resolveLocalizedExplanation,
  severityBadgeColor,
} from "./knowledge-gap-ui.utils";

interface KnowledgeGapFindingCardProps {
  readonly projectId: string;
  readonly finding: KnowledgeGapFindingDto;
  readonly compact?: boolean;
  readonly variant?: "card" | "row";
  readonly onInspect: (finding: KnowledgeGapFindingDto) => void;
  readonly onTriggerMutationAction?: (
    finding: KnowledgeGapFindingDto,
    action: KnowledgeGapAuthorizedAction,
  ) => void;
}

function severityAccentBorder(severity: KnowledgeGapSeverity): string {
  switch (severity) {
    case "CRITICAL":
    case "HIGH":
      return "border-s-error-500 dark:border-s-error-400";
    case "MEDIUM":
      return "border-s-warning-500 dark:border-s-warning-400";
    case "LOW":
    default:
      return "border-s-gray-300 dark:border-s-gray-700";
  }
}

export default function KnowledgeGapFindingCard({
  projectId,
  finding,
  compact = false,
  variant = "card",
  onInspect,
  onTriggerMutationAction,
}: KnowledgeGapFindingCardProps) {
  const t = useTranslations("knowledgeGap");
  const tCommon = useTranslations("common");
  const localeCode = tCommon("localeCode") === "vi" ? "vi" : "en";

  const [menuOpen, setMenuOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(ev.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setMenuOpen(false);
        triggerBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const navigationActions = finding.authorizedActions.filter(
    (a) => !a.isMutation,
  );
  const mutationActions = finding.authorizedActions.filter((a) => a.isMutation);

  const retryAction =
    mutationActions.find((a) => a.kind === "RETRY_INDEXING") ?? null;
  const primaryNavAction =
    !retryAction && navigationActions.length > 0 ? navigationActions[0]! : null;
  const primaryNavHref = primaryNavAction
    ? buildActionHref(projectId, primaryNavAction)
    : null;

  const secondaryNavActions = primaryNavAction
    ? navigationActions.slice(1)
    : navigationActions;
  const secondaryMutationActions = retryAction
    ? mutationActions.filter((a) => a !== retryAction)
    : mutationActions;

  const handleToggleMenu = () => {
    if (!menuOpen && triggerBtnRef.current && typeof window !== "undefined") {
      const rect = triggerBtnRef.current.getBoundingClientRect();
      setOpenUpward(rect.bottom + 180 > window.innerHeight);
    }
    setMenuOpen((prev) => !prev);
  };

  const containerClass =
    variant === "row"
      ? `group/row relative flex flex-col gap-2 border-s-[3px] ${severityAccentBorder(finding.severity)} px-4 py-3 transition-colors hover:bg-gray-50/70 sm:flex-row sm:items-center sm:justify-between sm:gap-4 dark:hover:bg-white/[0.02]`
      : `group/row relative flex flex-col gap-2 rounded-xl border border-gray-200 border-s-[3px] ${severityAccentBorder(finding.severity)} bg-white p-3.5 transition-colors hover:border-gray-300 sm:flex-row sm:items-center sm:justify-between sm:gap-4 dark:border-gray-800 dark:bg-white/[0.03] dark:hover:border-gray-700`;

  return (
    <article className={containerClass}>
      {/* Left: 3 core user signals (Severity, Entity + Type, 1-line Reason) */}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge
            size="sm"
            color={severityBadgeColor(finding.severity)}
            variant="light"
          >
            {t(`severity.${finding.severity}`)}
          </Badge>

          <button
            type="button"
            onClick={() => onInspect(finding)}
            className="min-w-0 cursor-pointer text-start text-sm font-semibold text-gray-900 transition-colors hover:text-brand-700 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-white dark:hover:text-brand-300"
          >
            <span className="break-words">{finding.entityDisplayLabel}</span>
          </button>

          <span className="text-xs text-gray-500 dark:text-gray-400">
            {t(`entityTypes.${finding.entityType}`)}
          </span>

          {finding.lifecycleState !== "ACTIVE" && (
            <Badge
              size="sm"
              color={lifecycleBadgeColor(finding.lifecycleState)}
              variant="light"
            >
              {t(`lifecycle.${finding.lifecycleState}`)}
            </Badge>
          )}

          {finding.occurrenceCount > 1 && (
            <span className="text-xs font-medium tabular-nums text-error-600 dark:text-error-400">
              {t("card.reopenedCount", { count: finding.occurrenceCount })}
            </span>
          )}

          {finding.linkedGapRecord && (
            <Badge size="sm" color="primary" variant="light">
              {t("card.linkedRecord", {
                status: t(`lifecycle.${finding.linkedGapRecord.status}`),
              })}
            </Badge>
          )}
        </div>

        <p className="line-clamp-2 break-words text-[13px] leading-5 text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">
          {resolveLocalizedExplanation(finding, t as never, localeCode)}
        </p>
      </div>

      {/* Right: 1 direct Primary Action + compact More (...) menu for Inspect & Secondary Mutations */}
      <div className="flex shrink-0 items-center justify-end gap-1.5">
        {retryAction && onTriggerMutationAction && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onTriggerMutationAction(finding, retryAction)}
            className="h-7 px-2.5 py-0 text-xs font-medium"
          >
            {t(retryAction.labelKey as never)}
          </Button>
        )}

        {primaryNavAction && primaryNavHref && (
          <Link
            href={primaryNavHref}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-gray-200/90 bg-white px-2.5 text-xs font-medium whitespace-nowrap text-gray-700 transition-colors hover:border-brand-300 hover:bg-brand-50/60 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
          >
            <span>{t(primaryNavAction.labelKey as never)}</span>
            <ArrowRightIcon
              aria-hidden="true"
              className="size-3 shrink-0 rtl:rotate-180"
            />
          </Link>
        )}

        <div ref={menuContainerRef} className="relative">
          <button
            ref={triggerBtnRef}
            type="button"
            aria-label={t("card.moreActions")}
            title={t("card.moreActions")}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={handleToggleMenu}
            className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
              menuOpen
                ? "border-gray-300 bg-gray-100 text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                : "border-transparent text-gray-500 hover:border-gray-200 hover:bg-gray-100/80 hover:text-gray-900 dark:text-gray-400 dark:hover:border-gray-700 dark:hover:bg-gray-800 dark:hover:text-white"
            }`}
          >
            <MoreDotIcon aria-hidden="true" className="size-4" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className={`absolute end-0 z-30 w-52 rounded-xl border border-gray-200 bg-white p-1 shadow-theme-lg dark:border-gray-700 dark:bg-gray-900 ${
                openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
              }`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onInspect(finding);
                }}
                className="flex w-full cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-start text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 dark:hover:text-white"
              >
                {t("card.inspectDetails")}
              </button>

              {secondaryNavActions.map((action) => {
                const href = buildActionHref(projectId, action);
                if (!href) return null;
                return (
                  <Link
                    key={`${action.kind}-${action.targetId}`}
                    href={href}
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 dark:hover:text-white"
                  >
                    <span className="truncate">
                      {t(action.labelKey as never)}
                    </span>
                    <ArrowRightIcon
                      aria-hidden="true"
                      className="size-3 shrink-0 text-gray-400 rtl:rotate-180"
                    />
                  </Link>
                );
              })}

              {!compact &&
                onTriggerMutationAction &&
                secondaryMutationActions.length > 0 && (
                  <>
                    <div
                      role="separator"
                      className="my-1 border-t border-gray-100 dark:border-gray-800"
                    />
                    {secondaryMutationActions.map((action) => (
                      <button
                        key={`${action.kind}-${action.targetId}`}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onTriggerMutationAction(finding, action);
                        }}
                        className="flex w-full cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-start text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 dark:hover:text-white"
                      >
                        {t(action.labelKey as never)}
                      </button>
                    ))}
                  </>
                )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
