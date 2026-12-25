"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  AlertCircleIcon,
  ExternalLinkIcon,
  HandShakeIcon,
  TrashBinIcon,
} from "@/icons";
import { Modal } from "@/components/ui/modal";
import Button from "@/components/ui/button/Button";
import { buildHandoverHref } from "@/lib/navigation/context-links";
import type { HandoverSummaryDto } from "@/lib/queries/handovers/handover.types";
import type { ProjectMembership } from "@/lib/queries/projects/useProjectMembers";
import MemberError from "./MemberError";

export default function MemberRemoveConfirmation({
  isOpen,
  projectId,
  member,
  openHandovers = [],
  handoverCheckLoading = false,
  handoverCheckError = false,
  error,
  pending,
  disabled,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  projectId?: string;
  member?: ProjectMembership;
  openHandovers?: readonly HandoverSummaryDto[];
  handoverCheckLoading?: boolean;
  handoverCheckError?: boolean;
  error: unknown;
  pending: boolean;
  disabled: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("projectMembers");
  const heading = useRef<HTMLHeadingElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    if (cancelButtonRef.current) {
      cancelButtonRef.current.focus({ preventScroll: true });
    } else {
      heading.current?.focus();
    }
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus();
    };
  }, [member?.id, isOpen]);

  const memberName = member?.user?.fullName?.trim() || "";
  const memberEmail = member?.user?.email?.trim() || "";
  const removePromptText = member
    ? memberName &&
      memberEmail &&
      memberName.toLowerCase() !== memberEmail.toLowerCase()
      ? t("confirmHintWithNameAndEmail", {
          name: memberName,
          email: memberEmail,
        })
      : t("confirmHintWithIdentity", {
          identity: memberEmail || memberName || t("fallbackMemberLabel"),
        })
    : "";
  const content = (
    <section
      role="region"
      aria-labelledby="member-remove-heading"
      className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <h2
        id="member-remove-heading"
        ref={heading}
        tabIndex={-1}
        className="flex items-center gap-3 font-semibold text-gray-800 outline-none dark:text-gray-200"
      >
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-xl bg-error-50 text-error-500 dark:bg-error-500/10 dark:text-error-400"
        >
          <TrashBinIcon className="size-5" />
        </span>
        {t("removeTitle")}
      </h2>
      {member && (
        <>
          <div className="space-y-2">
            <p className="text-sm leading-5 break-words text-gray-600 dark:text-gray-400">
              {removePromptText}
            </p>
            <p className="text-xs leading-5 text-gray-500 dark:text-gray-400">
              {t("orgMembershipUnaffectedHint")}
            </p>
          </div>
          {handoverCheckLoading && (openHandovers.length === 0 || handoverCheckError) && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:border-gray-800 dark:bg-gray-800/50 dark:text-gray-300"
            >
              {t("handoverCheckLoading")}
            </p>
          )}
          {handoverCheckError && !handoverCheckLoading && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2 rounded-lg border border-warning-200 bg-warning-50/80 px-3 py-2.5 text-xs leading-5 text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-200"
            >
              <AlertCircleIcon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-warning-600 dark:text-warning-400"
              />
              <span>{t("handoverCheckUnavailable")}</span>
            </div>
          )}
          {!handoverCheckError && openHandovers.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="space-y-2 rounded-xl border border-warning-200 bg-warning-50/80 p-3.5 dark:border-warning-500/30 dark:bg-warning-500/10"
            >
              <div className="flex items-start gap-2">
                <HandShakeIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-warning-700 dark:text-warning-300"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-semibold tabular-nums text-warning-900 dark:text-warning-200">
                    {t("openHandoversAdvisoryTitle", {
                      count: openHandovers.length,
                    })}
                  </p>
                  <p className="text-xs leading-5 text-warning-800 dark:text-warning-200/90">
                    {t("openHandoversAdvisoryHint")}
                  </p>
                </div>
              </div>
              {projectId && (
                <div>
                  <Link
                    href={buildHandoverHref({ projectId })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-warning-300 bg-white px-2.5 py-1.5 text-xs font-medium text-warning-900 transition hover:bg-warning-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-warning-500/40 dark:bg-gray-900 dark:text-warning-200 dark:hover:bg-warning-500/20"
                  >
                    <span>{t("openProjectHandoverLink")}</span>
                    <ExternalLinkIcon
                      aria-hidden="true"
                      className="size-3.5 shrink-0 rtl:-scale-x-100"
                    />
                  </Link>
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              ref={cancelButtonRef}
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onCancel}
              className="cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              disabled={disabled || pending}
              isLoading={pending}
              onClick={onConfirm}
              className="cursor-pointer bg-error-500! hover:bg-error-600! focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error-500 disabled:bg-error-300!"
            >
              {t(pending ? "removing" : "confirm")}
            </Button>
          </div>
        </>
      )}
      {Boolean(error) && <MemberError error={error} action="remove" />}
    </section>
  );
  if (!isOpen) return content;
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!pending) onCancel();
      }}
      onBackdropClick={() => {
        if (!pending) onCancel();
      }}
      onEscape={() => {
        if (!pending) onCancel();
      }}
      showCloseButton={false}
      className="m-4 max-w-lg"
    >
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-remove-heading"
          onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const focusable = Array.from(
              dialog.current?.querySelectorAll<HTMLElement>(
                "button:not(:disabled), a[href]",
              ) ?? [],
            );
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (!first) {
              event.preventDefault();
              return;
            }
            if (
              event.shiftKey &&
              (document.activeElement === first ||
                document.activeElement === heading.current)
            ) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }}
        >
          {content}
        </div>
    </Modal>
  );
}
