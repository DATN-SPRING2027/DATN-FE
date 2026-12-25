"use client";

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { CloseLineIcon } from "@/icons";
import styles from "./recordModal.module.css";

type ElementRefLike = { readonly current: HTMLElement | null };

export default function PlatformRecordModal({
  title,
  icon,
  closeLabel,
  triggerRef,
  initialFocusRef,
  onClose,
  pending = false,
  className = "",
  children,
}: {
  title: string;
  icon?: ReactNode;
  closeLabel: string;
  triggerRef: ElementRefLike;
  initialFocusRef?: ElementRefLike;
  onClose: () => void;
  pending?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const escapeHandledRef = useRef(false);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus =
      triggerRef.current ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    (initialFocusRef?.current ?? closeRef.current)?.focus();
    return () => {
      mountedRef.current = false;
      document.body.style.overflow = previousOverflow;
      queueMicrotask(() => {
        if (mountedRef.current) return;
        if (previousFocus?.isConnected) previousFocus.focus();
        else document.getElementById("operator-content")?.focus();
      });
    };
  }, [triggerRef, initialFocusRef]);
  return (
    <dialog
      ref={dialogRef}
      className={`${styles.dialog} ${className}`}
      aria-labelledby={titleId}
      aria-modal="true"
      aria-busy={pending || undefined}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        escapeHandledRef.current = true;
        queueMicrotask(() => {
          escapeHandledRef.current = false;
        });
        if (!pending) onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (escapeHandledRef.current) return;
        if (!pending) onClose();
      }}
      onClose={(event) => {
        event.stopPropagation();
        if (event.currentTarget.open) return;
        if (!pending) onClose();
      }}
      onClick={(event) => {
        if (pending || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose();
      }}
    >
      <header className={styles.header}>
        <h2 id={titleId}>
          {icon && (
            <span className={styles.icon} aria-hidden="true">
              {icon}
            </span>
          )}
          {title}
        </h2>
        <button
          ref={closeRef}
          type="button"
          className={styles.close}
          aria-label={closeLabel}
          disabled={pending}
          onClick={onClose}
        >
          <CloseLineIcon aria-hidden="true" />
        </button>
      </header>
      <div className={styles.content}>{children}</div>
    </dialog>
  );
}
