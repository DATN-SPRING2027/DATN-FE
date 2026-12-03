"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/button/Button";
import {
  ArrowRightIcon,
  BugIcon,
  CalenderIcon,
  DocsIcon,
  FilePlusIcon,
  FlagIcon,
  KanbanCardIcon,
  PencilIcon,
  ShieldCheckIcon,
  TimeIcon,
} from "@/icons";
import type {
  JavisProposalCardItem,
  JavisScope,
  JavisStagedWrite,
} from "../useJavisVoice";

const INPUT_CLASS =
  "w-full min-w-0 rounded-lg border border-warning-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-warning-500/40 dark:bg-gray-950 dark:text-gray-100";

function formatRemainingSeconds(expiresAt: string, nowMs: number): string | null {
  const target = Date.parse(expiresAt);
  if (!Number.isFinite(target)) return null;
  const sec = Math.max(0, Math.floor((target - nowMs) / 1000));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function priorityTone(priority: string): string {
  if (priority === "HIGH") {
    return "bg-error-50 text-error-700 border-error-200 dark:bg-error-500/15 dark:text-error-300 dark:border-error-500/30";
  }
  if (priority === "LOW") {
    return "bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700";
  }
  return "bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:border-brand-500/30";
}

export default function JavisDraftCard({
  proposal,
  isOwner,
  connected = true,
  activeScope,
  onDecide,
}: {
  proposal: JavisProposalCardItem;
  isOwner: boolean;
  connected?: boolean;
  activeScope: JavisScope;
  onDecide: (
    scope: JavisScope,
    proposalId: string,
    action: "confirm" | "cancel",
    patchedWrites?: ReadonlyArray<JavisStagedWrite>,
  ) => Promise<boolean>;
}) {
  const t = useTranslations("meetings");
  const primaryWrite = proposal.writes[0];
  const toolName = primaryWrite?.name ?? "";
  const rawArgs = primaryWrite?.args ?? {};

  const isTaskCreateOrUpdate =
    toolName === "continuum_create_task" ||
    toolName === "continuum_update_task";
  const isTransition = toolName === "continuum_transition_task";
  const isWorkNote = toolName === "continuum_create_work_note";
  const isReport = toolName === "continuum_save_work_report_draft";

  const initialTitle =
    typeof rawArgs.title === "string" && rawArgs.title.trim()
      ? rawArgs.title.trim()
      : proposal.summary;
  const initialPriority =
    typeof rawArgs.priority === "string" ? rawArgs.priority : "MEDIUM";
  const initialType =
    typeof rawArgs.type === "string" ? rawArgs.type : "TASK";
  const initialDue =
    typeof rawArgs.dueDate === "string" ? rawArgs.dueDate.slice(0, 10) : "";
  const initialReason =
    typeof rawArgs.reason === "string"
      ? rawArgs.reason
      : typeof rawArgs.description === "string"
        ? rawArgs.description
        : "";

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [priority, setPriority] = useState(initialPriority);
  const [itemType, setItemType] = useState(initialType);
  const [dueDate, setDueDate] = useState(initialDue);
  const [reason, setReason] = useState(initialReason);
  const [selectedIndices, setSelectedIndices] = useState<number[]>(() =>
    proposal.writes.map((_, i) => i),
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, []);

  const remaining = formatRemainingSeconds(proposal.expiresAt, nowMs);
  const badgeLabel = isTaskCreateOrUpdate
    ? t("javisDraftTaskBadge")
    : isTransition
      ? t("javisDraftStatusBadge")
      : isWorkNote
        ? t("javisDraftNoteBadge")
        : isReport
          ? t("javisDraftReportBadge")
          : t("javisProposalTitle");

  const buildPatchedWrites = (): JavisStagedWrite[] | undefined => {
    if (proposal.writes.length === 0) return undefined;
    const chosen =
      proposal.writes.length > 1
        ? proposal.writes.filter((_, idx) => selectedIndices.includes(idx))
        : [...proposal.writes];
    if (chosen.length === 0) return undefined;

    return chosen.map((w, idx) => {
      if (idx !== 0) return w;
      const nextArgs: Record<string, unknown> = { ...w.args };
      if (isTaskCreateOrUpdate) {
        if (title.trim()) nextArgs.title = title.trim();
        nextArgs.priority = priority;
        nextArgs.type = itemType;
        nextArgs.dueDate = dueDate.trim() || null;
        if (reason.trim()) nextArgs.description = reason.trim();
      } else if (isTransition && reason.trim()) {
        nextArgs.reason = reason.trim();
      } else if (isWorkNote && title.trim()) {
        nextArgs.title = title.trim();
      }
      return { name: w.name, args: nextArgs };
    });
  };

  const disabled = !connected || !isOwner || proposal.status === "submitted";

  return (
    <section
      aria-label={badgeLabel}
      onKeyDown={(event) => {
        if (event.key === "Escape" && editing) {
          event.stopPropagation();
          setEditing(false);
        }
      }}
      className="min-w-0 rounded-xl border border-warning-200 bg-warning-25 p-3.5 dark:border-warning-500/30 dark:bg-warning-500/10"
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-warning-900 dark:text-warning-100">
          {itemType === "BUG" ? (
            <BugIcon className="size-3.5 shrink-0 text-error-600 dark:text-error-400" />
          ) : isWorkNote ? (
            <FilePlusIcon className="size-3.5 shrink-0 text-warning-700 dark:text-warning-300" />
          ) : isReport ? (
            <DocsIcon className="size-3.5 shrink-0 text-warning-700 dark:text-warning-300" />
          ) : (
            <KanbanCardIcon className="size-3.5 shrink-0 text-warning-700 dark:text-warning-300" />
          )}
          <span className="truncate">{badgeLabel}</span>
        </span>
        {remaining && (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium tabular-nums text-warning-700 dark:text-warning-300">
            <TimeIcon className="size-3.5" />
            {remaining}
          </span>
        )}
      </div>

      {!editing ? (
        <div className="mt-2.5 min-w-0 space-y-2">
          <p className="text-sm leading-5 font-semibold break-words text-gray-900 dark:text-gray-100">
            {title}
          </p>

          {isTransition && typeof rawArgs.toStatus === "string" && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {typeof rawArgs.fromStatus === "string" && (
                <>
                  <span className="rounded border border-gray-200 bg-white px-2 py-0.5 font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
                    {rawArgs.fromStatus}
                  </span>
                  <ArrowRightIcon className="size-3.5 text-warning-700 rtl:rotate-180 dark:text-warning-300" />
                </>
              )}
              <span className="rounded border border-brand-200 bg-brand-50 px-2 py-0.5 font-semibold text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300">
                {rawArgs.toStatus}
              </span>
            </div>
          )}

          {isTaskCreateOrUpdate && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded border border-gray-200 bg-white px-2 py-0.5 font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
                {itemType}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium ${priorityTone(priority)}`}
              >
                <FlagIcon className="size-3" />
                {priority}
              </span>
              {dueDate && (
                <span className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-2 py-0.5 tabular-nums text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
                  <CalenderIcon className="size-3" />
                  {dueDate}
                </span>
              )}
            </div>
          )}

          {proposal.writes.length > 1 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-medium text-warning-800 dark:text-warning-200">
                {t("javisDraftBatchCount", { count: proposal.writes.length })}
              </p>
              {proposal.writes.map((w, idx) => {
                const label =
                  typeof w.args.title === "string"
                    ? w.args.title
                    : `${w.name} #${idx + 1}`;
                const checked = selectedIndices.includes(idx);
                return (
                  <label
                    key={`${w.name}-${idx}`}
                    className="flex min-w-0 items-center gap-2 text-xs text-gray-800 dark:text-gray-200"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={(e) => {
                        setSelectedIndices((curr) =>
                          e.target.checked
                            ? [...curr, idx].sort((a, b) => a - b)
                            : curr.filter((i) => i !== idx),
                        );
                      }}
                      className="size-4 rounded border-warning-400 text-brand-600 focus:ring-brand-500"
                    />
                    <span className="truncate">{label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {(isTaskCreateOrUpdate || isWorkNote) && (
            <div>
              <label
                htmlFor={`draft-title-${proposal.proposalId}`}
                className="mb-1 block text-xs font-medium text-warning-900 dark:text-warning-100"
              >
                {t("javisDraftTitleLabel")}
              </label>
              <input
                id={`draft-title-${proposal.proposalId}`}
                type="text"
                maxLength={255}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          )}

          {isTaskCreateOrUpdate && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor={`draft-type-${proposal.proposalId}`}
                  className="mb-1 block text-xs font-medium text-warning-900 dark:text-warning-100"
                >
                  {t("javisDraftTypeLabel")}
                </label>
                <select
                  id={`draft-type-${proposal.proposalId}`}
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="TASK">TASK</option>
                  <option value="BUG">BUG</option>
                  <option value="STORY">STORY</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor={`draft-priority-${proposal.proposalId}`}
                  className="mb-1 block text-xs font-medium text-warning-900 dark:text-warning-100"
                >
                  {t("javisDraftPriorityLabel")}
                </label>
                <select
                  id={`draft-priority-${proposal.proposalId}`}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                </select>
              </div>
            </div>
          )}

          {isTaskCreateOrUpdate && (
            <div>
              <label
                htmlFor={`draft-due-${proposal.proposalId}`}
                className="mb-1 block text-xs font-medium text-warning-900 dark:text-warning-100"
              >
                {t("javisDraftDueLabel")}
              </label>
              <input
                id={`draft-due-${proposal.proposalId}`}
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          )}

          {(isTaskCreateOrUpdate || isTransition) && (
            <div>
              <label
                htmlFor={`draft-reason-${proposal.proposalId}`}
                className="mb-1 block text-xs font-medium text-warning-900 dark:text-warning-100"
              >
                {t("javisDraftReasonLabel")}
              </label>
              <textarea
                id={`draft-reason-${proposal.proposalId}`}
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={`${INPUT_CLASS} resize-none`}
              />
            </div>
          )}
        </div>
      )}

      {!isOwner && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-warning-800 dark:text-warning-200">
          <ShieldCheckIcon className="size-3.5 shrink-0" />
          <span>
            {t("javisProposalOwnerOnly", { name: proposal.speakerName })}
          </span>
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!editing ? (
          <>
            <Button
              type="button"
              size="sm"
              disabled={disabled || (proposal.writes.length > 1 && selectedIndices.length === 0)}
              onClick={() =>
                void onDecide(
                  activeScope,
                  proposal.proposalId,
                  "confirm",
                  buildPatchedWrites(),
                )
              }
            >
              {t("javisConfirmAction")}
            </Button>
            {isOwner && primaryWrite && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setEditing(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-warning-300 bg-white px-2.5 text-xs font-medium text-warning-900 hover:bg-warning-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-40 dark:border-warning-500/40 dark:bg-gray-900 dark:text-warning-100 dark:hover:bg-gray-800"
              >
                <PencilIcon className="size-3.5" />
                {t("javisQuickEdit")}
              </button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() =>
                void onDecide(activeScope, proposal.proposalId, "cancel")
              }
            >
              {t("javisCancelAction")}
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              size="sm"
              disabled={disabled || !title.trim()}
              onClick={() => {
                setEditing(false);
                void onDecide(
                  activeScope,
                  proposal.proposalId,
                  "confirm",
                  buildPatchedWrites(),
                );
              }}
            >
              {t("javisSaveAndConfirm")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditing(false)}
            >
              {t("javisCancelEdit")}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
