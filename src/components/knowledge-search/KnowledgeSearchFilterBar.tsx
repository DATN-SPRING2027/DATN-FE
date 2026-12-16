"use client";

import { useTranslations } from "next-intl";
import { CloseLineIcon, FilterIcon, InfoIcon } from "@/icons";
import type { KnowledgeSearchSourceType } from "@/lib/queries/knowledge-search/knowledge-search.types";
import type { BackendTask } from "@/lib/queries/tasks/useTasks";
import { cn } from "@/utils";

const SELECTABLE_SOURCE_TYPES: readonly KnowledgeSearchSourceType[] = [
  "PROJECT_DOCUMENT",
  "WORK_REPORT",
  "SAG_DOCUMENT",
];

export interface KnowledgeSearchFilterBarProps {
  readonly sourceTypes: readonly KnowledgeSearchSourceType[];
  readonly taskId: string;
  readonly versionInput: string;
  readonly versionError: string | null;
  readonly tasks: readonly BackendTask[];
  readonly tasksLoading: boolean;
  readonly disabled: boolean;
  readonly isOpen: boolean;
  readonly onToggleOpen: () => void;
  readonly onToggleSourceType: (type: KnowledgeSearchSourceType) => void;
  readonly onClearSourceTypes: () => void;
  readonly onTaskIdChange: (taskId: string) => void;
  readonly onVersionInputChange: (value: string) => void;
  readonly onClearAllFilters: () => void;
}

export default function KnowledgeSearchFilterBar({
  sourceTypes,
  taskId,
  versionInput,
  versionError,
  tasks,
  tasksLoading,
  disabled,
  isOpen,
  onToggleOpen,
  onToggleSourceType,
  onClearSourceTypes,
  onTaskIdChange,
  onVersionInputChange,
  onClearAllFilters,
}: KnowledgeSearchFilterBarProps) {
  const t = useTranslations("knowledgeSearch");

  const activeFilterCount =
    (sourceTypes.length > 0 ? 1 : 0) +
    (taskId.trim() ? 1 : 0) +
    (versionInput.trim() ? 1 : 0);

  return (
    <div className="rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="knowledge-search-filters-toggle"
            aria-expanded={isOpen}
            aria-controls="knowledge-search-filters-panel"
            onClick={onToggleOpen}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
              isOpen || activeFilterCount > 0
                ? "border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
                : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700",
            )}
          >
            <FilterIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("filters.toggle")}</span>
            {activeFilterCount > 0 && (
              <span className="ms-0.5 rounded-full bg-brand-500 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums">
                {t("filters.activeCount", { count: activeFilterCount })}
              </span>
            )}
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              data-testid="knowledge-search-clear-filters"
              disabled={disabled}
              onClick={onClearAllFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
            >
              <CloseLineIcon className="size-3 shrink-0" aria-hidden="true" />
              <span>{t("filters.clearFilters")}</span>
            </button>
          )}
        </div>

        <p className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
          <InfoIcon className="size-3.5 shrink-0 text-gray-400 dark:text-gray-500" aria-hidden="true" />
          <span>{t("filters.eligibilityNote")}</span>
        </p>
      </div>

      {isOpen && (
        <div
          id="knowledge-search-filters-panel"
          data-testid="knowledge-search-filters-panel"
          className="grid grid-cols-1 gap-4 border-t border-gray-200 px-4 py-3.5 md:grid-cols-12 dark:border-gray-800"
        >
          {/* Real Filter 1: Eligible Source Types */}
          <div className="md:col-span-12">
            <span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">
              {t("filters.sourceTypeLabel")}
            </span>
            <div
              role="group"
              aria-label={t("filters.sourceTypeLabel")}
              className="flex flex-wrap gap-1.5"
            >
              <button
                type="button"
                data-testid="knowledge-search-filter-source-all"
                aria-pressed={sourceTypes.length === 0}
                disabled={disabled}
                onClick={onClearSourceTypes}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-50",
                  sourceTypes.length === 0
                    ? "border-brand-500 bg-brand-500 text-white"
                    : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700",
                )}
              >
                {t("filters.sourceTypes.all")}
              </button>
              {SELECTABLE_SOURCE_TYPES.map((type) => {
                const selected = sourceTypes.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    data-testid={`knowledge-search-filter-source-${type}`}
                    aria-pressed={selected}
                    disabled={disabled}
                    onClick={() => onToggleSourceType(type)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-50",
                      selected
                        ? "border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-400 dark:bg-brand-500/20 dark:text-brand-200"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700",
                    )}
                  >
                    {t(`filters.sourceTypes.${type}`)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Real Filter 2: Linked Task Association */}
          <div className="md:col-span-7">
            <label
              htmlFor="knowledge-search-task-filter"
              className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300"
            >
              {t("filters.taskLabel")}
            </label>
            <select
              id="knowledge-search-task-filter"
              data-testid="knowledge-search-task-filter"
              value={taskId}
              disabled={disabled || tasksLoading}
              onChange={(event) => onTaskIdChange(event.target.value)}
              className="h-9 w-full rounded-lg border border-gray-300 bg-white ps-3 pe-8 text-xs text-gray-800 shadow-theme-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            >
              <option value="">{t("filters.taskAll")}</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.key ? `${task.key} — ${task.title}` : task.title}
                </option>
              ))}
            </select>
          </div>

          {/* Real Filter 3: Exact Current Version Number */}
          <div className="md:col-span-5">
            <label
              htmlFor="knowledge-search-version-filter"
              className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300"
            >
              {t("filters.versionLabel")}
            </label>
            <input
              id="knowledge-search-version-filter"
              data-testid="knowledge-search-version-filter"
              type="number"
              inputMode="numeric"
              min={1}
              max={10000}
              step={1}
              value={versionInput}
              disabled={disabled}
              placeholder={t("filters.versionPlaceholder")}
              aria-invalid={Boolean(versionError)}
              onChange={(event) => onVersionInputChange(event.target.value)}
              className={cn(
                "h-9 w-full rounded-lg border bg-white px-3 text-xs text-gray-800 shadow-theme-xs tabular-nums focus:outline-none focus:ring-2 disabled:opacity-50 dark:bg-gray-900 dark:text-gray-100",
                versionError
                  ? "border-error-400 focus:border-error-500 focus:ring-error-500/20 dark:border-error-500"
                  : "border-gray-300 focus:border-brand-500 focus:ring-brand-500/20 dark:border-gray-700",
              )}
            />
            {versionError && (
              <p
                role="alert"
                className="mt-1 text-xs text-error-600 dark:text-error-400"
              >
                {versionError}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
