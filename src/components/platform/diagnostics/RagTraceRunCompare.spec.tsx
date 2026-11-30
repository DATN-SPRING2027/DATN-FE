import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import RagTraceRunCompare from "./RagTraceRunCompare";
import { answeredTrace } from "./ragTrace.testFixtures";
import type { RagTraceDetail } from "./ragTrace.types";

describe("RagTraceRunCompare", () => {
  it("uses the latest checkpoint by span sequence and labels incomplete counts", () => {
    const candidate: RagTraceDetail = {
      ...answeredTrace,
      trace: { ...answeredTrace.trace, traceId: "candidate" },
      spans: [
        ...answeredTrace.spans,
        { ...answeredTrace.spans[0], spanId: "later-retrieval", sequence: 20 },
      ],
      checkpoints: [
        {
          spanId: "later-retrieval",
          stage: "retrieval_selected",
          coverage: "partial",
          items: [],
        },
        ...answeredTrace.checkpoints,
      ],
    };
    render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <RagTraceRunCompare previous={answeredTrace} latest={candidate} />
      </NextIntlClientProvider>,
    );

    const region = screen.getByRole("region", {
      name: "What changed between runs?",
    });
    expect(
      within(region).getByText("0 units · incomplete capture"),
    ).toBeVisible();
    const evidenceTable = within(region).getByRole("table", {
      name: "Evidence observed at checkpoint",
    });
    expect(
      within(evidenceTable).getByRole("columnheader", { name: "Baseline" }),
    ).toBeVisible();
    expect(
      within(evidenceTable).getByRole("columnheader", { name: "Comparison" }),
    ).toBeVisible();
    const retrieval = within(evidenceTable).getByRole("row", {
      name: /retrieval/i,
    });
    expect(
      within(retrieval).getByRole("rowheader", { name: "Retrieval" }),
    ).toBeVisible();
    expect(
      within(retrieval).getByText("0 units · incomplete capture"),
    ).toBeVisible();
  });

  it("compares recorded timings on one scale and keeps missing first response unplotted", () => {
    const baseline: RagTraceDetail = {
      ...answeredTrace,
      trace: {
        ...answeredTrace.trace,
        traceId: "baseline",
        durationMs: 1000,
        firstTextMs: null,
      },
    };
    const candidate: RagTraceDetail = {
      ...answeredTrace,
      trace: {
        ...answeredTrace.trace,
        traceId: "candidate",
        durationMs: 2000,
        firstTextMs: 500,
      },
    };
    render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <RagTraceRunCompare previous={baseline} latest={candidate} />
      </NextIntlClientProvider>,
    );

    const chart = screen.getByRole("table", { name: "Timing comparison" });
    const total = within(chart).getByRole("row", { name: /total time/i });
    const first = within(chart).getByRole("row", { name: /first response/i });
    expect(within(total).getAllByRole("meter")).toHaveLength(2);
    expect(within(first).getAllByRole("meter")).toHaveLength(1);
    expect(within(first).getByText("Not recorded")).toBeVisible();
    expect(
      within(chart)
        .getAllByRole("meter")
        .map((meter) => meter.getAttribute("aria-valuemax")),
    ).toEqual(["2000", "2000", "2000"]);
    expect(within(first).getByRole("meter")).toHaveAttribute(
      "aria-valuenow",
      "500",
    );
  });

  it("does not invent a scale or delta when timings are missing", () => {
    const missing: RagTraceDetail = {
      ...answeredTrace,
      trace: {
        ...answeredTrace.trace,
        traceId: "missing",
        durationMs: null,
        firstTextMs: null,
      },
    };
    render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <RagTraceRunCompare
          previous={missing}
          latest={{
            ...missing,
            trace: { ...missing.trace, traceId: "missing-candidate" },
          }}
        />
      </NextIntlClientProvider>,
    );

    const chart = screen.getByRole("table", { name: "Timing comparison" });
    expect(within(chart).queryAllByRole("meter")).toHaveLength(0);
    expect(within(chart).getAllByText("Not recorded")).toHaveLength(4);
    expect(screen.getByText("Not available")).toBeVisible();
  });
});
