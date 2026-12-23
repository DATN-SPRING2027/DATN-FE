import type { ProjectMembership } from "@/lib/queries/projects/project-members.contract";
import type {
  BackendProjectTaskSummary,
  BackendTask,
  BackendTaskStatus,
} from "@/lib/queries/tasks/useTasks";
import type {
  ProjectDocumentSummary,
  TaskNote,
} from "@/lib/queries/work-notes/useWorkNotes";

export type OverviewTaskMetrics = Readonly<{
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  inReview: number;
  blocked: number;
  cancelled: number;
  overdue: number;
  dueNext7Days: number;
  atRisk: number;
  completionRate: number;
}>;

export type OverviewMemberInfo = Readonly<{
  userId: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
}>;

export type OverviewActivityKind =
  | "task_completed"
  | "task_updated"
  | "document_updated"
  | "note_added";

export type OverviewActivityItem = Readonly<{
  id: string;
  kind: OverviewActivityKind;
  actorId: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  actorInitials: string;
  subject: string;
  timestamp: string;
  href: string;
}>;

export function getInitials(name: string | null | undefined): string {
  const cleaned = (name ?? "").trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const first = parts[0]?.[0] ?? "";
  const last = parts[parts.length - 1]?.[0] ?? "";
  return `${first}${last}`.toUpperCase() || "?";
}

const AVATAR_TONES = [
  "bg-brand-100! text-brand-700! border-brand-200/80! dark:bg-brand-500/20! dark:text-brand-300! dark:border-brand-500/30!",
  "bg-success-100! text-success-700! border-success-200/80! dark:bg-success-500/20! dark:text-success-300! dark:border-success-500/30!",
  "bg-blue-light-100! text-blue-light-700! border-blue-light-200/80! dark:bg-blue-light-500/20! dark:text-blue-light-300! dark:border-blue-light-500/30!",
  "bg-warning-100! text-warning-700! border-warning-200/80! dark:bg-warning-500/20! dark:text-warning-300! dark:border-warning-500/30!",
  "bg-orange-100! text-orange-700! border-orange-200/80! dark:bg-orange-500/20! dark:text-orange-300! dark:border-orange-500/30!",
] as const;

export function getMemberAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length] ?? AVATAR_TONES[0];
}

export function buildMemberDirectoryMap(
  members: readonly ProjectMembership[] | undefined,
): ReadonlyMap<string, OverviewMemberInfo> {
  const map = new Map<string, OverviewMemberInfo>();
  if (!members) return map;
  for (const member of members) {
    const rawName =
      member.user?.fullName?.trim() ||
      member.user?.email?.split("@")[0]?.trim() ||
      "";
    if (!rawName) continue;
    map.set(member.userId, {
      userId: member.userId,
      displayName: rawName,
      initials: getInitials(rawName),
      avatarUrl: member.user?.avatarUrl ?? null,
    });
  }
  return map;
}

export function deriveTaskMetrics(
  summary: BackendProjectTaskSummary | undefined,
): OverviewTaskMetrics | null {
  if (!summary) return null;

  const counts = new Map<string, number>();
  for (const bucket of summary.byStatus) {
    const normalized = (bucket.key ?? "TODO").toUpperCase();
    counts.set(normalized, (counts.get(normalized) ?? 0) + bucket.count);
  }

  const completed = counts.get("DONE") ?? 0;
  const inProgress = counts.get("IN_PROGRESS") ?? 0;
  const notStarted = counts.get("TODO") ?? 0;
  const inReview = counts.get("IN_REVIEW") ?? 0;
  const blocked = counts.get("BLOCKED") ?? 0;
  const cancelled = counts.get("CANCELLED") ?? 0;

  const total = summary.total;
  const overdue = summary.overdue;
  const dueNext7Days = summary.dueNext7Days;
  const atRisk = overdue + dueNext7Days;
  const completionRate = total > 0 ? (completed / total) * 100 : 0;

  return {
    total,
    completed,
    inProgress,
    notStarted,
    inReview,
    blocked,
    cancelled,
    overdue,
    dueNext7Days,
    atRisk,
    completionRate,
  };
}

const STATUS_SORT_WEIGHT: Record<BackendTaskStatus, number> = {
  BLOCKED: 0,
  IN_PROGRESS: 1,
  IN_REVIEW: 2,
  TODO: 3,
  DONE: 4,
  CANCELLED: 5,
};

function parseTimestamp(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  return Date.parse(value);
}

