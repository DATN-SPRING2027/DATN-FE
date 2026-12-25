"use client";

import { useEffect, type ReactNode } from "react";
import { beginBackgroundActivity } from "./backgroundActivity";

/**
 * Marks a background refresh while mounted. It renders nothing, so starting or
 * finishing a refresh never moves the page: `TopActivityBar` shows the progress.
 */
export function UpdatingStatus() {
  useEffect(() => beginBackgroundActivity(), []);
  return null;
}

export function BackgroundRefreshError({
  children,
  retryLabel,
  onRetry,
  className = "",
}: {
  children: ReactNode;
  retryLabel: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center gap-2 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300 ${className}`}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <button
        type="button"
        onClick={onRetry}
        className="shrink-0 font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning-600"
      >
        {retryLabel}
      </button>
    </div>
  );
}
