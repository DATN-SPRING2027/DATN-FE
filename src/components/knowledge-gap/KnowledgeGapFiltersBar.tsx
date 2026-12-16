"use client";

import { useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import { FilterIcon } from "@/icons";
import type {
  KnowledgeGapFilters,
  KnowledgeGapFindingLifecycleState,
  KnowledgeGapRuleId,
  KnowledgeGapSeverity,
  KnowledgeGapStatusClass,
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

const STATUS_CLASS_OPTIONS: readonly KnowledgeGapStatusClass[] = [
  "CONFIRMED_VIOLATION",
  "POTENTIAL_IMPROVEMENT",
  "INSUFFICIENT_INFORMATION",
  "EVALUATION_UNAVAILABLE",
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

  const selectClass =
    "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 focus:border-brand-500 focus:outline-hidden dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="flex flex-col gap-1">
          <span className="flex items-center gap-1 text-theme-xs font-medium text-gray-600 dark:text-gray-400">
            <FilterIcon aria-hidden="true" className="size-3.5 shrink-0" />
            {t("filters.ruleLabel")}
          </span>
          <select
            aria-label={t("filters.ruleLabel")}
            value={filters.ruleId ?? ""}
            onChange={(e) =>
              onChange({
                ...filters,
                ruleId: (e.target.value as KnowledgeGapRuleId | "") || "",
              })
            }
            className={selectClass}
          >
            <option value="">{t("filters.allRules")}</option>
            {RULE_OPTIONS.map((rule) => (
              <option key={rule} value={rule}>
                {t(`rules.${rule}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-theme-xs font-medium text-gray-600 dark:text-gray-400">
            {t("filters.severityLabel")}
          </span>
          <select
            aria-label={t("filters.severityLabel")}
            value={filters.severity ?? ""}
            onChange={(e) =>
              onChange({
                ...filters,
                severity: (e.target.value as KnowledgeGapSeverity | "") || "",
              })
            }
            className={selectClass}
          >
            <option value="">{t("filters.allSeverities")}</option>
            {SEVERITY_OPTIONS.map((sev) => (
              <option key={sev} value={sev}>
                {t(`severity.${sev}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-theme-xs font-medium text-gray-600 dark:text-gray-400">
            {t("filters.statusClassLabel")}
          </span>
          <select
            aria-label={t("filters.statusClassLabel")}
            value={filters.statusClass ?? ""}
            onChange={(e) =>
              onChange({
                ...filters,
                statusClass:
                  (e.target.value as KnowledgeGapStatusClass | "") || "",
              })
            }
            className={selectClass}
          >
            <option value="">{t("filters.allStatusClasses")}</option>
            {STATUS_CLASS_OPTIONS.map((sc) => (
              <option key={sc} value={sc}>
                {t(`statusClass.${sc}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-theme-xs font-medium text-gray-600 dark:text-gray-400">
            {t("filters.stateLabel")}
          </span>
          <select
            aria-label={t("filters.stateLabel")}
            value={includeCleared ? "ALL" : "ACTIVE"}
            onChange={(e) => {
              const val = e.target.value as
                | KnowledgeGapFindingLifecycleState
                | "ALL";
              onToggleCleared(val === "ALL");
            }}
            className={selectClass}
          >
            <option value="ACTIVE">{t("filters.allStates")}</option>
            <option value="ALL">{t("filters.includeCleared")}</option>
          </select>
        </label>

        <div className="flex items-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasActiveFilter}
            onClick={onReset}
            className="w-full py-2"
          >
            {t("filters.reset")}
          </Button>
        </div>
      </div>
    </div>
  );
}
