import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import WorkPageHeader, { type WorkView } from "./WorkPageHeader";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function renderHeader(
  view: WorkView = "list",
  onViewChange = vi.fn(),
) {
  return render(
    <NextIntlClientProvider locale="en" messages={en}>
      <WorkPageHeader
        projectId="651a2b3c4d5e6f7a8b9c0d21"
        projectName="Apollo"
        projectCode="AP"
        view={view}
        onViewChange={onViewChange}
        onCreate={vi.fn()}
        createButtonRef={createRef<HTMLButtonElement>()}
        itemCount={12}
      />
    </NextIntlClientProvider>,
  );
}

describe("WorkPageHeader", () => {
  it("renders all 6 real work tabs and switches views cleanly", () => {
    const onViewChange = vi.fn();
    renderHeader("list", onViewChange);

    for (const label of [
      "Overview",
      "List",
      "Board",
      "Calendar",
      "Timeline",
      "Reports",
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeEnabled();
    }

    fireEvent.click(screen.getByRole("button", { name: "Reports" }));
    expect(onViewChange).toHaveBeenCalledWith("reports");
  });

  it("never renders the removed fake Jira Automation Rules modal or + Add view popover", () => {
    renderHeader();

    expect(
      screen.queryByRole("button", { name: /automation/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTitle(/automation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Jira Automation Rules/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Thu Hà/i)).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /Add view/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: /Add view to navigation/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Jira Cloud 2026 Workspace View/i),
    ).not.toBeInTheDocument();
  });
});
