import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import styles from "./RagQualityOverview.module.css";

export type RagQualityMetric =
  | "recall"
  | "ranking"
  | "citationPrecision"
  | "citationRecall";

export type RagQualityChartForm = "lollipop" | "columns" | "dots" | "heatmap";

interface RagQualityRun {
  dataset: string;
  runId: string;
  questions: number;
  recall: number;
  ranking: number;
  citationPrecision: number;
  citationRecall: number;
}

interface RagQualityChartProps {
  id: string;
  metric: RagQualityMetric;
  form: RagQualityChartForm;
  runs: readonly RagQualityRun[];
  selectedDataset: string;
  title: string;
  description: string;
  percent: (value: number) => string;
  onSelectDataset: (dataset: string) => void;
}

const datasetLabels: Record<string, string> = {
  retrievalci_v0: "Retrieval CI",
  vn_mteb: "VN-MTEB",
  wixqa_enterprise: "WixQA",
  org1_northstar: "Northstar",
  org2_nova: "Nova",
  org3_cloudops: "CloudOps",
  org4_mediflow: "MediFlow",
};

const compactDatasetLabels: Record<string, string> = {
  retrievalci_v0: "Retrieval\nCI",
  vn_mteb: "VN-\nMTEB",
  wixqa_enterprise: "WixQA",
  org1_northstar: "Northstar",
  org2_nova: "Nova",
  org3_cloudops: "CloudOps",
  org4_mediflow: "MediFlow",
};

function heatLevel(value: number): "low" | "mid" | "high" {
  if (value < 0.75) return "low";
  if (value < 0.85) return "mid";
  return "high";
}

export default function RagQualityChart({
  id,
  metric,
  form,
  runs,
  selectedDataset,
  title,
  description,
  percent,
  onSelectDataset,
}: RagQualityChartProps) {
  const t = useTranslations("platformRagTrace.quality");
  const selected = runs.find((run) => run.dataset === selectedDataset) ?? runs[0];

  function datasetButton(run: RagQualityRun, className: string, children: ReactNode) {
    const label = datasetLabels[run.dataset] ?? run.dataset;
    const value = run[metric];

    return (
      <button
        type="button"
        className={className}
        aria-label={`${label} ${percent(value)}`}
        aria-pressed={selectedDataset === run.dataset}
        onClick={() => onSelectDataset(run.dataset)}
      >
        {children}
      </button>
    );
  }

  return (
    <figure
      className={styles.chart}
      data-form={form}
      data-metric={metric}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
    >
      <figcaption>
        <div className={styles.metricHeading}>
          <h3 id={`${id}-title`}>{title}</h3>
          <strong key={selected?.dataset} className={styles.headlineValue}>
            {selected ? percent(selected[metric]) : "—"}
          </strong>
        </div>
        <p id={`${id}-description`}>{description}</p>
      </figcaption>

      {form === "lollipop" && (
        <div className={styles.lollipopPlot}>
          <div className={styles.rowAxis} aria-hidden="true">
            <span />
            <div className={styles.axisLabels}>
              <span>{percent(0)}</span>
              <span>{percent(0.5)}</span>
              <span>{percent(1)}</span>
            </div>
            <span />
          </div>
          <ol className={styles.lollipopRows}>
            {runs.map((run) => (
              <li key={run.dataset}>
                {datasetButton(run, styles.lollipopRow, (
                  <>
                    <span className={styles.rowDataset}>
                      {datasetLabels[run.dataset] ?? run.dataset}
                    </span>
                    <span className={styles.scaleTrack} aria-hidden="true">
                      <span
                        className={styles.lollipopStem}
                        style={{ inlineSize: `${run[metric] * 100}%` }}
                      />
                      <span
                        className={styles.lollipopDot}
                        style={{ insetInlineStart: `${run[metric] * 100}%` }}
                      />
                    </span>
                    <strong className={styles.rowValue}>{percent(run[metric])}</strong>
                  </>
                ))}
              </li>
            ))}
          </ol>
        </div>
      )}

      {form === "columns" && (
        <div className={styles.columnPlot}>
          <div className={styles.columnAxis} aria-hidden="true">
            <span>{percent(1)}</span>
            <span>{percent(0.5)}</span>
            <span>{percent(0)}</span>
          </div>
          <ul className={styles.columns}>
            {runs.map((run) =>
              <li key={run.dataset}>
                {datasetButton(run, styles.columnButton, (
                  <>
                    <span className={styles.columnTrack} aria-hidden="true">
                      <span
                        className={styles.columnBar}
                        style={{ blockSize: `${run[metric] * 100}%` }}
                      />
                    </span>
                    <span className={styles.columnLabel}>
                      {compactDatasetLabels[run.dataset] ?? datasetLabels[run.dataset] ?? run.dataset}
                    </span>
                    <span className={styles.tooltip} aria-hidden="true">
                      <strong>{percent(run[metric])}</strong>
                      <span>{datasetLabels[run.dataset] ?? run.dataset}</span>
                    </span>
                  </>
                ))}
              </li>
            )}
          </ul>
        </div>
      )}

      {form === "dots" && (
        <div className={styles.dotPlot}>
          <div className={styles.rowAxis} aria-hidden="true">
            <span />
            <div className={styles.axisLabels}>
              <span>{percent(0)}</span>
              <span>{percent(0.5)}</span>
              <span>{percent(1)}</span>
            </div>
            <span />
          </div>
          <ol className={styles.dotRows}>
            {runs.map((run) => (
              <li key={run.dataset}>
                {datasetButton(run, styles.dotRow, (
                  <>
                    <span className={styles.rowDataset}>
                      {datasetLabels[run.dataset] ?? run.dataset}
                    </span>
                    <span className={styles.dotTrack} aria-hidden="true">
                      <span
                        className={styles.dotMark}
                        style={{ insetInlineStart: `${run[metric] * 100}%` }}
                      />
                      <span className={styles.tooltip}>{percent(run[metric])}</span>
                    </span>
                    <span className={styles.srOnly}>{percent(run[metric])}</span>
                  </>
                ))}
              </li>
            ))}
          </ol>
        </div>
      )}

      {form === "heatmap" && (
        <>
          <ul className={styles.heatGrid}>
            {runs.map((run) =>
              <li key={run.dataset}>
                {datasetButton(run, styles.heatCell, (
                  <>
                    <span className={styles.heatDataset}>
                      {datasetLabels[run.dataset] ?? run.dataset}
                    </span>
                    <span className={styles.heatTile} data-level={heatLevel(run[metric])} aria-hidden="true" />
                    <strong className={styles.heatValue}>{percent(run[metric])}</strong>
                  </>
                ))}
              </li>
            )}
          </ul>
          <div className={styles.heatLegend} role="group" aria-label={t("heatmapLegend")}>
            <span><i data-level="low" aria-hidden="true" />{t("heatmapLegendLow")}</span>
            <span><i data-level="mid" aria-hidden="true" />{t("heatmapLegendMid")}</span>
            <span><i data-level="high" aria-hidden="true" />{t("heatmapLegendHigh")}</span>
          </div>
        </>
      )}
    </figure>
  );
}
