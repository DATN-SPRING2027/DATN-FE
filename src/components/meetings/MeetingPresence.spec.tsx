import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "@/messages/en.json";
import type { Meeting } from "@/lib/queries/meetings/meeting-data";
import MeetingPresence from "./MeetingPresence";

function setup(presence?: Meeting["presence"]) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MeetingPresence presence={presence} />
    </NextIntlClientProvider>,
  );
}

describe("live meeting presence", () => {
  it.each([4, 50])(
    "keeps a bounded presence list of %i keyboard scrollable with its total announced",
    (count) => {
      setup({
        state: "AVAILABLE",
        participants: Array.from({ length: count }, (_, index) => ({
          identity: `user:${index}`,
          name: `Attendee ${index + 1}`,
          isAgent: false,
        })),
      });
      expect(
        screen.getByRole("list", { name: `Who's here (${count})` }),
      ).toHaveAttribute("tabindex", "0");
      expect(screen.getAllByRole("listitem")).toHaveLength(count);
    },
  );
  it("renders the names returned by the room detail, including Javis only when present", () => {
    setup({
      state: "AVAILABLE",
      participants: [
        {
          identity: "user:leader",
          name: "Development Project Leader",
          isAgent: false,
        },
        {
          identity: "user:member",
          name: "Development Project Member",
          isAgent: false,
        },
        { identity: "javis", name: "Javis", isAgent: true },
      ],
    });
    expect(screen.getByText("Development Project Leader")).toBeVisible();
    expect(screen.getByText("Development Project Member")).toBeVisible();
    expect(screen.getByText("Javis")).toBeVisible();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("announces a confirmed empty room separately from an unavailable lookup", () => {
    setup({ state: "AVAILABLE", participants: [] });
    expect(screen.getByRole("status")).toHaveTextContent("No one is here yet");
    expect(screen.queryByText("Javis")).not.toBeInTheDocument();
  });

  it.each([undefined, { state: "UNAVAILABLE", participants: [] }] as const)(
    "does not turn unavailable presence into an empty-room claim",
    (presence) => {
      setup(presence);
      expect(screen.getByRole("status")).toHaveTextContent(
        "Can't check who's here",
      );
      expect(screen.queryByText(/No one is here/)).not.toBeInTheDocument();
    },
  );
});
