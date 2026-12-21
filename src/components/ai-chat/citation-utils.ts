export type CitationItemToken =
  | Readonly<{ type: "document"; number: number; label: string }>
  | Readonly<{ type: "session"; ref: string; label: string }>
  | Readonly<{ type: "runtime"; ref: string; label: string }>;

export type CitationSegmentToken =
  | Readonly<{ kind: "text"; text: string }>
  | Readonly<{ kind: "citations"; items: readonly CitationItemToken[] }>;

const BRACKET_GROUP_REGEX = /\[([0-9SR,\s;、]+)\](?!\()/gi;
const SINGLE_CITATION_TOKEN_REGEX =
  /^(?:([1-9]\d{0,2})|([sS][1-9]\d{0,2})|([rR][1-9]\d{0,2}))$/;

function parseBracketGroup(inner: string): CitationItemToken[] | null {
  const parts = inner
    .split(/[,;、]/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  const items: CitationItemToken[] = [];
  for (const part of parts) {
    const match = SINGLE_CITATION_TOKEN_REGEX.exec(part);
    if (!match) {
      return null;
    }
    if (match[1]) {
      const num = Number.parseInt(match[1], 10);
      items.push({
        type: "document",
        number: num,
        label: String(num),
      });
    } else if (match[2]) {
      const normalized = match[2].toUpperCase();
      items.push({
        type: "session",
        ref: normalized,
        label: normalized,
      });
    } else if (match[3]) {
      const normalized = match[3].toUpperCase();
      items.push({
        type: "runtime",
        ref: normalized,
        label: normalized,
      });
    }
  }

  return items.length > 0 ? items : null;
}

function tokenizePlainSegment(segment: string): CitationSegmentToken[] {
  const result: CitationSegmentToken[] = [];
  let cursor = 0;
  BRACKET_GROUP_REGEX.lastIndex = 0;

  let match = BRACKET_GROUP_REGEX.exec(segment);
  while (match !== null) {
    const items = parseBracketGroup(match[1] ?? "");
    if (items) {
      if (match.index > cursor) {
        result.push({
          kind: "text",
          text: segment.slice(cursor, match.index),
        });
      }
      result.push({
        kind: "citations",
        items,
      });
      cursor = match.index + match[0].length;
    }
    match = BRACKET_GROUP_REGEX.exec(segment);
  }

  if (cursor < segment.length) {
    result.push({
      kind: "text",
      text: segment.slice(cursor),
    });
  }
  return result;
}

/**
 * Splits prose into plain-text runs and verified single/compound citation groups
 * (`[1]`, `[1, 2]`, `[S1, S2]`, `[1, S1]`), ignoring inline backtick spans.
 */
export function tokenizeTextWithCitations(
  input: string,
): CitationSegmentToken[] {
  if (!input) return [];

  const merged: CitationSegmentToken[] = [];
  const pushSegment = (token: CitationSegmentToken) => {
    if (token.kind === "text") {
      if (!token.text) return;
      const prev = merged[merged.length - 1];
      if (prev && prev.kind === "text") {
        merged[merged.length - 1] = {
          kind: "text",
          text: prev.text + token.text,
        };
        return;
      }
    }
    merged.push(token);
  };

  // Preserve inline code spans (`...`) verbatim as text so `[1]` inside code is never turned into a citation pill.
  const codeSpanRegex = /`[^`]*`/g;
  let lastIndex = 0;
  let codeMatch = codeSpanRegex.exec(input);

  while (codeMatch !== null) {
    if (codeMatch.index > lastIndex) {
      for (const token of tokenizePlainSegment(
        input.slice(lastIndex, codeMatch.index),
      )) {
        pushSegment(token);
      }
    }
    pushSegment({ kind: "text", text: codeMatch[0] });
    lastIndex = codeMatch.index + codeMatch[0].length;
    codeMatch = codeSpanRegex.exec(input);
  }

  if (lastIndex < input.length) {
    for (const token of tokenizePlainSegment(input.slice(lastIndex))) {
      pushSegment(token);
    }
  }

  return merged;
}

const MONGO_OBJECT_ID_REGEX = /^[a-f0-9]{24}$/i;
const CONTINUUM_SOURCE_URI_REGEX =
  /^(?:continuum:)?(project_document|work_report|work-report|work_note|work-note|task_note|task-note):([a-f0-9]{24})$/i;

export type ContinuumCitationSourceKind =
  | "project_document"
  | "work_report"
  | "work_note";

export type ContinuumCitationLike = Readonly<{
  documentId?: string;
  sagDocumentId?: string;
  sourceId?: string;
  sourceName?: string;
  documentName?: string;
  projectId?: string;
  sourceKind?: string;
  source_kind?: string;
  publicSourceId?: string;
  public_source_id?: string;
  externalRef?: string;
  external_ref?: string;
}>;

export type ParsedContinuumCitationTarget = Readonly<{
  sourceKind: ContinuumCitationSourceKind;
  entityId: string | null;
  hasExplicitKind: boolean;
}>;

export function normalizeContinuumSourceKind(
  raw: string | undefined | null,
): ContinuumCitationSourceKind | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase().replace(/-/g, "_");
  if (normalized === "work_report" || normalized === "report") {
    return "work_report";
  }
  if (
    normalized === "work_note" ||
    normalized === "task_note" ||
    normalized === "note"
  ) {
    return "work_note";
  }
  if (normalized === "project_document" || normalized === "document") {
    return "project_document";
  }
  return null;
}

export function isContinuumDocumentId(documentId: string | undefined): boolean {
  return Boolean(documentId && MONGO_OBJECT_ID_REGEX.test(documentId));
}

export function parseContinuumCitationTarget(
  citation: ContinuumCitationLike | null | undefined,
): ParsedContinuumCitationTarget {
  if (!citation) {
    return {
      sourceKind: "project_document",
      entityId: null,
      hasExplicitKind: false,
    };
  }

  const explicitKind =
    normalizeContinuumSourceKind(citation.sourceKind) ??
    normalizeContinuumSourceKind(citation.source_kind);

  const uriCandidates = [
    citation.documentId,
    citation.publicSourceId,
    citation.public_source_id,
    citation.externalRef,
    citation.external_ref,
    citation.sourceId,
  ];

  for (const candidate of uriCandidates) {
    if (!candidate) continue;
    const match = CONTINUUM_SOURCE_URI_REGEX.exec(candidate.trim());
    if (match) {
      const uriKind =
        normalizeContinuumSourceKind(match[1]) ?? "project_document";
      return {
        sourceKind: explicitKind ?? uriKind,
        entityId: match[2] ?? null,
        hasExplicitKind: true,
      };
    }
  }

  const directIdCandidates = [
    citation.publicSourceId,
    citation.public_source_id,
    citation.documentId,
  ];
  for (const candidate of directIdCandidates) {
    if (candidate && isContinuumDocumentId(candidate.trim())) {
      return {
        sourceKind: explicitKind ?? "project_document",
        entityId: candidate.trim(),
        hasExplicitKind: explicitKind !== null,
      };
    }
  }

  return {
    sourceKind: explicitKind ?? "project_document",
    entityId: null,
    hasExplicitKind: explicitKind !== null,
  };
}

export function buildProjectDocumentHref(
  projectId: string,
  documentId: string,
): string {
  return `/projects/${encodeURIComponent(projectId)}/documents?documentId=${encodeURIComponent(documentId)}`;
}

export function buildProjectCitationHref(
  projectId: string,
  entityId: string,
  sourceKind: ContinuumCitationSourceKind = "project_document",
): string {
  const encodedProject = encodeURIComponent(projectId);
  const encodedEntity = encodeURIComponent(entityId);
  if (sourceKind === "work_report") {
    return `/projects/${encodedProject}/work-reports?reportId=${encodedEntity}`;
  }
  if (sourceKind === "work_note") {
    return `/projects/${encodedProject}/work-notes?noteId=${encodedEntity}`;
  }
  return buildProjectDocumentHref(projectId, entityId);
}

export function isSyntheticSessionExcerpt(excerpt: string): boolean {
  const trimmed = excerpt.trim();
  return (
    !trimmed ||
    trimmed === "Session conversation memory" ||
    /^Turns?\s+#\d+/.test(trimmed)
  );
}

export function resolveSessionCitationPreview(
  sessionCitation: Readonly<{
    turnIds: readonly string[];
    summaryExcerpt: string;
  }>,
  messagesById: ReadonlyMap<string, Readonly<{ content: string }>>,
): string {
  if (!isSyntheticSessionExcerpt(sessionCitation.summaryExcerpt)) {
    return sessionCitation.summaryExcerpt;
  }
  for (const turnId of sessionCitation.turnIds) {
    const matched = messagesById.get(turnId)?.content?.trim();
    if (matched) {
      return sessionCitation.summaryExcerpt &&
        sessionCitation.summaryExcerpt !== "Session conversation memory"
        ? `${sessionCitation.summaryExcerpt} — ${matched}`
        : matched;
    }
  }
  return sessionCitation.summaryExcerpt;
}
