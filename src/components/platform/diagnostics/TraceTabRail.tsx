"use client";

import { type KeyboardEvent, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import styles from "./TraceTabRail.module.css";

export default function TraceTabRail<T extends string>({
  id, label, items, active, onSelect,
}: {
  id: string;
  label: string;
  items: readonly { value: T; label: string; icon?: ReactNode; disabled?: boolean }[];
  active: T;
  onSelect: (value: T) => void;
}) {
  const reduceMotion = useReducedMotion();

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, value: T) {
    const available = items.filter((item) => !item.disabled);
    const index = available.findIndex((item) => item.value === value);
    const rtl = event.currentTarget.matches(":dir(rtl)");
    const step = (event.key === "ArrowRight" ? 1 : -1) * (rtl ? -1 : 1);
    const next = event.key === "Home" ? available[0]
      : event.key === "End" ? available.at(-1)
      : event.key === "ArrowLeft" || event.key === "ArrowRight"
        ? available[(index + step + available.length) % available.length]
        : undefined;
    if (!next) return;
    event.preventDefault();
    onSelect(next.value);
    document.getElementById(`${id}-tab-${next.value}`)?.focus();
  }

  return (
    <div className={styles.rail} role="tablist" aria-label={label}>
      {items.map(({ value, label, icon, disabled }) => (
        <button
          key={value}
          id={`${id}-tab-${value}`}
          type="button"
          role="tab"
          aria-selected={active === value}
          aria-controls={`${id}-panel-${value}`}
          tabIndex={active === value ? 0 : -1}
          disabled={disabled}
          onClick={() => onSelect(value)}
          onKeyDown={(event) => onKeyDown(event, value)}
        >
          {icon}
          {label}
          {active === value && (
            <motion.span
              aria-hidden="true"
              className={styles.indicator}
              layoutId={reduceMotion ? undefined : `${id}-indicator`}
              transition={{ type: "tween", duration: .18, ease: "easeOut" }}
            />
          )}
        </button>
      ))}
    </div>
  );
}
