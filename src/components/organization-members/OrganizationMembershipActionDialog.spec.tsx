import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import {
  parseMemberOffboardingHandoverSummary,
  type MemberOffboardingHandoverSummaryDto,
  type OrganizationMembership,
} from "@/lib/queries/organization-memberships/organization-memberships.contract";
import OrganizationMembershipActionDialog from "./OrganizationMembershipActionDialog";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const orgId = "0123456789abcdef01234567";
const memberId = "1123456789abcdef01234567";
const userId = "2123456789abcdef01234567";
const visibleProjectId = "4123456789abcdef01234567";
const secondVisibleProjectId = "5123456789abcdef01234567";
const restrictedProjectId = "6123456789abcdef01234567";

const activeMembership: OrganizationMembership = {
  id: memberId,
  organizationId: orgId,
  userId,
  status: "ACTIVE",
  version: 3,
  roleCode: "MEMBER",
  roleVersion: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  user: {
    id: userId,
    fullName: "Alex Departing",
    email: "alex@example.com",
    accountStatus: "ACTIVE",
  },
};

function renderDialog(
  props: Partial<Parameters<typeof OrganizationMembershipActionDialog>[0]> = {},
) {
  const onConfirm = vi.fn();
  const onRetryKnowledgeHandover = vi.fn();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
  const view = render(
    <OrganizationMembershipActionDialog
      target={{ action: "suspend", membership: activeMembership }}
      leaderProjects={[]}
      candidates={[]}
      handoverLoading={false}
      handoverError={false}
      isPending={false}
      onClose={vi.fn()}
      onConfirm={onConfirm}
      onRetry={vi.fn()}
      onRefresh={vi.fn()}
      onRetryKnowledgeHandover={onRetryKnowledgeHandover}
      isRecovering={false}
      refreshFailed={false}
      {...props}
    />,
    { wrapper: Wrapper },
  );
  return { ...view, onConfirm, onRetryKnowledgeHandover };
}

