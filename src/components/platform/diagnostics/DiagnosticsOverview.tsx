"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  safeRequestIdPattern,
  usePlatformAuditEventsQuery,
  type PlatformAuditEvent,
} from "@/lib/queries/platform/usePlatformOperations";
import { isReadAccessLost } from "../PlatformOperationsUi";
import type { PlatformOperationsViewModel } from "../usePlatformOperationsViewModel";
import styles from "./TraceDesk.module.css";

const auditPageSize = 25;

export function diagnosticsHref(
  requestId?: string,
  view: "requests" | "quality" | "live" | "sample" = "live",
) {
  const params = new URLSearchParams();
  if (requestId) params.set("requestId", requestId);
  if (
    view === "sample" ||
    view === "quality" ||
    (view === "live" && !requestId) ||
    (view === "requests" && requestId)
  ) {
    params.set("view", view);
  }
  return params.size ? `/platform/diagnostics?${params}` : "/platform/diagnostics";
}

export default function DiagnosticsOverview({ model }: {
  model: PlatformOperationsViewModel;
}) {
  const t = useTranslations("platformConsole.operations.traceDesk");
  const format = useFormatter();
  const { canReadServices, permissions, services } = model;
  const canReadAudit = permissions.includes("platform.audit.read");
  const audit = usePlatformAuditEventsQuery({ page: 1, pageSize: auditPageSize }, canReadAudit);
  const auditEvents = canReadAudit && !isReadAccessLost(audit.error) ? audit.data?.data : undefined;
  const serviceList = canReadServices && !isReadAccessLost(services.error) ? services.data : undefined;
  const requests = new Map<string, PlatformAuditEvent>();
  for (const event of auditEvents ?? []) {
    if (event.requestId && safeRequestIdPattern.test(event.requestId) && !requests.has(event.requestId)) {
      requests.set(event.requestId, event);
    }
  }
  const ready = serviceList?.filter(({ readiness }) => readiness === "READY").length;
  const attention = serviceList?.filter(({ readiness }) => readiness === "DEGRADED" || readiness === "UNAVAILABLE").length;
  const unknown = serviceList?.filter(({ readiness }) => readiness === "UNKNOWN").length;

  return (
    <div className={styles.overview}>
      {canReadServices && (
        <section className={styles.health} aria-labelledby="diagnostics-health">
          <div className={styles.overviewHeading}>
            <h3 id="diagnostics-health">{t("healthTitle")}</h3>
            <Link href="/platform/services">{t("viewServices")} <span aria-hidden="true">↗</span></Link>
          </div>
          {serviceList ? (
            <dl className={styles.healthStats}>
              <div><dt>{t("readyServices")}</dt><dd>{format.number(ready ?? 0)} <small>/ {format.number(serviceList.length)}</small></dd></div>
              <div><dt>{t("attentionServices")}</dt><dd>{format.number(attention ?? 0)}</dd></div>
              <div><dt>{t("unknownServices")}</dt><dd>{format.number(unknown ?? 0)}</dd></div>
            </dl>
          ) : (
            <p className={styles.overviewState} role="status">{t(services.isError ? "healthUnavailable" : "healthLoading")}</p>
          )}
          {serviceList && services.isRefetchError && (
            <p className={styles.overviewState} role="status">{t("refreshFailed")}</p>
          )}
        </section>
      )}

      <section className={styles.recentRequests} aria-labelledby="diagnostics-recent">
        <div className={styles.overviewHeading}>
          <div>
            <h3 id="diagnostics-recent">{t("recentTitle")}</h3>
            {auditEvents && (
              <p>{t("recentScope", { count: auditEvents.length })}</p>
            )}
          </div>
          {auditEvents && <Link href="/platform/audit">{t("viewAudit")} <span aria-hidden="true">↗</span></Link>}
        </div>
        {requests.size > 0 ? (
          <ul className={styles.requestList}>
            {Array.from(requests, ([requestId, event]) => (
              <li key={requestId}>
                <Link href={diagnosticsHref(requestId)} className={styles.requestLink}>
                  <span><code>{requestId}</code><span>{event.action}</span></span>
                  <time dateTime={event.occurredAt}>{format.dateTime(new Date(event.occurredAt), {
                    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
                  })}</time>
                  <span aria-hidden="true">↗</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.overviewState} role="status">
            {t(!canReadAudit ? "recentRestricted" : audit.isError ? "recentUnavailable" : !auditEvents ? "recentLoading" : "recentEmpty")}
          </p>
        )}
        {auditEvents && audit.isRefetchError && (
          <p className={styles.overviewState} role="status">{t("refreshFailed")}</p>
        )}
      </section>
    </div>
  );
}
