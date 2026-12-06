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

type DirtyFields = {
  title: boolean;
  priority: boolean;
  itemType: boolean;
  dueDate: boolean;
  reason: boolean;
};

const CLEAN_DIRTY: DirtyFields = {
  title: false,
  priority: false,
  itemType: false,
  dueDate: false,
  reason: false,
};

function formatRemainingSeconds(
  expiresAt: string,
  nowMs: number,
): string | null {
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

function readWriteFormValues(write: JavisStagedWrite | undefined) {
  const args = write?.args ?? {};
  return {
    title: typeof args.title === "string" ? args.title : "",
    priority: typeof args.priority === "string" ? args.priority : "",
    itemType: typeof args.type === "string" ? args.type : "",
    dueDate: typeof args.dueDate === "string" ? args.dueDate.slice(0, 10) : "",
    reason:
      typeof args.reason === "string"
        ? args.reason
        : typeof args.description === "string"
          ? args.description
          : "",
  };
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
  const [selectedIndices, setSelectedIndices] = useState<number[]>(() =>
    proposal.writes.map((_, i) => i),
  );
  const [editing, setEditing] = useState(false);
  // Pin edits to the exact original write index so deselecting item 0 never
  // mutates item 1 with item 0's fields.
  const [editedIndex, setEditedIndex] = useState<number>(0);

  const initialForm = readWriteFormValues(proposal.writes[0]);
  const [title, setTitle] = useState(initialForm.title);
  const [priority, setPriority] = useState(initialForm.priority);
  const [itemType, setItemType] = useState(initialForm.itemType);
  const [dueDate, setDueDate] = useState(initialForm.dueDate);
  const [reason, setReason] = useState(initialForm.reason);
  const [dirty, setDirty] = useState<DirtyFields>(CLEAN_DIRTY);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, []);

  const primaryWrite = proposal.writes[0];
  const editedWrite = proposal.writes[editedIndex] ?? primaryWrite;
  const activeWrite = editing ? editedWrite : primaryWrite;
  const toolName = activeWrite?.name ?? "";
  const rawArgs = activeWrite?.args ?? {};

  const isTaskCreateOrUpdate =
    toolName === "continuum_create_task" ||
    toolName === "continuum_update_task";
  const isTransition = toolName === "continuum_transition_task";
  const isWorkNote = toolName === "continuum_create_work_note";
  const isReport = toolName === "continuum_save_work_report_draft";

  const hasAnyDirtyField =
    dirty.title ||
    dirty.priority ||
    dirty.itemType ||
    dirty.dueDate ||
    dirty.reason;

  const isEmptyBatchSelection =
    proposal.writes.length > 1 && selectedIndices.length === 0;
  const isPartialBatchSelection =
    proposal.writes.length > 1 &&
    selectedIndices.length < proposal.writes.length;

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

  const displayTitle =
    editedIndex === 0 && dirty.title && title.trim()
      ? title.trim()
      : typeof primaryWrite?.args.title === "string" &&
          primaryWrite.args.title.trim()
        ? primaryWrite.args.title.trim()
        : proposal.summary;

  const displayType =
    editedIndex === 0 && dirty.itemType
      ? itemType
      : typeof primaryWrite?.args.type === "string"
        ? primaryWrite.args.type
        : "";
  const displayPriority =
    editedIndex === 0 && dirty.priority
      ? priority
      : typeof primaryWrite?.args.priority === "string"
        ? primaryWrite.args.priority
        : "";
  const displayDue =
    editedIndex === 0 && dirty.dueDate
      ? dueDate
      : typeof primaryWrite?.args.dueDate === "string"
        ? primaryWrite.args.dueDate.slice(0, 10)
        : "";

  const openQuickEdit = () => {
    if (disabled || isEmptyBatchSelection) return;
    const targetIdx =
      proposal.writes.length > 1 ? (selectedIndices[0] ?? 0) : 0;
    if (targetIdx !== editedIndex) {
      const nextVals = readWriteFormValues(proposal.writes[targetIdx]);
      setEditedIndex(targetIdx);
      setTitle(nextVals.title);
      setPriority(nextVals.priority);
      setItemType(nextVals.itemType);
      setDueDate(nextVals.dueDate);
      setReason(nextVals.reason);
      setDirty(CLEAN_DIRTY);
    }
    setEditing(true);
  };

  const buildPatchedWrites = (): JavisStagedWrite[] | undefined => {
    if (proposal.writes.length === 0) return undefined;
    if (isEmptyBatchSelection) return [];

    // Plain confirmation with untouched fields and full batch sends undefined so the
    // backend executes the exact staged arguments without inventing defaults.
    const editedItemSelected =
      proposal.writes.length === 1 || selectedIndices.includes(editedIndex);
    if (!isPartialBatchSelection && !(hasAnyDirtyField && editedItemSelected)) {
      return undefined;
    }

    const result: JavisStagedWrite[] = [];
    for (let origIdx = 0; origIdx < proposal.writes.length; origIdx++) {
      if (proposal.writes.length > 1 && !selectedIndices.includes(origIdx)) {
        continue;
      }
      const orig = proposal.writes[origIdx];
      if (origIdx !== editedIndex || !hasAnyDirtyField) {
        result.push({ name: orig.name, args: { ...orig.args } });
        continue;
      }

      const nextArgs: Record<string, unknown> = { ...orig.args };
      const origIsTask =
        orig.name === "continuum_create_task" ||
        orig.name === "continuum_update_task";
      const origIsTransition = orig.name === "continuum_transition_task";
      const origIsNote = orig.name === "continuum_create_work_note";

      if (origIsTask) {
        if (dirty.title && title.trim()) nextArgs.title = title.trim();
        if (dirty.priority && priority) nextArgs.priority = priority;
        if (dirty.itemType && itemType) nextArgs.type = itemType;
        if (dirty.dueDate) nextArgs.dueDate = dueDate.trim() || null;
        if (dirty.reason) {
          nextArgs.description = reason.trim();
        }
      } else if (origIsTransition && dirty.reason) {
        nextArgs.reason = reason.trim();
      } else if (origIsNote && dirty.title && title.trim()) {
        nextArgs.title = title.trim();
      }
      result.push({ name: orig.name, args: nextArgs });
    }
    return result;
  };

  const disabled = !connected || !isOwner || proposal.status === "submitted";
  const editRequiresTitle =
    dirty.title && (isTaskCreateOrUpdate || isWorkNote) && !title.trim();

  const submitConfirm = () => {
    if (disabled || isEmptyBatchSelection || editRequiresTitle) return;
    const patched = buildPatchedWrites();
    if (Array.isArray(patched) && patched.length === 0) return;
    setEditing(false);
    void onDecide(activeScope, proposal.proposalId, "confirm", patched);
  };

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
          {displayType === "BUG" ? (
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
            {displayTitle}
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

          {isTaskCreateOrUpdate &&
            (displayType || displayPriority || displayDue) && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {displayType && (
                  <span className="rounded border border-gray-200 bg-white px-2 py-0.5 font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
                    {displayType}
                  </span>
                )}
                {displayPriority && (
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium ${priorityTone(displayPriority)}`}
                  >
                    <FlagIcon className="size-3" />
                    {displayPriority}
                  </span>
                )}
                {displayDue && (
                  <span className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-2 py-0.5 tabular-nums text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">
                    <CalenderIcon className="size-3" />
                    {displayDue}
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
                  idx === editedIndex && dirty.title && title.trim()
                    ? title.trim()
                    : typeof w.args.title === "string"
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
                onChange={(e) => {
                  setTitle(e.target.value);
                  setDirty((prev) => ({ ...prev, title: true }));
                }}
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
                  onChange={(e) => {
                    setItemType(e.target.value);
                    setDirty((prev) => ({ ...prev, itemType: true }));
                  }}
                  className={INPUT_CLASS}
                >
                  {!itemType && <option value="">—</option>}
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
                  onChange={(e) => {
                    setPriority(e.target.value);
                    setDirty((prev) => ({ ...prev, priority: true }));
                  }}
                  className={INPUT_CLASS}
                >
                  {!priority && <option value="">—</option>}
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
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setDirty((prev) => ({ ...prev, dueDate: true }));
                }}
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
                onChange={(e) => {
                  setReason(e.target.value);
                  setDirty((prev) => ({ ...prev, reason: true }));
                }}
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
              disabled={disabled || isEmptyBatchSelection}
              onClick={submitConfirm}
            >
              {t("javisConfirmAction")}
            </Button>
            {isOwner && primaryWrite && (
              <button
                type="button"
                disabled={disabled || isEmptyBatchSelection}
                onClick={openQuickEdit}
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
              disabled={disabled || isEmptyBatchSelection || editRequiresTitle}
              onClick={submitConfirm}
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
