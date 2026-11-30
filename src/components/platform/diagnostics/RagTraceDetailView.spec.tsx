import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import vi from "@/messages/vi.json";
import RagTraceDetailView from "./RagTraceDetailView";
import { answeredTrace, trimmedTrace } from "./ragTrace.testFixtures";
import type { RagTraceDetail } from "./ragTrace.types";

function traceView(detail: RagTraceDetail, locale: "en" | "vi" = "en", showSampleInvestigation = false) {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "vi" ? vi : en}
      timeZone="UTC"
    >
      <RagTraceDetailView detail={detail} showSampleInvestigation={showSampleInvestigation} />
    </NextIntlClientProvider>
  );
}

function openDetailTab(name: string) {
  fireEvent.click(screen.getByRole("tab", { name }));
}

describe("RagTraceDetailView", () => {
  it("renders captured conversation content and keeps unavailable model input explicit", () => {
    const liveTrace: RagTraceDetail = {
      ...answeredTrace,
      content: {
        question: "Where is the release checklist?",
        answer: "The checklist is in the release guide.",
        messages: [
          { messageId: "question-live", role: "user", content: "Where is the release checklist?", traced: true },
          { messageId: "answer-live", role: "assistant", content: "The checklist is in the release guide.", traced: true },
        ],
        modelContext: { coverage: "not_recorded", messages: [], sources: [] },
        sources: [],
      },
    };
    render(traceView(liveTrace));
    openDetailTab("Conversation");
    expect(screen.getByText("Where is the release checklist?")).toBeVisible();
    expect(screen.getByText("The checklist is in the release guide.")).toBeVisible();
    expect(screen.queryByText("When can I submit a support ticket?")).toBeNull();
    openDetailTab("Model context");
    expect(screen.getByText("The exact model input was not captured for this request.")).toBeVisible();
    expect(screen.queryByText("I’m locked out of my work account.")).toBeNull();
  });

  it("keeps embedded tool context visible when separate source projection is unavailable", () => {
    const liveTrace: RagTraceDetail = {
      ...answeredTrace,
      checkpoints: answeredTrace.checkpoints.filter((checkpoint) => checkpoint.stage !== "model_input"),
      content: {
        question: "Where is the release checklist?",
        answer: "Read the release guide.",
        conversationCoverage: "partial",
        messages: [{ messageId: "last-answer", role: "assistant", content: "Read the release guide.", traced: true }],
        modelContext: {
          coverage: "complete",
          messages: [{ role: "tool", content: "Release guide excerpt from the search tool." }],
          sources: [],
        },
        sources: [],
      },
    };
    render(traceView(liveTrace));
    openDetailTab("Conversation");
    expect(screen.getByRole("note")).toHaveTextContent(en.platformConsole.ragTrace.investigation.historyPartial);
    openDetailTab("Model context");
    expect(screen.getByText("Release guide excerpt from the search tool.")).toBeVisible();
    expect(screen.getByText(en.platformConsole.ragTrace.investigation.contextSourcesUnavailable)).toBeVisible();
    expect(screen.queryByText("No document excerpts reached the model.")).toBeNull();
  });

  it("opens a citation at its ranked source and lets the reviewer inspect the included excerpt", () => {
    render(traceView(answeredTrace, "en", true));

    openDetailTab("Retrieval");
    const review = within(screen.getByRole("region", { name: "Inspect this run" }));
    const retrieval = screen.getByRole("tab", { name: "Retrieval" });
    retrieval.focus();
    fireEvent.keyDown(retrieval, { key: "ArrowRight" });
    const answer = screen.getByRole("tab", { name: "Answer" });
    expect(answer).toHaveFocus();
    expect(answer).toHaveAttribute("aria-selected", "true");

    fireEvent.click(review.getByRole("button", { name: "Open citation 2: Account unlock checklist" }));
    expect(retrieval).toHaveFocus();
    expect(review.getByRole("button", { name: "Rank 1, Account unlock checklist, E-90" })).toHaveAttribute("aria-pressed", "true");
    expect(review.getByText("Reached the model")).toBeVisible();

    fireEvent.click(review.getByRole("button", { name: "View context" }));
    const context = within(review.getByRole("region", { name: "What the model received" }));
    expect(context.getByRole("button", { name: "Account unlock checklist E-90" })).toBeVisible();
    expect(context.getByText(/include employee ID, work email/i)).toBeVisible();
  });

  it("distinguishes the full conversation from actual model input in the trimmed sample", () => {
    render(traceView(trimmedTrace, "en", true));

    openDetailTab("Retrieval");
    const review = within(screen.getByRole("region", { name: "Inspect this run" }));
    expect(review.getByText("Removed before generation")).toBeVisible();
    fireEvent.click(review.getByRole("button", { name: "Rank 2, Sign-in lockout rules, E-17" }));
    expect(review.getByText("Exceeded the tool evidence budget")).toBeVisible();
    fireEvent.click(review.getByRole("button", { name: "View context" }));

    expect(review.queryByRole("region", { name: "Full conversation" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Conversation" }));
    const history = within(review.getByRole("region", { name: "Scrollable chat history" }));
    expect(history.getByRole("list", { name: "Full conversation" }).children).toHaveLength(6);
    expect(history.getByText("When can I submit a support ticket?")).toBeVisible();
    expect(history.getByText("You can submit a ticket at any time.")).toBeVisible();
    expect(history.getByRole("table")).toBeVisible();
    expect(review.queryByRole("region", { name: "What the model received" })).toBeNull();
    fireEvent.scroll(review.getByRole("region", { name: "Scrollable chat history" }), { target: { scrollTop: 28 } });
    fireEvent.click(screen.getByRole("tab", { name: "Model context" }));
    fireEvent.click(screen.getByRole("tab", { name: "Conversation" }));
    expect(review.getByRole("region", { name: "Scrollable chat history" }).scrollTop).toBe(28);
    fireEvent.click(screen.getByRole("tab", { name: "Model context" }));
    const context = within(review.getByRole("region", { name: "What the model received" }));
    expect(context.queryByText("When can I submit a support ticket?")).toBeNull();
    expect(context.getByText("I’m locked out of my work account.")).toBeVisible();
    expect(context.getByText("No document excerpts reached the model.")).toBeVisible();
    expect(context.getByText("Exceeded the tool evidence budget", { exact: false })).toBeVisible();
  });

  it("shows removed evidence with the recorded reason and distinguishes missing capture", () => {
    render(traceView(trimmedTrace));

    openDetailTab("Evidence path");
    expect(screen.getByRole("button", { name: /Model input 0 units/i })).toBeVisible();
    const removed = screen.getByRole("button", {
      name: "E-17, Packaging: Removed",
    });
    fireEvent.click(removed);
    expect(removed).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("complementary", { name: "Packaging" }),
    ).toHaveTextContent("Exceeded the tool evidence budget");

    const missingCitation = screen.getByRole("button", {
      name: "E-17, Citation: Not recorded",
    });
    expect(missingCitation).toBeEnabled();
    fireEvent.click(missingCitation);
    expect(
      screen.getByRole("complementary", { name: "Citation" }),
    ).toHaveTextContent("This checkpoint was not recorded.");
    openDetailTab("Overview");
    expect(
      screen.getByText(/final citation checkpoint was not recorded/i),
    ).toBeVisible();
  });

  it("opens a removed-evidence finding in the inspector and moves focus there", () => {
    render(traceView(trimmedTrace));

    fireEvent.click(screen.getByRole("button", {
      name: /E-17 was removed at Packaging/i,
    }));

    const inspector = screen.getByRole("complementary", { name: "Packaging" });
    expect(inspector).toHaveTextContent("E-17");
    expect(inspector).toHaveTextContent("Exceeded the tool evidence budget");
    expect(within(inspector).getByRole("heading", { name: "Packaging", level: 3 })).toHaveFocus();
    expect(screen.getByRole("button", { name: "E-17, Packaging: Removed" }))
      .toHaveAttribute("aria-pressed", "true");
  });

  it("opens a failed-span finding in the inspector", () => {
    const detail: RagTraceDetail = {
      ...trimmedTrace,
      spans: trimmedTrace.spans.map((span) =>
        span.spanId === "route" ? { ...span, status: "failed", reason: "timeout" } : span,
      ),
    };
    render(traceView(detail));

    fireEvent.click(screen.getByRole("button", { name: /Routing failed/i }));

    const inspector = screen.getByRole("complementary", { name: "Routing" });
    expect(inspector).toHaveTextContent("Failed");
    expect(within(inspector).getByRole("heading", { name: "Routing" })).toHaveFocus();
  });

  it("keeps a historical removal inspectable when a later checkpoint of the same stage and span changes it", () => {
    const detail: RagTraceDetail = {
      ...trimmedTrace,
      checkpoints: [
        ...trimmedTrace.checkpoints,
        {
          spanId: "pack",
          stage: "tool_pack",
          coverage: "complete",
          items: [{ unitRef: "E-17", disposition: "present" }],
        },
      ],
    };
    render(traceView(detail));

    fireEvent.click(screen.getByRole("button", { name: /E-17 was removed at Packaging/i }));

    const inspector = screen.getByRole("complementary", { name: "Packaging" });
    expect(inspector).toHaveTextContent("Removed");
    expect(inspector).toHaveTextContent("Exceeded the tool evidence budget");
    expect(inspector).toHaveTextContent(en.platformConsole.ragTrace.historicalCheckpoint);
    expect(within(inspector).getByRole("heading", { name: "Packaging", level: 3 })).toHaveFocus();
    const latestCell = screen.getByRole("button", { name: "E-17, Packaging: Present" });
    expect(latestCell).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(latestCell);
    expect(latestCell).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("complementary", { name: "Packaging" })).toHaveTextContent("Present");
    expect(screen.getByRole("complementary", { name: "Packaging" }))
      .not.toHaveTextContent(en.platformConsole.ragTrace.historicalCheckpoint);
  });

  it("shows findings for distinct removed evidence even when one unit is removed repeatedly", () => {
    const detail: RagTraceDetail = {
      ...trimmedTrace,
      checkpoints: [
        ...trimmedTrace.checkpoints,
        {
          spanId: "pack",
          stage: "tool_pack",
          coverage: "complete",
          items: [{ unitRef: "E-17", disposition: "removed", reason: "context_budget" }],
        },
      ],
    };
    render(traceView(detail));

    expect(screen.getAllByRole("button", { name: /E-17 was removed at Packaging/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /E-42 was removed at Model input/i }));
    const inspector = screen.getByRole("complementary", { name: "Model input" });
    expect(inspector).toHaveTextContent("E-42");
    expect(inspector).toHaveTextContent("Removed");
  });

  it.each(["partial", "truncated"] as const)(
    "does not call a %s final citation checkpoint unrecorded",
    (coverage) => {
      const detail: RagTraceDetail = {
        ...answeredTrace,
        checkpoints: answeredTrace.checkpoints.map((checkpoint) =>
          checkpoint.stage === "final_citation" ? { ...checkpoint, coverage } : checkpoint,
        ),
      };
      render(traceView(detail));
      expect(screen.queryByText(/final citation checkpoint was not recorded/i)).not.toBeInTheDocument();
    },
  );

  it("uses the latest citation checkpoint when reporting whether citation capture is missing", () => {
    const detail: RagTraceDetail = {
      ...answeredTrace,
      checkpoints: [
        ...answeredTrace.checkpoints,
        { spanId: "retrieve", stage: "final_citation", coverage: "not_recorded", items: [] },
      ],
    };
    const rendered = render(traceView(detail));
    expect(screen.queryByText(/final citation checkpoint was not recorded/i)).not.toBeInTheDocument();

    rendered.rerender(traceView({
      ...detail,
      checkpoints: detail.checkpoints.filter((checkpoint) => checkpoint.stage !== "final_citation"),
    }));
    expect(screen.getByText(/final citation checkpoint was not recorded/i)).toBeVisible();
  });

  it("ignores contradictory evidence items on an unrecorded checkpoint", () => {
    const detail: RagTraceDetail = {
      ...trimmedTrace,
      checkpoints: trimmedTrace.checkpoints.map((checkpoint) =>
        checkpoint.stage === "final_citation"
          ? {
              ...checkpoint,
              items: [{ unitRef: "E-42", disposition: "removed", reason: "citation_validation" }],
            }
          : checkpoint,
      ),
    };
    render(traceView(detail));
    openDetailTab("Evidence path");
    fireEvent.click(screen.getByRole("button", { name: "E-42, Citation: Not recorded" }));

    const inspector = screen.getByRole("complementary", { name: "Citation" });
    expect(inspector).toHaveTextContent("This checkpoint was not recorded.");
    expect(inspector).not.toHaveTextContent("Removed");
    expect(screen.queryByRole("button", { name: /E-42 was removed at Citation/i })).not.toBeInTheDocument();
  });

  it("shows unknown rather than zero units for absent and unrecorded checkpoints", () => {
    render(traceView(trimmedTrace));
    openDetailTab("Evidence path");
    const journey = screen.getAllByRole("region", { name: "From retrieval to citation" })[0];
    const absent = within(journey).getByRole("button", { name: /Candidates/i });
    const unrecorded = within(journey).getByRole("button", { name: /Citation/i });

    expect(absent).toBeDisabled();
    expect(absent).toHaveTextContent("Not recorded");
    expect(unrecorded).toBeEnabled();
    expect(unrecorded).toHaveTextContent("Not recorded");
    expect(unrecorded).not.toHaveTextContent("0 units");
  });

  it("follows a citation and updates the evidence inspector", () => {
    render(traceView(answeredTrace));
    openDetailTab("Evidence path");
    const citation = screen.getByRole("button", {
      name: "E-90, Citation: Citation [2]",
    });

    fireEvent.click(citation);
    expect(citation).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("complementary", { name: "Citation" }),
    ).toHaveTextContent("[2]");
  });

  it("jumps back to the recorded retrieval span and restores keyboard focus", () => {
    render(traceView(trimmedTrace));
    openDetailTab("Execution");
    fireEvent.click(screen.getByRole("button", { name: /^Tree/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Inspect retrieval step" }),
    );

    const retrieval = within(
      screen.getByRole("list", { name: "Tree" }),
    ).getByRole("button", { name: /^Retrieval · Completed/ });
    expect(retrieval).toHaveFocus();
    expect(retrieval).toHaveAttribute("aria-pressed", "true");
  });

  it("plots nested spans using measured offsets rather than sequence order", () => {
    render(traceView(trimmedTrace));
    openDetailTab("Execution");
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    const timeline = within(screen.getByRole("list", { name: "Timeline" }));
    const retrieval = timeline.getByRole("button", {
      name: /^Retrieval · Completed/,
    });
    const ranking = timeline.getByRole("button", {
      name: /^Ranking · Completed/,
    });

    expect(within(retrieval).getByRole("img")).toHaveStyle({
      insetInlineStart: "10%",
      inlineSize: "40%",
    });
    expect(within(ranking).getByRole("img")).toHaveStyle({
      insetInlineStart: "20%",
      inlineSize: "10%",
    });
    expect(
      timeline.getAllByRole("button").map((node) => node.dataset.kind),
    ).toEqual([
      "request",
      "routing",
      "retrieval",
      "ranking",
      "evidence_pack",
      "model_input",
      "generation",
    ]);
  });

  it("switches trace visualizations and shows only recorded fields in JSON", () => {
    render(traceView(trimmedTrace));

    openDetailTab("Execution");
    fireEvent.click(screen.getByRole("button", { name: /^Tree/ }));
    expect(screen.getByRole("list", { name: "Tree" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Graph" }));
    expect(
      screen.getByRole("list", {
        name: "Span relationships derived from parent span IDs",
      }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Log" }));
    expect(
      screen.getByRole("list", { name: "Chronological event log" }),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "JSON" }));
    expect(screen.getByText(/No observation payload was captured/i)).toBeVisible();
    expect(screen.getByText(/"spanId": "pack"/)).toBeVisible();
  });

  it("nests the graph by parent and opens the selected span in the inspector", () => {
    render(traceView(trimmedTrace));
    openDetailTab("Execution");
    fireEvent.click(screen.getByRole("button", { name: "Graph" }));

    const graph = screen.getByRole("list", {
      name: "Span relationships derived from parent span IDs",
    });
    const retrieval = within(graph).getByRole("button", { name: /^Retrieval · Completed/ });
    const ranking = within(graph).getByRole("button", { name: /^Ranking · Completed/ });
    expect(ranking.closest("li")?.parentElement?.parentElement).toBe(retrieval.closest("li"));

    fireEvent.click(ranking);
    expect(ranking).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("complementary", { name: "Ranking" })).toBeVisible();
  });

  it("does not infer evidence removal from an incomplete capture", () => {
    const detail: RagTraceDetail = {
      ...trimmedTrace,
      trace: {
        ...trimmedTrace.trace,
        runtimeState: "interrupted",
        answerStatus: null,
        durationMs: null,
      },
      spans: trimmedTrace.spans.map((span) => ({
        ...span,
        startOffsetMs: null,
        durationMs: null,
      })),
      checkpoints: [
        {
          spanId: "retrieve",
          stage: "retrieval_selected",
          coverage: "complete",
          items: [{ unitRef: "E-10", disposition: "present" }],
        },
        {
          spanId: "pack",
          stage: "tool_pack",
          coverage: "truncated",
          items: [],
        },
      ],
    };
    render(traceView(detail));

    expect(screen.getByText("Interrupted")).toBeVisible();
    openDetailTab("Execution");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    openDetailTab("Evidence path");
    expect(
      screen.getByRole("button", {
        name: "E-10, Packaging: Capture incomplete",
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "E-10, Model input: Not recorded" }),
    ).toBeDisabled();
    expect(screen.queryByText(/was removed/i)).not.toBeInTheDocument();
  });

  it("resets the selected evidence when the trace changes", () => {
    const rendered = render(traceView(trimmedTrace));
    openDetailTab("Evidence path");
    fireEvent.click(
      screen.getByRole("button", { name: "E-42, Model input: Removed" }),
    );
    expect(screen.getByRole("button", { name: "E-42" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    rendered.rerender(traceView(answeredTrace));
    openDetailTab("Evidence path");
    expect(
      screen.queryByRole("button", { name: "E-42" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "E-90, Citation: Citation [2]" }),
    ).toBeVisible();
  });

  it("renders Vietnamese labels and empty states", () => {
    const detail: RagTraceDetail = {
      ...trimmedTrace,
      spans: [],
      checkpoints: [],
    };
    render(traceView(detail, "vi"));

    expect(screen.getByRole("heading", { name: "Dấu vết RAG" })).toBeVisible();
    openDetailTab("Luồng bằng chứng");
    expect(
      screen.getByText("Lượt truy vết này chưa ghi đoạn bằng chứng nào."),
    ).toBeVisible();
    openDetailTab("Luồng xử lý");
    expect(
      screen.getByText("Lượt truy vết này chưa ghi bước nào."),
    ).toBeVisible();
  });
});

  it("zooms, pans and fits the timeline around the selected recorded span", () => {
    render(traceView(trimmedTrace));
    openDetailTab("Execution");
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByText("2×")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Zoom to selected step" }));
    expect(screen.getByText("4×")).toBeVisible();
    expect(screen.getByRole("button", { name: "Move timeline later" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Fit trace" }));
    expect(screen.getByText("1×")).toBeVisible();
  });

it("announces measured timing and counts checkpoints rather than evidence items", () => {
  render(traceView(trimmedTrace));
  openDetailTab("Execution");
  fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
  const timeline = within(screen.getByRole("list", { name: "Timeline" }));
  const retrieval = timeline.getByRole("button", { name: /^Retrieval · Completed/ });
  expect(retrieval).toHaveAccessibleName(/From 100 ms to 500 ms/);
  expect(retrieval).toHaveTextContent("1 checkpoint");
  expect(retrieval).not.toHaveTextContent("2 checkpoints");
});

it("explains an empty mounted source scope and shows the recorded search attempt", () => {
  render(traceView({ ...answeredTrace, checkpoints: [], content: {
    question: "What is the webhook process?", answer: "No evidence", sources: [], messages: [],
    modelContext: { coverage: "complete", messages: [], sources: [], retrieval: { sourceCount: 0, searches: [{ query: "webhook process", resultCount: 0, reason: "no_sources" }] } },
  } }));
  expect(screen.getByText("No knowledge sources were mounted. Retrieval cannot search project documents in this run.")).toBeVisible();
  openDetailTab("Retrieval");
  const diagnostic = within(screen.getByRole("region", { name: "Search attempts" }));
  expect(diagnostic.getByText("0 mounted sources")).toBeVisible();
  expect(diagnostic.getByText("webhook process")).toBeVisible();
  expect(diagnostic.getByText("0 results")).toBeVisible();
});

it("uses the original streamed reply for the traced assistant turn", () => {
  render(traceView({ ...answeredTrace, content: {
    question: "Question", answer: "Original streamed reply", sources: [],
    messages: [{ messageId: "answer", role: "assistant", content: "Masked history reply", traced: true }],
    modelContext: { coverage: "not_recorded", messages: [], sources: [] },
  } }));
  openDetailTab("Conversation");
  expect(screen.getByText("Original streamed reply")).toBeVisible();
  expect(screen.queryByText("Masked history reply")).toBeNull();
});

it("shows an observed citation rejection separately from retrieval quality", () => {
  render(traceView({ ...answeredTrace, content: {
    question: "Webhook?", answer: "No evidence", sources: [], messages: [],
    modelContext: { coverage: "complete", messages: [], sources: [], generation: {
      answerStatus: "no_answer", groundingRequired: true, gate: "no_claim_citations", reason: "weak_evidence",
      draftCharacters: 128, citationMarkerCount: 0, traceableCitationCount: 3, mappedCitationCount: 0,
    } },
  } }));
  openDetailTab("Answer");
  expect(screen.getByText("No claim citations")).toBeVisible();
  expect(screen.getByText("The model received traceable evidence, but its draft did not map any claim to a valid citation.")).toBeVisible();
  expect(screen.getByText("128 characters")).toBeVisible();
});

it("does not label an ungrounded greeting as a passed citation check", () => {
  render(traceView({ ...answeredTrace, content: { question: "Hi", answer: "Hello", sources: [], messages: [], modelContext: {
    coverage: "complete", messages: [], sources: [], generation: { answerStatus: "answered", groundingRequired: false, gate: "accepted", reason: null, draftCharacters: 5, citationMarkerCount: 0, traceableCitationCount: 0, mappedCitationCount: 0 },
  } } }));
  openDetailTab("Answer");
  expect(screen.getByText("Grounding not required")).toBeVisible();
  expect(screen.queryByText("Citation check passed")).toBeNull();
});
