import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import messages from "@/messages/en.json";
import type {
  HandoverAnswerDto,
  HandoverSummaryDto,
} from "@/lib/queries/handovers/handover.types";
import HandoverQaPanel from "../HandoverQaPanel";

const askMutateAsyncMock = vi.fn();

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/queries/handovers/useHandovers", () => ({
  useAskHandoverQuestionMutation: () => ({
    mutateAsync: askMutateAsyncMock,
    isPending: false,
  }),
}));

const PROJECT_ID = "69e923c77859fd1c702d4c21";

const handover: HandoverSummaryDto = {
  id: "69e923c77859fd1c702d4d01",
  projectId: PROJECT_ID,
  teamId: null,
  departingUserId: "69e923c77859fd1c702d4a01",
  assignedLeaderId: "69e923c77859fd1c702d4a02",
  successorUserId: "69e923c77859fd1c702d4a03",
  assignmentVersion: 1,
  title: "Q4 Backend Handover",
  version: 2,
  status: "OPEN",
  publishedRevisionId: "69e923c77859fd1c702d4e01",
  draftVersion: 1,
  targetCompletionDate: "2026-11-15T00:00:00.000Z",
  overdue: false,
  createdAt: "2026-10-28T00:00:00.000Z",
  updatedAt: "2026-10-28T02:00:00.000Z",
};

function renderQaChat(
  props: Partial<React.ComponentProps<typeof HandoverQaPanel>> = {},
) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <HandoverQaPanel
        projectId={PROJECT_ID}
        handover={handover}
        variant="chat"
        sourceTitles={{
          "PROJECT_DOCUMENT:69e923c77859fd1c702d4b01":
            "PulseOps Production Architecture",
        }}
        sourceCount={3}
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  askMutateAsyncMock.mockReset();
});

