"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEventHandler,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Button from "@/components/ui/button/Button";
import { cn } from "@/utils";

export const settingsFieldClassName =
  "block min-h-11 w-full rounded-xl border border-gray-400 bg-white px-3 py-2.5 text-base text-gray-900 outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500 aria-invalid:border-error-500 sm:text-sm dark:border-gray-500 dark:bg-gray-900 dark:text-gray-100 dark:disabled:bg-gray-800/40 dark:disabled:text-gray-400";

export const settingsErrorClassName =
  "text-xs font-medium text-error-700 dark:text-error-300";

/** Open/close state of an inline editor; closing returns focus to its trigger. */
export function useInlineEditor() {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (wasOpen.current && !isOpen) triggerRef.current?.focus();
    wasOpen.current = isOpen;
  }, [isOpen]);

  return {
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    triggerRef,
  };
}

export function SettingsPanel({
  children,
  danger = false,
}: {
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <div
      className={cn(
        "divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900",
        danger && "border-error-300 dark:border-error-800",
      )}
    >
      {children}
    </div>
  );
}

/** One setting: label, current value and action, with an optional editor in place. */
export function SettingsRow({
  label,
  children,
  action,
  editor,
}: {
  label: string;
  children?: ReactNode;
  action?: ReactNode;
  editor?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-1 px-4 py-4 sm:grid-cols-[10.5rem_minmax(0,1fr)_auto] sm:px-6 sm:py-4.5">
      <h3 className="text-sm font-medium text-gray-900 dark:text-white/90">
        {label}
      </h3>
      {children && (
        <div className="col-span-2 row-start-2 min-w-0 max-w-prose text-sm wrap-anywhere text-gray-700 sm:col-span-1 sm:col-start-2 sm:row-start-1 dark:text-gray-300">
          {children}
        </div>
      )}
      {action && (
        <div className="col-start-2 row-start-1 flex sm:col-start-3">
          {action}
        </div>
      )}
      {editor && (
        <div className="col-span-2 mt-2 min-w-0 sm:col-start-2 sm:mt-0">
          {editor}
        </div>
      )}
    </div>
  );
}

export function SettingsAction({
  triggerRef,
  label,
  ariaLabel,
  danger = false,
  disabled,
  onClick,
}: {
  triggerRef: React.Ref<HTMLButtonElement>;
  label: string;
  ariaLabel?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      ref={triggerRef}
      type="button"
      size="sm"
      variant="ghost"
      ariaLabel={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "-my-3 -me-3 min-h-11 px-3 font-semibold",
        danger
          ? "text-error-700 hover:bg-error-50 dark:text-error-300 dark:hover:bg-error-500/10"
          : "text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/15",
      )}
    >
      {label}
    </Button>
  );
}

/** Shared editor form: submit, cancel and Escape behave the same in every row. */
export function InlineEditorForm({
  children,
  submitLabel,
  cancelLabel,
  danger = false,
  pending,
  submitDisabled = false,
  onSubmit,
  onCancel,
}: {
  children: ReactNode;
  submitLabel: string;
  cancelLabel: string;
  danger?: boolean;
  pending: boolean;
  submitDisabled?: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const handleSubmit: FormEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    if (!pending && !submitDisabled) onSubmit();
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    // Escape also dismisses an IME composition, which must not discard the draft.
    if (event.key !== "Escape" || event.nativeEvent.isComposing || pending)
      return;
    event.stopPropagation();
    onCancel();
  };

  return (
    <form noValidate onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
      {children}
      <div className="mt-3.5 flex flex-wrap gap-2.5">
        <Button
          type="submit"
          size="sm"
          variant={danger ? "danger" : "primary"}
          disabled={pending || submitDisabled}
          className="min-h-11 flex-1 py-2 sm:flex-none"
        >
          {submitLabel}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={onCancel}
          className="min-h-11 flex-1 py-2 sm:flex-none"
        >
          {cancelLabel}
        </Button>
      </div>
    </form>
  );
}
