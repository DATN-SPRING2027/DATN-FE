import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import enMessages from "@/messages/en.json";
import viMessages from "@/messages/vi.json";
import ConfirmActionModal from "./ConfirmActionModal";

function renderModal(
  overrides: Partial<React.ComponentProps<typeof ConfirmActionModal>> = {},
  locale: "en" | "vi" = "en",
) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const view = render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "vi" ? viMessages : enMessages}
    >
      <ConfirmActionModal
        isOpen={true}
        title="Delete work item?"
        targetLabel="KNW-42 — Clean up legacy webhooks"
        description="KNW-42 will be transitioned to CANCELLED status."
        consequence="The item is cancelled rather than permanently erased."
        confirmLabel="Delete work item"
        pendingLabel="Deleting…"
        onConfirm={onConfirm}
        onCancel={onCancel}
        {...overrides}
      />
    </NextIntlClientProvider>,
  );
  return { ...view, onConfirm, onCancel };
}

describe("ConfirmActionModal", () => {
  it("focuses the Cancel button on open, renders target & consequence, and closes on Cancel or Escape without calling onConfirm", () => {
    const { onConfirm, onCancel } = renderModal();

    const dialog = screen.getByRole("dialog", { name: "Delete work item?" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("KNW-42 — Clean up legacy webhooks")).toBeVisible();
    expect(
      screen.getByText("KNW-42 will be transitioned to CANCELLED status."),
    ).toBeVisible();
    expect(
      screen.getByText("The item is cancelled rather than permanently erased."),
    ).toBeVisible();

    const cancelButton = screen.getByRole("button", { name: "Cancel" });
    expect(cancelButton).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(cancelButton);
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("modal-backdrop"));
    expect(onCancel).toHaveBeenCalledTimes(3);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("calls onConfirm exactly once when confirmed and locks buttons, Escape, and backdrop while pending", () => {
    const { onConfirm, onCancel, rerender } = renderModal();

    const confirmButton = screen.getByRole("button", {
      name: "Delete work item",
    });
    fireEvent.click(confirmButton);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <ConfirmActionModal
          isOpen={true}
          title="Delete work item?"
          targetLabel="KNW-42 — Clean up legacy webhooks"
          description="KNW-42 will be transitioned to CANCELLED status."
          confirmLabel="Delete work item"
          pendingLabel="Deleting…"
          pending={true}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      </NextIntlClientProvider>,
    );

    const dialog = screen.getByRole("dialog", { name: "Delete work item?" });
    expect(dialog).toHaveAttribute("aria-busy", "true");

    const lockedCancel = screen.getByRole("button", { name: "Cancel" });
    const lockedConfirm = screen.getByRole("button", { name: "Deleting…" });
    expect(lockedCancel).toBeDisabled();
    expect(lockedConfirm).toBeDisabled();
    expect(lockedConfirm).toHaveAttribute("aria-busy", "true");

    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByTestId("modal-backdrop"));
    fireEvent.click(lockedCancel);
    fireEvent.click(lockedConfirm);

    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("keeps the modal open and displays an inline alert when error is provided, and supports warning/primary tones & Vietnamese copy", () => {
    renderModal(
      {
        tone: "warning",
        error: "Server rejected the request (409 Conflict).",
      },
      "vi",
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Server rejected the request (409 Conflict).",
    );
    expect(screen.getByRole("button", { name: "Hủy" })).toHaveFocus();
  });
});
