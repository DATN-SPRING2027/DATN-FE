import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import WorkToolbar from "./WorkToolbar";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

describe("WorkToolbar", () => {
  it("hides Clear filters and keeps the status selector available", () => {
    render(
      <WorkToolbar
        query="KNW-142"
        status="ALL"
        priority="ALL"
        assigneeId="ALL"
        groupBy="STATUS"
        onQueryChange={vi.fn()}
        onStatusChange={vi.fn()}
        onPriorityChange={vi.fn()}
        onAssigneeChange={vi.fn()}
        onGroupByChange={vi.fn()}
        onClearFilters={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "clearFilters" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "statusScope" })).toBeVisible();
    expect(
      screen.getByRole("option", { name: "statuses.TODO" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "statuses.IN_PROGRESS" }),
    ).toBeInTheDocument();
  });

  it("keeps the CSV chooser keyboard-accessible in the import dialog", () => {
    render(
      <WorkToolbar
        query=""
        status="ALL"
        priority="ALL"
        assigneeId="ALL"
        groupBy="STATUS"
        onQueryChange={vi.fn()}
        onStatusChange={vi.fn()}
        onPriorityChange={vi.fn()}
        onAssigneeChange={vi.fn()}
        onGroupByChange={vi.fn()}
        onClearFilters={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "View options" }));
    fireEvent.click(screen.getByRole("button", { name: "Import work items from CSV" }));

    const fileInput = screen.getByLabelText("jiraImportChooseFile");
    expect(fileInput).toHaveAttribute("type", "file");
    expect(fileInput).toHaveClass("sr-only");
  });

  it("omits the fake inline AI Search / AI JQL bar and discarded feedback modal while preserving deterministic filters", () => {
    const onQueryChange = vi.fn();
    const onStatusChange = vi.fn();
    const onOpenAiCopilot = vi.fn();

    render(
      <WorkToolbar
        query=""
        status="ALL"
        priority="ALL"
        assigneeId="ALL"
        groupBy="NONE"
        onQueryChange={onQueryChange}
        onStatusChange={onStatusChange}
        onPriorityChange={vi.fn()}
        onAssigneeChange={vi.fn()}
        onGroupByChange={vi.fn()}
        onClearFilters={vi.fn()}
        onOpenAiCopilot={onOpenAiCopilot}
      />,
    );

    expect(screen.queryByRole("button", { name: /AI Search/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Ask AI natural language search bar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/AI JQL/i)).not.toBeInTheDocument();

    // Real deterministic search input and status filter still work
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "auth" },
    });
    expect(onQueryChange).toHaveBeenCalledWith("auth");

    fireEvent.change(screen.getByRole("combobox", { name: "statusScope" }), {
      target: { value: "IN_PROGRESS" },
    });
    expect(onStatusChange).toHaveBeenCalledWith("IN_PROGRESS");

    // Open View options menu and assert zero Give feedback triggers exist
    fireEvent.click(screen.getByRole("button", { name: "View options" }));
    expect(screen.queryByRole("button", { name: /Give feedback/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Help us improve Continuum AI Workspace/i)).not.toBeInTheDocument();
  });
});
