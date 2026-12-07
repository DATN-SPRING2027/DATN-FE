"use client";

import { useLocale, useTranslations } from "next-intl";
import type { PlatformDashboardRecord } from "@/lib/queries/platform/usePlatformOperations";
import styles from "../ui/platformCharts.module.css";

export default function RevenueCostsCard({
  data,
}: {
  data: PlatformDashboardRecord["memberships"];
}) {
  const t = useTranslations("platformConsole");
  const locale = useLocale();
  const formatNumber = (value: number) =>
    new Intl.NumberFormat(locale).format(value);

  const segments = [
    {
      key: "active",
      label: t("operatorDesign.active"),
      count: data.active,
      barClass: "bg-success-500",
    },
    {
      key: "pendingInvite",
      label: t("operatorDesign.pendingInvite"),
      count: data.pendingInvite,
      barClass: "bg-warning-500",
    },
    {
      key: "suspended",
      label: t("operatorDesign.suspended"),
      count: data.suspended,
      barClass: "bg-error-500",
    },
    {
      key: "removed",
      label: t("operatorDesign.removed"),
      count: data.removed,
      barClass: "bg-gray-400 dark:bg-gray-500",
    },
  ] as const;

  const breakdownTotal = segments.reduce((sum, item) => sum + item.count, 0);
  const denominator = data.total > 0 ? data.total : breakdownTotal;
  const activePercent =
    denominator > 0 ? Math.round((data.active / denominator) * 100) : 0;

  return (
    <section className={`${styles.panel} flex flex-col justify-between gap-4`}>
      <div>
        <div className={styles.cardHeading}>
          <h2>{t("operatorDesign.membershipDistribution")}</h2>
          <span className="inline-flex shrink-0 items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300">
            {t("liveDashboard.snapshot")}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-2xl font-bold tracking-tight text-gray-900 tabular-nums dark:text-white">
            {formatNumber(data.total)}
          </p>
          {denominator > 0 && (
            <span className="text-xs font-medium text-success-700 tabular-nums dark:text-success-300">
              {t("operatorDesign.active")}: {activePercent}%
            </span>
          )}
        </div>

        {denominator === 0 ? (
          <p className="mt-6 rounded-lg border border-dashed border-gray-200 bg-gray-50/70 px-4 py-6 text-center text-xs text-gray-500 dark:border-gray-800 dark:bg-gray-900/40 dark:text-gray-400">
            {t("operatorDesign.noDistribution")}
          </p>
        ) : (
          <>
            <div
              className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
              aria-hidden="true"
            >
              {segments
                .filter((segment) => segment.count > 0)
                .map((segment) => (
                  <span
                    key={segment.key}
                    className={`h-full ${segment.barClass}`}
                    style={{ width: `${(segment.count / denominator) * 100}%` }}
                  />
                ))}
            </div>

            <dl
              className="mt-5 space-y-3"
              aria-label={t("liveDashboard.snapshot")}
            >
              {segments.map((segment) => {
                const percent = Math.round((segment.count / denominator) * 100);
                return (
                  <div
                    key={segment.key}
                    className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,1.2fr)_auto] items-center gap-3 text-xs"
                  >
                    <dt className="flex min-w-0 items-center gap-2 font-medium text-gray-700 dark:text-gray-200">
                      <span
                        aria-hidden="true"
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${segment.barClass}`}
                      />
                      <span className="truncate">{segment.label}</span>
                    </dt>
                    <dd
                      aria-hidden="true"
                      className="h-2 min-w-0 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                    >
                      <span
                        className={`block h-full rounded-full ${segment.barClass}`}
                        style={{ width: `${percent}%` }}
                      />
                    </dd>
                    <dd className="flex items-center justify-end gap-2 font-semibold tabular-nums text-gray-900 dark:text-white">
                      <span>{formatNumber(segment.count)}</span>
                      <span className="w-9 text-end font-normal text-gray-500 dark:text-gray-400">
                        {percent}%
                      </span>
                    </dd>
                  </div>
                );
              })}
              <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs dark:border-gray-800">
                <dt className="font-medium text-gray-500 dark:text-gray-400">
                  {t("operatorDesign.total")}
                </dt>
                <dd className="font-bold tabular-nums text-gray-900 dark:text-white">
                  {formatNumber(data.total)}
                </dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </section>
  );
}
