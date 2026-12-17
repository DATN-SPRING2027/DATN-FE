"use client";

import { useTranslations } from "next-intl";
import { ChevronDownIcon } from "@/icons";
import type {
  KnowledgeGapFilters,
  KnowledgeGapRuleId,
  KnowledgeGapSeverity,
} from "@/lib/queries/knowledge-gap/knowledge-gap.types";

const RULE_OPTIONS: readonly KnowledgeGapRuleId[] = [
  "GAP-01",
  "GAP-02",
  "GAP-03",
  "GAP-04",
  "GAP-05",
  "GAP-06",
  "GAP-07",
  "GAP-09",
];

const SEVERITY_OPTIONS: readonly KnowledgeGapSeverity[] = [
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
];

interface KnowledgeGapFiltersBarProps {
  readonly filters: KnowledgeGapFilters;
  readonly includeCleared: boolean;
  readonly onChange: (next: KnowledgeGapFilters) => void;
  readonly onToggleCleared: (include: boolean) => void;
  readonly onReset: () => void;
}

export default function KnowledgeGapFiltersBar({
  filters,
  includeCleared,
  onChange,
  onToggleCleared,
  onReset,
}: KnowledgeGapFiltersBarProps) {
  const t = useTranslations("knowledgeGap");

  const hasActiveFilter = Boolean(
    filters.ruleId ||
      filters.severity ||
      filters.statusClass ||
      includeCleared,
  );

  const buildSelectClass = (isActive: boolean) =>
    `h-7 w-full cursor-pointer appearance-none rounded-lg border ps-2.5 pe-6 text-xs font-medium transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 focus:outline-hidden ${
      isActive
        ? "border-brand-300 bg-brand-50/70 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
        : "border-gray-200/90 bg-white text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:border-gray-600"
    }`;

  return (
    <div
      data-testid="knowledge-gap-filters-toolbar"
      className="flex flex-wrap items-center gap-1.5"
    >
      <div className="relative min-w-0 flex-1 sm:w-32 sm:flex-none">
        <select
          aria-label={t("filters.severityLabel")}
          value={filters.severity ?? ""}
          onChange={(e) =>
            onChange({
              ...filters,
              severity: (e.target.value as KnowledgeGapSeverity | "") || "",
            })
          }
          className={buildSelectClass(Boolean(filters.severity))}
        >
          <option value="">{t("filters.allSeverities")}</option>
          {SEVERITY_OPTIONS.map((sev) => (
            <option key={sev} value={sev}>
              {t(`severity.${sev}`)}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none absolute end-1.5 top-1/2 size-3.5 -translate-y-1/2 text-gray-400 dark:text-gray-500"
        />
      </div>

      <div className="relative min-w-0 flex-1 sm:w-44 sm:flex-none">
        <select
          aria-label={t("filters.ruleLabel")}
          value={filters.ruleId ?? ""}
          onChange={(e) =>
            onChange({
              ...filters,
              ruleId: (e.target.value as KnowledgeGapRuleId | "") || "",
            })
          }
          className={buildSelectClass(Boolean(filters.ruleId))}
        >
          <option value="">{t("filters.allRules")}</option>
          {RULE_OPTIONS.map((rule) => (
            <option key={rule} value={rule}>
              {t(`rules.${rule}`)}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none absolute end-1.5 top-1/2 size-3.5 -translate-y-1/2 text-gray-400 dark:text-gray-500"
        />
      </div>

      <button
        type="button"
        aria-pressed={includeCleared}
        onClick={() => onToggleCleared(!includeCleared)}
        className={`inline-flex h-7 shrink-0 cursor-pointer items-center rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
          includeCleared
            ? "border-brand-300 bg-brand-50/70 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300"
            : "border-gray-200/90 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:text-white"
        }`}
      >
        {t("filters.showClearedToggle")}
      </button>

      {hasActiveFilter && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-lg px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
        >
          {t("filters.reset")}
        </button>
      )}
    </div>
  );
}
