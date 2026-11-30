import { describe, expect, it } from "vitest";
import { parsePlatformRagDetail } from "./usePlatformRagTraces";
import { answeredTrace } from "@/components/platform/diagnostics/ragTrace.testFixtures";

describe("platform RAG trace response", () => {
  it("preserves the recorded citation verdict and rejects invalid counts", () => {
    const generation = {
      answerStatus: "no_answer",
      groundingRequired: true,
      gate: "no_claim_citations",
      reason: "weak_evidence",
      draftCharacters: 128,
      citationMarkerCount: 0,
      traceableCitationCount: 3,
      mappedCitationCount: 0,
    };
    const value = {
      ...answeredTrace,
      content: {
        question: "Q",
        answer: "No evidence",
        messages: [],
        sources: [],
        modelContext: {
          coverage: "complete",
          messages: [],
          sources: [],
          generation,
        },
      },
    };
    expect(parsePlatformRagDetail(value).content?.modelContext).toMatchObject({
      generation,
    });
    expect(() =>
      parsePlatformRagDetail({
        ...value,
        content: {
          ...value.content,
          modelContext: {
            ...value.content.modelContext,
            generation: { ...generation, mappedCitationCount: -1 },
          },
        },
      }),
    ).toThrow("Invalid RAG trace response");
  });
  it("accepts bounded long captured questions and preserves partial conversation coverage", () => {
    const detail = parsePlatformRagDetail({
      ...answeredTrace,
      content: {
        question: "q".repeat(100000),
        answer: "Recorded reply",
        messages: [],
        conversationCoverage: "partial",
        modelContext: { coverage: "not_recorded", messages: [], sources: [] },
        sources: [],
      },
    });
    expect(detail.content?.question).toHaveLength(100000);
    expect(detail.content?.conversationCoverage).toBe("partial");
  });

  it("rejects malformed recorded content before it reaches the trace UI", () => {
    expect(() =>
      parsePlatformRagDetail({
        ...answeredTrace,
        content: {
          question: null,
          answer: null,
          messages: [],
          modelContext: null,
          sources: [],
        },
      }),
    ).toThrow("Invalid RAG trace response");
  });

  it("preserves a recorded empty source scope and the actual failed search query", () => {
    const retrieval = {
      sourceCount: 0,
      searches: [{ query: "webhook", resultCount: 0, reason: "no_sources" }],
    };
    const detail = parsePlatformRagDetail({
      ...answeredTrace,
      content: {
        question: "Question",
        answer: "No evidence",
        messages: [],
        sources: [],
        modelContext: {
          coverage: "complete",
          messages: [],
          sources: [],
          retrieval,
        },
      },
    });
    expect(detail.content?.modelContext.retrieval).toEqual(retrieval);
  });
});
