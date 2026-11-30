"use client";

import { useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { RefreshCw, Search, ArrowLeft, ArrowUpRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api-client";
import {
  usePlatformRagDetail,
  usePlatformRagRuns,
} from "@/lib/queries/platform/usePlatformRagTraces";
import { isReadAccessLost } from "../PlatformOperationsUi";
import RagTraceDetailView from "./RagTraceDetailView";
import styles from "./LiveRagTraceExplorer.module.css";

export default function LiveRagTraceExplorer({
  traceId,
  enabled,
}: {
  traceId: string;
  enabled: boolean;
}) {
  const t = useTranslations("platformConsole.ragTrace.live");
  const trace = useTranslations("platformConsole.ragTrace");
  const format = useFormatter();
  const [request, setRequest] = useState("");
  const [filter, setFilter] = useState("");
  const invalidTraceId =
    Boolean(traceId) && !/^[A-Za-z0-9._:-]{1,128}$/.test(traceId);
  const list = usePlatformRagRuns(filter, enabled && !traceId);
  const selected = usePlatformRagDetail(traceId, enabled);
  const query = traceId ? selected : list;
  const error = query.error;
  const missing =
    error instanceof ApiError && error.code === "RAG_TRACE_NOT_FOUND";
  const unavailable =
    error instanceof ApiError && [404, 501, 503].includes(error.status);
  const hasReadableData = Boolean(query.data) && !isReadAccessLost(error);
  const blockingError = Boolean(error) && !hasReadableData;
  const rows = !isReadAccessLost(list.error)
    ? (list.data?.pages.flatMap((page) => page.data) ?? [])
    : [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilter(request.trim());
  }

  return (
    <section className={styles.live} aria-label={t("title")}>
      {traceId ? (
        <Link
          className={styles.back}
          href="/platform/diagnostics?view=requests"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          {t("back")}
        </Link>
      ) : (
        <form className={styles.toolbar} onSubmit={submit}>
          <label className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <input
              value={request}
              onChange={(event) => setRequest(event.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
              maxLength={128}
            />
          </label>
          <button type="submit">{t("filter")}</button>
          <button
            type="button"
            aria-label={t("refresh")}
            onClick={() => void list.refetch()}
            disabled={list.isFetching}
          >
            <RefreshCw size={15} aria-hidden="true" />
          </button>
        </form>
      )}

      {invalidTraceId && (
        <div className={styles.empty} role="alert">
          <h2>{t("invalidId")}</h2>
        </div>
      )}
      {!invalidTraceId && query.isPending && (
        <div className={styles.loading} role="status">
          {t("loading")}
        </div>
      )}
      {error && !blockingError && (
        <div className={styles.refreshNotice} role="status">
          <span>{t("refreshFailed")}</span>
          <button type="button" onClick={() => void query.refetch()}>
            {t("retry")}
          </button>
        </div>
      )}
      {blockingError && (
        <div className={styles.empty} role="alert">
          <h2>
            {t(
              missing
                ? "missingTitle"
                : unavailable
                  ? "unavailableTitle"
                  : "errorTitle",
            )}
          </h2>
          <p>
            {t(
              missing
                ? "missingBody"
                : unavailable
                  ? "unavailableBody"
                  : "errorBody",
            )}
          </p>
          <button type="button" onClick={() => void query.refetch()}>
            {t("retry")}
          </button>
        </div>
      )}
      {!blockingError && traceId && selected.data && (
        <RagTraceDetailView detail={selected.data} />
      )}
      {!blockingError &&
        !traceId &&
        !list.isPending &&
        (rows.length === 0 ? (
          <div className={styles.empty} role="status">
            <h2>{t("emptyTitle")}</h2>
            <p>{t(filter ? "emptyFilter" : "emptyBody")}</p>
            {filter && (
              <button
                type="button"
                onClick={() => {
                  setFilter("");
                  setRequest("");
                }}
              >
                {t("clear")}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className={styles.listHeading}>
              <h2>{t("recent")}</h2>
              <span>{t("count", { count: rows.length })}</span>
            </div>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">{t("question")}</th>
                    <th scope="col">{t("started")}</th>
                    <th scope="col">{t("duration")}</th>
                    <th scope="col">{t("outcome")}</th>
                    <th scope="col">{t("capture")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((run) => (
                    <tr key={run.traceId}>
                      <td>
                        <Link
                          className={styles.question}
                          aria-label={`${run.question || run.requestId} · ${run.requestId}`}
                          href={`/platform/diagnostics?view=requests&traceId=${encodeURIComponent(run.traceId)}`}
                        >
                          <strong>{run.question || run.requestId}</strong>
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                        <code>{run.requestId}</code>
                      </td>
                      <td>
                        <time dateTime={run.startedAt}>
                          {format.dateTime(new Date(run.startedAt), {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </time>
                      </td>
                      <td>
                        {run.durationMs == null
                          ? trace("notRecorded")
                          : format.number(run.durationMs / 1000, {
                              style: "unit",
                              unit: "second",
                              maximumFractionDigits: 2,
                            })}
                      </td>
                      <td>
                        <span
                          className={styles.status}
                          data-status={run.answerStatus ?? run.runtimeState}
                        >
                          {trace(
                            `status.${run.answerStatus ?? run.runtimeState}`,
                          )}
                        </span>
                      </td>
                      <td>{trace(`captureState.${run.captureState}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.hasNextPage && (
              <button
                type="button"
                className={styles.more}
                disabled={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
              >
                {t("more")}
              </button>
            )}
          </>
        ))}
      {!traceId && !blockingError && !list.isPending && rows.length > 0 && (
        <p className={styles.note}>{t("coverage")}</p>
      )}
    </section>
  );
}