describe("OrganizationMembershipActionDialog — Knowledge Handover Readiness", () => {
  it("shows loading skeleton without blocking Confirm when a reason is selected", () => {
    const { onConfirm } = renderDialog({
      knowledgeHandoverLoading: true,
      knowledgeHandoverError: false,
      knowledgeHandoverSummary: undefined,
    });
    const dialog = screen.getByRole("dialog", {
      name: "Suspend Organization membership?",
    });
    const readiness = within(dialog).getByRole("region", {
      name: "Knowledge Handover Readiness",
    });
    expect(
      within(readiness).getByText("Checking knowledge handover status…"),
    ).toBeVisible();

    const submitBtn = within(dialog).getByRole("button", {
      name: "Suspend member",
    });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "SECURITY_INCIDENT" },
    });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);
    expect(onConfirm).toHaveBeenCalledWith("SECURITY_INCIDENT", undefined);
  });

  it("renders open handover counts, visible project links, and restricted coordinator recovery without leaking private project names", () => {
    const summary: MemberOffboardingHandoverSummaryDto = {
      organizationId: orgId,
      targetUserId: userId,
      checkedAt: "2026-10-10T10:00:00.000Z",
      counts: {
        openAsDepartingCount: 2,
        pendingSuccessorCount: 1,
        openAsCoordinatorCount: 1,
        openAsSuccessorCount: 0,
        activeProjectCount: 4,
        activeProjectsWithoutOpenHandoverCount: 1,
        hiddenPrivateProjectCount: 2,
      },
      visibleProjects: [
        {
          projectId: visibleProjectId,
          key: "ALPHA",
          name: "Project Alpha",
          openAsDepartingCount: 1,
          pendingSuccessorCount: 1,
          openAsCoordinatorCount: 0,
          openAsSuccessorCount: 0,
          openHandoverIds: ["ho-alpha-1"],
          canInitiateHandover: true,
          canOpenHandoverWorkspace: true,
        },
        {
          projectId: secondVisibleProjectId,
          key: "BETA",
          name: "Project Beta",
          openAsDepartingCount: 0,
          pendingSuccessorCount: 0,
          openAsCoordinatorCount: 0,
          openAsSuccessorCount: 0,
          openHandoverIds: [],
          canInitiateHandover: true,
          canOpenHandoverWorkspace: false,
        },
      ],
      coordinatorRecoveryRefs: [
        {
          projectId: restrictedProjectId,
          handoverId: "ho-restricted-1",
          isRestrictedProject: true,
        },
      ],
    };

    renderDialog({
      target: { action: "remove", membership: activeMembership },
      knowledgeHandoverSummary: summary,
    });

    const dialog = screen.getByRole("dialog", {
      name: "Remove member from Organization",
    });
    const readiness = within(dialog).getByRole("region", {
      name: "Knowledge Handover Readiness",
    });

    expect(
      within(readiness).getByText(/Knowledge Handover and Organization offboarding are separate operations/),
    ).toBeVisible();
    expect(within(readiness).getByText("Project Alpha")).toBeVisible();
    expect(within(readiness).getByText("ALPHA")).toBeVisible();
    expect(within(readiness).getByText("1 open handover")).toBeVisible();
    expect(within(readiness).getByText("1 pending successor")).toBeVisible();
    expect(
      within(readiness).getByText("2 private Projects are hidden because you are not a member."),
    ).toBeVisible();

    const alphaLink = within(readiness).getByRole("link", {
      name: "Open handover",
    });
    expect(alphaLink).toHaveAttribute(
      "href",
      `/projects/${visibleProjectId}/handover/ho-alpha-1`,
    );

    const betaLink = within(readiness).getByRole("link", {
      name: "Start handover",
    });
    expect(betaLink).toHaveAttribute(
      "href",
      `/projects/${secondVisibleProjectId}/handover`,
    );

    const recoveryLink = within(readiness).getByRole("link", {
      name: "Restricted handover #1 — Reassign coordinator",
    });
    expect(recoveryLink).toHaveAttribute(
      "href",
      `/projects/${restrictedProjectId}/handover/ho-restricted-1`,
    );
    expect(within(readiness).queryByText("Secret Project")).not.toBeInTheDocument();

    // Confirm button remains enabled for remove (reason defaults to ACCESS_REVIEW)
    expect(
      within(dialog).getByRole("button", { name: "Confirm removal" }),
    ).toBeEnabled();
  });

  it("renders a clean ready indicator when open handovers and uncovered projects are zero", () => {
    const cleanSummary: MemberOffboardingHandoverSummaryDto = {
      organizationId: orgId,
      targetUserId: userId,
      checkedAt: "2026-10-10T10:00:00.000Z",
      counts: {
        openAsDepartingCount: 0,
        pendingSuccessorCount: 0,
        openAsCoordinatorCount: 0,
        openAsSuccessorCount: 0,
        activeProjectCount: 0,
        activeProjectsWithoutOpenHandoverCount: 0,
        hiddenPrivateProjectCount: 0,
      },
      visibleProjects: [],
      coordinatorRecoveryRefs: [],
    };

    renderDialog({ knowledgeHandoverSummary: cleanSummary });
    const readiness = screen.getByRole("region", {
      name: "Knowledge Handover Readiness",
    });
    expect(within(readiness).getByText("Ready")).toBeVisible();
    expect(
      within(readiness).getByText(
        "No open knowledge handovers or uncovered active Projects were found for this member.",
      ),
    ).toBeVisible();
  });

  it("shows honest amber unavailable warning on 503 error, never claims 0 open handovers, and NEVER disables emergency revoke", () => {
    const { onConfirm, onRetryKnowledgeHandover } = renderDialog({
      knowledgeHandoverError: true,
      knowledgeHandoverLoading: false,
      knowledgeHandoverSummary: undefined,
    });

    const dialog = screen.getByRole("dialog", {
      name: "Suspend Organization membership?",
    });
    const readiness = within(dialog).getByRole("region", {
      name: "Knowledge Handover Readiness",
    });

    expect(within(readiness).getByText("Unverified")).toBeVisible();
    expect(
      within(readiness).getByText(
        /Unable to verify handover status right now/,
      ),
    ).toBeVisible();
    expect(
      within(readiness).queryByText(/No open knowledge handovers/),
    ).not.toBeInTheDocument();
    expect(within(readiness).queryByText("0")).not.toBeInTheDocument();

    fireEvent.click(within(readiness).getByRole("button", { name: "Retry check" }));
    expect(onRetryKnowledgeHandover).toHaveBeenCalledTimes(1);

    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "SECURITY_INCIDENT" },
    });
    const submitBtn = within(dialog).getByRole("button", {
      name: "Suspend member",
    });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);
    expect(onConfirm).toHaveBeenCalledWith("SECURITY_INCIDENT", undefined);
  });

  it("does not render Knowledge Handover Readiness card for resume or cancel actions", () => {
    renderDialog({
      target: { action: "resume", membership: { ...activeMembership, status: "SUSPENDED" } },
      knowledgeHandoverError: true,
    });
    expect(
      screen.queryByRole("region", { name: "Knowledge Handover Readiness" }),
    ).not.toBeInTheDocument();
  });

  it("FE-3: hides stale cached Knowledge Handover summary when refetch fails (isError + cached summary) while keeping Confirm fail-open", () => {
    const onRetryKnowledgeHandover = vi.fn();
    const onConfirm = vi.fn();
    renderDialog({
      target: { action: "suspend", membership: activeMembership },
      knowledgeHandoverSummary: {
        organizationId: orgId,
        targetUserId: userId,
        checkedAt: "2026-10-10T10:00:00.000Z",
        counts: {
          openAsDepartingCount: 0,
          pendingSuccessorCount: 0,
          openAsCoordinatorCount: 0,
          openAsSuccessorCount: 0,
          activeProjectCount: 1,
          activeProjectsWithoutOpenHandoverCount: 0,
          hiddenPrivateProjectCount: 0,
        },
        visibleProjects: [],
        coordinatorRecoveryRefs: [],
      },
      knowledgeHandoverError: true,
      onRetryKnowledgeHandover,
      onConfirm,
    });

    const dialog = screen.getByRole("dialog");
    const readiness = within(dialog).getByRole("region", {
      name: "Knowledge Handover Readiness",
    });
    // Must show honest unverified state — NEVER the stale cached Ready badge!
    expect(within(readiness).getByText("Unverified")).toBeVisible();
    expect(within(readiness).queryByText("Ready")).not.toBeInTheDocument();
    expect(
      within(readiness).queryByText(/No open knowledge handovers/),
    ).not.toBeInTheDocument();

    fireEvent.click(within(readiness).getByRole("button", { name: "Retry check" }));
    expect(onRetryKnowledgeHandover).toHaveBeenCalledTimes(1);

    // Must remain fail-open for emergency access revocation
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "SECURITY_INCIDENT" },
    });
    const submitBtn = within(dialog).getByRole("button", {
      name: "Suspend member",
    });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);
    expect(onConfirm).toHaveBeenCalledWith("SECURITY_INCIDENT", undefined);
  });
});

