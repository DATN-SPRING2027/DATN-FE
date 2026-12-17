"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { csrfHeaders, workNoteKeys } from "./useWorkNotes";

export type CaptureAiProvenance =
  | "OPERATIONAL_FACT"
  | "VERIFIED_KNOWLEDGE"
  | "USER_PROVIDED"
  | "UNREVIEWED_CONTENT";

export type CaptureAssistantLanguage = "en" | "vi";

export type WorkNoteAssistantAction =
  | "structure"
  | "clarify"
  | "detect_missing"
  | "suggest_references";

export type WorkNoteEditorSchema = "v1_fields" | "v2_markdown";

export type WorkNoteSectionId =
  | "context"
  | "problem"
  | "root_cause"
  | "decision"
  | "solution"
  | "implementation"
  | "validation"
  | "limitations"
  | "follow_up"
  | "references";

export type WorkNoteDraftPayload = Readonly<{
  title: string;
  contentMarkdown?: string;
  accomplishments?: string;
  approach?: string;
  reason?: string;
}>;

export type WorkNoteV1Fields = Readonly<{
  accomplishments: string;
  approach: string;
  reason: string;
}>;

export type WorkNoteDraftSnapshotView = Readonly<{
  title: string;
  contentMarkdown: string;
  v1Fields: WorkNoteV1Fields;
}>;

export type WorkNoteSectionProposal = Readonly<{
  sectionId: WorkNoteSectionId;
  heading: string;
  originalContent: string;
  proposedContent: string;
  hasUserFact: boolean;
  changed: boolean;
  provenance: "USER_PROVIDED" | "VERIFIED_KNOWLEDGE";
  mappedV1Field: "accomplishments" | "approach" | "reason";
}>;

export type WorkNoteMissingInfoField =
  | "rootCause"
  | "validation"
  | "deploymentStatus"
  | "decision"
  | "followUp"
  | "limitations";

export type WorkNoteMissingInfoItem = Readonly<{
  code: string;
  field?: WorkNoteMissingInfoField;
  sectionId: WorkNoteSectionId;
  label: string;
  detail: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
}>;

export type WorkNoteClarificationQuestion = Readonly<{
  id: string;
  targetMissingCode: string;
  question: string;
  reason: string;
  suggestedOptions: readonly string[];
}>;

export type WorkNoteSuggestedReference = Readonly<{
  id: string;
  provenance: "VERIFIED_KNOWLEDGE";
  autoAttached: false;
  sourceType: "PROJECT_DOCUMENT" | "WORK_REPORT" | "WORK_NOTE" | "SAG_DOCUMENT";
  continuumSource: Readonly<{
    kind: "PROJECT_DOCUMENT" | "WORK_NOTE" | "WORK_REPORT";
    id: string;
    version: number | null;
    title: string | null;
    taskId: string | null;
    status: string | null;
  }> | null;
  sagDocumentId: string;
  documentVersionId: string;
  versionNo: number | null;
  title: string;
  heading: string | null;
  sectionPath: string | null;
  snippet: string;
}>;

export type WorkNoteProposeResponse = Readonly<{
  requestId: string | null;
  proposalId: string;
  action: WorkNoteAssistantAction;
  mode: "DETERMINISTIC_STRUCTURED" | "LLM_HYBRID";
  language: CaptureAssistantLanguage;
  baseDraftRevision: number;
  baseContentHash: string;
  expiresAt: string;
  original: WorkNoteDraftSnapshotView;
  proposed: WorkNoteDraftSnapshotView;
  sections: readonly WorkNoteSectionProposal[];
  missingInformation: readonly WorkNoteMissingInfoItem[];
  clarificationQuestions: readonly WorkNoteClarificationQuestion[];
  suggestedReferences: readonly WorkNoteSuggestedReference[];
  limitations: readonly string[];
  reasonCode: string | null;
  degraded: boolean;
  requiresExplicitSave: true;
}>;

export type WorkNoteApplyResponse = Readonly<{
  applied: true;
  proposalId: string;
  nextDraftRevision: number;
  nextContentHash: string;
  appliedSectionIds: readonly WorkNoteSectionId[];
  appliedReferenceIds: readonly string[];
  mergedDraft: WorkNoteDraftSnapshotView;
  requiresExplicitSave: true;
}>;

export type WorkReportAssistantAction = "generate" | "improve" | "regenerate";

export type WorkReportSectionId =
  | "completed"
  | "in_progress"
  | "planned"
  | "blocked"
  | "unknown"
  | "referenced_notes"
  | "verified_references";

export type WorkReportSectionCategory =
  | "COMPLETED"
  | "IN_PROGRESS"
  | "PLANNED"
  | "BLOCKED"
  | "UNKNOWN"
  | "USER_NOTES"
  | "VERIFIED_KNOWLEDGE";

