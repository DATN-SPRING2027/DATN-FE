import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import RagTraceExplorer from "./RagTraceExplorer";

vi.mock("./ragTrace.testFixtures", async (importOriginal) => {
  const fixtures = await importOriginal<typeof import("./ragTrace.testFixtures")>();
  return {
    ...fixtures,
    answeredTrace: {
      ...fixtures.answeredTrace,
      spans: fixtures.answeredTrace.spans.map((span) =>
        span.spanId === "rank" ? { ...span, durationMs: 0.5 } : span,
      ),
    },
    trimmedTrace: {
      ...fixtures.trimmedTrace,
      spans: fixtures.trimmedTrace.spans.map((span) =>
        span.spanId === "rank" ? { ...span, startOffsetMs: null, durationMs: null } : span,
      ),
    },
  };
});

function explorer() {
  return (
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <RagTraceExplorer />
    </NextIntlClientProvider>
  );
}

function resultRows() {
  const body = screen
    .getByRole("table", { name: "Table view" })
    .querySelector("tbody");
  if (!body) throw new Error("Observation table body was not rendered");
  return within(body).getAllByRole("button");
}

function renderTable() {
  render(explorer());
  fireEvent.click(screen.getByRole("button", { name: "Table view" }));
}

describe("RagTraceExplorer", () => {
  it("shows root observations and opens the selected trace's evidence path", () => {
    renderTable();

    const rows = resultRows();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("heading", { name: "RAG trace" })).toBeNull();

    fireEvent.click(rows[1]);
    expect(rows[1]).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Open trace workspace" }));
    expect(screen.getByRole("heading", { name: "RAG trace" })).toBeVisible();
    expect(screen.queryByRole("table", { name: "Table view" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Evidence path" }));
    expect(
      screen.getByRole("button", { name: "E-90, Citation: Citation [2]" }),
    ).toBeVisible();
  });

  it("filters all observation rows with the supported query fields", () => {
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: "All observations" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search observations" }), {
      target: { value: "name:retrieval" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    const rows = resultRows();
    expect(rows).toHaveLength(2);
    rows.forEach((row) => expect(row).toHaveTextContent("Retrieval"));

    fireEvent.change(screen.getByRole("textbox", { name: "Search observations" }), {
      target: { value: "latency:>300" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(resultRows().length).toBeGreaterThan(2);
  });

  it("switches between the table and a measured-duration chart", () => {
    render(explorer());

    expect(
      screen.getByRole("region", { name: "Latency chart for 2 sample observations" }),
    ).toBeVisible();
    expect(screen.getByText(/too small for percentile statistics/i)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Table view" }));
    expect(screen.getByRole("table", { name: "Table view" })).toBeVisible();
  });

  it("sorts observations by their actual start and preserves unrecorded measurements", () => {
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: "All observations" }));
    const table = screen.getByRole("table", { name: "Table view" });
    const rankingRow = within(table).getAllByRole("button", { name: /Ranking/ })
      .map((button) => button.closest("tr")!)
      .find((row) => row.textContent?.includes("trace_rag_q8217_02"))!;
    expect(rankingRow).toHaveTextContent("Not recorded");
    expect(resultRows()[0]).toHaveTextContent("Generation");
    expect(resultRows()[0].closest("tr")).toHaveTextContent("36.750");

    fireEvent.click(screen.getByRole("button", { name: "Chart view" }));
    const chart = screen.getByRole("region", { name: /Latency chart for/ });
    const unrecordedRow = within(chart).getAllByRole("button", { name: /Ranking/ })
      .find((button) => button.textContent?.includes("trace_rag_q8217_02"))!;
    expect(unrecordedRow).toHaveTextContent("Duration not recorded");
    expect(unrecordedRow.querySelector('[class*="chartBar"]')).toBeNull();
  });

  it("shows recorded offsets in an interactive waterfall and marks missing timing", () => {
    render(explorer());
    fireEvent.click(screen.getByRole("button", { name: "All observations" }));
    fireEvent.click(screen.getByRole("button", { name: "Waterfall" }));
    const waterfall = screen.getByRole("region", { name: "Observation waterfall" });
    const retrieval = within(waterfall).getAllByRole("button", { name: /Retrieval/ })
      .find((button) => button.textContent?.includes("run_4f09b"))!;
    expect(retrieval).toHaveTextContent("100 ms → 500 ms");
    fireEvent.click(retrieval);
    expect(retrieval).toHaveAttribute("aria-pressed", "true");
    const missing = within(waterfall).getAllByRole("button", { name: /Ranking/ })
      .find((button) => button.textContent?.includes("run_4f09b"))!;
    expect(missing).toHaveTextContent("Timing not recorded");
    expect(missing.querySelector('[class*="timelineBar"]')).toBeNull();
    expect(screen.getByText(/runs do not share a clock/i)).toBeVisible();
  });

  it("scales sub-millisecond durations to the chart's actual maximum", () => {
    render(explorer());
    fireEvent.click(screen.getByRole("button", { name: "All observations" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search observations" }), {
      target: { value: "name:ranking" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    const chart = screen.getByRole("region", { name: /Latency chart for/ });
    const measured = within(chart).getAllByRole("button", { name: /Ranking/ })
      .find((button) => button.textContent?.includes("trace_rag_q8217_01"))!;
    expect((measured.querySelector('[class*="chartBar"]') as HTMLElement).style.inlineSize).toBe("100%");
  });

  it("restores the chart mode with a saved view and supports older saved views", () => {
    window.localStorage.clear();
    render(explorer());
    fireEvent.click(screen.getByRole("button", { name: "Waterfall" }));
    fireEvent.click(screen.getByRole("button", { name: "Save view" }));
    fireEvent.change(screen.getByRole("textbox", { name: "View name" }), {
      target: { value: "Waterfall view" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Duration" }));
    fireEvent.click(screen.getByRole("button", { name: "Waterfall view" }));
    expect(screen.getByRole("region", { name: "Observation waterfall" })).toBeVisible();

    const key = "continuum.rag-trace-preview.saved-views.v1";
    const old = JSON.parse(window.localStorage.getItem(key)!);
    delete old[0].chartMode;
    old[0].name = "Older view";
    window.localStorage.setItem(key, JSON.stringify(old));
    fireEvent(window, new Event("storage"));
    fireEvent.click(screen.getByRole("button", { name: "Older view" }));
    expect(screen.getByRole("region", { name: /Latency chart for/ })).toBeVisible();
  });

  it("excludes observations with unknown start times from a bounded time range", () => {
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: "All observations" }));
    const rowsForUnknownSpan = () => resultRows().filter((row) =>
      row.textContent?.includes("Ranking") && row.closest("tr")?.textContent?.includes("trace_rag_q8217_02"),
    );
    expect(rowsForUnknownSpan()).toHaveLength(1);
    fireEvent.change(screen.getByRole("combobox", { name: "Time range" }), {
      target: { value: "5m" },
    });
    expect(rowsForUnknownSpan()).toHaveLength(0);
    fireEvent.change(screen.getByRole("combobox", { name: "Time range" }), {
      target: { value: "fixture" },
    });
    expect(rowsForUnknownSpan()).toHaveLength(1);
  });

  it("saves local views and restores their query scope and time range", () => {
    window.localStorage.clear();
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: "No answer" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Time range" }), {
      target: { value: "5m" },
    });
    expect(resultRows()).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Save view" }));
    fireEvent.change(screen.getByRole("textbox", { name: "View name" }), {
      target: { value: "Latest no answer" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));

    fireEvent.click(screen.getByRole("button", { name: /^All runs/ }));
    fireEvent.change(screen.getByRole("combobox", { name: "Time range" }), {
      target: { value: "fixture" },
    });
    expect(resultRows()).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Latest no answer" }));
    expect(resultRows()).toHaveLength(1);
    expect(screen.getByRole("combobox", { name: "Time range" })).toHaveValue("5m");
  });

  it("sorts observations and allows the trace ID column to be hidden", () => {
    renderTable();
    const table = () => screen.getByRole("table", { name: "Table view" });
    expect(resultRows()[0]).toHaveTextContent("req_rag_knowledge_8217");
    fireEvent.click(screen.getByRole("button", { name: /Started at/ }));
    expect(resultRows()[0].closest("tr")).toHaveTextContent("trace_rag_q8217_01");

    fireEvent.click(screen.getByRole("checkbox", { name: "Trace" }));
    expect(within(table()).queryByRole("columnheader", { name: "Trace" })).not.toBeInTheDocument();
  });

  it("makes empty query results visible and clears the active filters", () => {
    renderTable();
    fireEvent.change(screen.getByRole("textbox", { name: "Search observations" }), {
      target: { value: "status:failed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    fireEvent.change(screen.getByRole("combobox", { name: "Time range" }), {
      target: { value: "5m" },
    });

    expect(screen.getByText("No RAG trace found")).toBeVisible();
    expect(screen.queryByRole("table", { name: "Table view" })).not.toBeInTheDocument();
    expect(screen.getByText(/evaluated locally/i)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(resultRows()).toHaveLength(2);
    expect(screen.getByRole("combobox", { name: "Time range" })).toHaveValue("fixture");
  });

  it("compares the latest runs without treating an unrecorded checkpoint as zero", () => {
    renderTable();

    fireEvent.click(screen.getByRole("button", { name: "Compare runs" }));

    const baseline = screen.getByRole("combobox", { name: /baseline/i });
    const candidate = screen.getByRole("combobox", { name: /comparison run/i });
    expect(baseline).toHaveValue("trace_rag_q8217_01");
    expect(candidate).toHaveValue("trace_rag_q8217_02");
    fireEvent.click(screen.getByRole("button", { name: /swap/i }));
    expect(baseline).toHaveValue("trace_rag_q8217_02");
    expect(candidate).toHaveValue("trace_rag_q8217_01");
    fireEvent.change(candidate, { target: { value: "trace_rag_q8217_02" } });
    expect(baseline).toHaveValue("trace_rag_q8217_01");
    expect(candidate).toHaveValue("trace_rag_q8217_02");

    const comparison = screen.getByRole("region", {
      name: "What changed between runs?",
    });
    expect(
      within(comparison).getByRole("heading", {
        name: "What changed between runs?",
      }),
    ).toBeVisible();
    expect(within(comparison).getByText("Latency change")).toBeVisible();
    expect(
      within(comparison).getAllByText("Not recorded").length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/missing checkpoints stay unknown/i)).toBeVisible();
  });
});
