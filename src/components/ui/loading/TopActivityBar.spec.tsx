import { act, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";
import { UpdatingStatus } from "./AsyncStatus";
import TopActivityBar from "./TopActivityBar";

function view(refreshes: number) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <TopActivityBar />
      <main data-testid="page">
        {Array.from({ length: refreshes }, (_, index) => (
          <UpdatingStatus key={index} />
        ))}
      </main>
    </NextIntlClientProvider>
  );
}
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const label = () => screen.queryByText("Updating…");

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("adds nothing to the page while a refresh runs", () => {
  render(view(3));
  advance(1_000);
  expect(screen.getByTestId("page")).toBeEmptyDOMElement();
  expect(screen.getAllByText("Updating…")).toHaveLength(1);
});

it("stays hidden for refreshes shorter than the delay", () => {
  const { rerender } = render(view(1));
  advance(399);
  rerender(view(0));
  advance(1_000);
  expect(label()).toBeNull();
});

it("stays visible for a minimum time once shown", () => {
  const { rerender } = render(view(1));
  advance(400);
  expect(label()).toBeInTheDocument();
  rerender(view(0));
  advance(399);
  expect(label()).toBeInTheDocument();
  advance(1);
  expect(label()).toBeNull();
});

it("stays on until the last overlapping refresh ends", () => {
  const { rerender } = render(view(2));
  advance(1_000);
  rerender(view(1));
  advance(1_000);
  expect(label()).toBeInTheDocument();
  rerender(view(0));
  advance(0);
  expect(label()).toBeNull();
});
