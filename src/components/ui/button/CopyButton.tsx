"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEventHandler,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { CheckLineIcon, CopyIcon } from "@/icons";
import { cn } from "@/utils";
import { writeClipboardText } from "@/utils/clipboard";

export interface CopyButtonProps {
  content: string;
  children?: ReactNode;
  copiedLabel?: ReactNode;
  ariaLabel?: string;
  copiedAriaLabel?: string;
  size?: "sm" | "md";
  variant?: "outline" | "ghost" | "subtle";
  copiedDuration?: number;
  disabled?: boolean;
  className?: string;
  onCopy?: (content: string) => void;
  onClick?: MouseEventHandler<HTMLButtonElement>;
}

const sizeClasses: Record<NonNullable<CopyButtonProps["size"]>, string> = {
  sm: "h-8 min-w-8 px-2.5 text-xs",
  md: "h-9 min-w-9 px-3 text-sm",
};

const variantClasses: Record<NonNullable<CopyButtonProps["variant"]>, string> =
  {
    outline:
      "bg-white text-gray-700 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-white/5 dark:hover:text-gray-100",
    ghost:
      "bg-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-100",
    subtle:
      "bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/15 hover:bg-brand-100/80 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25",
  };

/**
 * Lightweight CopyButton with CSS press feedback, smooth CopyIcon <-> CheckLineIcon
 * transition, and resilient clipboard write with execCommand fallback.
 */
const CopyButton = forwardRef<HTMLButtonElement, CopyButtonProps>(
  function CopyButton(
    {
      content,
      children,
      copiedLabel,
      ariaLabel,
      copiedAriaLabel,
      size = "sm",
      variant = "outline",
      copiedDuration = 2000,
      disabled = false,
      className,
      onCopy,
      onClick,
    },
    ref,
  ) {
    const t = useTranslations("common");
    const [copied, setCopied] = useState(false);
    const mountedRef = useRef(true);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        if (timerRef.current) clearTimeout(timerRef.current);
      };
    }, []);

    const handleClick: MouseEventHandler<HTMLButtonElement> = useCallback(
      async (event) => {
        onClick?.(event);
        if (event.defaultPrevented || disabled) return;

        const didCopy = await writeClipboardText(content);
        if (!didCopy || !mountedRef.current) return;

        setCopied(true);
        onCopy?.(content);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setCopied(false);
        }, copiedDuration);
      },
      [content, copiedDuration, disabled, onClick, onCopy],
    );

    const resolvedAriaLabel = copied
      ? (copiedAriaLabel ?? t("copied"))
      : (ariaLabel ?? t("copy"));

    return (
      <button
        ref={ref}
        type="button"
        data-slot="button"
        data-copied={copied ? "true" : "false"}
        onClick={handleClick}
        aria-label={resolvedAriaLabel}
        title={resolvedAriaLabel}
        disabled={disabled}
        className={cn(
          "relative inline-flex select-none items-center justify-center gap-1.5 overflow-hidden rounded-lg font-medium transition-[background-color,border-color,color,box-shadow,opacity] motion-safe:transition-[transform,scale,background-color,border-color,color,box-shadow,opacity] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
          !disabled &&
            "motion-safe:enabled:hover:scale-[1.03] motion-safe:enabled:active:scale-[0.94]",
          sizeClasses[size],
          variantClasses[variant],
          copied &&
            "bg-success-50/70 text-success-700 ring-success-500/35 hover:bg-success-50 hover:text-success-700 dark:bg-success-500/10 dark:text-success-400 dark:ring-success-500/40 dark:hover:bg-success-500/15 dark:hover:text-success-300",
          disabled && "cursor-not-allowed opacity-50",
          className,
        )}
      >
        <span
          key={copied ? "copied" : "copy"}
          className={cn(
            "relative z-1 inline-flex size-4 shrink-0 items-center justify-center",
            copied && "continuum-icon-swap-enter",
          )}
        >
          {copied ? (
            <CheckLineIcon aria-hidden="true" className="size-4" />
          ) : (
            <CopyIcon aria-hidden="true" className="size-4" />
          )}
        </span>
        {(children || (copied && copiedLabel)) && (
          <span className="relative z-1 whitespace-nowrap">
            {copied && copiedLabel ? copiedLabel : children}
          </span>
        )}
      </button>
    );
  },
);

export default CopyButton;
