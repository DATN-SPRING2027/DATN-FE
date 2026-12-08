"use client";

import { useId, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import benchmark from "./rag-quality-benchmark.json";
import RagQualityChart, {
  type RagQualityChartForm,
  type RagQualityMetric,
} from "./RagQualityChart";
import styles from "./RagQualityOverview.module.css";

const datasetLabels: Record<string, string> = {
  retrievalci_v0: "RetrievalCI",
  vn_mteb: "VN-MTEB",
  wixqa_enterprise: "WixQA",
  org1_northstar: "Northstar",
  org2_nova: "Nova",
  org3_cloudops: "CloudOps",
  org4_mediflow: "MediFlow",
};

const chartForms: Record<RagQualityMetric, RagQualityChartForm> = {
  recall: "lollipop",
  ranking: "columns",
  citationPrecision: "dots",
  citationRecall: "heatmap",
};
const metrics = Object.keys(chartForms) as RagQualityMetric[];
const questionCount = benchmark.reduce(
  (count, run) => count + run.questions,
  0,
);

export default function RagQualityOverview() {
  const t = useTranslations("platformRagTrace.quality");
  const format = useFormatter();
  const id = useId();
  const [selectedDataset, setSelectedDataset] = useState(benchmark[0].dataset);
  const selected =
    benchmark.find((run) => run.dataset === selectedDataset) ?? benchmark[0];

  function percent(value: number) {
    return format.number(value, { style: "percent", maximumFractionDigits: 2 });
  }

  return (
    <section className={styles.quality} aria-labelledby={`${id}-heading`}>
      <header className={styles.sectionHeader}>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`${id}-heading`}>{t("heading")}</h2>
            <span className="inline-flex shrink-0 items-center rounded-full border border-warning-200 bg-warning-50 px-2.5 py-0.5 text-[11px] font-semibold text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300">
              {t("staticSnapshotBadge")}
            </span>
          </div>
          <p>
            {t("coverage", {
              datasets: benchmark.length,
              questions: questionCount,
            })}
          </p>
        </div>
        <span>{t("reportWindow")}</span>
      </header>

      <div className={styles.toolbar}>
        <label htmlFor={`${id}-dataset`}>{t("datasetLabel")}</label>
        <select
          id={`${id}-dataset`}
          value={selected.dataset}
          onChange={(event) => setSelectedDataset(event.target.value)}
        >
          {benchmark.map((run) => (
            <option key={run.dataset} value={run.dataset}>
              {datasetLabels[run.dataset]}
            </option>
          ))}
        </select>
        <span className={styles.runMetadata}>
          {t("runMetadata", {
            questions: selected.questions,
            runId: selected.runId,
          })}
        </span>
      </div>

      <div className={styles.charts}>
        {metrics.map((metric) => (
          <RagQualityChart
            key={metric}
            id={`${id}-${metric}`}
            metric={metric}
            form={chartForms[metric]}
            runs={benchmark}
            selectedDataset={selected.dataset}
            title={t(`metrics.${metric}.title`)}
            description={t(`metrics.${metric}.description`)}
            percent={percent}
            onSelectDataset={setSelectedDataset}
          />
        ))}
      </div>

      <p className={styles.selectionHint}>{t("selectDataset")}</p>

      <details className={styles.dataDisclosure}>
        <summary>{t("viewData")}</summary>
        <div className={styles.tableScroll}>
          <table>
            <caption className={styles.srOnly}>{t("heading")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("datasetColumn")}</th>
                {metrics.map((metric) => (
                  <th key={metric} scope="col">
                    {t(`metrics.${metric}.title`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {benchmark.map((run) => (
                <tr
                  key={run.dataset}
                  data-selected={run.dataset === selected.dataset}
                >
                  <th scope="row">{datasetLabels[run.dataset]}</th>
                  {metrics.map((metric) => (
                    <td key={metric}>{percent(run[metric])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className={styles.provenance}>{t("provenance")}</p>
    </section>
  );
}
