import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api-client";
import { meetingErrorKey } from "./MeetingState";

describe("meeting admission recovery", () => {
  it("distinguishes a legacy room upgrade from a full room", () => {
    expect(
      meetingErrorKey(
        new ApiError(
          409,
          "MEETING_CAPACITY_UPGRADE_PENDING",
          "Upgrade pending",
        ),
      ),
    ).toBe("upgrade");
    expect(meetingErrorKey(new ApiError(409, "MEETING_FULL", "Full"))).toBe(
      "full",
    );
  });
});
