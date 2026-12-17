import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient, getCsrfToken } from "@/lib/api-client";
import {
  askHandoverCopilot,
  generateHandoverCopilotPlan,
  getHandoverCopilotWorkspace,
  getProjectAiFeatures,
  reviewHandoverCopilotPlan,
  submitHandoverCopilotClarification,
  updateHandoverCopilotReadingProgress,
} from "./handover-copilot.service";
import { handoverCopilotKeys } from "./useHandoverCopilot";

vi.mock("@/lib/api-client", () => ({
  apiClient: vi.fn(),
  getCsrfToken: vi.fn(),
}));

const mockedApiClient = vi.mocked(apiClient);
const mockedGetCsrfToken = vi.mocked(getCsrfToken);

describe("handover-copilot.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGetCsrfToken.mockReturnValue("csrf-token-123");
    mockedApiClient.mockResolvedValue({ ok: true });
  });

  it("queries project AI features via relative BFF path with no-store", async () => {
    await getProjectAiFeatures("proj-1");

    expect(mockedApiClient).toHaveBeenCalledWith(
      "/ai-chat/projects/proj-1/ai-features",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("fetches copilot workspace via relative BFF handover route (never direct SAG)", async () => {
    await getHandoverCopilotWorkspace("proj 1", "ho/2");

    const [endpoint, init] = mockedApiClient.mock.calls[0]!;
    expect(endpoint).toBe(
      "/handover/projects/proj%201/handovers/ho%2F2/copilot",
    );
    expect(endpoint).not.toContain("8000");
    expect(init?.cache).toBe("no-store");
  });

  it("sends X-CSRF-Token and Idempotency-Key on generatePlan", async () => {
    await generateHandoverCopilotPlan(
      "proj-1",
      "ho-1",
      { expectedRevisionId: "rev-1", expectedAssignmentVersion: 1 },
      "idem-plan-1",
    );

    const [endpoint, init] = mockedApiClient.mock.calls[0]!;
    expect(endpoint).toBe(
      "/handover/projects/proj-1/handovers/ho-1/copilot/plans",
    );
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Headers;
    expect(headers.get("X-CSRF-Token")).toBe("csrf-token-123");
    expect(headers.get("Idempotency-Key")).toBe("idem-plan-1");
  });

  it("sends X-CSRF-Token and Idempotency-Key on reviewPlan", async () => {
    await reviewHandoverCopilotPlan(
      "proj-1",
      "ho-1",
      "plan-1",
      {
        expectedPlanVersion: 1,
        expectedRevisionId: "rev-1",
        expectedAssignmentVersion: 1,
        outcome: "APPROVED",
        note: "Looks complete",
      },
      "idem-rev-1",
    );

    const [endpoint, init] = mockedApiClient.mock.calls[0]!;
    expect(endpoint).toBe(
      "/handover/projects/proj-1/handovers/ho-1/copilot/plans/plan-1/review",
    );
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Headers;
    expect(headers.get("X-CSRF-Token")).toBe("csrf-token-123");
    expect(headers.get("Idempotency-Key")).toBe("idem-rev-1");
  });

  it("sends PUT with X-CSRF-Token on updateReadingProgress", async () => {
    await updateHandoverCopilotReadingProgress("proj-1", "ho-1", "plan-1", {
      expectedRevisionId: "rev-1",
      expectedAssignmentVersion: 1,
      stepId: "step-1",
      state: "READ",
    });

    const [endpoint, init] = mockedApiClient.mock.calls[0]!;
    expect(endpoint).toBe(
      "/handover/projects/proj-1/handovers/ho-1/copilot/plans/plan-1/reading-progress",
    );
    expect(init?.method).toBe("PUT");
    const headers = init?.headers as Headers;
    expect(headers.get("X-CSRF-Token")).toBe("csrf-token-123");
    expect(headers.get("Idempotency-Key")).toBeNull();
  });

  it("sends If-Match, Idempotency-Key, and X-CSRF-Token on submitClarification", async () => {
    await submitHandoverCopilotClarification(
      "proj-1",
      "ho-1",
      'W/"ho-1:3"',
      {
        revisionId: "rev-1",
        assignmentVersion: 1,
        itemId: "item-1",
        contentVersion: 2,
        question: "Which runbook covers rollback?",
      },
      "idem-clar-1",
    );

    const [endpoint, init] = mockedApiClient.mock.calls[0]!;
    expect(endpoint).toBe(
      "/handover/projects/proj-1/handovers/ho-1/copilot/clarifications",
    );
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Headers;
    expect(headers.get("If-Match")).toBe('W/"ho-1:3"');
    expect(headers.get("Idempotency-Key")).toBe("idem-clar-1");
    expect(headers.get("X-CSRF-Token")).toBe("csrf-token-123");
  });

  it("sends X-CSRF-Token on askHandoverCopilot", async () => {
    await askHandoverCopilot("proj-1", "ho-1", {
      revisionId: "rev-1",
      assignmentVersion: 2,
      question: "What are the rollback steps?",
    });

    const [endpoint, init] = mockedApiClient.mock.calls[0]!;
    expect(endpoint).toBe(
      "/handover/projects/proj-1/handovers/ho-1/copilot/ask",
    );
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Headers;
    expect(headers.get("X-CSRF-Token")).toBe("csrf-token-123");
  });

  it("scopes React Query cache keys by principal, org, project, handover, revision, and assignmentVersion", () => {
    const keyB1 = handoverCopilotKeys.workspace({
      userId: "user-b1",
      organizationId: "org-1",
      projectId: "proj-1",
      handoverId: "ho-1",
      revisionId: "rev-1",
      assignmentVersion: 1,
    });
    const keyB2 = handoverCopilotKeys.workspace({
      userId: "user-b2",
      organizationId: "org-1",
      projectId: "proj-1",
      handoverId: "ho-1",
      revisionId: "rev-1",
      assignmentVersion: 2,
    });
    const keyRev2 = handoverCopilotKeys.workspace({
      userId: "user-b1",
      organizationId: "org-1",
      projectId: "proj-1",
      handoverId: "ho-1",
      revisionId: "rev-2",
      assignmentVersion: 1,
    });

    expect(keyB1).not.toEqual(keyB2);
    expect(keyB1).not.toEqual(keyRev2);
  });
});
