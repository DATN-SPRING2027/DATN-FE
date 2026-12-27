import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/en.json";
import { useSignInSessionQuery } from "@/lib/queries/auth/useSharedSignIn";
import WorkspaceLink from "./WorkspaceLink";

vi.mock("@/lib/queries/auth/useSharedSignIn", () => ({
  useSignInSessionQuery: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a {...props} />
  ),
}));
vi.mock("@/icons", () => ({
  ArrowRightIcon: () => <span />,
}));

function renderLanding(element: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      {element}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(useSignInSessionQuery).mockReturnValue({
    data: undefined,
    isPending: false,
  } as never);
});

describe("Rylo-inspired landing interactions", () => {
  it("keeps a sign-in recovery path when the session cannot be loaded", () => {
    vi.mocked(useSignInSessionQuery).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
    } as never);
    renderLanding(<WorkspaceLink />);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/signin",
    );
  });

  it.each([
    ["ACCOUNT", "/onboarding"],
    ["ORGANIZATION", "/dashboard"],
  ])("routes a signed-in %s user to %s", (context, href) => {
    vi.mocked(useSignInSessionQuery).mockReturnValue({
      data: { context } as never,
      isPending: false,
    } as never);
    renderLanding(<WorkspaceLink />);
    expect(
      screen.getByRole("link", { name: "Open your workspace" }),
    ).toHaveAttribute("href", href);
    expect(
      screen.queryByRole("link", { name: "Sign in" }),
    ).not.toBeInTheDocument();
  });

  it("keeps a Platform operator session and routes its action to the console", () => {
    vi.mocked(useSignInSessionQuery).mockReturnValue({
      data: {
        id: "operator-1",
        email: "operator@example.test",
        name: "Operator",
        context: "PLATFORM",
        permissions: [],
      },
      isPending: false,
    } as never);
    renderLanding(<WorkspaceLink guestLabel="Get started" hideIcon />);
    expect(
      screen.getByRole("link", { name: "Open your workspace" }),
    ).toHaveAttribute("href", "/platform");
    expect(
      screen.queryByRole("link", { name: "Get started" }),
    ).not.toBeInTheDocument();
  });

  it("announces session loading before showing an account action", () => {
    const prevCookie = document.cookie;
    document.cookie = "continuum_csrf=test-session";
    vi.mocked(useSignInSessionQuery).mockReturnValue({
      data: undefined,
      isPending: true,
    } as never);
    try {
      renderLanding(<WorkspaceLink />);
      expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
    } finally {
      document.cookie = "continuum_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
      if (prevCookie) document.cookie = prevCookie;
    }
  });
});
