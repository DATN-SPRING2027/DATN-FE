"use client";

import { useTranslations } from "next-intl";
import {
  meetingInitials,
  type Meeting,
} from "@/lib/queries/meetings/meeting-data";

export default function MeetingPresence({
  presence,
  compact = false,
}: {
  presence?: Meeting["presence"];
  compact?: boolean;
}) {
  const t = useTranslations("meetings");
  const participants = presence?.participants ?? [];
  const available = presence?.state === "AVAILABLE";
  const names = participants.map((participant) => participant.name).join(", ");
  const title = `${t("presenceTitle")}${available && participants.length ? ` (${participants.length})` : ""}`;

  if (compact)
    return (
      <div
        className="flex min-w-0 items-center gap-2"
        aria-label={t("presenceNames", { names })}
        title={names}
      >
        <div
          className="flex shrink-0 -space-x-1 rtl:space-x-reverse"
          aria-hidden="true"
        >
          {participants.slice(0, 3).map((participant) => (
            <span
              key={participant.identity}
              className="flex size-7 items-center justify-center rounded-full border-2 border-white bg-gray-100 text-xs font-medium text-gray-700 dark:border-gray-900 dark:bg-gray-700 dark:text-gray-100"
            >
              {meetingInitials(participant.name)}
            </span>
          ))}
        </div>
        <span className="hidden max-w-40 truncate text-xs text-gray-600 lg:block dark:text-gray-300">
          {names}
        </span>
      </div>
    );

  return (
    <div className="my-4" aria-label={t("presenceTitle")}>
      <p className="mb-2 text-xs font-medium text-gray-600 dark:text-gray-300">
        {title}
      </p>
      {!available ? (
        <p
          role="status"
          className="text-xs leading-5 text-gray-500 dark:text-gray-400"
        >
          {t("presenceUnavailable")}
        </p>
      ) : !participants.length ? (
        <p
          role="status"
          className="text-xs leading-5 text-gray-500 dark:text-gray-400"
        >
          {t("presenceEmpty")}
        </p>
      ) : (
        <ul
          aria-label={title}
          tabIndex={0}
          className="flex max-h-20 flex-wrap gap-x-3 gap-y-2 overflow-y-auto rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          {participants.map((participant) => (
            <li
              key={participant.identity}
              className="flex max-w-full min-w-0 items-center gap-1.5"
              title={participant.name}
            >
              <span
                aria-hidden="true"
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-200"
              >
                {meetingInitials(participant.name)}
              </span>
              <span className="max-w-44 truncate text-xs text-gray-700 dark:text-gray-200">
                {participant.name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
