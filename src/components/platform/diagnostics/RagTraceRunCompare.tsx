"use client";

import { useId } from "react";
import { useFormatter, useTranslations } from "next-intl";
import styles from "./RagTraceRunCompare.module.css";
import type { RagTraceDetail, RagTraceStage } from "./ragTrace.types";
import { latestCheckpointForStage } from "./ragTraceView";

const stages: readonly RagTraceStage[] = [
  "retrieval_candidates",
  "retrieval_selected",
  "tool_pack",
  "model_input",
  "final_citation",
];

function recordedTiming(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value >= 0 ? value : null;
}

export default function RagTraceRunCompare({
  latest,
  previous,
}: {
  latest: RagTraceDetail;
  previous: RagTraceDetail;
}) {
  const t = useTranslations("platformConsole.ragTrace.explorer.compare");
  const tStatus = useTranslations("platformConsole.ragTrace.status");
  const tStage = useTranslations("platformConsole.ragTrace.stage");
  const format = useFormatter();
  const titleId = useId();
  const timingTitleId = useId();
  const timingDescriptionId = useId();
  const runs = [previous, latest] as const;
  const timingRows = [
    {
      key: "totalTime" as const,
      values: runs.map((detail) => recordedTiming(detail.trace.durationMs)),
    },
    {
      key: "firstText" as const,
      values: runs.map((detail) => recordedTiming(detail.trace.firstTextMs)),
    },
  ];
  const timings = timingRows.flatMap(({ values }) =>
    values.filter((value): value is number => value !== null),
  );
  const timingMax = timings.length ? Math.max(...timings) : null;
  const [baselineDuration, candidateDuration] = timingRows[0].values;
  const latencyDelta =
    baselineDuration === null || candidateDuration === null
      ? null
      : candidateDuration - baselineDuration;

  function duration(value: number | null) {
    return value == null
      ? t("notRecorded")
      : format.number(value, {
          style: "unit",
          unit: "millisecond",
          unitDisplay: "short",
          maximumFractionDigits: 2,
        });
  }

  function observedCount(detail: RagTraceDetail, stage: RagTraceStage) {
    const stageCheckpoint = latestCheckpointForStage(detail, stage);
    if (!stageCheckpoint || stageCheckpoint.coverage === "not_recorded") {
      return null;
    }
    return {
      count: new Set(stageCheckpoint.items.filter(
        (item) => item.disposition === "present",
      ).map((item) => item.unitRef)).size,
      coverage: stageCheckpoint.coverage,
    };
  }

  return (
    <section className={styles.compare} aria-labelledby={titleId}>
      <header className={styles.header}>
        <div>
          <h3 id={titleId}>{t("title")}</h3>
          <p>{t("description")}</p>
        </div>
        <div className={styles.delta}>
          <span>{t("latencyDelta")}</span>
          <strong>
            {latencyDelta === null
              ? t("notComparable")
              : `${latencyDelta > 0 ? "+" : latencyDelta < 0 ? "−" : ""}${duration(Math.abs(latencyDelta))}`}
          </strong>
        </div>
      </header>

      <section className={styles.timing} aria-labelledby={timingTitleId}>
        <div className={styles.timingHeading}>
          <h4 id={timingTitleId}>{t("timingTitle")}</h4>
          <p id={timingDescriptionId}>{t("timingDescription")}</p>
        </div>
        <table
          className={styles.timingTable}
          aria-labelledby={timingTitleId}
          aria-describedby={timingDescriptionId}
        >
          <thead>
            <tr>
              <td />
              {runs.map((detail, index) => (
                <th scope="col" key={detail.trace.traceId}>
                  <span className={styles.runName}>
                    {index === 0 ? t("baseline") : t("candidate")}
                  </span>
                  <code title={detail.trace.runId ?? detail.trace.traceId}>
                    {detail.trace.runId ?? detail.trace.traceId}
                  </code>
                  <span className={styles.runOutcome}>
                    {t("outcome")}:{" "}
                    {tStatus(
                      detail.trace.answerStatus ?? detail.trace.runtimeState,
                    )}
                  </span>
                  {timingMax !== null && (
                    <span className={styles.scale}>
                      <span>{duration(0)}</span>
                      <span>{duration(timingMax)}</span>
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {timingRows.map(({ key, values }) => (
              <tr key={key}>
                <th scope="row">{t(key)}</th>
                {values.map((value, index) => (
                  <td key={runs[index].trace.traceId}>
                    <span className={styles.timingValue}>
                      {duration(value)}
                    </span>
                    {value !== null && timingMax !== null && timingMax > 0 && (
                      <span
                        className={styles.track}
                        role="meter"
                        aria-label={`${t(key)} · ${index === 0 ? t("baseline") : t("candidate")}`}
                        aria-valuemin={0}
                        aria-valuemax={timingMax}
                        aria-valuenow={value}
                        aria-valuetext={duration(value)}
                        title={duration(value)}
                      >
                        <span
                          className={styles.mark}
                          style={{
                            inlineSize: `${(value / timingMax) * 100}%`,
                          }}
                        />
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <table className={styles.stageTable} aria-label={t("evidenceAtStage")}>
        <thead>
          <tr>
            <th scope="col">{t("evidenceAtStage")}</th>
            <th scope="col">{t("baseline")}</th>
            <th scope="col">{t("candidate")}</th>
          </tr>
        </thead>
        <tbody>
          {stages.map((stage) => (
            <tr key={stage} data-changed={observedCount(previous, stage)?.count !== observedCount(latest, stage)?.count}>
              <th scope="row">{tStage(stage)}</th>
              {runs.map((detail, index) => {
                const result = observedCount(detail, stage);
                return (
                  <td
                    key={detail.trace.traceId}
                    data-current={index === 1}
                    data-coverage={result?.coverage ?? "not_recorded"}
                  >
                    {result
                      ? t(
                          result.coverage === "complete"
                            ? "evidenceCount"
                            : "incompleteCount",
                          { count: result.count },
                        )
                      : t("notRecorded")}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.footnote}>{t("footnote")}</p>
    </section>
  );
}
