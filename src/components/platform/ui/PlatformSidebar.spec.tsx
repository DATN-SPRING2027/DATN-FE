import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PlatformSidebar from "./PlatformSidebar";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("./PlatformWorkspaceSwitcher", () => ({
  default: () => null,
}));

vi.mock("./organizationUrlFilter", () => ({
  buildPlatformWorkspaceHref: (href: string) => href,
  useOrganizationUrlFilter: () => "",
}));

describe("PlatformSidebar", () => {
  it("exposes /platform/security when platform.sessions.session.read is granted and highlights it when active", () => {
    render(
      <PlatformSidebar
        activeSection="security"
        permissions={[
          "platform.dashboard.summary.read",
          "platform.sessions.session.read",
        ]}
      />,
    );

    const securityLink = screen.getByRole("link", {
      name: "navigation.security",
    });
    expect(securityLink).toHaveAttribute("href", "/platform/security");
    expect(securityLink).toHaveAttribute("aria-current", "page");

    const accountLink = screen.getByRole("link", {
      name: "navigation.account",
    });
    expect(accountLink).toHaveAttribute("href", "/platform/account");
    expect(accountLink).not.toHaveAttribute("aria-current");
  });

  it("hides /platform/security when platform.sessions.session.read is not granted", () => {
    render(
      <PlatformSidebar
        activeSection="dashboard"
        permissions={[
          "platform.dashboard.summary.read",
          "platform.audit.read",
        ]}
      />,
    );

    expect(
      screen.queryByRole("link", { name: "navigation.security" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "navigation.account" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "navigation.audit" }),
    ).toHaveAttribute("href", "/platform/audit");
  });
});