describe("HandoverQaPanel (chat variant)", () => {
  it("sends chronological multi-turn history, renders full Markdown without truncation, and shows readable citation chips + package context badge", async () => {
    const longAnswer =
      "Start with **PULSE-9** (In Progress, High priority) before moving to **PULSE-13**. " +
      "Here are the full verification details that exceed 220 characters and must never be hidden behind an expand button: " +
      "1. Verify canary error budget stays below 0.5% for 15 minutes. " +
      "2. Confirm dead-letter queue retry backlog is zero before shifting 100% traffic.";

    let resolveFirst!: (value: { data: HandoverAnswerDto }) => void;
    const firstPending = new Promise<{ data: HandoverAnswerDto }>((resolve) => {
      resolveFirst = resolve;
    });

    askMutateAsyncMock
      .mockReturnValueOnce(firstPending)
      .mockResolvedValueOnce({
        data: {
          revisionId: handover.publishedRevisionId!,
          answerStatus: "ANSWERED",
          message: "Answered from authorized published handover sources.",
          sections: [
            {
              text: "First check the Redis idempotency keys for PULSE-9.",
              citations: [],
              groundedInPackageContext: true,
            },
          ],
        },
      });

    renderQaChat({ actorRole: "SUCCESSOR" });

    // Role B hero & starter cards
    expect(
      screen.getByText("What would you like to know about this handover?"),
    ).toBeVisible();

    const input = screen.getByLabelText("Your question");
    fireEvent.change(input, {
      target: { value: "Which task should I start with?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));

    // Optimistic user bubble appears immediately while awaiting response
    expect(screen.getByText("Which task should I start with?")).toBeVisible();
    expect(screen.getByText("Searching cited sources…")).toBeVisible();

    resolveFirst({
      data: {
        revisionId: handover.publishedRevisionId!,
        answerStatus: "ANSWERED",
        message: "Answered from authorized published handover sources.",
        sections: [
          {
            text: longAnswer,
            citations: [
              {
                source: {
                  kind: "PROJECT_DOCUMENT",
                  id: "69e923c77859fd1c702d4b01",
                  version: "1",
                },
                locator: { kind: "SECTION", value: "doc-body-1" },
              },
            ],
          },
        ],
      },
    });

    await waitFor(() => {
      expect(
        screen.getByText(/Confirm dead-letter queue retry backlog is zero/),
      ).toBeVisible();
    });

    // No robotic summary preamble & no truncation expand button in chat mode
    expect(
      screen.queryByText(/Extracted 1 relevant source/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /PulseOps Production Architecture/ }),
    ).toBeVisible();

    // Send a multi-turn follow-up and verify history payload is forwarded
    fireEvent.change(input, {
      target: { value: "What is the first step for it?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));

    await waitFor(() => {
      expect(
        screen.getByText(
          "First check the Redis idempotency keys for PULSE-9.",
        ),
      ).toBeVisible();
    });

    expect(askMutateAsyncMock).toHaveBeenNthCalledWith(1, {
      revisionId: handover.publishedRevisionId,
      assignmentVersion: 1,
      question: "Which task should I start with?",
    });

    expect(askMutateAsyncMock).toHaveBeenNthCalledWith(2, {
      revisionId: handover.publishedRevisionId,
      assignmentVersion: 1,
      question: "What is the first step for it?",
      history: [
        { role: "user", content: "Which task should I start with?" },
        { role: "assistant", content: longAnswer },
      ],
    });

    // Package-context-grounded turn displays the subtle Package context pill
    expect(screen.getByText("Package context")).toBeVisible();
  });

  it("renders Departing A starter cards and surfaces a 1-click fallback CTA on INSUFFICIENT_EVIDENCE", async () => {
    const onJumpSources = vi.fn();
    askMutateAsyncMock.mockResolvedValueOnce({
      data: {
        revisionId: handover.publishedRevisionId!,
        answerStatus: "INSUFFICIENT_EVIDENCE",
        message:
          "Insufficient grounded evidence in the authorized published handover sources.",
        sections: [],
      },
    });

    renderQaChat({
      actorRole: "DEPARTING",
      onJumpSources,
    });

    expect(screen.getByText("Audit your handover readiness")).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Readiness check/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Check bundled sources/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Successor questions/ }),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Readiness check/ }));

    await waitFor(() => {
      expect(
        screen.getByText(
          /This information isn't present in the current handover sources/,
        ),
      ).toBeVisible();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "View Sources & Snapshot" }),
    );
    expect(onJumpSources).toHaveBeenCalledTimes(1);
  });

  it("renders partial coverage as a collapsed inline pill below the answer and expands with readable document titles instead of raw ObjectIds", async () => {
    askMutateAsyncMock.mockResolvedValueOnce({
      data: {
        revisionId: handover.publishedRevisionId!,
        answerStatus: "ANSWERED",
        message: "Answered from authorized published handover sources.",
        sections: [
          {
            text: "Three unfinished tasks remain in this handover.",
            citations: [],
            groundedInPackageContext: true,
          },
        ],
        warnings: ["AI_EVIDENCE_INCOMPLETE"],
        coverage: {
          requestedSources: 13,
          includedSources: [
            {
              kind: "PROJECT_DOCUMENT",
              id: "69e923c77859fd1c702d4b01",
              version: "1",
            },
            {
              kind: "PROJECT_DOCUMENT",
              id: "69e923c77859fd1c702d4b02",
              version: "1",
            },
          ],
          skippedSources: [],
          truncatedSources: [
            {
              kind: "PROJECT_DOCUMENT",
              id: "69e923c77859fd1c702d4b01",
              version: "1",
            },
          ],
          truncated: true,
        },
      },
    });

    renderQaChat({
      sourceTitles: {
        "PROJECT_DOCUMENT:69e923c77859fd1c702d4b01": "WDP301 Defense Guide",
        "PROJECT_DOCUMENT:69e923c77859fd1c702d4b02": "System Architecture Spec",
      },
    });

    const input = screen.getByLabelText("Your question");
    fireEvent.change(input, { target: { value: "Summarize unfinished tasks" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));

    await waitFor(() => {
      expect(
        screen.getByText("Three unfinished tasks remain in this handover."),
      ).toBeVisible();
    });

    // No oversized top warning banner or raw MongoDB ObjectIds
    expect(
      screen.queryByText("Partial source coverage."),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/PROJECT_DOCUMENT:69e923/),
    ).not.toBeInTheDocument();

    // Compact collapsed pill in the grounding footer
    const togglePill = screen.getByRole("button", {
      name: /Shortened 1\/13 sources/,
    });
    expect(togglePill).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("WDP301 Defense Guide")).not.toBeInTheDocument();

    // Expanding reveals human-readable clickable document links
    fireEvent.click(togglePill);
    expect(togglePill).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("link", { name: /WDP301 Defense Guide/ }),
    ).toBeVisible();
    expect(
      screen.queryByText(/PROJECT_DOCUMENT:69e923/),
    ).not.toBeInTheDocument();
  });

  it("renders Coordinator D chat hero, starter prompts, Markdown citations, and insufficient-evidence CTA", async () => {
    const onJumpSources = vi.fn();
    askMutateAsyncMock
      .mockResolvedValueOnce({
        data: {
          revisionId: handover.publishedRevisionId!,
          answerStatus: "ANSWERED",
          message: "Answered from authorized published handover sources.",
          sections: [
            {
              text: "Blocking item: **Canary Rollback Drill** still awaits evidence review.",
              citations: [
                {
                  source: {
                    kind: "PROJECT_DOCUMENT",
                    id: "69e923c77859fd1c702d4b01",
                    version: "1",
                  },
                  locator: { kind: "SECTION", value: "rollback" },
                },
              ],
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          revisionId: handover.publishedRevisionId!,
          answerStatus: "INSUFFICIENT_EVIDENCE",
          message:
            "Insufficient grounded evidence in the authorized published handover sources.",
          sections: [],
        },
      });

    renderQaChat({
      actorRole: "COORDINATOR",
      onJumpSources,
    });

    expect(
      screen.getByText("Verify package coverage & readiness"),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Readiness & blockers/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Audit source coverage/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Review open clarifications/ }),
    ).toBeVisible();

    fireEvent.click(
      screen.getByRole("button", { name: /Readiness & blockers/ }),
    );
    await waitFor(() => {
      expect(screen.getByText("Canary Rollback Drill")).toBeVisible();
    });
    expect(
      screen.getByRole("link", { name: /PulseOps Production Architecture/ }),
    ).toBeVisible();

    const input = screen.getByLabelText("Your question");
    fireEvent.change(input, {
      target: { value: "What is the secret staging password?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Inspect published package" }),
      ).toBeVisible();
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Inspect published package" }),
    );
    expect(onJumpSources).toHaveBeenCalledTimes(1);
  });

  it("immediately wipes chat history on 403 revocation and whenever userId, organizationId, projectId, handoverId, revisionId, assignmentVersion, or actorRole changes", async () => {
    askMutateAsyncMock.mockResolvedValue({
      data: {
        revisionId: handover.publishedRevisionId!,
        answerStatus: "ANSWERED",
        message: "Answered from authorized published handover sources.",
        sections: [
          {
            text: "Sensitive handover answer payload.",
            citations: [],
          },
        ],
      },
    });

    const baseProps: React.ComponentProps<typeof HandoverQaPanel> = {
      projectId: PROJECT_ID,
      organizationId: "org-1",
      currentUserId: "user-1",
      handover,
      actorRole: "SUCCESSOR",
      variant: "chat",
    };

    const { rerender } = render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <HandoverQaPanel {...baseProps} />
      </NextIntlClientProvider>,
    );

    const askAndConfirm = async (q: string) => {
      fireEvent.change(screen.getByLabelText("Your question"), {
        target: { value: q },
      });
      fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
      await waitFor(() => {
        expect(screen.getByText("Sensitive handover answer payload.")).toBeVisible();
      });
    };

    const scopeMutations: Array<
      Partial<React.ComponentProps<typeof HandoverQaPanel>>
    > = [
      { currentUserId: "user-2" },
      { organizationId: "org-2" },
      { projectId: "proj-2" },
      { handover: { ...handover, id: "handover-2" } },
      { handover: { ...handover, publishedRevisionId: "rev-2" } },
      { handover: { ...handover, assignmentVersion: 2 } },
      { actorRole: "DEPARTING" },
    ];

    let activeProps = baseProps;
    for (let i = 0; i < scopeMutations.length; i += 1) {
      await askAndConfirm(`Question #${i + 1}`);
      activeProps = { ...activeProps, ...scopeMutations[i] };
      rerender(
        <NextIntlClientProvider locale="en" messages={messages}>
          <HandoverQaPanel {...activeProps} />
        </NextIntlClientProvider>,
      );
      expect(
        screen.queryByText("Sensitive handover answer payload."),
      ).not.toBeInTheDocument();
    }

    // Now test 403 revocation wipes existing conversation history immediately
    await askAndConfirm("Before revocation");
    askMutateAsyncMock.mockRejectedValueOnce(
      new ApiError(403, "FORBIDDEN", "Access revoked"),
    );
    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "After revocation" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Access revoked/i);
    });
    expect(
      screen.queryByText("Sensitive handover answer payload."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Before revocation")).not.toBeInTheDocument();
  });
});
