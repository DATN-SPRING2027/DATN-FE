"use client";

import {
  forwardRef,
  useCallback,
  useRef,
  useState,
  type MouseEventHandler,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { motion } from "motion/react";
import { cn } from "@/utils";
import {
  ANIMATE_UI_BUTTON_SPRING,
  ANIMATE_UI_ICON_SPRING,
  ButtonRippleLayer,
  useHydratedReducedMotion,
  type ButtonRippleHandle,
} from "./buttonMotion";

export interface ButtonProps {
  children: ReactNode; // Button text or content
  size?: "sm" | "md"; // Button size
  variant?: "primary" | "outline" | "danger" | "ghost"; // Button variant
  startIcon?: ReactNode; // Icon before the text
  endIcon?: ReactNode; // Icon after the text
  onClick?: MouseEventHandler<HTMLButtonElement>; // Click handler
  ariaLabel?: string;
  ariaExpanded?: boolean;
  ariaControls?: string;
  ariaPressed?: boolean;
  title?: string;
  id?: string;
  name?: string;
  value?: string;
  form?: string;
  autoFocus?: boolean;
  disabled?: boolean; // Disabled state
  isLoading?: boolean; // Inline loading spinner state
  className?: string;
  type?: "button" | "submit" | "reset";
  hoverScale?: number; // Animate UI hover spring scale
  tapScale?: number; // Animate UI tap spring scale
  enableRipple?: boolean; // Animate UI pointer ripple feedback
}

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "px-4 py-3 text-sm",
  md: "px-5 py-3.5 text-sm",
};

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-brand-500 text-white shadow-theme-xs hover:bg-brand-600 hover:shadow-theme-sm disabled:bg-brand-500/50 disabled:text-white/95 disabled:shadow-none dark:bg-brand-500 dark:hover:bg-brand-400 dark:disabled:bg-brand-500/35 dark:disabled:text-white/75",
  outline:
    "bg-white text-gray-700 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700 dark:hover:bg-white/3 dark:hover:text-gray-300",
  danger:
    "bg-error-600 text-white shadow-theme-xs hover:bg-error-700 hover:shadow-theme-sm disabled:bg-error-300 dark:bg-error-600 dark:hover:bg-error-500",
  ghost:
    "bg-transparent text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5 dark:hover:text-gray-100",
};

const rippleVariantClasses: Record<NonNullable<ButtonProps["variant"]>, string> =
  {
    primary: "bg-white/35",
    outline: "bg-brand-500/15 dark:bg-white/20",
    danger: "bg-white/35",
    ghost: "bg-gray-400/25 dark:bg-white/20",
  };

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    children,
    size = "md",
    variant = "primary",
    startIcon,
    endIcon,
    onClick,
    ariaLabel,
    ariaExpanded,
    ariaControls,
    ariaPressed,
    title,
    id,
    name,
    value,
    form,
    autoFocus = false,
    className = "",
    disabled = false,
    isLoading = false,
    type,
    hoverScale = 1.015,
    tapScale = 0.97,
    enableRipple = true,
  },
  ref,
) {
  const shouldReduceMotion = useHydratedReducedMotion();
  const rippleRef = useRef<ButtonRippleHandle>(null);
  const isDisabled = disabled || isLoading;
  const [idleSize, setIdleSize] = useState<{ width: number; height: number }>();

  // Browsers also fire click when Enter submits a form, so the size is known
  // before the label swaps to its loading text.
  const handleClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const { offsetWidth: width, offsetHeight: height } = event.currentTarget;
    setIdleSize((current) =>
      current?.width === width && current.height === height
        ? current
        : { width, height },
    );
    onClick?.(event);
  };
  const lockedSize =
    isLoading && idleSize?.width
      ? {
          width: idleSize.width,
          minWidth: idleSize.width,
          maxWidth: idleSize.width,
          height: idleSize.height,
        }
      : undefined;

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (isDisabled || !enableRipple || shouldReduceMotion) return;
      rippleRef.current?.spawn(event);
    },
    [enableRipple, isDisabled, shouldReduceMotion],
  );

  const motionStateProps =
    isDisabled || shouldReduceMotion
      ? {
          animate: { scale: 1, y: 0 },
        }
      : {
          whileHover: { scale: hoverScale, y: -1 },
          whileTap: { scale: tapScale, y: 0 },
        };

  return (
    <motion.button
      ref={ref}
      type={type}
      id={id}
      name={name}
      value={value}
      form={form}
      data-slot="button"
      transition={ANIMATE_UI_BUTTON_SPRING}
      {...motionStateProps}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      style={lockedSize}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-pressed={ariaPressed}
      aria-busy={isLoading || undefined}
      title={title}
      autoFocus={autoFocus}
      disabled={isDisabled}
      className={cn(
        "group/btn relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-lg font-medium transition-[background-color,border-color,color,box-shadow,opacity] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
        sizeClasses[size],
        variantClasses[variant],
        isDisabled && "cursor-not-allowed",
        disabled && !isLoading && "opacity-50",
        className,
      )}
    >
      {enableRipple && (
        <ButtonRippleLayer
          ref={rippleRef}
          rippleClassName={rippleVariantClasses[variant]}
        />
      )}
      {isLoading && (
        <span
          aria-hidden="true"
          className="absolute inset-0 z-1 flex items-center justify-center"
        >
          <motion.span
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={ANIMATE_UI_ICON_SPRING}
            className="inline-flex h-3.5 w-3.5 shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
          />
        </span>
      )}
      {startIcon && (
        <span
          className={cn(
            "relative z-1 inline-flex shrink-0 items-center justify-center transition-transform duration-200 ease-out",
            isLoading && "opacity-0",
          )}
        >
          {startIcon}
        </span>
      )}
      <span
        className={cn(
          "relative z-1 inline-flex items-center gap-2",
          isLoading && "opacity-0",
        )}
      >
        {children}
      </span>
      {endIcon && (
        <span
          className={cn(
            "relative z-1 inline-flex shrink-0 items-center justify-center transition-transform duration-200 ease-out group-hover/btn:enabled:translate-x-0.5 rtl:group-hover/btn:enabled:-translate-x-0.5",
            isLoading && "opacity-0",
          )}
        >
          {endIcon}
        </span>
      )}
    </motion.button>
  );
});

export default Button;
