import { describe, expect, it } from "vitest";
import { trimmedTrace } from "./ragTrace.testFixtures";
import type { RagTraceCheckpoint, RagTraceDetail } from "./ragTrace.types";
import { createTraceView, latestCheckpointForStage } from "./ragTraceView";

const earlier: RagTraceCheckpoint = {
  spanId: "pack",
  stage: "model_input",
  coverage: "complete",
  items: [{ unitRef: "E-42", disposition: "present" }],
};

function withLaterCheckpoint(later: RagTraceCheckpoint): RagTraceDetail {
  return {
    ...trimmedTrace,
    // The API need not return checkpoints in span sequence order.
    checkpoints: [later, earlier],
  };
}

describe("repeated trace checkpoints", () => {
  it("selects the checkpoint with the latest span sequence, not array position", () => {
    const later: RagTraceCheckpoint = {
      spanId: "input",
      stage: "model_input",
      coverage: "complete",
      items: [],
    };
    const detail = withLaterCheckpoint(later);

    expect(latestCheckpointForStage(detail, "model_input")).toBe(later);
    expect(createTraceView(detail).evidenceStops("E-42")).toContainEqual(
      expect.objectContaining({
        stage: "model_input",
        state: "not_observed",
        checkpoint: later,
      }),
    );
  });

  it.each(["partial", "truncated"] as const)(
    "does not reuse an earlier occurrence when the latest capture is %s",
    (coverage) => {
      const later: RagTraceCheckpoint = {
        spanId: "input",
        stage: "model_input",
        coverage,
        items: [],
      };
      const stop = createTraceView(withLaterCheckpoint(later))
        .evidenceStops("E-42")
        .find((item) => item.stage === "model_input");
      expect(stop).toMatchObject({ state: "incomplete", checkpoint: later });
    },
  );

  it("does not claim an observation for a checkpoint marked not recorded", () => {
    const later: RagTraceCheckpoint = {
      spanId: "input",
      stage: "model_input",
      coverage: "not_recorded",
      items: [{ unitRef: "E-42", disposition: "present" }],
    };
    const stop = createTraceView(withLaterCheckpoint(later))
      .evidenceStops("E-42")
      .find((item) => item.stage === "model_input");
    expect(stop).toMatchObject({ state: "not_recorded", checkpoint: later });
    expect(stop?.item).toBeUndefined();
  });
});
