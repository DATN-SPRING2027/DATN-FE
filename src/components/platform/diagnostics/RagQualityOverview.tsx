"use client";

import { useId, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import benchmark from "./rag-quality-benchmark.json";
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

const metrics = [
  "recall",
  "ranking",
  "citationPrecision",
  "citationRecall",
] as const;
const questionCount = benchmark.reduce(
  (count, run) => count + run.questions,
  0,
);

export default function RagQualityOverview() {
  const t = useTranslations("platformConsole.ragTrace.quality");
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
          <h2 id={`${id}-heading`}>{t("heading")}</h2>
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
          <figure
            key={metric}
            className={styles.chart}
            aria-labelledby={`${id}-${metric}`}
          >
            <figcaption>
              <div className={styles.metricHeading}>
                <h3 id={`${id}-${metric}`}>{t(`metrics.${metric}.title`)}</h3>
                <strong key={selected.dataset} className={styles.headlineValue}>
                  {percent(selected[metric])}
                </strong>
              </div>
              <p>{t(`metrics.${metric}.description`)}</p>
            </figcaption>
            <div className={styles.plot}>
              <div className={styles.axis} aria-hidden="true">
                <span>{percent(1)}</span>
                <span>{percent(0.5)}</span>
                <span>{percent(0)}</span>
              </div>
              <ul className={styles.columns}>
                {benchmark.map((run) => (
                  <li key={run.dataset}>
                    <button
                      type="button"
                      className={styles.column}
                      aria-label={`${datasetLabels[run.dataset]} ${percent(run[metric])}`}
                      aria-pressed={selectedDataset === run.dataset}
                      onClick={() => setSelectedDataset(run.dataset)}
                    >
                      <span className={styles.barSlot} aria-hidden="true">
                        <span
                          className={styles.bar}
                          style={{ blockSize: `${run[metric] * 100}%` }}
                        />
                      </span>
                      <span className={styles.columnLabel}>
                        {datasetLabels[run.dataset]}
                      </span>
                      <span className={styles.tooltip} aria-hidden="true">
                        <strong>{percent(run[metric])}</strong>
                        <span>{datasetLabels[run.dataset]}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </figure>
        ))}
      </div>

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
