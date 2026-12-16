export type HandoverParticipantSection =
  | "overview"
  | "copilot"
  | "tasks"
  | "notes"
  | "sources"
  | "qa";

export interface HandoverSidebarSyncPayload {
  projectId: string;
  handoverId: string;
  role: "DEPARTING" | "SUCCESSOR";
  activeSection: HandoverParticipantSection;
  published: boolean;
  showQa: boolean;
  showCopilot?: boolean;
  counts: {
    tasks: number;
    notes: number;
    pendingChecklist: number;
    missingNotes: number;
    sources: number;
    openQuestions: number;
  };
}

export interface HandoverSectionChangeDetail {
  projectId: string;
  handoverId: string;
  section: HandoverParticipantSection;
}

export const HANDOVER_NAV_SYNC_EVENT = "continuum:handover-nav-sync";
export const HANDOVER_SECTION_CHANGE_EVENT =
  "continuum:handover-section-change";

const SUCCESSOR_SECTIONS: readonly HandoverParticipantSection[] = [
  "overview",
  "tasks",
  "notes",
  "sources",
  "qa",
];

const DEPARTING_SECTIONS: readonly HandoverParticipantSection[] = [
  "overview",
  "tasks",
  "sources",
  "qa",
];

export function getAllowedHandoverSections(
  role: "DEPARTING" | "SUCCESSOR",
  published: boolean,
  showCopilot = false,
): readonly HandoverParticipantSection[] {
  const base = role === "SUCCESSOR" ? SUCCESSOR_SECTIONS : DEPARTING_SECTIONS;
  const filtered = published
    ? base
    : base.filter((section) => section !== "qa");
  if (!showCopilot) {
    return filtered;
  }
  return ["overview", "copilot", ...filtered.filter((s) => s !== "overview")];
}

export function normalizeHandoverSection(
  raw: string | null | undefined,
  role: "DEPARTING" | "SUCCESSOR",
  published: boolean,
  showCopilot = false,
): HandoverParticipantSection {
  if (!raw) return "overview";
  const candidate = raw.trim().toLowerCase() as HandoverParticipantSection;
  const allowed = getAllowedHandoverSections(role, published, showCopilot);
  return allowed.includes(candidate) ? candidate : "overview";
}

export function readHandoverSectionFromUrl(
  role: "DEPARTING" | "SUCCESSOR",
  published: boolean,
  showCopilot = false,
): HandoverParticipantSection {
  if (typeof window === "undefined") return "overview";
  const params = new URLSearchParams(window.location.search);
  return normalizeHandoverSection(
    params.get("section"),
    role,
    published,
    showCopilot,
  );
}

export function writeHandoverSectionToUrl(
  section: HandoverParticipantSection,
): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (section === "overview") {
      url.searchParams.delete("section");
    } else {
      url.searchParams.set("section", section);
    }
    const nextRelative = `${url.pathname}${url.search}${url.hash}`;
    const currentRelative = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextRelative !== currentRelative) {
      window.history.replaceState(window.history.state, "", nextRelative);
    }
  } catch {
    // Ignore history restrictions in sandboxed/test environments.
  }
}

export function dispatchHandoverNavSync(
  payload: HandoverSidebarSyncPayload | null,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<HandoverSidebarSyncPayload | null>(
      HANDOVER_NAV_SYNC_EVENT,
      { detail: payload },
    ),
  );
}

export function dispatchHandoverSectionChange(
  detail: HandoverSectionChangeDetail,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<HandoverSectionChangeDetail>(
      HANDOVER_SECTION_CHANGE_EVENT,
      { detail },
    ),
  );
}
