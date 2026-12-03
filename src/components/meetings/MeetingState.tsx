"use client";

import { useTranslations } from "next-intl";
import { ApiError } from "@/lib/api-client";
import { RefreshIcon } from "@/icons";
import Button from "@/components/ui/button/Button";

export function meetingErrorKey(
  error: unknown,
): "full" | "access" | "ended" | "unavailable" | "upgrade" {
  if (error instanceof ApiError) {
    if (error.code === "MEETING_CAPACITY_UPGRADE_PENDING") return "upgrade";
    if (error.code?.includes("FULL") || error.code?.includes("CAPACITY"))
      return "full";
    if ([401, 403, 404].includes(error.status)) return "access";
    if (error.code?.includes("ENDED")) return "ended";
  }
  return "unavailable";
}

export default function MeetingState({
  error,
  onRetry,
}: {
  error?: unknown;
  onRetry?: () => void;
}) {
  const t = useTranslations("meetings");
  return (
    <div
      className="flex min-h-64 flex-col items-center justify-center gap-4 px-6 text-center"
      role={error ? "alert" : "status"}
      aria-busy={!error}
    >
      {!error && (
        <span className="size-6 animate-spin rounded-full border-2 border-gray-200 border-t-brand-500 motion-reduce:animate-none dark:border-gray-700 dark:border-t-brand-400" />
      )}
      <p className="max-w-md text-sm leading-6 text-gray-600 dark:text-gray-300">
        {error ? t(`errors.${meetingErrorKey(error)}`) : t("loading")}
      </p>
      {Boolean(error) && onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          startIcon={<RefreshIcon className="size-4" />}
        >
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