export function selectMyTasks(
  tasks: readonly BackendTask[] | undefined,
  currentUserId: string | undefined,
  limit = 5,
): readonly BackendTask[] {
  if (!tasks || !currentUserId) return [];

  const mine = tasks.filter((task) => task.assigneeId === currentUserId);
  return [...mine]
    .sort((a, b) => {
      const aComplete = a.status === "DONE" || a.status === "CANCELLED";
      const bComplete = b.status === "DONE" || b.status === "CANCELLED";
      if (aComplete !== bComplete) return aComplete ? 1 : -1;

      const aDue = parseTimestamp(a.dueDate);
      const bDue = parseTimestamp(b.dueDate);
      const aHasDue = Number.isFinite(aDue);
      const bHasDue = Number.isFinite(bDue);
      if (aHasDue && bHasDue && aDue !== bDue) {
        return aComplete ? bDue - aDue : aDue - bDue;
      }
      if (aHasDue !== bHasDue) return aHasDue ? -1 : 1;

      const weightDiff =
        (STATUS_SORT_WEIGHT[a.status] ?? 9) -
        (STATUS_SORT_WEIGHT[b.status] ?? 9);
      if (weightDiff !== 0) return weightDiff;

      return parseTimestamp(b.updatedAt) - parseTimestamp(a.updatedAt);
    })
    .slice(0, limit);
}

export function isTaskOverdue(
  task: Pick<BackendTask, "dueDate" | "status">,
  nowMs = Date.now(),
): boolean {
  if (!task.dueDate) return false;
  if (task.status === "DONE" || task.status === "CANCELLED") return false;
  const dueMs = parseTimestamp(task.dueDate);
  return Number.isFinite(dueMs) && dueMs < nowMs;
}

export function buildRecentActivityFeed({
  projectId,
  tasks,
  documents,
  notes,
  memberMap,
  limit = 5,
}: {
  projectId: string;
  tasks?: readonly BackendTask[];
  documents?: readonly ProjectDocumentSummary[];
  notes?: readonly TaskNote[];
  memberMap: ReadonlyMap<string, OverviewMemberInfo>;
  limit?: number;
}): readonly OverviewActivityItem[] {
  const encodedProjectId = encodeURIComponent(projectId);
  const items: Array<OverviewActivityItem & { sortMs: number }> = [];

  const resolveActor = (
    userId: string | null | undefined,
    fallbackName?: string | null,
  ) => {
    const member = userId ? memberMap.get(userId) : undefined;
    const displayName = member?.displayName ?? fallbackName?.trim() ?? null;
    return {
      actorId: userId ?? null,
      actorName: displayName,
      actorAvatarUrl: member?.avatarUrl ?? null,
      actorInitials: getInitials(displayName),
    };
  };

  for (const task of tasks ?? []) {
    const ts = task.updatedAt || task.createdAt;
    const sortMs = parseTimestamp(ts);
    if (!Number.isFinite(sortMs)) continue;
    const actor = resolveActor(task.assigneeId ?? task.createdBy);
    items.push({
      id: `task-${task.id}`,
      kind: task.status === "DONE" ? "task_completed" : "task_updated",
      ...actor,
      subject: task.key ? `${task.key} · ${task.title}` : task.title,
      timestamp: ts,
      href: `/projects/${encodedProjectId}/work?taskId=${encodeURIComponent(task.id)}`,
      sortMs,
    });
  }

  for (const doc of documents ?? []) {
    const ts = doc.updatedAt || doc.createdAt;
    const sortMs = parseTimestamp(ts);
    if (!Number.isFinite(sortMs)) continue;
    const actor = resolveActor(doc.reviewedBy ?? doc.createdBy);
    items.push({
      id: `doc-${doc.id}`,
      kind: "document_updated",
      ...actor,
      subject: doc.version ? `${doc.title} · v${doc.version}` : doc.title,
      timestamp: ts,
      href: `/projects/${encodedProjectId}/documents`,
      sortMs,
    });
  }

  for (const note of notes ?? []) {
    const ts = note.updatedAt || note.createdAt;
    const sortMs = parseTimestamp(ts);
    if (!Number.isFinite(sortMs)) continue;
    const actor = resolveActor(note.authorId, note.authorName);
    items.push({
      id: `note-${note.id}`,
      kind: "note_added",
      ...actor,
      subject: note.title,
      timestamp: ts,
      href: `/projects/${encodedProjectId}/work-notes`,
      sortMs,
    });
  }

  return items
    .sort((a, b) => b.sortMs - a.sortMs)
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      actorId: item.actorId,
      actorName: item.actorName,
      actorAvatarUrl: item.actorAvatarUrl,
      actorInitials: item.actorInitials,
      subject: item.subject,
      timestamp: item.timestamp,
      href: item.href,
    }));
}
