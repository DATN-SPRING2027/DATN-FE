import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { Modal } from "./index";

afterEach(() => {
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    value: null,
  });
  document.getElementById("fullscreen-stage")?.remove();
});

it("keeps a meeting dialog inside the active fullscreen surface", () => {
  const stage = document.createElement("section");
  stage.id = "fullscreen-stage";
  document.body.append(stage);
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    value: stage,
  });
  const close = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Modal isOpen onClose={close} ariaLabel="Device settings">
        Devices
      </Modal>
    </NextIntlClientProvider>,
  );
  expect(stage).toContainElement(
    screen.getByRole("dialog", { name: "Device settings" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(close).toHaveBeenCalledOnce();
});
