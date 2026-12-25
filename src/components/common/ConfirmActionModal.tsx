"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlertCircleIcon, AlertIcon, CheckCircleIcon } from "@/icons";
import Button from "@/components/ui/button/Button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/utils";

export type ConfirmActionTone = "danger" | "warning" | "primary";

export interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: ReactNode;
  consequence?: ReactNode;
  targetLabel?: string;
  confirmLabel: string;
  pendingLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmActionTone;
  pending?: boolean;
  error?: string | null;
  icon?: ReactNode;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  testId?: string;
}

const TONE_BADGE_CLASSES: Record<ConfirmActionTone, string> = {
  danger:
    "bg-error-50 text-error-600 ring-1 ring-inset ring-error-200/80 dark:bg-error-500/15 dark:text-error-400 dark:ring-error-500/30",
  warning:
    "bg-warning-50 text-warning-700 ring-1 ring-inset ring-warning-200/80 dark:bg-warning-500/15 dark:text-warning-300 dark:ring-warning-500/30",
  primary:
    "bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200/80 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30",
};

function DefaultToneIcon({ tone }: { tone: ConfirmActionTone }) {
  if (tone === "danger") {
    return <AlertCircleIcon aria-hidden="true" className="size-5" />;
  }
  if (tone === "warning") {
    return <AlertIcon aria-hidden="true" className="size-5" />;
  }
  return <CheckCircleIcon aria-hidden="true" className="size-5" />;
}

export function ConfirmActionModal({
  isOpen,
  title,
  description,
  consequence,
  targetLabel,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  tone = "danger",
  pending = false,
  error = null,
  icon,
  onConfirm,
  onCancel,
  testId = "confirm-action-modal",
}: ConfirmActionModalProps) {
  const common = useTranslations("common");
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    cancelRef.current?.focus({ preventScroll: true });
  }, [isOpen]);

  const handleSafeCancel = () => {
    if (pending) return;
    onCancel();
  };

  const handleConfirmClick = () => {
    if (pending) return;
    void onConfirm();
  };

  const resolvedCancelLabel = cancelLabel ?? common("cancel");
  const resolvedConfirmLabel = pending
    ? (pendingLabel ?? common("processing"))
    : confirmLabel;

  const confirmVariant = tone === "danger" ? "danger" : "primary";
  const confirmToneClass =
    tone === "warning"
      ? "bg-warning-700 text-white hover:bg-warning-800 disabled:bg-warning-300 dark:bg-warning-700 dark:hover:bg-warning-600"
      : undefined;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleSafeCancel}
      onBackdropClick={handleSafeCancel}
      onEscape={handleSafeCancel}
      showCloseButton={false}
      ariaLabelledBy={titleId}
      className="max-w-md rounded-2xl border border-gray-200 bg-white p-5 shadow-theme-xl sm:p-6 dark:border-gray-800 dark:bg-gray-900"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={pending || undefined}
        data-testid={testId}
        className="space-y-4 text-start"
      >
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className={cn(
              "mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl",
              TONE_BADGE_CLASSES[tone],
            )}
          >
            {icon ?? <DefaultToneIcon tone={tone} />}
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2
              id={titleId}
              className="text-base font-semibold leading-6 tracking-tight text-gray-900 dark:text-white"
            >
              {title}
            </h2>
            {targetLabel && (
              <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium break-words text-gray-900 dark:border-gray-800 dark:bg-gray-800/70 dark:text-gray-100">
                {targetLabel}
              </p>
            )}
          </div>
        </div>

        <div id={descriptionId} className="space-y-2">
          <div className="text-sm leading-5 break-words text-gray-700 dark:text-gray-200">
            {description}
          </div>
          {consequence && (
            <div className="text-xs leading-5 break-words text-gray-500 dark:text-gray-400">
              {consequence}
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs leading-5 text-error-700 dark:border-error-500/30 dark:bg-error-500/15 dark:text-error-300"
          >
            <AlertCircleIcon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <Button
            ref={cancelRef}
            type="button"
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={handleSafeCancel}
            className="w-full cursor-pointer sm:w-auto"
          >
            {resolvedCancelLabel}
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            size="sm"
            disabled={pending}
            isLoading={pending}
            onClick={handleConfirmClick}
            className={cn("w-full cursor-pointer sm:w-auto", confirmToneClass)}
          >
            {resolvedConfirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default ConfirmActionModal;