describe("parseMemberOffboardingHandoverSummary", () => {
  const validPayload: MemberOffboardingHandoverSummaryDto = {
    organizationId: orgId,
    targetUserId: userId,
    checkedAt: "2026-10-10T10:00:00.000Z",
    counts: {
      openAsDepartingCount: 1,
      pendingSuccessorCount: 0,
      openAsCoordinatorCount: 1,
      openAsSuccessorCount: 0,
      activeProjectCount: 2,
      activeProjectsWithoutOpenHandoverCount: 1,
      hiddenPrivateProjectCount: 1,
    },
    visibleProjects: [
      {
        projectId: visibleProjectId,
        key: "ALPHA",
        name: "Project Alpha",
        openAsDepartingCount: 1,
        pendingSuccessorCount: 0,
        openAsCoordinatorCount: 0,
        openAsSuccessorCount: 0,
        openHandoverIds: ["ho-1"],
        canInitiateHandover: true,
        canOpenHandoverWorkspace: true,
      },
    ],
    coordinatorRecoveryRefs: [
      {
        projectId: restrictedProjectId,
        handoverId: "ho-restricted-1",
        isRestrictedProject: true,
      },
    ],
  };

  it("accepts a valid org-scoped summary and strips unexpected properties", () => {
    const parsed = parseMemberOffboardingHandoverSummary(
      { ...validPayload, leakedSecretField: "should-not-pass" },
      orgId,
      userId,
    );
    expect(parsed).toEqual(validPayload);
    expect("leakedSecretField" in parsed).toBe(false);
  });

  it("rejects cross-organization, cross-user, negative counts, or non-restricted coordinator refs", () => {
    expect(() =>
      parseMemberOffboardingHandoverSummary(
        { ...validPayload, organizationId: "9923456789abcdef01234567" },
        orgId,
        userId,
      ),
    ).toThrow();
    expect(() =>
      parseMemberOffboardingHandoverSummary(
        { ...validPayload, targetUserId: "9923456789abcdef01234567" },
        orgId,
        userId,
      ),
    ).toThrow();
    expect(() =>
      parseMemberOffboardingHandoverSummary(
        {
          ...validPayload,
          counts: { ...validPayload.counts, openAsDepartingCount: -1 },
        },
        orgId,
        userId,
      ),
    ).toThrow();
    expect(() =>
      parseMemberOffboardingHandoverSummary(
        {
          ...validPayload,
          coordinatorRecoveryRefs: [
            { projectId: restrictedProjectId, handoverId: "ho-1", isRestrictedProject: false },
          ],
        },
        orgId,
        userId,
      ),
    ).toThrow();
  });
});
