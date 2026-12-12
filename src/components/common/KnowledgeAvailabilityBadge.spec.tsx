import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import enMessages from "@/messages/en.json";
import viMessages from "@/messages/vi.json";
import KnowledgeAvailabilityBadge, {
  normalizeKnowledgeIndexState,
  type KnowledgeAvailabilityBadgeProps,
  type KnowledgeIndexState,
} from "./KnowledgeAvailabilityBadge";

function renderBadge(
  props: KnowledgeAvailabilityBadgeProps,
  locale: "en" | "vi" = "en",
) {
  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "vi" ? viMessages : enMessages}
    >
      <KnowledgeAvailabilityBadge {...props} />
    </NextIntlClientProvider>,
  );
}

describe("KnowledgeAvailabilityBadge", () => {
  it("normalizes unknown or empty index states to UNVERIFIED without ever fabricating INDEXED", () => {
    expect(normalizeKnowledgeIndexState(undefined)).toBe("UNVERIFIED");
    expect(normalizeKnowledgeIndexState(null)).toBe("UNVERIFIED");
    expect(normalizeKnowledgeIndexState("")).toBe("UNVERIFIED");
    expect(normalizeKnowledgeIndexState("RANDOM_BOGUS_STATE")).toBe(
      "UNVERIFIED",
    );
    expect(normalizeKnowledgeIndexState("indexed")).toBe("INDEXED");
    expect(normalizeKnowledgeIndexState("revoked")).toBe("REVOKED");
  });

  it("renders distinct dual Business Review and AI Availability pills across all 8 index states", () => {
    const cases: Array<{
      state: KnowledgeIndexState;
      expectedText: RegExp;
      forbidIndexed?: boolean;
    }> = [
      {
        state: "NOT_ELIGIBLE",
        expectedText: /not eligible for ai/i,
        forbidIndexed: true,
      },
      { state: "QUEUED", expectedText: /queued for ai/i, forbidIndexed: true },
      { state: "INDEXING", expectedText: /indexing/i },
      { state: "INDEXED", expectedText: /indexed in ai/i },
      {
        state: "PAUSED",
        expectedText: /indexing paused/i,
        forbidIndexed: true,
      },
      { state: "FAILED", expectedText: /index failed/i, forbidIndexed: true },
      { state: "REVOKED", expectedText: /revoked/i, forbidIndexed: true },
      {
        state: "UNVERIFIED",
        expectedText: /ai status unverified/i,
        forbidIndexed: true,
      },
    ];

    for (const tc of cases) {
      const { unmount } = renderBadge({
        availability: {
          reviewVerdict: tc.state === "NOT_ELIGIBLE" ? "CONFIRMED" : "APPROVED",
          indexState: tc.state,
        },
        variant: "compact",
      });

      const aiPill = screen.getByTestId("knowledge-ai-pill");
      expect(aiPill).toHaveTextContent(tc.expectedText);
      if (tc.forbidIndexed) {
        expect(aiPill).not.toHaveTextContent(/indexed/i);
      }
      expect(screen.getByTestId("knowledge-review-pill")).toHaveTextContent(
        tc.state === "NOT_ELIGIBLE" ? /confirmed/i : /approved/i,
      );
      unmount();
    }
  });

  it("renders detailed version split, tabular-nums lastAttemptAt, localized safe error message, and role-gated Retry CTA", () => {
    const onRetry = vi.fn();
    renderBadge({
      availability: {
        reviewVerdict: "APPROVED",
        indexState: "FAILED",
        currentVersion: 2,
        approvedVersion: 2,
        activeIndexedVersion: 1,
        pendingVersion: 2,
        lastAttemptAt: "2026-11-01T14:30:00.000Z",
        sanitizedErrorCode: "SAG_TIMEOUT",
        canRetry: true,
      },
      variant: "detailed",
      onRetry,
    });

    expect(screen.getByTestId("knowledge-review-pill")).toHaveTextContent(
      "Approved",
    );
    expect(screen.getByTestId("knowledge-ai-pill")).toHaveTextContent(
      "Index failed",
    );
    expect(screen.getByTestId("knowledge-version-split")).toHaveTextContent(
      /v1 Indexed · v2 Index failed/i,
    );
    expect(screen.getByTestId("knowledge-last-attempt")).toHaveTextContent(
      /2026/i,
    );
    expect(screen.getByTestId("knowledge-error-message")).toHaveTextContent(
      "Knowledge processing timed out before completion.",
    );

    const retryBtn = screen.getByRole("button", { name: /retry indexing/i });
    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("hides Retry CTA when canRetry is false and sanitizes unrecognized error codes safely", () => {
    renderBadge({
      availability: {
        reviewVerdict: "APPROVED",
        indexState: "FAILED",
        sanitizedErrorCode: "RAW_STACK_TRACE_LEAK_TOKEN_XYZ",
        canRetry: false,
      },
      variant: "detailed",
      onRetry: vi.fn(),
    });

    expect(
      screen.queryByRole("button", { name: /retry indexing/i }),
    ).not.toBeInTheDocument();
    const errorBox = screen.getByTestId("knowledge-error-message");
    expect(errorBox).toHaveTextContent(
      "Knowledge processing failed with an unexpected error.",
    );
    expect(errorBox).not.toHaveTextContent("RAW_STACK_TRACE_LEAK_TOKEN_XYZ");
  });

  it("shows v1 Indexed alongside v2 Draft when a newer draft exists and supports Vietnamese locale", () => {
    renderBadge(
      {
        availability: {
          reviewVerdict: "DRAFT",
          indexState: "INDEXED",
          currentVersion: 2,
          approvedVersion: 1,
          activeIndexedVersion: 1,
          pendingVersion: 2,
          canRetry: false,
        },
        variant: "detailed",
      },
      "vi",
    );

    expect(screen.getByTestId("knowledge-ai-pill")).toHaveTextContent(
      "Đã lập chỉ mục v1",
    );
    expect(screen.getByTestId("knowledge-version-split")).toHaveTextContent(
      /v1 Đã lập chỉ mục · v2 Bản nháp/i,
    );
  });

  it("disables Retry CTA and sets aria-busy while retrying", () => {
    renderBadge({
      availability: {
        reviewVerdict: "APPROVED",
        indexState: "FAILED",
        canRetry: true,
      },
      variant: "compact",
      onRetry: vi.fn(),
      isRetrying: true,
    });

    const retryBtn = screen.getByRole("button", { name: /retrying/i });
    expect(retryBtn).toBeDisabled();
    expect(retryBtn).toHaveAttribute("aria-busy", "true");
  });
});
