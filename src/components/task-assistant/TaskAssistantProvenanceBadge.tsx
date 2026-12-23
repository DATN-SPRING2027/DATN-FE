"use client";

import { useTranslations } from "next-intl";
import { tr } from "@/i18n/tr";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  InfoIcon,
  ShieldCheckIcon,
} from "@/icons";
import type { AiProvenance } from "@/lib/queries/task-assistant/task-assistant.types";

export interface TaskAssistantProvenanceBadgeProps {
  provenance: AiProvenance;
}

export default function TaskAssistantProvenanceBadge({
  provenance,
}: TaskAssistantProvenanceBadgeProps) {
  const t = useTranslations("taskAssistant");

  if (provenance === "OPERATIONAL_FACT") {
    return (
      <span
        data-testid="provenance-badge-operational"
        className="inline-flex items-center gap-1 rounded-full border border-blue-light-200 bg-blue-light-50 px-2 py-0.5 text-[11px] font-semibold text-blue-light-700 dark:border-blue-light-500/30 dark:bg-blue-light-500/15 dark:text-blue-light-300"
      >
        <InfoIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          {tr(t, "provenance.operationalBadge", "Operational fact · Live Task")}
        </span>
      </span>
    );
  }

  if (provenance === "VERIFIED_KNOWLEDGE") {
    return (
      <span
        data-testid="provenance-badge-verified"
        className="inline-flex items-center gap-1 rounded-full border border-success-200 bg-success-50 px-2 py-0.5 text-[11px] font-semibold text-success-700 dark:border-success-500/30 dark:bg-success-500/15 dark:text-success-300"
      >
        <ShieldCheckIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          {tr(t, "provenance.verifiedBadge", "Verified knowledge · Cited")}
        </span>
      </span>
    );
  }

  if (provenance === "UNREVIEWED_CONTENT") {
    return (
      <span
        data-testid="provenance-badge-unreviewed"
        className="inline-flex items-center gap-1 rounded-full border border-warning-200 bg-warning-50 px-2 py-0.5 text-[11px] font-semibold text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/15 dark:text-warning-300"
      >
        <AlertCircleIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          {tr(t, "provenance.unreviewedBadge", "Unreviewed · Not official")}
        </span>
      </span>
    );
  }

  return (
    <span
      data-testid="provenance-badge-user"
      className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
    >
      <CheckCircleIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{tr(t, "provenance.userProvidedBadge", "User-provided")}</span>
    </span>
  );
}
