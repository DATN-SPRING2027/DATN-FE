import { describe, expect, it } from "vitest";
import {
  decodeMeetingMessage,
  meetingInitials,
  meetingKeys,
} from "./meeting-data";

describe("meeting boundaries", () => {
  it("isolates cached meetings by organization and project", () => {
    expect(meetingKeys.list("org-a", "project")).not.toEqual(
      meetingKeys.list("org-b", "project"),
    );
    expect(meetingKeys.list("org-a", "project")).not.toEqual(
      meetingKeys.list("org-a", "other"),
    );
  });

  it("accepts bounded text but rejects malformed and oversized participant data", () => {
    const encode = (value: unknown) =>
      new TextEncoder().encode(JSON.stringify(value));
    const message = {
      id: "message-1",
      content: "Xin chào",
      sentAt: Date.now(),
    };
    expect(decodeMeetingMessage(encode(message))).toEqual(message);
    expect(
      decodeMeetingMessage(new TextEncoder().encode("not json")),
    ).toBeNull();
    expect(
      decodeMeetingMessage(encode({ ...message, content: " " })),
    ).toBeNull();
    expect(
      decodeMeetingMessage(encode({ ...message, content: "x".repeat(2001) })),
    ).toBeNull();
    expect(
      decodeMeetingMessage(encode({ ...message, sentAt: "yesterday" })),
    ).toBeNull();
    expect(
      decodeMeetingMessage(encode({ ...message, sentAt: 1e30 })),
    ).toBeNull();
    expect(
      decodeMeetingMessage(encode({ ...message, id: "x".repeat(101) })),
    ).toBeNull();
  });

  it("uses readable initials for Vietnamese names without requiring a profile photo", () => {
    expect(meetingInitials("Trần Thành Tài")).toBe("TT");
    expect(meetingInitials("Javis")).toBe("J");
    expect(meetingInitials(" ")).toBe("?");
  });
});