export type WorkReportSectionProposal = Readonly<{
  sectionId: WorkReportSectionId;
  category: WorkReportSectionCategory;
  heading: string;
  content: string;
  provenance: CaptureAiProvenance;
  hasEvidence: boolean;
  items: readonly Readonly<{
    text: string;
    provenance: CaptureAiProvenance;
    citationCode?: string;
    refId?: string;
    documentVersionId?: string | null;
  }>[];
}>;

export type WorkReportVerifiedKnowledgeRef = Readonly<{
  code: string;
  provenance: "VERIFIED_KNOWLEDGE";
  sourceType: "PROJECT_DOCUMENT" | "WORK_REPORT" | "WORK_NOTE" | "SAG_DOCUMENT";
  sagDocumentId: string;
  documentVersionId: string;
  versionNo: number | null;
  title: string;
  heading: string | null;
  sectionPath: string | null;
  snippet: string;
}>;

export type WorkReportPreviousReportRef = Readonly<{
  reportId: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  title: string;
  provenance: "USER_PROVIDED" | "VERIFIED_KNOWLEDGE";
}>;

export type WorkReportProposeResponse = Readonly<{
  requestId: string | null;
  proposalId: string;
  reportId: string;
  projectId: string;
  action: WorkReportAssistantAction;
  mode: "LLM_HYBRID" | "SYMBOLIC_FALLBACK";
  language: CaptureAssistantLanguage;
  periodWindow: Readonly<{
    periodStart: string;
    periodEnd: string;
    boundaryMode: "HALF_OPEN_START_INCLUSIVE_END_EXCLUSIVE";
    timezone: string;
    frequency: string;
  }>;
  baseReportVersion: number;
  baseContentHash: string;
  expiresAt: string;
  original: Readonly<{ title: string; contentMarkdown: string }>;
  proposed: Readonly<{ title: string; contentMarkdown: string }>;
  sections: readonly WorkReportSectionProposal[];
  verifiedKnowledgeRefs: readonly WorkReportVerifiedKnowledgeRef[];
  previousReportsSummary: readonly WorkReportPreviousReportRef[];
  evidenceSummary: Readonly<{
    tasksTouchedCount: number;
    tasksCompletedCount: number;
    tasksInProgressCount: number;
    tasksBlockedCount: number;
    tasksOverdueCount: number;
    tasksPlannedCount: number;
    tasksUnrecordedAssignedCount: number;
    eventsCount: number;
    worklogsCount: number;
    totalLoggedMinutes: number;
    taskNotesCount: number;
    verifiedKnowledgeCount: number;
    previousReportsCount: number;
  }>;
  insufficientActivity: boolean;
  limitations: readonly string[];
  reasonCode: string | null;
  degraded: boolean;
  requiresExplicitSave: true;
}>;

export type WorkReportApplyResponse = Readonly<{
  applied: true;
  proposalId: string;
  reportId: string;
  nextContentHash: string;
  appliedSectionIds: readonly WorkReportSectionId[];
  mergedDraft: Readonly<{ title: string; contentMarkdown: string }>;
  requiresExplicitSave: true;
}>;

export type CaptureAiFeatureAvailability = Readonly<{
  WORK_NOTE_ASSISTANT: boolean;
  WORK_REPORT_ASSISTANT: boolean;
}>;

const DEFAULT_AVAILABILITY: CaptureAiFeatureAvailability = {
  WORK_NOTE_ASSISTANT: false,
  WORK_REPORT_ASSISTANT: false,
};

// Pure-JS SHA-256 fallback when crypto.subtle is unavailable (e.g. non-secure HTTP test host)
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function sha256FallbackHex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, "0"))
    .join("");
}

export async function sha256Hex(text: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === "function") {
    try {
      const data = new TextEncoder().encode(text);
      const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      return sha256FallbackHex(text);
    }
  }
  return sha256FallbackHex(text);
}

export function computeWorkNoteHashSync(
  draft: WorkNoteDraftPayload,
  editorSchema: WorkNoteEditorSchema,
): string {
  const canonical =
    editorSchema === "v1_fields"
      ? {
          schema: "v1_fields",
          title: (draft.title ?? "").replace(/\r\n?/g, "\n"),
          accomplishments: (draft.accomplishments ?? "").replace(/\r\n?/g, "\n"),
          approach: (draft.approach ?? "").replace(/\r\n?/g, "\n"),
          reason: (draft.reason ?? "").replace(/\r\n?/g, "\n"),
        }
      : {
          schema: "v2_markdown",
          title: (draft.title ?? "").replace(/\r\n?/g, "\n"),
          contentMarkdown: (draft.contentMarkdown ?? "").replace(/\r\n?/g, "\n"),
        };
  return sha256FallbackHex(JSON.stringify(canonical));
}

export function computeWorkReportHashSync(draft: {
  title?: string;
  contentMarkdown?: string;
}): string {
  const canonical = {
    title: (draft.title ?? "").replace(/\r\n?/g, "\n"),
    contentMarkdown: (draft.contentMarkdown ?? "").replace(/\r\n?/g, "\n"),
  };
  return sha256FallbackHex(JSON.stringify(canonical));
}

