import { describe, expect, it } from "vitest";
import { decodeMeetingReaction } from "./meeting-reactions";

const encode = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value));

describe("meeting reaction boundary", () => {
  it("accepts only supported reactions and discards payload identity claims", () => {
    expect(
      decodeMeetingReaction(
        encode({
          id: "event-1",
          reaction: "party",
          senderName: "Forged",
          senderIdentity: "other",
        }),
      ),
    ).toEqual({ id: "event-1", reaction: "party" });
  });

  it.each([
    null,
    { id: "", reaction: "like" },
    { id: "x".repeat(65), reaction: "like" },
    { id: "bad:id", reaction: "like" },
    { id: "x", reaction: "not-supported" },
    { id: "x", reaction: "1f44d" },
    { id: 123, reaction: "like" },
    { id: "x", reaction: "like", padding: "x".repeat(256) },
  ])("rejects invalid or oversized data %j", (value) => {
    expect(decodeMeetingReaction(encode(value))).toBeNull();
  });

  it("rejects invalid UTF-8 and malformed JSON", () => {
    expect(decodeMeetingReaction(new Uint8Array([255]))).toBeNull();
    expect(
      decodeMeetingReaction(new TextEncoder().encode("{broken")),
    ).toBeNull();
  });
});
