"use client";

import { useTranslations } from "next-intl";

export default function SimulationBadge() {
  const t = useTranslations("platformConsole");

  return (
    <span
      title={t("referenceCharts.notice")}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-warning-200 bg-warning-50 px-2.5 py-0.5 text-[11px] font-semibold text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300"
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning-500 dark:bg-warning-400"
      />
      <span>{t("referenceCharts.simulated")}</span>
    </span>
  );
}
