"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { RagTraceSpan } from "./ragTrace.types";
import styles from "./RagTraceSpanGraph.module.css";

type Branch = { span: RagTraceSpan; children: Branch[] };

function buildBranches(spans: readonly RagTraceSpan[]): Branch[] {
  const byId = new Map(spans.map((span) => [span.spanId, { span, children: [] as Branch[] }]));
  const roots: Branch[] = [];

  for (const branch of byId.values()) {
    const parentId = branch.span.parentSpanId;
    const parent = parentId && byId.get(parentId);
    const seen = new Set([branch.span.spanId]);
    let ancestor = parent || undefined;

    while (ancestor && !seen.has(ancestor.span.spanId)) {
      seen.add(ancestor.span.spanId);
      ancestor = ancestor.span.parentSpanId
        ? byId.get(ancestor.span.parentSpanId)
        : undefined;
    }

    // A broken or circular parent chain must still leave its spans inspectable.
    if (parent && !ancestor) parent.children.push(branch);
    else roots.push(branch);
  }

  return roots;
}

function markPath(branch: Branch, selectedId: string | undefined, path: Set<string>): boolean {
  if (branch.span.spanId !== selectedId && !branch.children.some((child) => markPath(child, selectedId, path))) {
    return false;
  }
  path.add(branch.span.spanId);
  return true;
}

export default function RagTraceSpanGraph({
  spans,
  selectedId,
  inspectorId,
  formatDuration,
  onSelect,
}: {
  spans: readonly RagTraceSpan[];
  selectedId: string | undefined;
  inspectorId: string;
  formatDuration: (value: number | null) => string;
  onSelect: (spanId: string) => void;
}) {
  const t = useTranslations("platformConsole.ragTrace");
  const branches = useMemo(() => buildBranches(spans), [spans]);
  const path = new Set<string>();
  branches.some((branch) => markPath(branch, selectedId, path));

  function renderBranch({ span, children }: Branch) {
    const selected = span.spanId === selectedId;
    const step = t(`span.${span.kind}`);
    const status = t(`status.${span.status}`);
    const duration = formatDuration(span.durationMs);
    return (
      <li className={styles.branch} key={span.spanId} data-path={path.has(span.spanId)}>
        <button
          type="button"
          className={styles.node}
          aria-label={t("timelineRow", { step, status, duration })}
          aria-pressed={selected}
          aria-controls={inspectorId}
          onClick={() => onSelect(span.spanId)}
        >
          <span className={styles.nodeName}>
            <span className={styles.port} data-status={span.status} title={status} aria-hidden="true" />
            <strong>{step}</strong>
          </span>
          <span className={styles.nodeMeta}>
            <code>{span.spanId}</code>
            <span>{duration}</span>
          </span>
          {span.status !== "completed" && <span className={styles.nodeMeta}>{status}</span>}
        </button>
        {children.length > 0 && <ol className={styles.children}>{children.map(renderBranch)}</ol>}
      </li>
    );
  }

  return (
    <div className={styles.canvas}>
      <ol className={styles.roots} aria-label={t("traceViews.graphDescription")}>
        {branches.map(renderBranch)}
      </ol>
    </div>
  );
}
