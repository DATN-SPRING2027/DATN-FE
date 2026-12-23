"use client";

import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from"react";
import { useTranslations } from"next-intl";
import {
  BookOpenIcon,
  CalenderIcon,
  ClipboardListIcon,
  CodeBracketsIcon,
  GlobeIcon,
  KanbanBoardIcon,
  ListIcon,
  PencilIcon,
  PieChartIcon,
  PlusIcon,
  ShareIcon,
  TimelineBarsIcon,
} from "@/icons";
import { Link } from"@/i18n/navigation";
import type { Project } from"@/lib/queries/projects/useProjects";
import { MonoIcon } from"./WorkMonoIcons";

export type WorkView =
  |"overview"
  |"list"
  |"board"
  |"calendar"
  |"timeline"
  |"development"
  |"forms"
  |"docs"
  |"reports"
  |"work-notes";

function renderTabIcon(view: WorkView): ReactNode {
  switch (view) {
    case "overview":
      return <GlobeIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "list":
      return <ListIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "board":
      return <KanbanBoardIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "calendar":
      return <CalenderIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "timeline":
      return <TimelineBarsIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "development":
      return <CodeBracketsIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "forms":
      return <ClipboardListIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "docs":
      return <BookOpenIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "reports":
      return <PieChartIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "work-notes":
      return <PencilIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export default function WorkPageHeader({
  projectId,
  projectName,
  projectCode,
  projects,
  onProjectChange,
  hasMoreProjects,
  isLoadingMoreProjects,
  onLoadMoreProjects,
  view,
  onViewChange,
  onCreate,
  createButtonRef,
  showCreateButton = true,
  isFullscreen = false,
  onToggleFullscreen,
  itemCount,
  hideProjectBanner = false,
  isPreview = false,
}: {
  projectId: string;
  projectName: string;
  projectCode: string;
  projects?: readonly Project[];
  onProjectChange?: (projectId: string) => void;
  hasMoreProjects?: boolean;
  isLoadingMoreProjects?: boolean;
  onLoadMoreProjects?: () => void;
  view: WorkView;
  onViewChange: (view: WorkView) => void;
  onCreate: () => void;
  createButtonRef: RefObject<HTMLButtonElement | null>;
  showCreateButton?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  itemCount?: number;
  hideProjectBanner?: boolean;
  isPreview?: boolean;
}) {
  const t = useTranslations("work");
  const [copiedLink, setCopiedLink] = useState(false);
  const viewsGroupRef = useRef<HTMLDivElement | null>(null);
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
  }>({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const container = viewsGroupRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      'button[aria-pressed="true"]',
    );
    if (activeEl && activeEl.offsetWidth > 0) {
      setIndicatorStyle({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
      });
    }
  }, [view]);

  const tabs: readonly {
    key: WorkView;
    label: string;
  }[] = [
    { key:"overview", label: t("tabs.overview") },
    { key:"list", label: t("tabs.list") },
    { key:"board", label: t("tabs.board") },
    { key:"calendar", label: t("tabs.calendar") },
    { key:"timeline", label: t("tabs.timeline") },
    { key:"reports", label: t("tabs.reports") },
  ];

  function handleShareSpace() {
    if (typeof window !=="undefined") {
      void navigator.clipboard?.writeText(window.location.href);
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  const projectSelectorControl =
    projects && projects.length > 0 && onProjectChange ? (
      <label className="relative min-w-0">
        <span className="sr-only">{t("selectProject")}</span>
        <select
          aria-label={t("selectProject")}
          value={projectId}
          onChange={(event) => {
            if (event.target.value === "__load_more_projects__") {
              onLoadMoreProjects?.();
              return;
            }
            onProjectChange(event.target.value);
          }}
          className="h-8 max-w-[13rem] cursor-pointer truncate rounded border border-gray-200 bg-white py-1.5 ps-2.5 pe-7 text-xs leading-none font-medium text-gray-700 outline-none focus-visible:border-brand-300 sm:max-w-[15rem] dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
        >
          {projects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.code})
            </option>
          ))}
          {hasMoreProjects && onLoadMoreProjects && (
            <option
              value="__load_more_projects__"
              disabled={isLoadingMoreProjects}
            >
              {isLoadingMoreProjects
                ? t("loadingMoreProjects")
                : t("loadMoreProjects")}
            </option>
          )}
        </select>
      </label>
    ) : null;

  const headerActionControls = (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={handleShareSpace}
        title={t("shareSpace")}
        className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
      >
        <ShareIcon className="h-[13px] w-[13px] shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">
          {copiedLink ? t("linkCopied") : t("shareSpace")}
        </span>
      </button>
      {onToggleFullscreen && (
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-pressed={isFullscreen}
          title={isFullscreen ? t("exitFullscreen") : t("fullscreen")}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-gray-200 bg-white text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <MonoIcon name="maximize" size={14} />
        </button>
      )}
      {showCreateButton && (
        <button
          ref={createButtonRef}
          type="button"
          onClick={onCreate}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded bg-brand-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          <PlusIcon
            viewBox="0 0 12 12"
            className="h-3.5 w-3.5"
            aria-hidden="true"
          />
          {t("create")}
        </button>
      )}
    </div>
  );

  return (
    <header className={hideProjectBanner ? "min-w-0" : "min-w-0 space-y-3"}>
      {/* Project breadcrumb & title banner — sr-only when embedded inside project/global shell */}
      <div className={hideProjectBanner ? "sr-only" : "space-y-3"}>
        <nav
          aria-label={t("breadcrumb")}
          className="flex items-center gap-2 text-xs"
        >
          <Link
            href="/projects"
            className="text-gray-500 hover:text-brand-600 dark:text-gray-400 dark:hover:text-brand-400"
          >
            {t("projects")}
          </Link>
          <span aria-hidden="true" className="text-gray-300 dark:text-gray-600">
            /
          </span>
          <Link
            href={`/projects/${encodeURIComponent(projectId)}`}
            className="text-gray-500 hover:text-brand-600 dark:text-gray-400 dark:hover:text-brand-400"
          >
            {projectName}
          </Link>
          <span aria-hidden="true" className="text-gray-300 dark:text-gray-600">
            /
          </span>
          <span
            aria-current="page"
            className="font-medium text-gray-900 dark:text-white/90"
          >
            {t("title")}
          </span>
        </nav>

        <div className="flex flex-col gap-3 border-b border-gray-200 pb-3 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-gray-300 bg-gray-100 text-xs font-semibold text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
              {projectCode.slice(0, 2).toUpperCase() || "PR"}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                {t("projectSpace")}
              </p>
              <h1 className="truncate text-lg font-semibold text-gray-900 dark:text-white/90">
                {projectName}
              </h1>
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                {projectCode}
              </p>
            </div>
            {!hideProjectBanner && projectSelectorControl}
            {isPreview && (
              <span className="hidden shrink-0 rounded border border-gray-300 bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 md:inline-flex dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
                {t("previewData")}
              </span>
            )}
          </div>

          {!hideProjectBanner && headerActionControls}
        </div>
      </div>

      {/* Top-level View Tab Bar (sits flush at the top of the workspace) */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-gray-200 dark:border-gray-800">
        <div
          ref={viewsGroupRef}
          className="no-scrollbar relative flex min-w-0 max-w-full items-center gap-0.5 overflow-x-auto"
          role="group"
          aria-label={t("viewsLabel")}
        >
          {tabs.map(({ key, label }) => {
            const active = key === view;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => onViewChange(key)}
                className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-500 ${
                  active
                    ? "border-brand-500 font-semibold text-brand-600 dark:text-brand-400"
                    : "border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white/90"
                }`}
              >
                {renderTabIcon(key)}
                {label}
              </button>
            );
          })}

          {indicatorStyle.width > 0 && (
            <span
              aria-hidden="true"
              style={{
                transform: `translateX(${indicatorStyle.left}px)`,
                width: `${indicatorStyle.width}px`,
              }}
              className="pointer-events-none absolute bottom-0 start-0 h-0.5 rounded-full bg-brand-500 transition-[transform,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-brand-400"
            />
          )}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 py-1 pe-1">
          {hideProjectBanner && projectSelectorControl}
          {itemCount !== undefined && (
            <span className="text-xs font-medium tabular-nums text-gray-500 dark:text-gray-400">
              {t("workItemCount", { count: itemCount })}
            </span>
          )}
          {hideProjectBanner && headerActionControls}
        </div>
      </div>
    </header>
  );
}
