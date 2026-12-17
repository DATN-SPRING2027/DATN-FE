"use client";

import { useContext, useRef, useState } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { tr } from "@/i18n/tr";
import { SparkleIcon } from "@/icons";
import { isValidTaskAssistantId } from "@/lib/queries/task-assistant/task-assistant.api";
import { useProjectAiFeaturesQuery } from "@/lib/queries/task-assistant/useTaskAssistant";
import TaskAssistantPanel from "./TaskAssistantPanel";

export interface TaskAssistantEntryProps {
  projectId?: string;
  taskId: string;
  taskKey: string;
  taskTitle: string;
  returnUrl: string;
  isPreview: boolean;
  /** Live Task revision fingerprint (status|assigneeId|updatedAt) so updates refresh context. */
  clientTaskVersionHint: string;
}

function TaskAssistantEntryInner({
  projectId,
  taskId,
  taskKey,
  taskTitle,
  returnUrl,
  clientTaskVersionHint,
}: Omit<TaskAssistantEntryProps, "isPreview"> & { projectId: string }) {
  const t = useTranslations("taskAssistant");
  const [isOpen, setIsOpen] = useState(false);
  const triggerButtonRef = useRef<HTMLButtonElement | null>(null);

  const featuresQuery = useProjectAiFeaturesQuery(projectId);
  const isEnabled = featuresQuery.data?.features?.TASK_ASSISTANT === true;

  // Hide entry completely when disabled or unauthorized (non-member Manager, Platform Operator, etc. — G12-AC13).
  if (!isEnabled) {
    return null;
  }

  return (
    <>
      <button
        ref={triggerButtonRef}
        type="button"
        data-testid="task-assistant-open-btn"
        aria-expanded={isOpen}
        aria-label={tr(t, "openPanelAria", `Open Task Assistant for ${taskKey}`, {
          key: taskKey,
        })}
        onClick={() => setIsOpen(true)}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-brand-300 bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-theme-xs transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-brand-500/40 dark:bg-brand-500 dark:hover:bg-brand-600"
      >
        <SparkleIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{tr(t, "askAiButton", "Ask AI")}</span>
      </button>

      <TaskAssistantPanel
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        returnFocusToRef={triggerButtonRef}
        projectId={projectId}
        taskId={taskId}
        taskKey={taskKey}
        taskTitle={taskTitle}
        returnUrl={returnUrl}
        clientTaskVersionHint={clientTaskVersionHint}
      />
    </>
  );
}

/**
 * Self-contained mount point for Task Detail (`WorkItemDetailDialog`).
 * Safely renders null when outside QueryClientProvider, in preview mode,
 * with non-ObjectId IDs, when flag is off, or when user lacks active Project membership.
 */
export default function TaskAssistantEntry(props: TaskAssistantEntryProps) {
  const queryClient = useContext(QueryClientContext);
  if (
    !queryClient ||
    props.isPreview ||
    !isValidTaskAssistantId(props.projectId) ||
    !isValidTaskAssistantId(props.taskId)
  ) {
    return null;
  }
  return (
    <TaskAssistantEntryInner
      projectId={props.projectId!}
      taskId={props.taskId}
      taskKey={props.taskKey}
      taskTitle={props.taskTitle}
      returnUrl={props.returnUrl}
      clientTaskVersionHint={props.clientTaskVersionHint}
    />
  );
}