export function createOperationUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function workNoteBase(projectId: string): string {
  return `/capture/projects/${encodeURIComponent(projectId)}/assistant/work-notes`;
}

function workReportBase(projectId: string, reportId: string): string {
  return `/capture/projects/${encodeURIComponent(projectId)}/assistant/work-reports/${encodeURIComponent(reportId)}`;
}

export const captureAssistantApi = {
  async getProjectAiFeatures(
    projectId: string,
    signal?: AbortSignal,
  ): Promise<CaptureAiFeatureAvailability> {
    try {
      const res = await apiClient<{
        projectId?: string;
        features?: Record<string, boolean>;
      }>(
        `/ai-chat/projects/${encodeURIComponent(projectId)}/ai-features`,
        { signal, cache: "no-store" },
      );
      return {
        WORK_NOTE_ASSISTANT: res?.features?.WORK_NOTE_ASSISTANT === true,
        WORK_REPORT_ASSISTANT: res?.features?.WORK_REPORT_ASSISTANT === true,
      };
    } catch {
      return DEFAULT_AVAILABILITY;
    }
  },

  proposeWorkNote(
    projectId: string,
    payload: Readonly<{
      operationId: string;
      taskId: string;
      noteId?: string;
      draftId?: string;
      baseDraftRevision: number;
      baseContentHash: string;
      action: WorkNoteAssistantAction;
      editorSchema: WorkNoteEditorSchema;
      draft: WorkNoteDraftPayload;
      instruction?: string;
      language?: CaptureAssistantLanguage;
      includeReferenceSuggestions?: boolean;
    }>,
    signal?: AbortSignal,
  ) {
    return apiClient<WorkNoteProposeResponse>(
      `${workNoteBase(projectId)}/propose`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(payload),
        signal,
      },
    );
  },

  applyWorkNoteProposal(
    projectId: string,
    proposalId: string,
    payload: Readonly<{
      operationId: string;
      expectedBaseDraftRevision: number;
      currentDraftRevision: number;
      currentContentHash: string;
      selectedSectionIds: readonly WorkNoteSectionId[];
      selectedReferenceIds?: readonly string[];
      applyTitle?: boolean;
      currentDraft: WorkNoteDraftPayload;
    }>,
    signal?: AbortSignal,
  ) {
    return apiClient<WorkNoteApplyResponse>(
      `${workNoteBase(projectId)}/proposals/${encodeURIComponent(proposalId)}/apply`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(payload),
        signal,
      },
    );
  },

  discardWorkNoteProposal(projectId: string, proposalId: string) {
    return apiClient<{ discarded: true; proposalId: string }>(
      `${workNoteBase(projectId)}/proposals/${encodeURIComponent(proposalId)}/discard`,
      {
        method: "POST",
        headers: csrfHeaders(),
      },
    );
  },

  proposeWorkReport(
    projectId: string,
    reportId: string,
    payload: Readonly<{
      operationId: string;
      action: WorkReportAssistantAction;
      baseReportVersion: number;
      baseContentHash: string;
      language?: CaptureAssistantLanguage;
      periodStart?: string;
      periodEnd?: string;
      timezone?: string;
      currentDraft?: { title?: string; contentMarkdown?: string };
    }>,
    signal?: AbortSignal,
  ) {
    return apiClient<WorkReportProposeResponse>(
      `${workReportBase(projectId, reportId)}/propose`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(payload),
        signal,
      },
    );
  },

  applyWorkReportProposal(
    projectId: string,
    reportId: string,
    proposalId: string,
    payload: Readonly<{
      operationId: string;
      expectedBaseReportVersion: number;
      currentReportVersion: number;
      currentContentHash: string;
      selectedSectionIds: readonly WorkReportSectionId[];
      mode: "replace_selected" | "append_selected";
      applyTitle?: boolean;
      currentDraft: { title: string; contentMarkdown: string };
    }>,
    signal?: AbortSignal,
  ) {
    return apiClient<WorkReportApplyResponse>(
      `${workReportBase(projectId, reportId)}/proposals/${encodeURIComponent(proposalId)}/apply`,
      {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify(payload),
        signal,
      },
    );
  },

  discardWorkReportProposal(
    projectId: string,
    reportId: string,
    proposalId: string,
  ) {
    return apiClient<{ discarded: true; proposalId: string }>(
      `${workReportBase(projectId, reportId)}/proposals/${encodeURIComponent(proposalId)}/discard`,
      {
        method: "POST",
        headers: csrfHeaders(),
      },
    );
  },
};

export function useCaptureAiAvailability(projectId: string, enabled = true) {
  return useQuery({
    queryKey: [...workNoteKeys.project(projectId), "capture-ai-availability"],
    queryFn: ({ signal }) =>
      captureAssistantApi.getProjectAiFeatures(projectId, signal),
    enabled: Boolean(projectId && enabled),
    staleTime: 60_000,
    retry: false,
  });
}
