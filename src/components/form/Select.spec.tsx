import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import Select from "./Select";

it("preserves uncontrolled selection for existing callers", () => {
  const onChange = vi.fn();
  render(
    <Select
      options={[{ value: "mic", label: "Microphone" }]}
      onChange={onChange}
    />,
  );
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "mic" } });
  expect(screen.getByRole("combobox")).toHaveValue("mic");
  expect(onChange).toHaveBeenCalledWith("mic");
});

it("supports controlled device selection, reset to system default, and disabled state", () => {
  const onChange = vi.fn();
  const props = {
    options: [{ value: "mic", label: "Microphone" }],
    onChange,
    allowEmpty: true,
    placeholder: "System default",
    className: "h-10",
  };
  const { rerender } = render(<Select {...props} value="mic" />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "" } });
  expect(onChange).toHaveBeenCalledWith("");
  rerender(<Select {...props} value="" disabled />);
  expect(screen.getByRole("combobox")).toHaveValue("");
  expect(screen.getByRole("combobox")).toBeDisabled();
  expect(screen.getByRole("option", { name: "System default" })).not.toHaveAttribute("disabled");
  expect(screen.getByRole("combobox")).toHaveClass("h-10");
  expect(screen.getByRole("combobox")).not.toHaveClass("h-11");
});
