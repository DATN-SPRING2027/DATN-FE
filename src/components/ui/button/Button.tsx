"use client";

import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type MouseEventHandler,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@/utils";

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
  hoverScale?: number; // Hover scale factor (default 1.015)
  tapScale?: number; // Active/press scale factor (default 0.97)
  enableRipple?: boolean; // Pointer ripple feedback
}

const DEFAULT_HOVER_SCALE = 1.015;
const DEFAULT_TAP_SCALE = 0.97;
const RIPPLE_DURATION_MS = 550;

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

interface RippleInstance {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface CssRippleHandle {
  spawn: (event: ReactPointerEvent<HTMLElement>) => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const CssRippleItem = memo(function CssRippleItem({
  ripple,
  rippleClassName,
  onComplete,
}: {
  ripple: RippleInstance;
  rippleClassName?: string;
  onComplete: (id: number) => void;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = spanRef.current;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onComplete(ripple.id);
    };

    if (el && typeof el.animate === "function") {
      const animation = el.animate(
        [
          { transform: "scale(0)", opacity: 0.34 },
          { transform: "scale(1)", opacity: 0 },
        ],
        {
          duration: RIPPLE_DURATION_MS,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        },
      );
      animation.onfinish = finish;
      animation.oncancel = finish;
      return () => {
        finished = true;
        animation.cancel();
      };
    }

    const timer = setTimeout(finish, RIPPLE_DURATION_MS);
    return () => {
      finished = true;
      clearTimeout(timer);
    };
  }, [onComplete, ripple.id]);

  return (
    <span
      ref={spanRef}
      style={{
        width: ripple.size,
        height: ripple.size,
        left: ripple.x,
        top: ripple.y,
        transform: "scale(0)",
        opacity: 0.34,
      }}
      className={cn(
        "pointer-events-none absolute rounded-full bg-current",
        rippleClassName,
      )}
    />
  );
});

const CssButtonRippleLayer = memo(
  forwardRef<CssRippleHandle, { rippleClassName?: string }>(
    function CssButtonRippleLayer({ rippleClassName }, ref) {
      const [ripples, setRipples] = useState<RippleInstance[]>([]);
      const nextIdRef = useRef(0);

      const removeRipple = useCallback((id: number) => {
        setRipples((prev) => prev.filter((item) => item.id !== id));
      }, []);

      useImperativeHandle(
        ref,
        () => ({
          spawn(event: ReactPointerEvent<HTMLElement>) {
            if (event.button !== 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;

            const size = Math.max(rect.width, rect.height) * 2.1;
            const x = event.clientX - rect.left - size / 2;
            const y = event.clientY - rect.top - size / 2;
            nextIdRef.current += 1;
            const id = nextIdRef.current;

            setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
          },
        }),
        [],
      );

      if (ripples.length === 0) return null;

      return (
        <span
          aria-hidden="true"
          data-slot="button-ripples"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
        >
          {ripples.map((ripple) => (
            <CssRippleItem
              key={ripple.id}
              ripple={ripple}
              rippleClassName={rippleClassName}
              onComplete={removeRipple}
            />
          ))}
        </span>
      );
    },
  ),
);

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
    hoverScale = DEFAULT_HOVER_SCALE,
    tapScale = DEFAULT_TAP_SCALE,
    enableRipple = true,
  },
  ref,
) {
  const rippleRef = useRef<CssRippleHandle>(null);
  const isDisabled = disabled || isLoading;

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (isDisabled || !enableRipple || prefersReducedMotion()) return;
      rippleRef.current?.spawn(event);
    },
    [enableRipple, isDisabled],
  );

  const scaleStyle =
    !isDisabled &&
    (hoverScale !== DEFAULT_HOVER_SCALE || tapScale !== DEFAULT_TAP_SCALE)
      ? ({
          "--btn-hover-scale": String(hoverScale),
          "--btn-tap-scale": String(tapScale),
        } as CSSProperties)
      : undefined;

  return (
    <button
      ref={ref}
      type={type}
      id={id}
      name={name}
      value={value}
      form={form}
      data-slot="button"
      style={scaleStyle}
      onPointerDown={handlePointerDown}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-pressed={ariaPressed}
      aria-busy={isLoading || undefined}
      title={title}
      autoFocus={autoFocus}
      disabled={isDisabled}
      className={cn(
        "group/btn relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-lg font-medium transition-[background-color,border-color,color,box-shadow,opacity] motion-safe:transition-[transform,scale,background-color,border-color,color,box-shadow,opacity] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
        !isDisabled &&
          "motion-safe:enabled:hover:scale-[var(--btn-hover-scale,1.015)] motion-safe:enabled:active:scale-[var(--btn-tap-scale,0.97)]",
        sizeClasses[size],
        variantClasses[variant],
        isDisabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      {enableRipple && (
        <CssButtonRippleLayer
          ref={rippleRef}
          rippleClassName={rippleVariantClasses[variant]}
        />
      )}
      {isLoading ? (
        <span
          aria-hidden="true"
          className="relative z-1 inline-flex h-3.5 w-3.5 shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
        />
      ) : (
        startIcon && (
          <span className="relative z-1 inline-flex shrink-0 items-center justify-center motion-safe:transition-transform duration-200 ease-out">
            {startIcon}
          </span>
        )
      )}
      <span className="relative z-1 inline-flex items-center gap-2">
        {children}
      </span>
      {endIcon && (
        <span
          className={cn(
            "relative z-1 inline-flex shrink-0 items-center justify-center motion-safe:transition-transform duration-200 ease-out",
            !isDisabled &&
              "motion-safe:group-hover/btn:translate-x-0.5 motion-safe:rtl:group-hover/btn:-translate-x-0.5",
          )}
        >
          {endIcon}
        </span>
      )}
    </button>
  );
});

export default Button;
