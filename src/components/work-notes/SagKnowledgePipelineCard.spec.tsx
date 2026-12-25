import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { PinnedReviewDecisionBar } from "./SagKnowledgePipelineCard";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("PinnedReviewDecisionBar layout", () => {
  it("wraps review and SAG buttons cleanly without sm:flex-nowrap or asymmetric right padding overflow", () => {
    const onDecision = vi.fn();
    const onOpenInspector = vi.fn();

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <PinnedReviewDecisionBar
          status="PENDING_REVIEW"
          comment=""
          onCommentChange={vi.fn()}
          commentAriaLabel="Review comment"
          commentPlaceholder="Add a review note"
          commentRequiredMessage="Review comment is required."
          approveLabel="Approve & Sync SAG"
          requestChangesLabel="Request changes"
          rejectLabel="Reject"
          inspectTriggerLabel="Review & SAG"
          onDecision={onDecision}
          onOpenInspector={onOpenInspector}
        />
      </NextIntlClientProvider>,
    );

    const bar = screen.getByTestId("pinned-review-decision-bar");
    expect(bar.className).toContain("px-4");
    expect(bar.className).not.toContain("pe-20");
    expect(bar.className).not.toContain("sm:pe-24");

    const approveBtn = screen.getByRole("button", {
      name: "Approve & Sync SAG",
    });
    const inspectBtn = screen.getByRole("button", { name: "Review & SAG" });
    const addFeedbackBtn = screen.getByRole("button", { name: "Add feedback" });
    const requestChangesBtn = screen.getByRole("button", {
      name: "Request changes",
    });
    const rejectBtn = screen.getByRole("button", { name: "Reject" });

    expect(addFeedbackBtn).toBeVisible();
    expect(inspectBtn).toBeVisible();
    expect(approveBtn).toBeVisible();
    expect(requestChangesBtn).toBeVisible();
    expect(rejectBtn).toBeVisible();

    const leftGroup = inspectBtn.parentElement!;
    const rightGroup = approveBtn.parentElement!;
    const actionRow = leftGroup.parentElement!;

    expect(actionRow.className).toContain("flex-wrap");
    expect(actionRow.className).not.toContain("sm:flex-nowrap");
    expect(actionRow.className).not.toContain("flex-nowrap");
    expect(leftGroup.className).toContain("flex-wrap");
    expect(rightGroup.className).toContain("flex-wrap");
    expect(rightGroup.className).not.toContain("shrink-0");

    fireEvent.click(inspectBtn);
    expect(onOpenInspector).toHaveBeenCalledTimes(1);

    fireEvent.click(approveBtn);
    expect(onDecision).toHaveBeenCalledWith("approve");
  });
});
