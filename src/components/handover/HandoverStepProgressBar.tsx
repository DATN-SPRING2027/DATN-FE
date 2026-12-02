"use client";

import { CheckLineIcon } from "@/icons";

export interface HandoverStepDefinition {
  step: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  done: boolean;
  locked?: boolean;
}

export default function HandoverStepProgressBar({
  steps,
  activeStep,
  onSelectStep,
  navAriaLabel,
}: {
  steps: readonly HandoverStepDefinition[];
  activeStep: 1 | 2 | 3 | 4;
  onSelectStep: (step: 1 | 2 | 3 | 4) => void;
  navAriaLabel: string;
}) {
  return (
    <nav
      aria-label={navAriaLabel}
      className="rounded-2xl border border-gray-200/90 bg-white p-3 shadow-theme-xs sm:p-4 dark:border-gray-800 dark:bg-gray-900"
    >
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 lg:gap-2.5">
        {steps.map((item) => {
          const isActive = item.step === activeStep;
          const isDone = item.done;
          return (
            <li key={item.step} className="min-w-0">
              <button
                type="button"
                aria-current={isActive ? "step" : undefined}
                onClick={() => onSelectStep(item.step)}
                className={`group flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-start transition-colors focus-visible:ring-3 focus-visible:ring-brand-500/20 focus-visible:outline-none ${
                  isActive
                    ? "border-brand-300 bg-brand-50/80 shadow-theme-xs dark:border-brand-500/40 dark:bg-brand-500/15"
                    : isDone
                      ? "border-success-200/80 bg-success-50/40 hover:border-success-300 hover:bg-success-50/70 dark:border-success-500/25 dark:bg-success-500/10 dark:hover:border-success-500/40"
                      : "border-gray-200/80 bg-gray-50/50 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-800/40 dark:hover:border-gray-700"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors ${
                    isDone
                      ? "bg-success-600 text-white dark:bg-success-500"
                      : isActive
                        ? "bg-brand-600 text-white dark:bg-brand-500"
                        : "bg-white text-gray-500 ring-1 ring-gray-300 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700"
                  }`}
                >
                  {isDone ? (
                    <CheckLineIcon className="size-3.5" />
                  ) : (
                    item.step
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate text-xs font-semibold sm:text-sm ${
                      isActive
                        ? "text-brand-800 dark:text-brand-200"
                        : isDone
                          ? "text-gray-900 dark:text-white"
                          : "text-gray-700 dark:text-gray-300"
                    }`}
                  >
                    {item.title}
                  </span>
                  <span className="block truncate text-[11px] text-gray-500 dark:text-gray-400">
                    {item.subtitle}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
